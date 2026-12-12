import { describe, expect, it } from 'vitest';
import { DEFAULT_RISKY_FOLDERS, scoreCommit } from '../src/services/gitContext';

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
