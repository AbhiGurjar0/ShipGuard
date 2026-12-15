import type { RepoConfig } from '../types';
import { TestPlan } from './regression';

export type GithubRead = (path: string) => Promise<{ data: unknown; more: boolean }>;
export interface ReleaseEvidence {
  comparison: 'complete' | 'partial' | 'unavailable';
  commits: string[];
  deployments: { id: number; state: string; at: string }[];
  coverage: 'complete' | 'partial' | 'unavailable';
}

export function githubReader(config: RepoConfig, fetchImpl = fetch): GithubRead {
  if (config.provider !== 'github' ||
      ![config.owner, config.repo].every(s => /^[a-zA-Z0-9_.-]+$/.test(s) && !/^\.{1,2}$/.test(s)))
    throw new Error('Configure a GitHub repository first.');
  const root = 'https://api.github.com/repos/' + config.owner + '/' + config.repo;
  const signal = AbortSignal.timeout(8000);
  // Public metadata only. A shared installation credential cannot establish caller access.
  return async path => {
    const response = await fetchImpl(root + path, {
      signal, redirect: 'error', headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'ShipGuard-Forge' },
    });
    if (!response.ok) throw new Error('GitHub source unavailable');
    return { data: await response.json(), more: /rel="next"/.test(response.headers.get('link') ?? '') };
  };
}

export async function githubReleases(read: GithubRead, plan: TestPlan, service: string, environment: string): Promise<ReleaseEvidence> {
  const result: ReleaseEvidence = { comparison: 'unavailable', commits: [], deployments: [], coverage: 'unavailable' };
  async function compare() {
    for (let page = 1; page <= 3; page++) {
      const { data, more } = await read('/compare/' + plan.baseline + '...' + plan.affected + '?per_page=100&page=' + page);
      const batch = data as { status: string; total_commits: number; commits: { sha: string }[] };
      if (batch.status !== 'ahead' || !Array.isArray(batch.commits)) return;
      for (const c of batch.commits) {
        if (!/^[a-f0-9]{40}$/.test(c.sha)) return;
        result.commits.push(c.sha);
      }
      result.comparison = 'partial';
      if (!more) {
        if (new Set(result.commits).size === batch.total_commits && result.commits.at(-1) === plan.affected)
          result.comparison = 'complete';
        return;
      }
    }
  }
  async function deployments() {
    if (!service || !environment) return;
    const task = 'deploy:' + service;
    const query = new URLSearchParams({ sha: plan.affected, environment, task, per_page: '3' });
    const list = await read('/deployments?' + query);
    if (!Array.isArray(list.data)) return;
    result.coverage = list.more || list.data.length > 3 ? 'partial' : 'complete';
    for (const d of list.data.slice(0, 3)) {
      if (!Number.isSafeInteger(d?.id) || d.environment !== environment || d.sha !== plan.affected || d.task !== task) {
        result.coverage = 'partial';
        continue;
      }
      try {
        const statuses = await read('/deployments/' + d.id + '/statuses?per_page=100');
        if (!Array.isArray(statuses.data) || statuses.more) result.coverage = 'partial';
        if (!Array.isArray(statuses.data)) continue;
        for (const event of statuses.data) {
          if (event.environment && event.environment !== environment) { result.coverage = 'partial'; continue; }
          if (!Number.isFinite(Date.parse(event.created_at)) || typeof event.state !== 'string') {
            result.coverage = 'partial';
            continue;
          }
          result.deployments.push({ id: d.id, state: event.state, at: event.created_at });
        }
      } catch { result.coverage = 'partial'; }
    }
  }
  await Promise.allSettled([compare(), deployments()]);
  return result;
}
