import { buildTestBrief, updateExperiment, type ExperimentContext, type TestPlan, type Result } from '../../forge/src/services/regression';
import type { GithubEvidence } from '../../forge/src/services/testEvidence';
import { checksFor, recordAnswer, visibleHistory } from '../../forge/src/services/checks';
import type { CheckAnswer, PanelReport, GitCheck, RepoConfig } from '../../forge/src/types';

export const demo =
  import.meta.env.DEV &&
  window.self === window.top &&
  ['localhost', '127.0.0.1'].includes(location.hostname);
const bridge = demo ? null : import('@forge/bridge');
export const config = async () =>
  demo ? (await import('./demo')).settings : (await bridge!).invoke<RepoConfig | null>('getConfig');
export const testRepository = async (value: RepoConfig) =>
  demo
    ? (await import('./demo')).probe(value)
    : (await bridge!).invoke<RepoConfig, GitCheck>('testRepository', value);
export const save = async (value: RepoConfig) =>
  demo
    ? (await import('./demo')).update(value)
    : (await bridge!).invoke<RepoConfig, RepoConfig>('saveConfig', { ...value });
export const post = async (requestId: string, text: string) =>
  demo
    ? { posted: true, rejected: false }
    : (await bridge!).invoke<{ posted: boolean; rejected?: boolean }>('postClarification', { requestId, text });
export async function openLink(url: string) {
  if (!url.startsWith('https://') && !/^\/(browse|wiki)\//.test(url)) throw new Error();
  if (demo) window.open(url, '_blank', 'noopener,noreferrer');
  else await (await bridge!).router.open(url);
}
export async function timed<T>(task: Promise<T>): Promise<T> {
  let timer: number | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('Timed out')), 30000);
      }),
    ]);
  } finally {
    window.clearTimeout(timer);
  }
}


type AnswerInput = { id: string; answer: CheckAnswer; revision: string };

async function samplePanel(input?: AnswerInput): Promise<PanelReport> {
  const report = await (await import('./demo')).sample();
  const checks = checksFor(report, text => text);
  const key = 'shipguard:sample:checks:' + report.issueKey;
  let history = JSON.parse(localStorage.getItem(key) || '[]');
  if (input) {
    history = recordAnswer(history, checks, input);
    localStorage.setItem(key, JSON.stringify(history));
  }
  const version = JSON.stringify([report.issueKey, report.issueRevision, report.investigation?.source?.revision]);
  const saved = JSON.parse(localStorage.getItem('shipguard:sample:test:' + version) ?? 'null');
  const plan = (await import('./checkoutExperiment')).examplePlan(report) ?? buildTestBrief(report);
  return { ...report, checks, history: visibleHistory(history, checks),
    regression: { version, experiment: saved ?? { plan, manual: [] } } };
}

export const getChecks = () => demo ? samplePanel() : (bridge!).then(b => b.invoke<PanelReport>('getChecks'));
export const recordCheck = (input: AnswerInput) => demo ? samplePanel(input) :
  (bridge!).then(b => b.invoke<PanelReport>('recordCheck', input));
export async function saveIncident(block: string, revision?: string) {
  if (demo) {
    localStorage.setItem('shipguard:sample:incident:' + location.search, block);
    return;
  }
  await (await bridge!).invoke('saveIncident', { block, revision });
}

export async function saveExperiment(current: ExperimentContext, plan: TestPlan, manual?: Partial<Result>) {
  const { version } = current;
  if (!demo) return (await bridge!).invoke<ExperimentContext>('saveExperiment', { version, plan, manual });
  const experiment = updateExperiment(current.experiment, plan, manual);
  localStorage.setItem('shipguard:sample:test:' + version, JSON.stringify(experiment));
  return { version, experiment };
}

export async function importGithub(version: string, plan: TestPlan) {
  if (demo) throw new Error('GitHub imports require Jira.');
  return (await bridge!).invoke<GithubEvidence>('importGithub', { version, plan });
}
