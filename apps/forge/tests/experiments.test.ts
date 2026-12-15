import { beforeEach, expect, it, vi } from 'vitest';
import { experimentAction, loadExperiment } from '../src/services/experiments';
import { releaseDemo } from '../../web/src/releaseDemo';
import { examplePlan } from '../../web/src/checkoutExperiment';

const storage = vi.hoisted(() => new Map());
const lookup = vi.hoisted(() => vi.fn());
vi.mock('@forge/kvs', () => ({ kvs: storage }));
vi.mock('../src/services/orchestrator', () => ({ investigateForUser: lookup }));

beforeEach(() => { storage.clear(); lookup.mockReset(); });

it('reads private results only for the same caller and current release and issue revision', async () => {
  const report = await releaseDemo('complete');
  const initial = await loadExperiment(report, 'alice');
  const plan = examplePlan(report)!;
  lookup.mockResolvedValue(report);
  const input = { plan, version: initial.version };
  await experimentAction(report.issueKey, 'alice', 'saveExperiment', input);
  await experimentAction(report.issueKey, 'alice', 'saveExperiment', {
    ...input, manual: { role: 'fix', test: 'scenario', outcome: 'pass', url: 'https://example.com/test' },
  });
  expect((await loadExperiment(report, 'alice')).experiment.manual).toHaveLength(1);
  expect((await loadExperiment(report, 'bob')).experiment.manual).toEqual([]);
  const updated = { ...report, issueRevision: 'new' };
  expect((await loadExperiment(updated, 'alice')).experiment.manual).toEqual([]);
  lookup.mockResolvedValue(updated);
  await expect(experimentAction(report.issueKey, 'alice', 'saveExperiment', input)).rejects.toThrow('Recheck');
  lookup.mockRejectedValue(new Error('Forbidden'));
  await expect(experimentAction(report.issueKey, 'alice', 'saveExperiment', input)).rejects.toThrow('Forbidden');
});

it('blocks disputed builds even when a caller supplies a valid revision', async () => {
  const report = await releaseDemo('conflict');
  const { version } = await loadExperiment(report, 'alice');
  lookup.mockResolvedValue(report);
  await expect(experimentAction(report.issueKey, 'alice', 'saveExperiment',
    { version, plan: examplePlan(report) })).rejects.toThrow('Recheck');
  expect(storage.size).toBe(0);
});
