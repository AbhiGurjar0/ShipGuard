import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { AnalysisResult, IssueSnapshot, RepoConfig } from '../types';
import { findMatchingRunbooks } from './confluenceDocs';
import { DEFAULT_RISKY_FOLDERS, fetchGitCommitSignals } from './gitContext';
import { findSimilarPastIncidents } from './jiraHistory';
import { synthesizeAnalysis } from './synthesizer';
import { extractKeywords, runTriageChecks } from './triageChecks';

const CONFIG_KEY = 'shipguard:repo-config';
const CACHE_TTL_MS = 10 * 60 * 1000;

function extractPlainDescription(descriptionField: unknown): string {
  if (!descriptionField) return '';
  if (typeof descriptionField === 'string') return descriptionField;
  try {
    return JSON.stringify(descriptionField);
  } catch {
    return '';
  }
}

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

export async function fetchIssueSnapshot(issueKey: string): Promise<IssueSnapshot> {
  const res = await api
    .asApp()
    .requestJira(
      route`/rest/api/3/issue/${issueKey}?fields=summary,description,created,labels,components,project`,
    );
  if (!res.ok) {
    throw new Error(`Failed to fetch Jira issue ${issueKey}: ${res.status}`);
  }
  const data = (await res.json()) as {
    key: string;
    fields?: {
      summary?: string;
      description?: unknown;
      created?: string;
      labels?: string[];
      components?: Array<{ name: string }>;
      project?: { key: string };
    };
  };

  return {
    key: data.key || issueKey,
    projectKey: data.fields?.project?.key || issueKey.split('-')[0],
    summary: data.fields?.summary || '',
    description: extractPlainDescription(data.fields?.description),
    createdAt: data.fields?.created || new Date().toISOString(),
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
  const cacheKey = `shipguard:analysis:${issueKey}`;
  if (!forceRefresh) {
    const cached = (await kvs.get(cacheKey)) as AnalysisResult | undefined;
    if (cached && Date.now() - Date.parse(cached.analyzedAt) < CACHE_TTL_MS) {
      return { ...cached, cached: true };
    }
  }

  const [snapshot, config] = await Promise.all([
    fetchIssueSnapshot(issueKey),
    getRepoConfig(),
  ]);

  const triage = runTriageChecks(snapshot.summary, snapshot.description);
  const keywords = extractKeywords(
    `${snapshot.summary} ${snapshot.components.join(' ')} ${snapshot.labels.join(' ')}`,
  );

  const [suspectCommits, pastIncidents, runbooks] = await Promise.all([
    fetchGitCommitSignals(config, snapshot.createdAt, keywords),
    findSimilarPastIncidents(snapshot.key, snapshot.projectKey, keywords),
    findMatchingRunbooks(keywords),
  ]);

  const result = synthesizeAnalysis({
    issueKey: snapshot.key,
    triage,
    suspectCommits,
    pastIncidents,
    runbooks,
    cached: false,
  });

  await kvs.set(cacheKey, result);
  return result;
}

export async function postClarificationComment(
  issueKey: string,
  questions: string[],
): Promise<{ posted: boolean }> {
  if (questions.length === 0) return { posted: false };
  const bullets = questions.map((q) => `• ${q}`).join('\n');
  const bodyText = `ShipGuard Triage Check — could you please share the missing details below so engineering can investigate faster?\n\n${bullets}`;

  const res = await api
    .asApp()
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
