import { expect, it, vi } from 'vitest';
import { findMatchingRunbooks } from '../src/services/confluenceDocs';

const requestConfluence = vi.hoisted(() => vi.fn());
vi.mock('@forge/api', () => ({
  default: { asApp: () => ({ requestConfluence }) },
  route: String.raw,
}));

it('ranks title coverage above provider order and discards unrelated guides', async () => {
  requestConfluence.mockResolvedValueOnce(Response.json({ results: [
    { id: '1', title: 'VPN troubleshooting' },
    { id: '2', title: 'Login failure runbook' },
    { id: '3', title: 'Checkout after login troubleshooting' },
  ] }));
  const matches = await findMatchingRunbooks(['checkout', 'login']);
  expect(matches.map(page => page.id)).toEqual(['3', '2']);
});
