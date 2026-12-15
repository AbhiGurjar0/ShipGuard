import { validatedBlock, updatedDescription } from './incidentEdit';
import { descriptionText } from './jiraText';
import { investigateRelease } from './investigation';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { AnalysisResult, IssueSnapshot, RepoConfig } from '../types';
import { findMatchingRunbooks } from './confluenceDocs';
import { DEFAULT_RISKY_FOLDERS, checkRepository } from './gitContext';
import { findSimilarPastIncidents, withResolutionNotes } from './jiraHistory';
import { synthesizeAnalysis } from './synthesizer';
import { extractKeywords, redactSecrets, runTriageChecks } from './triageChecks';

const CONFIG_KEY = 'shipguard:repo-config';
const CACHE_TTL_MS = 10 * 60 * 1000;

export async function getRepoConfig(): Promise<RepoConfig> {
  const saved = (await kvs.get(CONFIG_KEY)) as Partial<RepoConfig> | undefined;
  return {
    provider: saved?.provider || 'github',
    owner: saved?.owner || '',
    repo: saved?.repo || '',
    token: saved?.token || '',
    riskyFolders:
      Array.isArray(saved?.riskyFolders) && saved.riskyFolders.length > 0
        ? saved.riskyFolders
        : DEFAULT_RISKY_FOLDERS,
    lookbackHours: saved?.lookbackHours || 72,
  };
}

export async function saveRepoConfig(config: RepoConfig): Promise<RepoConfig> {
  const sanitized: RepoConfig = {
    provider: config.provider === 'bitbucket' ? 'bitbucket' : 'github',
    owner: config.owner.trim(),
    repo: config.repo.trim(),
    token: config.token?.trim() || '',
    riskyFolders:
      config.riskyFolders.length > 0 ? config.riskyFolders : DEFAULT_RISKY_FOLDERS,
    lookbackHours: config.lookbackHours > 0 ? config.lookbackHours : 72,
  };
  await kvs.set(CONFIG_KEY, sanitized);
  return sanitized;
}

export async function fetchIssueSnapshot(issueKey: string, client = api.asApp()): Promise<IssueSnapshot> {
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
      project?: { key: string };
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
    projectKey: data.fields?.project?.key || issueKey.split('-')[0],
    summary: data.fields?.summary || '',
    description: descriptionText(data.fields?.description),
    updatedAt: data.fields?.updated,
    createdAt: data.fields?.created || '',
    labels: data.fields?.labels || [],
    components: (data.fields?.components || []).map((c) => c.name),
  };
}

/**
 * Shared analysis pipeline used by Jira Issue Panel, Issue Trigger, Rovo Agent, and MCP tools.
 */
export async function analyzeJiraIssue(
  issueKey: string,
  forceRefresh = false,
): Promise<AnalysisResult> {
  const cacheKey = `shipguard:analysis:v6:${issueKey}`;
  if (!forceRefresh) {
    const cached = (await kvs.get(cacheKey)) as AnalysisResult | undefined;
    if (cached?.gitCheck?.status === 'connected' && cached.historyStatus && cached.historyStatus !== 'unavailable' && Date.now() - Date.parse(cached.analyzedAt) < CACHE_TTL_MS) {
      return { ...cached, cached: true };
    }
  }

  const [snapshot, config] = await Promise.all([
    fetchIssueSnapshot(issueKey),
    getRepoConfig(),
  ]);

  const result = await buildReport(snapshot, config, api.asApp());
  await kvs.set(cacheKey, result);
  return result;
}

async function buildReport(
  snapshot: IssueSnapshot,
  config: RepoConfig,
  client: ReturnType<typeof api.asApp>,
  interactive = false,
): Promise<AnalysisResult> {
  const triage = runTriageChecks(snapshot.summary, snapshot.description);
  const keywords = extractKeywords(
    `${snapshot.summary} ${snapshot.components.join(' ')} ${snapshot.labels.join(' ')}`,
  );

  const [{commits: suspectCommits, gitCheck}, pastIncidents, runbooks] = await Promise.all([
    checkRepository(config, snapshot.createdAt, keywords),
    findSimilarPastIncidents(snapshot.key, snapshot.projectKey, keywords, client),
    findMatchingRunbooks(keywords, client),
  ]);

  for (const item of [...(pastIncidents ?? []), ...runbooks]) {
    if (item.url.startsWith('/')) item.url = snapshot.siteUrl + item.url;
  }

  // Release records are read only for the active viewer, outside shared app storage.
  const investigation = interactive ? await investigateRelease(
    snapshot.description, snapshot.key, snapshot.projectKey, suspectCommits, async key => {
      const linked = await fetchIssueSnapshot(key, client);
      if (linked.projectKey !== snapshot.projectKey || linked.key !== key) throw new Error('Invalid project');
      return {
        description: linked.description,
        source: { key, url: snapshot.siteUrl + '/browse/' + key, revision: linked.updatedAt ?? '', origin: 'team' },
      };
    },
  ) : undefined;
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

  result.issueId = snapshot.id;
  result.issueRevision = snapshot.updatedAt;
  result.summary = redactSecrets(snapshot.summary).redacted;
  result.historyStatus = pastIncidents === null
    ? 'unavailable'
    : keywords.length ? 'searched' : 'no-keywords';
  return result;
}

// MCP callers must be able to read each source themselves. Never reuse the app cache.
export async function investigateForMcp(issueKey: string): Promise<AnalysisResult> {
  const client = api.asUser();
  const snapshot = await fetchIssueSnapshot(issueKey, client);
  const config = await getRepoConfig();
  const report = await buildReport(snapshot, { ...config, token: '' }, client, true);
  return { ...report, pastIncidents: await withResolutionNotes(report.pastIncidents) };
}

// Fetch description excerpts with the current user's permissions, outside shared storage.
export async function investigateForUser(issueKey: string, forceRefresh = false): Promise<AnalysisResult> {
  const client = api.asUser();
  const snapshot = await fetchIssueSnapshot(issueKey, client);
  const report = await buildReport(snapshot, await getRepoConfig(), client, true);
  return { ...report, pastIncidents: await withResolutionNotes(report.pastIncidents) };
}

export async function postClarificationComment(
  issueKey: string,
  questions: string[],
): Promise<{ posted: boolean }> {
  if (questions.length === 0) return { posted: false };
  const bullets = questions.map((q) => `• ${q}`).join('\n');
  const bodyText = `ShipGuard Triage Check — could you please share the missing details below so engineering can investigate faster?\n\n${bullets}`;

  const res = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        body: {
          type: 'doc',
          version: 1,
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: bodyText }],
            },
          ],
        },
      }),
    });

  return { posted: res.ok };
}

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
