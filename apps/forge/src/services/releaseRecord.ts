import { redactSecrets } from './triageChecks';

export class RecordError extends Error {}

function requireValid(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RecordError(message);
}

function block(text: string, header: string, allowed: string[]) {
  const lines = text.split(/\r?\n/).map(line => line.trim());
  const index = lines.indexOf(header);
  if (index < 0) return;
  requireValid(index === lines.lastIndexOf(header), 'Keep only one ' + header + ' block.');
  const fields = new Map<string, string[]>();
  for (const line of lines.slice(index + 1)) {
    if (!line) break;
    const split = line.indexOf('=');
    const name = line.slice(0, split).trim();
    const value = line.slice(split + 1).trim();
    requireValid(split > 0 && allowed.includes(name) && value, 'Check the field names and values in ' + header + '.');
    const values = fields.get(name) ?? [];
    requireValid(!values.length || name === 'candidate' || name === 'build', 'Duplicate field ' + name + '.');
    requireValid(values.length < 100 && value.length <= 4096, 'Release record exceeds the supported size.');
    values.push(value);
    fields.set(name, values);
  }
  return fields;
}

function id(value: string | undefined, field: string) {
  requireValid(value && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(value) && !redactSecrets(value).count,
    'Check the ' + field + ' identifier.');
  return value;
}

function timestamp(value?: string) {
  const pattern = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
  requireValid(value && pattern.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value.slice(0, 10)).toISOString().startsWith(value.slice(0, 10)),
    'Use a valid date and time with a time zone, such as 2026-12-16T09:12:00Z.');
  return new Date(value).toISOString();
}

function scope(fields: Map<string, string[]>) {
  return {
    service: id(fields.get('service')?.[0], 'service'),
    environment: id(fields.get('environment')?.[0], 'environment'),
  };
}

export function parseIncident(text: string) {
  const fields = block(text, 'ShipGuard incident v1',
    ['service', 'environment', 'firstObserved', 'affectedBuild', 'releaseIssue']);
  if (!fields) return;
  const releaseIssue = fields.get('releaseIssue')?.[0].toUpperCase();
  requireValid(!releaseIssue || /^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(releaseIssue), 'Use one Jira issue key for releaseIssue.');
  return {
    ...scope(fields),
    firstObserved: timestamp(fields.get('firstObserved')?.[0]),
    affectedBuild: id(fields.get('affectedBuild')?.[0], 'affectedBuild'),
    releaseIssue,
  };
}

export function parseReleases(text: string) {
  const fields = block(text, 'ShipGuard releases v1',
    ['service', 'environment', 'baseline', 'coverage', 'changes', 'candidate', 'build']);
  requireValid(fields, 'Add a ShipGuard releases v1 block to the release issue.');
  const coverage = fields.get('coverage')?.[0] ?? 'partial';
  const changes = fields.get('changes')?.[0] ?? 'partial';
  requireValid(['partial', 'all-traffic'].includes(coverage), 'Check the coverage field.');
  requireValid(['partial', 'complete-since-baseline'].includes(changes), 'Check the changes field.');
  const baseline = id(fields.get('baseline')?.[0], 'baseline');
  const ids = new Set<string>();
  const hashes = new Set<string>();
  const candidates = (fields.get('candidate') ?? []).map(line => {
    const parts = line.split('|').map(p => p.trim());
    const key = id(parts[0], 'candidate');
    const sha = parts[2]?.toLowerCase();
    requireValid(key !== 'none' && !ids.has(key) && parts[1] && parts[1].length <= 180 && parts.length <= 3,
      'Give each candidate a unique ID and a short title.');
    if (parts.length === 3) {
      requireValid(sha && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sha) && !hashes.has(sha),
        'Use a unique full commit SHA for each linked candidate.');
      hashes.add(sha);
    }
    ids.add(key);
    return { id: key, title: redactSecrets(parts[1]).redacted, sha };
  });
  const versions = new Set([baseline]);
  const builds = (fields.get('build') ?? []).map(line => {
    const parts = line.split('|').map(p => p.trim());
    const version = id(parts[0], 'build');
    const start = timestamp(parts[1]);
    const end = timestamp(parts[2]);
    requireValid(parts.length === 4 && start < end && !versions.has(version), 'Check build IDs and time intervals.');
    versions.add(version);
    const included = parts[3] === 'none' ? [] : parts[3].split(',').map(key => key.trim());
    requireValid(included.every(key => ids.has(key)) && new Set(included).size === included.length,
      'List known candidate IDs once per build, or use none for an empty list.');
    return { version, start, end, included };
  });
  requireValid(builds.length && candidates.length, 'Provide at least one candidate and build.');
  return { ...scope(fields), baseline, candidates, builds, coverage, changes };
}
