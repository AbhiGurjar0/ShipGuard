import { describe, expect, it } from 'vitest';
import { synthesizeAnalysis } from '../src/services/synthesizer';
import { runTriageChecks } from '../src/services/triageChecks';

describe('synthesizer.synthesizeAnalysis', () => {
  it('returns BLOCK verdict when high-risk commit and low completeness are present', () => {
    const triage = runTriageChecks('Checkout fails after login', 'Broken right now');
    const result = synthesizeAnalysis({
      issueKey: 'SHOP-142',
      triage,
      suspectCommits: [
        {
          sha: 'a1f9c2d8e4b0',
          shortSha: 'a1f9c2d',
          message: 'refactor session check',
          author: 'alice',
          committedAt: '2026-12-12T06:00:00Z',
          hoursBeforeIssue: 6,
          url: 'https://github.com/org/repo/commit/a1f9c2d',
          touchedFiles: ['auth/session.ts'],
          riskyPathsMatched: ['auth/session.ts'],
          riskScore: 85,
        },
      ],
      pastIncidents: [
        {
          key: 'SHOP-88',
          summary: 'Login loop after deploy',
          status: 'Done',
          resolutionSummary: 'Fixed',
          url: '/browse/SHOP-88',
          overlapScore: 70,
        },
      ],
      runbooks: [
        {
          id: '101',
          title: 'Auth outage recovery',
          excerpt: 'Verify session secret...',
          url: '/wiki/spaces/ENG/pages/101',
          relevanceScore: 95,
        },
      ],
    });

    expect(result.verdict).toBe('BLOCK');
    expect(result.confidenceScore).toBeGreaterThanOrEqual(80);
    expect(result.likelyCause).toContain('a1f9c2d');
    expect(result.likelyCause).toContain('SHOP-88');
    expect(result.fixPlan.length).toBe(4);
  });
});
