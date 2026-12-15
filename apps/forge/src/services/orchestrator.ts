import { validatedBlock, updatedDescription } from './incidentEdit';
import { descriptionText } from './jiraText';
import { investigateRelease } from './investigation';
import api, { route } from '@forge/api';
import { getRepoConfig } from './access';
import { AnalysisResult, IssueSnapshot, RepoConfig } from '../types';
import { findMatchingRunbooks } from './confluenceDocs';
import { checkRepository } from './gitContext';
import { findSimilarPastIncidents, withResolutionNotes } from './jiraHistory';
import { synthesizeAnalysis } from './synthesizer';
import { extractKeywords, redactSecrets, runTriageChecks } from './triageChecks';

export async function fetchIssueSnapshot(issueKey: string, client = api.asUser()): Promise<IssueSnapshot> {
  const res = await client.requestJira(
      route`/rest/api/3/issue/${issueKey}?fields=summary,description,created,updated,labels,components,project`,
    );
  if (!res.ok) {
    throw new Error(`Failed to fetch Jira issue ${issueKey}: ${res.status}`);
  }
  const data = (await res.json()) as {
    id?: string;
    key: string;
    self?: string;
    fields?: {
      summary?: string;
      description?: unknown;
      created?: string;
      updated?: string;
      labels?: string[];
      components?: Array<{ name: string }>;
      project?: { id?: string; key: string };
    };
  };

  // Forge can return API gateway URLs in issue.self. Browser links need the site base URL.
  let siteUrl = data.self ? new URL(data.self).origin : '';
  if (!siteUrl || siteUrl === 'https://api.atlassian.com') {
    siteUrl = '';
    try {
      const info = await client.requestJira(route`/rest/api/3/serverInfo`);
      if (info.ok) {
        const { baseUrl } = await info.json() as { baseUrl?: string };
        if (baseUrl?.startsWith('https://')) siteUrl = new URL(baseUrl).origin;
      }
    } catch {
      console.warn('Using relative links because the Jira site URL was unavailable');
    }
  }

  return {
    siteUrl,
    id: data.id,
    key: data.key || issueKey,
    projectId: data.fields?.project?.id,
    projectKey: data.fields?.project?.key || issueKey.split('-')[0],
    summary: data.fields?.summary || '',
    description: descriptionText(data.fields?.description),
    updatedAt: data.fields?.updated,
    createdAt: data.fields?.created || '',
    labels: data.fields?.labels || [],
    components: (data.fields?.components || []).map((c) => c.name),
  };
}

async function buildReport(
  snapshot: IssueSnapshot,
  config: RepoConfig | null,
  client: ReturnType<typeof api.asUser>,
): Promise<AnalysisResult> {
  const triage = runTriageChecks(snapshot.summary, snapshot.description);
  const keywords = extractKeywords(
    `${snapshot.summary} ${snapshot.components.join(' ')} ${snapshot.labels.join(' ')}`,
  );

  const [{commits: suspectCommits, gitCheck}, pastIncidents, { runbooks, status }] = await Promise.all([
    config ? checkRepository(config, snapshot.createdAt, keywords) : {
      commits: [], gitCheck: { status: 'unavailable' as const, provider: 'github' as const, repository: '', lookbackHours: 72 },
    },
    findSimilarPastIncidents(snapshot.key, snapshot.projectKey, keywords, client),
    findMatchingRunbooks(keywords, client),
  ]);

  for (const item of [...(pastIncidents ?? []), ...runbooks]) {
    if (item.url.startsWith('/')) item.url = snapshot.siteUrl + item.url;
  }

  // Release records are read only for the active viewer, outside shared app storage.
  const investigation = await investigateRelease(
    redactSecrets(snapshot.description).redacted, snapshot.key, snapshot.projectKey, suspectCommits, async key => {
      const linked = await fetchIssueSnapshot(key, client);
      if (linked.projectKey !== snapshot.projectKey || linked.key !== key) throw new Error('Invalid project');
      return {
        description: redactSecrets(linked.description).redacted,
        source: { key, url: snapshot.siteUrl + '/browse/' + key, revision: linked.updatedAt ?? '', origin: 'team' },
      };
    },
  );
  const result = synthesizeAnalysis({
    investigation,
    issueKey: snapshot.key,
    triage,
    suspectCommits,
    gitCheck,
    pastIncidents: pastIncidents ?? [],
    runbooks,
    cached: false,
  });

  if (!['connected', 'partial', 'empty'].includes(gitCheck.status)) gitCheck.repository = '';
  result.runbookStatus = status;
  result.projectId = snapshot.projectId;
  result.issueUrl = snapshot.siteUrl + '/browse/' + snapshot.key;
  result.issueId = snapshot.id;
  result.issueRevision = snapshot.updatedAt;
  result.summary = redactSecrets(snapshot.summary).redacted;
  result.historyStatus = pastIncidents === null
    ? 'unavailable'
    : keywords.length ? 'searched' : 'no-keywords';
  return result;
}

// Fetch description excerpts with the current user's permissions, outside shared storage.
export async function investigateForUser(issueKey: string): Promise<AnalysisResult> {
  const client = api.asUser();
  const snapshot = await fetchIssueSnapshot(issueKey, client);
  const config = await getRepoConfig(snapshot.projectId).catch(() => null);
  const report = await buildReport(snapshot, config, client);
  return { ...report, pastIncidents: await withResolutionNotes(report.pastIncidents) };
}

export const investigateForMcp = investigateForUser;

export async function saveIncident(issueKey: string, input: { block?: unknown; revision?: unknown }) {
  if (!issueKey || !input.revision) throw new Error('Missing issue or revision');
  const block = validatedBlock(input.block, issueKey);
  const client = api.asUser();
  const res = await client.requestJira(route`/rest/api/3/issue/${issueKey}?fields=description,updated`);
  if (!res.ok) throw new Error('Issue unavailable');
  const { fields } = await res.json();
  if (fields.updated !== input.revision) throw new Error('Issue changed. Re-run before editing.');
  if (fields.description === undefined) throw new Error('Description unavailable');
  const description = updatedDescription(fields.description, block);
  const saved = await client.requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { description } }),
  });
  if (!saved.ok) throw new Error('Jira declined the edit.');
  return { saved: true };
}
