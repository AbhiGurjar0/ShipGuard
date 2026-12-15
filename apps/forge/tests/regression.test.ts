import { expect, it, describe, vi } from 'vitest';
import { builds, runCheckout } from '../../../examples/checkout/checkout';
import {
  blockedReason, buildTestBrief, cases, outcomeOf, roles, updateExperiment, validateManual, verdict,
  type TestPlan, type Result,
} from '../src/services/regression';
import { importGithub } from '../src/services/testEvidence';
import { githubReleases } from '../src/services/githubReleases';
import { synthesizeAnalysis } from '../src/services/synthesizer';
import { runTriageChecks } from '../src/services/triageChecks';

const plan: TestPlan = {
  action: 'Sign in', condition: 'Saved cart', alternative: 'New cart', expected: 'Book', observed: 'HTTP 500',
  fixed: 'Account', testId: 'restore', revision: 'v1', environment: 'test', signature: 'CART_ITEM_MISSING',
  baseline: 'a'.repeat(40), affected: 'b'.repeat(40), fix: 'c'.repeat(40),
};
const config = { provider: 'github' as const, owner: 'demo', repo: 'store', riskyFolders: [], lookbackHours: 72, token: 'never-send' };
const when = '2026-12-16T09:12:00Z';

describe('checkout exercise', () => {
  it.each(Object.entries(builds))('runs identical assertions on %s', (version, checkout) => {
    expect(runCheckout(checkout, false)).toEqual({ outcome: 'pass', detail: 'HTTP 200 · book' });
    expect(runCheckout(checkout, true)).toEqual(['181','182'].includes(version)
      ? { outcome: 'matching-failure', detail: 'HTTP 500 · CART_ITEM_MISSING' }
      : { outcome: 'pass', detail: 'HTTP 200 · book' });
  });
  it('prefills only recorded facts, supports non-checkout bugs and blocks disputed releases', () => {
    const report = synthesizeAnalysis({ issueKey: 'OPS-8', suspectCommits: [], pastIncidents: [], runbooks: [],
      triage: runTriageChecks('Download error', 'Action: Export CSV\nCondition: accented name\nActual: 500\nExpected: CSV') });
    expect(buildTestBrief(report)).toMatchObject({ action: 'Export CSV', condition: 'accented name', observed: '500', expected: 'CSV', alternative: '' });
    expect(blockedReason({ ...report, investigation: { status: 'conflict', active: [], setAside: [], question: '' } })).toBeTruthy();
  });
  it('invalidates saved observations when any part of the experiment changes', () => {
    const observation = { role: 'fix', test: 'scenario', outcome: 'pass', url: 'https://example.com/result' } as const;
    const old = updateExperiment({ plan, manual: [] }, plan, observation);
    expect(old.manual).toHaveLength(1);
    expect(updateExperiment(old, { ...plan, fix: 'd'.repeat(40) }).manual).toEqual([]);
    expect(() => updateExperiment(old, { ...plan, condition: 'Other' }, observation)).toThrow();
    expect(() => validateManual({ ...observation, url: 'https://example.com/?token=abc' })).toThrow();
    expect(() => validateManual({ ...observation, url: 'javascript:alert(1)' })).toThrow();
  });
});

function runs(sha: string) {
  return cases.map((test, i) => {
    const failure = sha === plan.affected && test === 'scenario';
    return {
      name: 'ShipGuard / restore / ' + test, app: { id: 42 }, id: i + 1, head_sha: sha,
      status: 'completed', conclusion: failure ? 'failure' : 'success', completed_at: when,
      output: { summary: JSON.stringify({ testId: 'restore', case: test, environment: 'test',
        revision: 'v1', assertion: 'behavior', outcome: failure ? 'failure' : 'pass', signature: plan.signature }) },
    };
  });
}

