import { expect, it, vi } from 'vitest';
import { findMatchingRunbooks } from '../src/services/confluenceDocs';

const requestConfluence = vi.hoisted(() => vi.fn());
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestConfluence }) },
  route: String.raw,
}));

it('ranks title coverage above provider order and discards unrelated guides', async () => {
  requestConfluence.mockResolvedValueOnce(Response.json({ results: [
    { id: '1', title: 'VPN troubleshooting' },
    { id: '2', title: 'Login failure runbook' },
    { id: '3', title: 'Checkout after login troubleshooting' },
  ] }));
  const { runbooks: matches } = await findMatchingRunbooks(['checkout', 'login']);
  expect(matches.map(page => page.id)).toEqual(['3', '2']);
});

it('distinguishes empty, disconnected, denied, partial and skipped searches', async () => {
  expect((await findMatchingRunbooks([])).status).toBe('no-keywords');
  requestConfluence.mockResolvedValueOnce(Response.json({ results: [] }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ results: [{ id: '1', title: 'Checkout password=fixture' }], _links: { next: '/next' } }));
  for (const status of ['searched', 'not-connected', 'unavailable', 'partial']) {
    const result = await findMatchingRunbooks(['checkout']);
    expect(result.status).toBe(status);
    if (status === 'partial') expect(result.runbooks).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain('fixture');
  }
});
