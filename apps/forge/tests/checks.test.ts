import { describe, it, expect, vi, beforeEach } from 'vitest';
import { decisionDelta, checksFor, checkState, followUp, recordAnswer, visibleHistory } from '../src/services/checks';
import { updatedDescription, validatedBlock } from '../src/services/incidentEdit';
import { descriptionText } from '../src/services/jiraText';
import { parseIncident } from '../src/services/releaseRecord';
import { runTriageChecks } from '../src/services/triageChecks';
import { panelReport } from '../src/services/panel';
import type { AnalysisResult } from '../src/types';

const store = vi.hoisted(() => new Map());
const read = vi.hoisted(() => vi.fn());
vi.mock('@forge/kvs', () => ({ kvs: store }));
vi.mock('../src/services/orchestrator', () => ({ investigateForUser: read }));

const block = `ShipGuard incident v1
service=checkout
environment=production
firstObserved=2026-12-16T09:12:00Z
affectedBuild=181
releaseIssue=SHOP-77`;
function report(revision = '1'): AnalysisResult {
  return {
    issueKey: 'SHOP-142', issueId: '142', issueRevision: '1',
    triage: runTriageChecks('Saved cart', 'HTTP 500 in production'),
    analyzedAt: '', verdict: 'WARN', confidenceScore: 0,
    evidencePoints: { git: 0, history: 0, runbooks: 0 }, likelyCause: '',
    suspectCommits: [], pastIncidents: [], runbooks: [], cached: false, fixPlan: [],
    investigation: {
      status: 'matched', incident: parseIncident(block), setAside: [], question: 'Compare builds',
      source: { key: 'SHOP-77', revision, origin: 'team', url: '/browse/SHOP-77' },
      active: ['cart', 'login'].map(id => ({ id, title: id, state: 'present', reason: 'Listed' })),
    },
  };
}
const checks = (r: AnalysisResult) => checksFor(r, text => text);
beforeEach(() => { store.clear(); read.mockReset().mockResolvedValue(report()); });

describe('private answers', () => {
  it('separates deployment from behavior and survives reordering', () => {
    const [deployment, behavior] = checks(report());
    const events = recordAnswer([], [deployment], { ...deployment, answer: 'yes' });
    const reordered = report();
    reordered.investigation!.active.reverse();
    expect(checkState(checks(reordered)[2], events).answer).toBe('yes');
    expect(checkState(behavior, events).answer).toBeUndefined();
  });
  it('keeps undo history and marks corrected evidence stale', () => {
    const first = checks(report())[0];
    const next = checks(report('2'))[0];
    const events = recordAnswer([], [first], { ...first, answer: 'unsure' });
    expect(checkState(first, events).answer).toBe('unsure');
    expect(checkState(next, events)).toEqual({ stale: true });
    expect(() => recordAnswer(events, [next], { ...first, answer: 'yes' })).toThrow();
    expect(() => recordAnswer(events, [first], { ...first, answer: 'invalid' })).toThrow();
    const undo = recordAnswer(events, [first], { ...first, answer: 'undo' });
    expect(undo).toHaveLength(2);
    expect(checkState(first, undo)).toEqual({ stale: false });
    expect(visibleHistory(undo, [])).toEqual([]);
  });
  it('keeps access scoped to account and issue and rechecks on save', async () => {
    const load = () => panelReport('SHOP-142', 'alice');
    const first = (await load()).checks[0];
    const input = { ...first, answer: 'yes' };
    await panelReport('SHOP-142', 'alice', input);
    expect((await load()).history).toHaveLength(1);
    expect((await panelReport('SHOP-142', 'bob')).history).toEqual([]);
    read.mockResolvedValueOnce({ ...report(), issueId: '999' });
    expect((await load()).history).toEqual([]);
    read.mockResolvedValueOnce(report('2'));
    await expect(panelReport('SHOP-142', 'alice', input)).rejects.toThrow('Evidence changed');
    read.mockResolvedValueOnce({ ...report(), investigation: undefined });
    expect((await load()).history).toEqual([]);
    await expect(panelReport('SHOP-142', '')).rejects.toThrow();
  });
  it('asks one question matching the strongest uncertainty', () => {
    const r = report();
    expect(followUp(r)).toContain('saved cart');
    r.investigation!.status = 'conflict';
    expect(followUp(r)).toContain('time zone');
    r.investigation!.status = 'partial';
    expect(followUp(r)).toContain('full change list');
    expect(runTriageChecks('broken','Steps to reproduce:\nEnvironment:\nError code:').completenessScore).toBe(0);
  });
});

describe('reviewed incident edits', () => {
  const paragraph = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
  it('adds and replaces one block while preserving unrelated rich nodes', () => {
    const original = { type: 'doc', version: 1, content: [paragraph('Before')] };
    const added = updatedDescription(original, validatedBlock(block, 'SHOP-142'));
    expect(original.content).toHaveLength(1);
    expect(parseIncident(descriptionText(added))?.affectedBuild).toBe('181');
    const next = updatedDescription(added, block.replace('181','182'));
    expect(next.content[0]).toEqual(original.content[0]);
    expect(parseIncident(descriptionText(next))?.affectedBuild).toBe('182');
  });
  it('supports separate paragraphs and preserves following text', () => {
    const doc = { type: 'doc', content: [...block.split('\n').map(paragraph), paragraph(''), paragraph('After')] };
    expect(descriptionText(updatedDescription(doc, block))).toBe(block + '\n\nAfter');
  });
  it('refuses malformed records, cross-project links and mixed content', () => {
    expect(() => validatedBlock(block, 'OTHER-5')).toThrow();
    expect(() => validatedBlock(block + '\n\nextra', 'SHOP-142')).toThrow();
    expect(() => updatedDescription({ type: 'doc', content: [paragraph('Intro\n' + block)] }, block)).toThrow();
  });
});

it('describes only transitions visible on the same accessible source', () => {
  const before = report();
  const next = report('2');
  expect(decisionDelta(before, next)).toEqual([]);
  next.investigation!.active[0].state = 'conflict';
  expect(decisionDelta(before, next)).toEqual(['cart · needs confirmation']);
  next.investigation!.source = undefined;
  expect(decisionDelta(before, next)).toEqual([]);
});
