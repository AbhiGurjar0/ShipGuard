import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import type { RepoConfig } from '../types';
import { checkRepository, DEFAULT_RISKY_FOLDERS } from './gitContext';
import { redactSecrets } from './triageChecks';

export async function authorizedIssue(key: string, permission: 'ADMINISTER_PROJECTS' | 'ADD_COMMENTS') {
  if (!/^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(key)) throw new Error('Invalid issue context');
  const client = api.asUser();
  const issue = await client.requestJira(route`/rest/api/3/issue/${key}?fields=project`);
  if (!issue.ok) throw new Error('Issue unavailable');
  const { id, key: canonical, fields } = await issue.json();
  const projectId = fields?.project?.id;
  if (canonical !== key || !/^\d+$/.test(id) || !/^\d+$/.test(projectId)) throw new Error('Invalid issue context');
  const response = await client.requestJira(
    route`/rest/api/3/mypermissions?issueId=${id}&permissions=${permission}`);
  if (!response.ok) throw new Error('Cannot verify permission');
  if ((await response.json()).permissions?.[permission]?.havePermission !== true) return null;
  return { id, projectId };
}

const configKey = (id: string) => 'shipguard:repo-config:v2:' + id;

function publicConfig(input: Partial<RepoConfig>): RepoConfig {
  const { provider, riskyFolders, lookbackHours } = input;
  const owner = input.owner?.trim() ?? '';
  const repo = input.repo?.trim() ?? '';
  if ((provider !== 'github' && provider !== 'bitbucket') || input.token ||
      ![owner, repo].every(v => /^[\w.-]{1,100}$/.test(v) && !/^\.+$/.test(v) && !redactSecrets(v).count) ||
      !Array.isArray(riskyFolders) || riskyFolders.length > 50 ||
      riskyFolders.some(v => typeof v !== 'string' || !/^[\w./ -]{1,120}$/.test(v) || !v.trim() || redactSecrets(v).count) ||
      !lookbackHours || !Number.isInteger(lookbackHours) || lookbackHours < 1 || lookbackHours > 8760)
    throw new Error('Invalid public repository settings');
  return { provider, owner, repo, riskyFolders: riskyFolders.length ? riskyFolders : DEFAULT_RISKY_FOLDERS, lookbackHours, token: '' };
}

export async function getRepoConfig(projectId?: string): Promise<RepoConfig> {
  const saved = projectId && await kvs.get<RepoConfig>(configKey(projectId));
  if (saved) return publicConfig({
    ...saved, provider: saved.provider ?? 'github', riskyFolders: saved.riskyFolders ?? [],
    lookbackHours: saved.lookbackHours ?? 72, token: '',
  });
  return { provider: 'github', owner: '', repo: '', riskyFolders: DEFAULT_RISKY_FOLDERS, lookbackHours: 72, token: '' };
}

// The installation-wide record has no trustworthy project owner. Never adopt it.
async function quarantineLegacyToken() {
  const key = 'shipguard:repo-config';
  const old = await kvs.get<RepoConfig>(key);
  if (!old?.token) return;
  const secret = 'shipguard:retired:git';
  await kvs.setSecret(secret, old.token);
  if (await kvs.getSecret(secret) !== old.token) throw new Error('Credential migration failed');
  await kvs.delete(key);
}

export async function repositorySettings(key: string, viewer: string, operation: string, input?: RepoConfig) {
  if (!viewer) throw new Error('Missing viewer');
  const issue = await authorizedIssue(key, 'ADMINISTER_PROJECTS');
  if (!issue) {
    if (operation === 'getConfig') return null;
    throw new Error('Project administrator required');
  }
  await quarantineLegacyToken();
  if (operation === 'getConfig') return getRepoConfig(issue.projectId);
  const config = publicConfig(input ?? {});
  if (operation === 'testRepository')
    return (await checkRepository(config, new Date().toISOString(), [], fetch, true)).gitCheck;
  if (operation !== 'saveConfig') throw new Error('Unknown operation');
  const { token, ...metadata } = config;
  await kvs.set(configKey(issue.projectId), metadata);
  return config;
}