function provider(edit?: (batch: ReturnType<typeof runs>) => void) {
  return vi.fn(async (url: Parameters<typeof fetch>[0], options?: RequestInit) => {
    expect(options?.headers).not.toHaveProperty('Authorization');
    const { pathname, searchParams } = new URL(String(url));
    expect(pathname.startsWith('/repos/demo/store/')).toBe(true);
    if (pathname.endsWith('check-runs')) {
      const sha = pathname.split('/').at(-2)!;
      expect(searchParams.get('filter')).toBe('all');
      const batch = runs(sha);
      if (sha === plan.affected) edit?.(batch);
      return Response.json({ total_count: batch.length, check_runs: batch });
    }
    if (pathname.includes('/compare/')) return Response.json({ status: 'ahead', total_commits: 1, commits: [{ sha: plan.affected }] });
    if (pathname.endsWith('/deployments')) {
      expect(searchParams.get('task')).toBe('deploy:checkout');
      return Response.json([{ id: 7, environment: 'production', task: 'deploy:checkout', sha: plan.affected }]);
    }
    return Response.json([{ state: 'success', created_at: when, environment: 'production' }]);
  });
}
const read = (fetcher = provider(), app = '42') => importGithub(config, plan, 'checkout', 'production', app, fetcher);

describe('GitHub evidence', () => {
  it('requires two comparable cases across all three pinned versions', async () => {
    const result = await read();
    expect(result.results).toHaveLength(6);
    expect(verdict(result.results)).toContain('proposed fix passed');
    expect(result.releases).toMatchObject({ comparison: 'complete', commits: [plan.affected],
      coverage: 'complete', deployments: [{ id: 7, state: 'success' }] });
    expect(JSON.stringify(result)).not.toContain('never-send');
  });
  it.each(['wrong SHA', 'wrong app', 'wrong name', 'cancelled', 'skipped', 'setup', 'wrong revision', 'wrong environment', 'old check'])(
    'withholds proof for %s', async reason => {
      const result = await read(provider(batch => {
        const r = batch[0];
        if (reason === 'wrong SHA') r.head_sha = plan.baseline;
        if (reason === 'wrong app') r.app.id++;
        if (reason === 'wrong name') r.name = 'lint';
        if (reason === 'cancelled' || reason === 'skipped') r.conclusion = reason;
        if (reason === 'setup') r.output.summary = 'Runner missing';
        if (reason === 'wrong revision') r.output.summary = r.output.summary.replace('v1', 'v2');
        if (reason === 'wrong environment') r.output.summary = r.output.summary.replace('"test"', '"dev"');
        if (reason === 'old check') batch.shift();
      }));
      expect(verdict(result.results)).toContain('Unverified');
    });
  it('does not equate a different assertion failure with the reported symptom', async () => {
    const result = await read(provider(batch => {
      batch[0].output.summary = batch[0].output.summary.replace(plan.signature, 'OTHER');
    }));
    expect(verdict(result.results)).toContain('unconfirmed');
  });
  it('marks contradictory repeated runs inconsistent', async () => {
    const result = await read(provider(batch => {
      batch.push({ ...runs(plan.fix)[0], id: 9, head_sha: plan.affected });
    }));
    expect(verdict(result.results)).toContain('Inconsistent');
  });
  it('withholds conclusions for missing producers, outages and incomplete job pages', async () => {
    expect((await read(provider(), '')).results).toEqual([]);
    const offline = await read(vi.fn().mockRejectedValue(new Error('offline')));
    expect(offline.releases.comparison).toBe('unavailable');
    expect(offline.results).toEqual([]);
    const truncated = await read(vi.fn(async () => Response.json({ total_count: 20, check_runs: runs(plan.affected) })));
    expect(truncated.results).toEqual([]);
  });
  it('follows bounded comparison pages and does not treat a request as a successful deployment', async () => {
    const more = vi.fn(async (path: string) => {
      if (path.includes('deployments?')) return { data: [{ id: 3, environment: 'production', sha: plan.affected, task: 'deploy:checkout' }], more: false };
      if (path.includes('statuses')) return { data: [], more: false };
      return { data: { status: 'ahead', total_commits: 501, commits: [{sha: path.slice(-1).repeat(40)}] }, more: true };
    });
    const result = await githubReleases(more, plan, 'checkout', 'production');
    expect(result.comparison).toBe('partial');
    expect(result.commits).toHaveLength(3);
    expect(result.deployments).toEqual([]);
  });
  it('rejects an invalid control or failing fix', () => {
    const results: Result[] = roles.flatMap(role => cases.map(test => ({
      role, test, at: when, outcome: role === 'affected' && test === 'scenario' ? 'matching-failure' : 'pass',
    })));
    results[4].outcome = 'failure';
    expect(verdict(results)).toContain('still fails');
    results[5].outcome = 'failure';
    expect(verdict(results)).toContain('Control failed');
    expect(outcomeOf([], 'fix', 'control')).toBe('unverified');
  });
});
