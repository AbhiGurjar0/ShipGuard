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
    expect(result.evidencePoints).toEqual({ git: 34, history: 28, runbooks: 19 });
    expect(result.confidenceScore).toBe(81);
    expect(result.likelyCause).toContain('a1f9c2d');
    expect(result.likelyCause).toContain('SHOP-88');
    expect(result.fixPlan.length).toBe(4);
  });
});

it('gives zero evidence points to a complete report with only an unrelated recent commit', () => {
  const result = synthesizeAnalysis({
    issueKey: 'CLSD-6',
    triage: runTriageChecks(
      'Checkout fails',
      'Steps to reproduce: open Chrome. HTTP 500 at checkout.ts:45',
    ),
    suspectCommits: [
      {
        sha: 'c54f119',
        shortSha: 'c54f119',
        message: 'initial commit',
        author: 'test',
        committedAt: '2026-12-12T11:00:00Z',
        hoursBeforeIssue: 1,
        url: '',
        touchedFiles: ['A.html'],
        riskyPathsMatched: [],
        keywordHits: 0,
        riskScore: 35,
      },
    ],
    pastIncidents: [],
    runbooks: [],
  });
  expect(result.triage.completenessScore).toBe(100);
  expect(result.confidenceScore).toBe(0);
  expect(result.likelyCause).not.toContain('c54f119');
});

it('requires a successful Git check and relevant evidence for SHIP, preserving BLOCK', () => {
  const triage = runTriageChecks(
    'Checkout fails',
    'Steps to reproduce: open Chrome. HTTP 500 at checkout.ts:45',
  );
  const params = {
    issueKey: 'CLSD-6',
    triage,
    pastIncidents: [],
    runbooks: [],
    suspectCommits: [
      {
        sha: 'abc',
        shortSha: 'abc',
        message: 'checkout',
        author: 'test',
        committedAt: '',
        hoursBeforeIssue: 60,
        url: '',
        touchedFiles: [],
        riskyPathsMatched: [],
        keywordHits: 1,
        riskScore: 20,
      },
    ],
  };
  const gitCheck = {
    provider: 'github' as const,
    repository: 'org/shop',
    lookbackHours: 72,
    status: 'connected' as const,
  };
  expect(synthesizeAnalysis({ ...params, gitCheck }).verdict).toBe('SHIP');
  expect(synthesizeAnalysis({ ...params, gitCheck, suspectCommits: [] }).verdict).toBe('WARN');
  for (const status of [
    'not-found',
    'unconfigured',
    'empty',
    'partial',
    'unauthorized',
    'unavailable',
    'rate-limited',
    'forbidden',
    'invalid',
  ] as const) {
    expect(synthesizeAnalysis({ ...params, gitCheck: { ...gitCheck, status } }).verdict).toBe('WARN');
    expect(
      synthesizeAnalysis({
        ...params,
        gitCheck: { ...gitCheck, status },
        triage: { ...triage, completenessScore: 0 },
      }).verdict,
    ).toBe('BLOCK');
  }
});
