import Resolver from '@forge/resolver';
import {
  analyzeJiraIssue,
  getRepoConfig,
  investigateForUser,
  postClarificationComment,
  saveRepoConfig,
} from '../services/orchestrator';
import { RepoConfig } from '../types';

const resolver = new Resolver();

resolver.define('analyzeIssue', async (req) => {
  const issueKey = String(req.payload?.issueKey || req.context?.extension?.issue?.key || '');
  const forceRefresh = Boolean(req.payload?.forceRefresh);
  if (!issueKey) {
    throw new Error('Missing issueKey in resolver context');
  }
  return investigateForUser(issueKey, forceRefresh);
});

resolver.define('getConfig', async () => {
  const cfg = await getRepoConfig();
  return { ...cfg, token: cfg.token ? '••••••••' : '' };
});

resolver.define('saveConfig', async (req) => {
  const incoming = req.payload as Partial<RepoConfig>;
  const existing = await getRepoConfig();
  const nextToken =
    incoming.token && incoming.token !== '••••••••' ? incoming.token : existing.token;
  const saved = await saveRepoConfig({
    provider: incoming.provider === 'bitbucket' ? 'bitbucket' : 'github',
    owner: String(incoming.owner || ''),
    repo: String(incoming.repo || ''),
    token: nextToken,
    riskyFolders: Array.isArray(incoming.riskyFolders)
      ? incoming.riskyFolders
      : existing.riskyFolders,
    lookbackHours: Number(incoming.lookbackHours) || existing.lookbackHours,
  });
  return { ...saved, token: saved.token ? '••••••••' : '' };
});

resolver.define('postClarification', async (req) => {
  const issueKey = String(req.payload?.issueKey || req.context?.extension?.issue?.key || '');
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
