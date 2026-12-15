import type { CommitSignal, Investigation, ReleaseLead } from '../types';
import { parseIncident, parseReleases, RecordError } from './releaseRecord';

type Incident = NonNullable<ReturnType<typeof parseIncident>>;
type Releases = ReturnType<typeof parseReleases>;

export function decideInvestigation(
  incident: Incident, record: Releases, commits: CommitSignal[] = [],
): Investigation {
  const { service, environment, affectedBuild, firstObserved } = incident;
  const facts = { service, environment, affectedBuild, firstObserved };
  function unresolved(status: 'unknown' | 'conflict', question: string): Investigation {
    return {
      incident: facts, status, question, setAside: [],
      active: record.candidates.map(c => ({ ...c, state: status, reason: question })),
    };
  }
  if (record.service !== service || record.environment !== environment)
    return unresolved('unknown', 'Find a release record for the affected service and environment.');
  const matches = record.builds.filter(b => b.start <= firstObserved && firstObserved < b.end);
  if (!matches.length) return unresolved('unknown', 'Find a release interval covering the first failure.');
  if (matches.length > 1 || matches[0].version !== affectedBuild)
    return unresolved('conflict', 'The release times and build do not agree. Which build served the failed request?');
  if (record.coverage !== 'all-traffic')
    return unresolved('unknown', 'Only part of the traffic is covered. Confirm the build on the failed request.');

  const complete = record.changes === 'complete-since-baseline';
  const active: ReleaseLead[] = [];
  const setAside: ReleaseLead[] = [];
  for (const candidate of record.candidates) {
    if (matches[0].included.includes(candidate.id)) {
      active.push({ ...candidate, state: 'present', reason: 'Listed in build ' + affectedBuild + '.' });
    } else if (complete) {
      const later = record.builds
        .filter(b => b.start > firstObserved && b.included.includes(candidate.id))
        .sort((a, b) => a.start.localeCompare(b.start))[0];
      const detail = later ? ' Listed in build ' + later.version + ' from ' +
        later.start.replace('T', ' ').replace('.000Z', ' UTC') + '.' : '';
      setAside.push({
        ...candidate, state: 'absent-in-record',
        reason: 'Absent from the complete change list for build ' + affectedBuild +
          ' since baseline ' + record.baseline + '.' + detail,
      });
    } else {
      active.push({ ...candidate, state: 'unknown', reason: 'Missing from a partial change list.' });
    }
  }
  const scores = new Map(commits.map(c => [c.sha.toLowerCase(), c.riskScore]));
  active.sort((a, b) => Number(b.state === 'present') - Number(a.state === 'present') ||
    (scores.get(b.sha ?? '') ?? 0) - (scores.get(a.sha ?? '') ?? 0) || a.id.localeCompare(b.id));
  const first = active[0];
  const question = !complete ? 'Confirm the complete change list for build ' + affectedBuild + '.'
    : first ? 'Compare “' + first.title + '” with the failing behavior on build ' + affectedBuild + '.'
    : 'Check configuration, feature flags and dependencies for other possible causes.';
  return { incident: facts, status: complete ? 'matched' : 'partial', question, active, setAside };
}

export async function investigateRelease(
  text: string, issueKey: string, projectKey: string, commits: CommitSignal[],
  read: (key: string) => Promise<{ description: string; source: NonNullable<Investigation['source']> }>,
): Promise<Investigation | undefined> {
  const empty = { active: [], setAside: [] };
  try {
    const incident = parseIncident(text);
    if (!incident) return;
    const key = incident.releaseIssue;
    if (!key) return { ...empty, status: 'unknown', question: 'Add releaseIssue=PROJECT-123 to the incident block using the actual release key.' };
    if (key === issueKey || key.split('-')[0] !== projectKey)
      throw new RecordError('Link a different issue in this Jira project.');
    const { description, source } = await read(key);
    const record = parseReleases(description);
    const builds = record.service === incident.service && record.environment === incident.environment
      ? record.builds : undefined;
    return { ...decideInvestigation(incident, record, commits), builds, source };
  } catch (error) {
    if (error instanceof RecordError) return { ...empty, status: 'invalid', question: error.message };
    return { ...empty, status: 'unknown', question: 'Release record unavailable. Check the issue key and your access.' };
  }
}
