import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/orchestrator', () => ({
  analyzeJiraIssue: vi.fn(async (issueKey: string) => ({
    issueKey,
    analyzedAt: '2026-12-12T00:00:00Z',
    verdict: 'BLOCK',
    confidenceScore: 85,
    likelyCause: 'Commit a1f9c2d modified auth/session.ts',
    triage: {
      hasStacktrace: false,
      hasReproSteps: false,
      hasEnvironment: true,
      hasErrorCode: false,
      completenessScore: 20,
      missingItems: ['Stacktrace / error log', 'Steps to reproduce', 'HTTP / error code'],
      missingQuestions: ['Share stacktrace?', 'Steps to reproduce?'],
      redactedText: 'Login broken',
      secretsRedactedCount: 0,
    },
    suspectCommits: [],
    pastIncidents: [],
    runbooks: [],
    fixPlan: ['Inspect diff'],
    cached: false,
  })),
}));

import { handler as investigateHandler } from '../src/actions/investigateIncident';
import { handler as draftHandler } from '../src/actions/draftMissingInfoReply';

describe('Rovo actions', () => {
  it('investigateIncident returns structured verdict payload', async () => {
    const res = await investigateHandler({ issueKey: 'SHOP-142' });
    expect(res).toMatchObject({
      issueKey: 'SHOP-142',
      verdict: 'BLOCK',
      confidenceScore: 85,
    });
  });

  it('draftMissingInfoReply formats missing questions cleanly', async () => {
    const res = await draftHandler({ issueKey: 'SHOP-142' });
    expect(res).toMatchObject({ issueKey: 'SHOP-142' });
    expect((res as { draft: string }).draft).toContain('SHOP-142');
  });
});
