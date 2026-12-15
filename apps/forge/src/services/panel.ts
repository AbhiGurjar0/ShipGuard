import { parseIncident } from './releaseRecord';
import { loadExperiment } from './experiments';
import { createHash } from 'node:crypto';
import { kvs } from '@forge/kvs';
import { followUp, checksFor, recordAnswer, visibleHistory } from './checks';
import { investigateForUser } from './orchestrator';
import type { CheckEvent, PanelReport } from '../types';

const digest = (text: string) => createHash('sha256').update(text).digest('hex');

export async function panelReport(issueKey: string, accountId: string, input?: Parameters<typeof recordAnswer>[2]): Promise<PanelReport> {
  if (!accountId || !issueKey) throw new Error('Missing Jira context');
  // Re-read all evidence as this user even for a save. Browser data never defines a check.
  const analysis = await investigateForUser(issueKey);
  // Compute the brief and follow-up before discarding the full description.
  const regression = await loadExperiment(analysis, accountId).catch(() => undefined);
  let editorIncident: PanelReport['editorIncident'];
  try {
    editorIncident = parseIncident(analysis.triage.redactedText);
  } catch { /* The decision explains malformed incident records. */ }
  const report = {
    ...analysis, regression, editorIncident, reporterQuestion: followUp(analysis),
    triage: { ...analysis.triage, redactedText: '' },
  };
  const checks = checksFor(report, digest);
  const key = 'shipguard:answers:v1:' + digest(JSON.stringify([accountId, issueKey.split('-')[0], report.issueId ?? issueKey]));
  let history: CheckEvent[];
  try {
    history = (await kvs.get<CheckEvent[]>(key)) ?? [];
  } catch {
    if (input) throw new Error('Check history unavailable');
    return { ...report, checks, history: [], historyUnavailable: true };
  }
  if (input) {
    history = recordAnswer(history, checks, input);
    await kvs.set(key, history);
  }
  return { ...report, checks, history: visibleHistory(history, checks) };
}
