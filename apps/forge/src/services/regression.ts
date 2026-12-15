import type { AnalysisResult } from '../types';
import { redactSecrets } from './triageChecks';

export const roles = ['baseline', 'affected', 'fix'] as const;
export const cases = ['scenario', 'control'] as const;
export type Role = typeof roles[number];
export type Case = typeof cases[number];
export type Outcome = 'pass' | 'matching-failure' | 'failure' | 'unverified' | 'inconsistent';
export interface Result {
  role: Role;
  test: Case;
  outcome: Outcome;
  at: string;
  url?: string;
  detail?: string;
}
export interface TestPlan {
  action: string;
  condition: string;
  alternative: string;
  expected: string;
  observed: string;
  fixed: string;
  testId: string;
  revision: string;
  environment: string;
  signature: string;
  baseline: string;
  affected: string;
  fix: string;
}
export interface Experiment {
  plan: TestPlan;
  manual: Result[];
}
export interface ExperimentContext {
  version: string;
  experiment: Experiment;
}
export const shaPattern = /^[a-f0-9]{40}$/;

export function buildTestBrief(report: AnalysisResult): TestPlan {
  const text = report.triage.redactedText ?? '';
  const field = (label: string) => (text.match(new RegExp('^(?:' + label + ')[ \\t]*:[ \\t]*(.+)$', 'im'))?.[1] ?? '').trim().slice(0, 200);
  return {
    action: field('Steps to reproduce|Repro steps|Action'),
    condition: field('Condition'), alternative: field('Control|Alternative'), fixed: field('Keep constant'),
    expected: field('Expected|Expected result'),
    observed: field('Actual|Actual result') || text.match(/\bHTTP [45]\d\d\b/i)?.[0] || '',
    testId: '', environment: '', revision: '', signature: '',
    baseline: '', affected: '', fix: '',
  };
}

export function blockedReason(report: AnalysisResult) {
  const state = report.investigation?.status;
  return state && !['matched', 'partial'].includes(state)
    ? 'Resolve the affected build and release details before comparing tests.' : '';
}

export function validatePlan(value: unknown): TestPlan {
  if (!value || typeof value !== 'object') throw new Error('Missing test brief.');
  const input = value as Record<string, unknown>;
  const read = (key: keyof TestPlan, pattern?: RegExp) => {
    const raw = input[key];
    if (typeof raw !== 'string' || !raw.trim() || raw.length > 240 || /[\r\n]/.test(raw) ||
        redactSecrets(raw).count || (pattern && !pattern.test(raw.trim())))
      throw new Error('Check the ' + key + ' field. Use short, sanitized values.');
    return raw.trim();
  };
  const id = /^[a-zA-Z0-9._-]{1,80}$/;
  const plan = {
    action: read('action'), condition: read('condition'), alternative: read('alternative'),
    expected: read('expected'), observed: read('observed'), fixed: read('fixed'),
    testId: read('testId', id), environment: read('environment', id),
    revision: read('revision', id), signature: read('signature', id),
    baseline: read('baseline', id), affected: read('affected', id), fix: read('fix', id),
  };
  if (new Set(roles.map(role => plan[role].toLowerCase())).size !== 3)
    throw new Error('Choose three distinct builds.');
  if (plan.condition.toLowerCase() === plan.alternative.toLowerCase())
    throw new Error('Use a different condition for the control.');
  return plan;
}

export function validateManual(input: Partial<Result>, now = new Date().toISOString()): Result {
  if (!input.role || !roles.includes(input.role) || !input.test || !cases.includes(input.test) ||
      !['pass', 'failure', 'matching-failure'].includes(input.outcome ?? '') ||
      typeof input.url !== 'string' || input.url.length > 500 || redactSecrets(input.url).count)
    throw new Error('Invalid observation.');
  const url = new URL(input.url);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
    throw new Error('Use a clean HTTPS link without credentials or query parameters.');
  return { role: input.role, test: input.test, outcome: input.outcome!, url: url.href, at: now };
}

export function updateExperiment(old: Experiment, value: unknown, manual?: Partial<Result>): Experiment {
  const plan = validatePlan(value);
  const unchanged = Object.keys(plan).every(k => old.plan[k as keyof TestPlan] === plan[k as keyof TestPlan]);
  if (manual && !unchanged) throw new Error('Save the revised test plan first.');
  const previous = unchanged ? old.manual : [];
  if (!manual) return { plan, manual: previous };
  if (previous.length >= 60) throw new Error('Start a new test revision to record more results.');
  return { plan, manual: [validateManual(manual), ...previous] };
}

export function outcomeOf(rows: Result[], role: Role, test: Case): Outcome {
  const values = new Set(rows.filter(r => r.role === role && r.test === test).map(r => r.outcome));
  if (!values.size) return 'unverified';
  const pending = values.delete('unverified');
  if (values.has('inconsistent') || values.size > 1) return 'inconsistent';
  return pending ? 'unverified' : [...values][0];
}

export function verdict(rows: Result[]) {
  const cells = roles.flatMap(role => cases.map(test => outcomeOf(rows, role, test)));
  if (cells.includes('inconsistent')) return 'Inconsistent · investigate conflicting runs';
  if (cells.includes('unverified')) return 'Unverified · all six checks need comparable results';
  if (roles.some(role => outcomeOf(rows, role, 'control') !== 'pass'))
    return 'Control failed · inspect shared conditions';
  if (outcomeOf(rows, 'baseline', 'scenario') !== 'pass' ||
      outcomeOf(rows, 'affected', 'scenario') !== 'matching-failure')
    return 'Regression unconfirmed · failure pattern does not match';
  return outcomeOf(rows, 'fix', 'scenario') === 'pass'
    ? 'Regression reproduced · proposed fix passed this test'
    : 'Regression reproduced · proposed fix still fails';
}
