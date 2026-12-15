import { experimentAction } from '../services/experiments';
import { checkRepository } from '../services/gitContext';
import { panelReport } from '../services/panel';
import Resolver from '@forge/resolver';
import {
  analyzeJiraIssue,
  getRepoConfig,
  saveIncident,
  postClarificationComment,
  saveRepoConfig,
} from '../services/orchestrator';
import { RepoConfig } from '../types';

const resolver = new Resolver();

for (const operation of ['analyzeIssue', 'getChecks', 'recordCheck']) {
  resolver.define(operation, async req => panelReport(
    String(req.context?.extension?.issue?.key || ''),
    String(req.context.accountId || ''),
    operation === 'recordCheck' ? req.payload ?? {} : undefined,
  ));
}

for (const operation of ['saveExperiment', 'importGithub']) {
  resolver.define(operation, req => experimentAction(
    String(req.context?.extension?.issue?.key || ''), String(req.context.accountId || ''), operation, req.payload,
  ));
}

resolver.define('saveIncident', req =>
  saveIncident(String(req.context?.extension?.issue?.key || ''), req.payload));

resolver.define('getConfig', async () => {
  const cfg = await getRepoConfig();
  return { ...cfg, token: cfg.token ? '••••••••' : '' };
});

async function readSettings(incoming: Partial<RepoConfig> & { clearToken?: boolean }): Promise<RepoConfig> {
  const existing = await getRepoConfig();
  const provider = incoming.provider === 'bitbucket' ? 'bitbucket' : 'github';
  const token = incoming.token && incoming.token !== '••••••••'
    ? incoming.token.trim()
    : provider === existing.provider && !incoming.clearToken ? existing.token : '';
  return {
    provider,
    owner: String(incoming.owner || '').trim(),
    repo: String(incoming.repo || '').trim(),
    token,
    riskyFolders: Array.isArray(incoming.riskyFolders) ? incoming.riskyFolders : existing.riskyFolders,
    lookbackHours: Number(incoming.lookbackHours) || existing.lookbackHours,
  };
}

resolver.define('testRepository', async (req) => {
  const config = await readSettings(req.payload);
  const { gitCheck } = await checkRepository(config, new Date().toISOString(), [], fetch, true);
  return gitCheck;
});

resolver.define('saveConfig', async (req) => {
  const saved = await saveRepoConfig(await readSettings(req.payload));
  return { ...saved, token: saved.token ? '••••••••' : '' };
});

resolver.define('postClarification', async (req) => {
  const issueKey = String(req.context?.extension?.issue?.key || '');
  const questions = Array.isArray(req.payload?.questions)
    ? req.payload.questions.map(String)
    : [];
  if (!issueKey) {
    throw new Error('Missing issueKey');
  }
  return postClarificationComment(issueKey, questions);
});

export const handler = resolver.getDefinitions();

export async function onIssueEvent(event: { issue?: { key?: string } }): Promise<void> {
  const issueKey = event?.issue?.key;
  if (!issueKey) return;
  await analyzeJiraIssue(issueKey, true);
}
