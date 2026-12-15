import { beforeEach, expect, it, vi } from 'vitest';
import { repositorySettings } from '../src/services/access';
import { postReviewed } from '../src/services/comments';

const { jira, kvs, records } = vi.hoisted(() => {
  const records = new Map();
  return { records, jira: vi.fn(), kvs: {
    get: vi.fn(async (key: string) => records.get(key)),
    set: vi.fn(async (key: string, value: unknown, options?: { keyPolicy: string }) => {
      if (options?.keyPolicy === 'FAIL_IF_EXISTS' && records.has(key)) throw Error('Already reserved');
      records.set(key, value);
    }),
    delete: vi.fn(async (key: string) => records.delete(key)),
    setSecret: vi.fn(), getSecret: vi.fn(),
  } };
});
vi.mock('@forge/api', () => ({ default: { asUser: () => ({ requestJira: jira }) }, route: String.raw }));
vi.mock('@forge/kvs', () => ({ kvs }));
let allowed: boolean;
let project: string;
let lost: boolean;
let posts: any[];
const draft = { requestId: '01234567-1234-4123-8123-012345678901', text: 'Which build failed?' };
const config = { provider: 'github' as const, owner: 'team', repo: 'demo', lookbackHours: 72, riskyFolders: [] };
const post = (text = draft.text) => postReviewed('SHOP-1', 'alice', { ...draft, text });
beforeEach(() => {
  vi.clearAllMocks();
  records.clear();
  allowed = true;
  lost = false;
  posts = [];
  project = '42';
  jira.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.includes('fields=project')) return Response.json({ key: 'SHOP-1', id: '101', fields: { project: { id: project } } });
    if (url.includes('mypermissions')) {
      const permission = url.split('permissions=')[1];
      return Response.json({ permissions: { [permission]: { havePermission: allowed } } });
    }
    if (init?.method === 'POST') {
      const row = { ...JSON.parse(String(init.body)), id: '777', author: { accountId: 'alice' } };
      posts.push(row);
      if (lost) throw Error('Lost response');
      return Response.json(row);
    }
    return Response.json({ comments: posts });
  });
});

it('denies settings, testing, saving and posting before accessing storage', async () => {
  allowed = false;
  expect(await repositorySettings('SHOP-1', 'alice', 'getConfig')).toBeNull();
  for (const op of ['saveConfig', 'testRepository'])
    await expect(repositorySettings('SHOP-1', 'alice', op, config)).rejects.toThrow('administrator');
  expect(await post()).toMatchObject({ rejected: true });
  expect(kvs.get).not.toHaveBeenCalled();
  expect(kvs.set).not.toHaveBeenCalled();
  expect(posts).toHaveLength(0);
});

it('uses the project from Jira and refuses credentials and path traversal', async () => {
  const save = (data = config) => repositorySettings('SHOP-1', 'alice', 'saveConfig', data);
  await save();
  expect(records.get('shipguard:repo-config:v2:42')).not.toHaveProperty('token');
  project = '43';
  expect(await repositorySettings('SHOP-1', 'alice', 'getConfig')).toMatchObject({ repo: '' });
  await save({ ...config, repo: 'second' });
  expect(records.get('shipguard:repo-config:v2:42').repo).toBe('demo');
  await expect(save({ ...config, repo: '..' })).rejects.toThrow();
  await expect(repositorySettings('SHOP-1', 'alice', 'saveConfig', { ...config, token: 'private' })).rejects.toThrow();
});

it('retires legacy settings only after verifying the secret and never adopts them', async () => {
  const old = 'shipguard:repo-config';
  records.set(old, { ...config, token: 'fixture' });
  kvs.getSecret.mockResolvedValueOnce('wrong').mockResolvedValueOnce('fixture');
  await expect(repositorySettings('SHOP-1', 'alice', 'getConfig')).rejects.toThrow('migration');
  expect(records.has(old)).toBe(true);
  expect(await repositorySettings('SHOP-1', 'alice', 'getConfig')).toMatchObject({ repo: '', token: '' });
  expect(records.has(old)).toBe(false);
  expect(kvs.setSecret).toHaveBeenCalledWith('shipguard:retired:git', 'fixture');
});

it('reserves once across concurrent sends, verifies text and rechecks permissions on retry', async () => {
  await Promise.all([post(), post()]);
  expect(await post()).toEqual({ posted: true, commentId: '777' });
  expect(await post('Edited text')).toMatchObject({ rejected: true });
  expect(posts).toHaveLength(1);
  expect(posts[0].body.content[0].content[0].text).toBe(draft.text);
  expect(JSON.stringify([...records])).not.toContain(draft.text);
  allowed = false;
  expect(await post()).toMatchObject({ rejected: true });
});

it('reconciles lost replies using the marker and author, never blindly resends', async () => {
  lost = true;
  expect(await post()).toEqual({ posted: false });
  posts[0].author.accountId = 'bob';
  expect(await post()).toEqual({ posted: false });
  posts[0].author.accountId = 'alice';
  expect(await post()).toEqual({ posted: true, commentId: '777' });
  expect(posts).toHaveLength(1);
});

it('rejects blank, sensitive or oversized text and invalid issue context', async () => {
  for (const text of [' ', 'password=synthetic', 'x'.repeat(3001)])
    expect(await post(text)).toMatchObject({ rejected: true });
  await expect(postReviewed('SHOP-2', 'alice', draft)).rejects.toThrow('context');
  expect(posts).toHaveLength(0);
});
