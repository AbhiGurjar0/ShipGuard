import { beforeEach, expect, it, vi } from 'vitest';
import { saveIncident } from '../src/services/orchestrator';

const request = vi.hoisted(() => vi.fn());
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: request }) }, route: String.raw,
}));
vi.mock('@forge/kvs', () => ({ kvs: {} }));
const block = `ShipGuard incident v1
service=checkout
environment=production
firstObserved=2026-12-16T09:12:00Z
affectedBuild=181
releaseIssue=SHOP-77`;
beforeEach(() => request.mockReset());

it('writes only the reviewed description as the caller after checking the revision', async () => {
  const intro = { type: 'paragraph', content: [{ type: 'text', text: 'Original details' }] };
  request.mockResolvedValueOnce(Response.json({ fields: {
    updated: 'r1', description: { type: 'doc', version: 1, content: [intro] },
  } })).mockResolvedValueOnce(new Response(null, { status: 204 }));
  expect(await saveIncident('SHOP-142', { block, revision: 'r1' })).toEqual({ saved: true });
  const [path, options] = request.mock.calls[1];
  expect(path).toBe('/rest/api/3/issue/SHOP-142');
  expect(options.method).toBe('PUT');
  expect(JSON.parse(options.body)).toEqual({ fields: { description: {
    type: 'doc', version: 1, content: [intro, { type: 'paragraph' },
      { type: 'codeBlock', content: [{ type: 'text', text: block }] }],
  } } });
});

it('stops before writing on lost access or conflicting edits', async () => {
  request.mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ fields: { updated: 'r2', description: null } }));
  const run = () => saveIncident('SHOP-142', { block, revision: 'r1' });
  await expect(run()).rejects.toThrow('unavailable');
  await expect(run()).rejects.toThrow('changed');
  expect(request.mock.calls.every(call => call.length === 1)).toBe(true);
});
