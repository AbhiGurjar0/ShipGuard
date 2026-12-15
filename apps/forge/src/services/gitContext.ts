import { redactSecrets } from './triageChecks';
import { CommitSignal, RepoConfig, GitStatus, GitCheck } from '../types';

export interface RawCommitInput {
  sha: string;
  message: string;
  author: string;
  committedAt: string;
  url: string;
  files: string[];
}

export const DEFAULT_RISKY_FOLDERS = [
  'auth/',
  'billing/',
  'payment',
  'migrations/',
  'config/',
  'security/',
];

/**
 * Scores a commit against issue creation time, risky folders, and issue keywords.
 */
export function scoreCommit(
  commit: RawCommitInput,
  issueCreatedAtIso: string,
  riskyFolders: string[],
  keywords: string[],
): CommitSignal {
  commit = { ...commit, message: redactSecrets(commit.message).redacted,
    author: redactSecrets(commit.author).redacted, files: commit.files.map(f => redactSecrets(f).redacted) };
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
function failure(response: Response): GitStatus {
  if (
    response.status === 429 ||
    (response.status === 403 &&
      (response.headers?.get('x-ratelimit-remaining') === '0' || response.headers?.has('retry-after')))
  )
    return 'rate-limited';
  if (response.status === 401) return 'unauthorized';
  if (response.status === 403) return 'forbidden';
  if (response.status === 404) return 'not-found';
  if (response.status === 400 || response.status === 422) return 'invalid';
  return 'unavailable';
}

export async function checkRepository(
  config: RepoConfig,
  issueCreatedAtIso: string,
  keywords: string[],
  fetchImpl: typeof fetch = fetch,
  probe = false,
): Promise<{ gitCheck: GitCheck; commits: CommitSignal[] }> {
  const { owner, repo, provider } = config;
  const finish = (status: GitStatus, commits: CommitSignal[] = []) => ({
    gitCheck: {
      status,
      provider,
      repository: owner && repo ? owner + '/' + repo : '',
      lookbackHours: config.lookbackHours || 72,
    },
    commits,
  });
  if (!owner || !repo) return finish('unconfigured');
  if ([owner, repo].some((part) => /[\/\s?#]/.test(part) || /^\.{1,2}$/.test(part)))
    return finish('invalid');
  const signal = AbortSignal.timeout(10000);
  let partial = false;
  try {
    const lookbackMs = (config.lookbackHours || 72) * 3600 * 1000;
    const issueTs = Date.parse(issueCreatedAtIso);
    if (!Number.isFinite(issueTs)) return finish('unavailable');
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

    const rawCommits: RawCommitInput[] = [];

    if (config.provider === 'github') {
      const listUrl = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
        config.repo,
      )}/commits?since=${encodeURIComponent(sinceIso)}&until=${encodeURIComponent(untilIso)}&per_page=8`;
      const listRes = await fetchImpl(listUrl, { headers, signal });
      if (!listRes.ok) return finish(failure(listRes));
      const items = (await listRes.json()) as Array<{
        sha: string;
        html_url?: string;
        commit?: {
          message?: string;
          committer?: { date?: string };
          author?: { name?: string; date?: string };
        };
      }>;

      if (!Array.isArray(items)) return finish('unavailable');
      if (probe) return finish('connected');
      for (const item of items) {
        if (rawCommits.length === 5) break;
        const committedAt = item.commit?.committer?.date ?? item.commit?.author?.date;
        if (!inWindow(committedAt)) continue;
        let files: string[] = [];
        const detailUrl = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
          config.repo,
        )}/commits/${item.sha}`;
        try {
          const detailRes = await fetchImpl(detailUrl, { headers, signal });
          if (detailRes.ok) {
            const detail = (await detailRes.json()) as { files?: Array<{ filename: string }> };
            if (!Array.isArray(detail.files)) partial = true;
            files = (detail.files || []).map((f) => f.filename);
          } else partial = true;
        } catch {
          partial = true;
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
      const bbRes = await fetchImpl(bbUrl, { headers, signal });
      if (!bbRes.ok) return finish(failure(bbRes));
      const bbData = (await bbRes.json()) as {
        values?: Array<{
          hash: string;
          message?: string;
          date?: string;
          author?: { raw?: string };
          links?: { html?: { href?: string } };
        }>;
      };
      if (!Array.isArray(bbData.values)) return finish('unavailable');
      if (probe) return finish('connected');
      for (const item of bbData.values) {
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

    const commits = rawCommits
      .map((c) => scoreCommit(c, issueCreatedAtIso, config.riskyFolders, keywords))
      .sort((a, b) => b.riskScore - a.riskScore)
      .slice(0, 5);
    return finish(partial ? 'partial' : commits.length ? 'connected' : 'empty', commits);
  } catch {
    return finish('unavailable');
  }
}
