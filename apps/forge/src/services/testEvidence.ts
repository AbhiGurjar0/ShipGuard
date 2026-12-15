import { githubReader, githubReleases, type GithubRead, type ReleaseEvidence } from './githubReleases';
import { cases, roles, shaPattern, validatePlan, type Result, type Role, type TestPlan } from './regression';
import type { RepoConfig } from '../types';

export interface GithubEvidence {
  results: Result[];
  releases: ReleaseEvidence;
  repository: string;
  gaps: string[];
  fetchedAt: string;
}

interface CheckRun {
  id: number;
  app?: { id: number };
  head_sha: string;
  name: string;
  status: string;
  conclusion: string | null;
  completed_at: string | null;
  output?: { summary?: string };
}

function assertion(run: CheckRun, plan: TestPlan, test: string): Result['outcome'] {
  if (run.status !== 'completed' || !run.completed_at || !Number.isFinite(Date.parse(run.completed_at)))
    return 'unverified';
  try {
    const body = JSON.parse(run.output?.summary ?? '');
    if (body.testId !== plan.testId || body.case !== test || body.environment !== plan.environment ||
        body.revision !== plan.revision || body.assertion !== 'behavior')
      return 'unverified';
    if (run.conclusion === 'success' && body.outcome === 'pass') return 'pass';
    if (run.conclusion === 'failure' && body.outcome === 'failure' && typeof body.signature === 'string' && body.signature)
      return body.signature === plan.signature ? 'matching-failure' : 'failure';
  } catch { /* A CI log or setup error is not an assertion. */ }
  return 'unverified';
}

async function readChecks(read: GithubRead, plan: TestPlan, role: Role, appId: number, repository: string) {
  const rows: Result[] = [];
  const ids = new Set<number>();
  let total: number | undefined;
  for (let page = 1; page <= 2; page++) {
    const response = await read('/commits/' + plan[role] + '/check-runs?filter=all&app_id=' + appId + '&per_page=100&page=' + page);
    const data = response.data as { total_count: number; check_runs: CheckRun[] };
    if (!Array.isArray(data.check_runs) || !Number.isSafeInteger(data.total_count) ||
        (total !== undefined && data.total_count !== total)) throw new Error('Incomplete job history');
    total = data.total_count;
    for (const run of data.check_runs) {
      if (!Number.isSafeInteger(run.id) || ids.has(run.id)) throw new Error('Invalid job ID');
      ids.add(run.id);
      const test = cases.find(c => run.name === 'ShipGuard / ' + plan.testId + ' / ' + c);
      if (!test || run.app?.id !== appId || run.head_sha !== plan[role]) continue;
      rows.push({
        role, test, outcome: assertion(run, plan, test), at: run.completed_at ?? '',
        url: 'https://github.com/' + repository + '/runs/' + run.id,
      });
    }
    if (!response.more && ids.size === total) return rows;
    if (!response.more) break;
  }
  throw new Error('Truncated check history');
}

export async function importGithub(
  config: RepoConfig, input: TestPlan, service: string, environment: string,
  trustedApp: string | undefined, fetchImpl = fetch,
): Promise<GithubEvidence> {
  const plan = validatePlan(input);
  if (!roles.every(role => shaPattern.test(plan[role]))) throw new Error('Full GitHub commit IDs required.');
  const read = githubReader(config, fetchImpl);
  const repository = config.owner + '/' + config.repo;
  const appId = Number(trustedApp);
  const gaps: string[] = [];
  const results: Result[] = [];
  const deployment = githubReleases(read, plan, service, environment);
  if (Number.isSafeInteger(appId) && appId > 0) {
    for (const role of roles) {
      try {
        const rows = await readChecks(read, plan, role, appId, repository);
        if (!cases.every(test => rows.some(row => row.test === test))) gaps.push('Missing trusted checks for ' + role + '.');
        results.push(...rows);
      } catch { gaps.push('Incomplete or unavailable checks for ' + role + '.'); }
    }
  } else gaps.push('Configure SHIPGUARD_CHECK_APP_ID in Forge to trust a check producer.');
  const releases = await deployment;
  return { releases, repository, results, gaps, fetchedAt: new Date().toISOString() };
}
