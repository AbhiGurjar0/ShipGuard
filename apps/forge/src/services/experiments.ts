import { createHash } from 'node:crypto';
import { kvs } from '@forge/kvs';
import { getRepoConfig } from './access';
import { investigateForUser } from './orchestrator';
import { blockedReason, buildTestBrief, updateExperiment, type Experiment, type Result } from './regression';
import { importGithub } from './testEvidence';
import type { AnalysisResult } from '../types';

const hash = (values: unknown[]) => createHash('sha256').update(JSON.stringify(values)).digest('hex');

function scope(report: AnalysisResult, account: string) {
  const d = report.investigation;
  const version = hash([account, report.issueId ?? report.issueKey, report.issueRevision, d?.source,
    d?.incident, d?.status, report.gitCheck?.provider, report.gitCheck?.repository]);
  return { version, key: 'shipguard:test:v1:' + version };
}

export async function loadExperiment(report: AnalysisResult, account: string) {
  const { version, key } = scope(report, account);
  const experiment = await kvs.get<Experiment>(key) ?? { plan: buildTestBrief(report), manual: [] };
  return { version, experiment };
}

export async function experimentAction(issueKey: string, account: string, operation: string, input: {
  version?: unknown; plan?: unknown; manual?: Partial<Result>;
}) {
  if (!account || !issueKey) throw new Error('Missing caller context.');
  const report = await investigateForUser(issueKey);
  const { version, key } = scope(report, account);
  if (blockedReason(report) || input.version !== version) throw new Error('Recheck the incident.');
  const current = await loadExperiment(report, account);
  const experiment = updateExperiment(current.experiment, input.plan, input.manual);
  if (operation === 'importGithub') {
    const config = await getRepoConfig(report.projectId);
    if (report.gitCheck?.provider !== 'github' || report.gitCheck.repository !== config.owner + '/' + config.repo)
      throw new Error('Repository changed.');
    const incident = report.investigation?.incident;
    return importGithub(config, experiment.plan, incident?.service ?? '', incident?.environment ?? '',
      process.env.SHIPGUARD_CHECK_APP_ID);
  }
  await kvs.set(key, experiment, { ttl: { unit: 'DAYS', value: 90 } });
  return { version, experiment };
}
