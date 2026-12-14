import { CommitSignal, RepoConfig } from '../types';

export interface RawCommitInput {
  sha: string;
  message: string;
  author: string;
  committedAt: string;
  url: string;
  files: string[];
}

export const DEFAULT_RISKY_FOLDERS = ['auth/', 'billing/', 'payment', 'migrations/', 'config/', 'security/'];

/**
 * Scores a commit against issue creation time, risky folders, and issue keywords.
 */
export function scoreCommit(
  commit: RawCommitInput,
  issueCreatedAtIso: string,
  riskyFolders: string[],
  keywords: string[],
): CommitSignal {
  const issueTime = Date.parse(issueCreatedAtIso) || Date.now();
  const commitTime = Date.parse(commit.committedAt) || issueTime;
  const hoursBeforeIssue = Math.max(0, Math.round(((issueTime - commitTime) / 3600000) * 10) / 10);

  const normalizedFolders = (riskyFolders.length > 0 ? riskyFolders : DEFAULT_RISKY_FOLDERS).map((f) =>
    f.toLowerCase().trim(),
  );

  const riskyPathsMatched: string[] = [];
  for (const file of commit.files) {
    const lowerFile = file.toLowerCase();
    for (const folder of normalizedFolders) {
      if (folder && lowerFile.includes(folder)) {
        riskyPathsMatched.push(file);
        break;
      }
    }
  }

  let riskScore = 0;
  if (hoursBeforeIssue <= 12) riskScore += 35;
  else if (hoursBeforeIssue <= 48) riskScore += 20;
  else if (hoursBeforeIssue <= 96) riskScore += 10;

  if (riskyPathsMatched.length > 0) {
    riskScore += Math.min(40, riskyPathsMatched.length * 20);
  }

  const msgAndFiles = `${commit.message} ${commit.files.join(' ')}`.toLowerCase();
  const keywordHits = keywords.filter((kw) => msgAndFiles.includes(kw.toLowerCase())).length;
  riskScore += Math.min(25, keywordHits * 10);

  return {
    sha: commit.sha,
    shortSha: commit.sha.slice(0, 7),
    message: commit.message.split('\n')[0].slice(0, 120),
    author: commit.author,
    committedAt: commit.committedAt,
    hoursBeforeIssue,
    url: commit.url,
    touchedFiles: commit.files.slice(0, 15),
    riskyPathsMatched,
    keywordHits,
    riskScore: Math.min(100, riskScore),
  };
}

/**
 * Fetches recent commits from GitHub or Bitbucket REST APIs and scores blast radius.
 */
export async function fetchGitCommitSignals(
  config: RepoConfig | null,
  issueCreatedAtIso: string,
  keywords: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<CommitSignal[]> {
  if (!config || !config.owner || !config.repo) {
    return [];
  }

  const lookbackMs = (config.lookbackHours || 72) * 3600 * 1000;
  const issueTs = Date.parse(issueCreatedAtIso);
  if (!Number.isFinite(issueTs)) return [];
  const untilIso = new Date(issueTs).toISOString();
  const inWindow = (date: string | undefined): date is string => {
    const time = Date.parse(date ?? '');
    return time >= issueTs - lookbackMs && time <= issueTs;
  };
  const sinceIso = new Date(issueTs - lookbackMs).toISOString();

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'ShipGuard-Forge/0.1',
  };
  if (config.token) {
    headers.Authorization = `Bearer ${config.token}`;
  }

  const rawCommits: RawCommitInput[] = [];

  if (config.provider === 'github') {
    const listUrl = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
      config.repo,
    )}/commits?since=${encodeURIComponent(sinceIso)}&until=${encodeURIComponent(untilIso)}&per_page=8`;
    const listRes = await fetchImpl(listUrl, { headers });
    if (!listRes.ok) return [];
    const items = (await listRes.json()) as Array<{
      sha: string;
      html_url?: string;
      commit?: { message?: string; committer?: { date?: string }; author?: { name?: string; date?: string } };
    }>;

    for (const item of items) {
      if (rawCommits.length === 5) break;
      const committedAt = item.commit?.committer?.date ?? item.commit?.author?.date;
      if (!inWindow(committedAt)) continue;
      let files: string[] = [];
      const detailUrl = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
        config.repo,
      )}/commits/${item.sha}`;
      const detailRes = await fetchImpl(detailUrl, { headers });
      if (detailRes.ok) {
        const detail = (await detailRes.json()) as { files?: Array<{ filename: string }> };
        files = (detail.files || []).map((f) => f.filename);
      }
      rawCommits.push({
        sha: item.sha,
        message: item.commit?.message || '',
        author: item.commit?.author?.name || 'unknown',
        committedAt,
        url: item.html_url || '',
        files,
      });
    }
  } else {
    const bbUrl = `https://api.bitbucket.org/2.0/repositories/${encodeURIComponent(
      config.owner,
    )}/${encodeURIComponent(config.repo)}/commits?pagelen=8`;
    const bbRes = await fetchImpl(bbUrl, { headers });
    if (!bbRes.ok) return [];
    const bbData = (await bbRes.json()) as {
      values?: Array<{
        hash: string;
        message?: string;
        date?: string;
        author?: { raw?: string };
        links?: { html?: { href?: string } };
      }>;
    };
    for (const item of bbData.values || []) {
      if (!inWindow(item.date)) continue;
      rawCommits.push({
        sha: item.hash,
        message: item.message || '',
        author: item.author?.raw || 'unknown',
        committedAt: item.date,
        url: item.links?.html?.href || '',
        files: [],
      });
    }
  }

  return rawCommits
    .map((c) => scoreCommit(c, issueCreatedAtIso, config.riskyFolders, keywords))
    .sort((a, b) => b.riskScore - a.riskScore)
    .slice(0, 5);
}
