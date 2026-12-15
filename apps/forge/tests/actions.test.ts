import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/orchestrator', () => ({
  investigateForUser: vi.fn(async (issueKey: string) => ({
    issueKey, verdict: 'BLOCK', confidenceScore: 85,
    triage: { missingItems: [], missingQuestions: ["Share logs?", "Other question?"], completenessScore: 20 },
    suspectCommits: [], runbooks: [],
    pastIncidents: [{ key: 'SHOP-88', url: 'https://example.com/browse/SHOP-88', resolutionNotes: 'Reset session' }],
  })),

}));

import { handler as investigateHandler } from '../src/actions/investigateIncident';
import { handler as draftHandler } from '../src/actions/draftMissingInfoReply';

describe('Rovo actions', () => {
  it('investigateIncident returns structured verdict payload', async () => {
    const res = await investigateHandler({ issueKey: 'SHOP-142' });
    expect(res).toMatchObject({
      issueKey: 'SHOP-142',
      matchedIncidents: [{ key: 'SHOP-88', url: 'https://example.com/browse/SHOP-88', resolutionNotes: 'Reset session' }],
      verdict: 'BLOCK',
      confidenceScore: 85,
    });
  });

  it('draftMissingInfoReply formats missing questions cleanly', async () => {
    const res = await draftHandler({ issueKey: 'SHOP-142' });
    expect(res).toMatchObject({ issueKey: 'SHOP-142', missingQuestions: ['Share logs?'] });
    expect((res as { draft: string }).draft).toContain('SHOP-142');
  });
});
