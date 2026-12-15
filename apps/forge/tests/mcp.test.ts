import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { handler } from '../src/actions/mcpInvestigate';

const mocks = vi.hoisted(() => ({
  jira: vi.fn(), confluence: vi.fn(), get: vi.fn(), set: vi.fn(), git: vi.fn(),
}));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: mocks.jira, requestConfluence: mocks.confluence }) },
  route: String.raw,
}));
vi.mock('@forge/kvs', () => ({ kvs: mocks }));

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it('connects VS Code to this app and exposes only the GET investigation', () => {
  const manifest = parse(readFileSync('manifest.yml', 'utf8'));
  const config = JSON.parse(readFileSync('../../.vscode/mcp.json', 'utf8'));
  expect(config.servers.shipguard.url).toBe('https://mcp.atlassian.com/forge/' + manifest.app.id.split('/').pop());
  const modules = manifest.modules;
  expect(modules['rovo:mcp'][0].tools).toEqual(['shipguard-investigate']);
  for (const action of modules.action) {
    expect(action.description.length, action.key).toBeLessThanOrEqual(255);
  }
  expect(modules.action).toContainEqual(expect.objectContaining({
    key: 'shipguard-investigate', function: 'mcp-investigate', actionVerb: 'GET',
  }));
  expect(modules.function).toContainEqual({ key: 'mcp-investigate', handler: 'actions/mcpInvestigate.handler' });
});

it('rejects malformed issue keys before reading any data', async () => {
  expect(await handler({ issueKey: 'CLSD-6 or project=TEST' })).toHaveProperty('error');
  expect(mocks.jira).not.toHaveBeenCalled();
  expect(mocks.get).not.toHaveBeenCalled();
});

it('stops on denied access without consulting a shared report', async () => {
  mocks.jira.mockResolvedValueOnce(new Response(null, { status: 403 }));
  expect(await handler({ issueKey: 'CLSD-6' })).toHaveProperty('error');
  expect(mocks.get).not.toHaveBeenCalled();
  expect(mocks.confluence).not.toHaveBeenCalled();
});

it('reads as the caller, returns evidence and never sends the stored Git credential', async () => {
  mocks.jira.mockResolvedValueOnce(Response.json({
    key: 'CLSD-6', self: 'https://api.atlassian.com/ex/jira/site/rest/api/3/issue/6',
    fields: { project: { id: '123', key: 'CLSD' }, summary: 'Checkout fails', description: 'private raw text', created: '2026-12-10T05:00:00Z' },
  })).mockResolvedValueOnce(Response.json({ baseUrl: 'https://example.atlassian.net' }))
    .mockResolvedValueOnce(Response.json({ issues: [{ key: 'CLSD-7', fields: { summary: 'Checkout' } }] }))
    .mockResolvedValueOnce(Response.json({ issues: [] }));
  mocks.confluence.mockResolvedValueOnce(Response.json({ results: [{ id: '1', title: 'Checkout runbook' }] }));
  mocks.get.mockResolvedValue({ owner: 'org', repo: 'repo', token: 'fixture-credential' });
  vi.stubGlobal('fetch', mocks.git.mockResolvedValue(Response.json([])));
  const report = await handler({ issueKey: ' clsd-6 ' });
  expect(report).toMatchObject({
    issueKey: 'CLSD-6', matchedIncidents: [{ url: 'https://example.atlassian.net/browse/CLSD-7' }],
    runbooks: [{ title: 'Checkout runbook' }],
  });
  expect(mocks.get.mock.calls).toEqual([['shipguard:repo-config:v2:123']]);
  expect(mocks.set).not.toHaveBeenCalled();
  expect(mocks.git.mock.calls[0][1].headers).not.toHaveProperty('Authorization');
  expect(JSON.stringify(report)).not.toMatch(/fixture-credential|private raw text/);
});

it('rechecks linked release visibility and removes the previous conclusion after access loss', async () => {
  const issue = (key: string, description: string) => Response.json({
    key, self: 'https://example.atlassian.net/rest/api/3/issue/' + key,
    fields: { description, project: { key: 'SHOP' }, updated: 'revision-1' },
  });
  const incident = `ShipGuard incident v1
service=invoice
environment=production
firstObserved=2026-12-16T09:12:00Z
affectedBuild=40
releaseIssue=SHOP-77`;
  const releases = `ShipGuard releases v1
service=invoice
environment=production
baseline=39
coverage=all-traffic
changes=complete-since-baseline
candidate=csv|CSV encoding
candidate=menu|Download menu
build=40|2026-12-16T09:00:00Z|2026-12-16T10:00:00Z|csv`;
  mocks.jira.mockResolvedValueOnce(issue('SHOP-99', incident))
    .mockResolvedValueOnce(issue('SHOP-77', releases))
    .mockResolvedValueOnce(issue('SHOP-99', incident))
    .mockResolvedValueOnce(new Response(null, { status: 403 }));
  const run = () => handler({ issueKey: 'SHOP-99' });
  expect(await run()).toMatchObject({ investigation: {
    active: [{ title: 'CSV encoding' }], setAside: [{ id: 'menu' }],
    source: { url: 'https://example.atlassian.net/browse/SHOP-77', revision: 'revision-1' },
  } });
  const restricted = await run();
  expect(restricted).toMatchObject({ investigation: { status: 'unknown', active: [], setAside: [] } });
  expect(JSON.stringify(restricted)).not.toMatch(/CSV encoding|Download menu|SHOP-77/);
  expect(mocks.set).not.toHaveBeenCalled();
});

it('builds a caller-scoped test brief and drops runbook influence after permission loss', async () => {
  const issue = { key: 'SHOP-1', self: 'https://example.atlassian.net/rest/api/3/issue/1', fields: {
    summary: 'Checkout password=syntheticSecret',
    description: 'Action: Submit checkout\nCondition: Saved cart\nControl: New cart\nExpected: Order placed\nActual: HTTP 500\nraw debug log',
  } };
  for (let i = 0; i < 2; i++) mocks.jira.mockResolvedValueOnce(Response.json(issue))
    .mockResolvedValueOnce(Response.json({ issues: [] }));
  mocks.confluence.mockResolvedValueOnce(Response.json({ results: [{ id: '1', title: 'Checkout restricted runbook' }] }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }));
  const first = await handler({ issueKey: 'SHOP-1' });
  expect(first).toMatchObject({
    provenance: { issue: { url: 'https://example.atlassian.net/browse/SHOP-1' } },
    testBrief: { action: 'Submit checkout', control: 'New cart', observed: 'HTTP 500', status: 'proposed' },
    runbookStatus: 'searched', evidencePoints: { runbooks: 20 },
  });
  const second = await handler({ issueKey: 'SHOP-1' });
  expect(second).toMatchObject({ runbooks: [], runbookStatus: 'unavailable', evidencePoints: { runbooks: 0 } });
  expect(JSON.stringify(second)).not.toContain('restricted runbook');
  expect(JSON.stringify([first, second, mocks.jira.mock.calls, mocks.confluence.mock.calls])).not.toMatch(/syntheticsecret|raw debug log/i);
});
