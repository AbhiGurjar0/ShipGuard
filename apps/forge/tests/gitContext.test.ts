import { describe, expect, it } from 'vitest';
import { DEFAULT_RISKY_FOLDERS, fetchGitCommitSignals, scoreCommit } from '../src/services/gitContext';

describe('gitContext.scoreCommit', () => {
  it('flags recent commits touching risky auth/ paths with high risk score', () => {
    const issueCreated = '2026-12-12T12:00:00Z';
    const signal = scoreCommit(
      {
        sha: 'a1f9c2d8e4b0123456789abcdef',
        message: 'refactor session token check',
        author: 'dev',
        committedAt: '2026-12-12T06:00:00Z',
        url: 'https://github.com/org/repo/commit/a1f9c2',
        files: ['src/auth/session.ts', 'src/auth/middleware.ts'],
      },
      issueCreated,
      DEFAULT_RISKY_FOLDERS,
      ['session', 'token'],
    );
    expect(signal.shortSha).toBe('a1f9c2d');
    expect(signal.hoursBeforeIssue).toBe(6);
    expect(signal.riskyPathsMatched).toEqual(['src/auth/session.ts', 'src/auth/middleware.ts']);
    expect(signal.riskScore).toBeGreaterThanOrEqual(80);
  });
});

it('uses committer time and skips future, stale and undated commits before fetching details', async () => {
  const requests: string[] = [];
  const created = '2026-12-12T12:00:00.000Z';
  const dates = ['2026-12-12T12:00:01Z', '2026-12-09T11:59:59Z', undefined, '2026-12-12T11:00:00Z'];
  const result = await fetchGitCommitSignals({
    provider: 'github', owner: 'team', repo: 'shop', lookbackHours: 72, riskyFolders: [],
  }, created, [], async input => {
    requests.push(String(input));
    return Response.json(requests.length === 1 ? dates.map((date, i) => ({
      sha: String(i),
      commit: { committer: { date }, author: date ? { date: created } : {} },
    })) : { files: [] });
  });
  expect(new URL(requests[0]).searchParams.get('until')).toBe(created);
  expect(requests).toHaveLength(2);
  expect(result.map(c => c.sha)).toEqual(['3']);
});
