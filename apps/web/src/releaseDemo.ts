import { investigateRelease } from '../../forge/src/services/investigation';
import { synthesizeAnalysis } from '../../forge/src/services/synthesizer';
import { runTriageChecks } from '../../forge/src/services/triageChecks';

export async function releaseDemo(scenario: string, override?: string) {
  const summary = 'Checkout fails after login';
  const description = "HTTP 500 in production\n" + (override ?? `ShipGuard incident v1
service=checkout
environment=production
firstObserved=2026-12-16T09:${['later', 'conflict'].includes(scenario) ? '25' : '12'}:00Z
affectedBuild=${scenario === 'later' ? '182' : '181'}
releaseIssue=SHOP-77`);
  const releases = `ShipGuard releases v1
service=checkout
environment=production
baseline=180
coverage=all-traffic
changes=${scenario === 'partial' ? 'partial' : 'complete-since-baseline'}
candidate=login-refresh|Refresh checkout after login
candidate=cart-restore|Restore cart at checkout
build=181|2026-12-16T08:50:00Z|2026-12-16T09:22:00Z|cart-restore
build=182|2026-12-16T09:22:00Z|2026-12-16T10:00:00Z|cart-restore,login-refresh`;
  const issueKey = 'SHOP-142';
  const investigation = await investigateRelease(description, issueKey, 'SHOP', [], async key => {
    if (key !== 'SHOP-77') throw new Error('Unknown sample issue');
    return {
      description: releases, source: { key, url: '', revision: scenario, origin: 'team' },
    };
  });
  return {
    ...synthesizeAnalysis({
      investigation, issueKey, triage: runTriageChecks(summary, description),
      gitCheck: { provider: 'github', repository: '', lookbackHours: 72, status: 'unconfigured' },
      suspectCommits: [], pastIncidents: [], runbooks: [],
    }),
    issueRevision: description,
    summary,
  };
}
