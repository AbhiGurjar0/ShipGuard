import { builds, runCheckout } from '../../../examples/checkout/checkout';
import { cases, roles, type Result, type TestPlan } from '../../forge/src/services/regression';
import type { AnalysisResult } from '../../forge/src/types';

export function examplePlan(report: AnalysisResult): TestPlan | undefined {
  const facts = report.investigation?.incident;
  if (facts?.service !== 'checkout' || !['181', '182'].includes(facts.affectedBuild)) return;
  return {
    action: 'Sign in and open checkout',
    condition: 'Restore a saved cart',
    alternative: 'Create a fresh cart',
    expected: 'HTTP 200 with one book',
    observed: 'HTTP 500 while restoring the cart',
    fixed: 'Same demo account, one book, reset state for each run',
    testId: 'cart-restore', revision: 'v1', environment: 'isolated-example', signature: 'CART_ITEM_MISSING',
    baseline: '180', affected: facts.affectedBuild, fix: '183',
  };
}

export function runExample(report: AnalysisResult, plan: TestPlan): Result[] {
  const approved = examplePlan(report);
  if (!approved || !Object.keys(approved).every(key => approved[key as keyof TestPlan] === plan[key as keyof TestPlan]))
    throw new Error('Use the original sample brief to run this example.');
  return roles.flatMap(role => cases.map(test => ({
    role, test, at: new Date().toISOString(),
    ...runCheckout(builds[approved[role] as keyof typeof builds], test === 'scenario'),
  })));
}
