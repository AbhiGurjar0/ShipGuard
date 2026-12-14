import { expect, it, vi } from 'vitest';
import { findSimilarPastIncidents, resolutionExcerpt, withResolutionNotes } from '../src/services/jiraHistory';

const requestJira = vi.hoisted(() => vi.fn());
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira }), asApp: () => ({ requestJira }) },
  route: String.raw,
}));

it('searches Done tickets in the same project with a text clause per keyword', async () => {
  requestJira.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ issues: [{ key: 'CLSD-7', fields: { summary: 'Login failure' } }] }),
  });
  const results = await findSimilarPastIncidents('CLSD-6', 'CLSD', ['checkout', 'login']);
  expect(requestJira).toHaveBeenCalledWith(expect.stringContaining(
    'project = "CLSD" AND key != "CLSD-6" AND statusCategory = Done AND (text ~ "checkout" OR text ~ "login")',
  ));
  expect(results).toMatchObject([{ key: 'CLSD-7', summary: 'Login failure' }]);
});

it('distinguishes a failed request from a successful empty search', async () => {
  requestJira.mockResolvedValueOnce({ ok: false, status: 400 });
  requestJira.mockResolvedValueOnce({ ok: true, json: async () => ({ issues: [] }) });
  const search = () => findSimilarPastIncidents('CLSD-6', 'CLSD', ['login']);
  expect(await search()).toBeNull();
  expect(await search()).toEqual([]);
});

it('extracts a labeled fix from Jira rich text without inventing one from symptoms', () => {
  expect(resolutionExcerpt('Session timeout after login')).toBe('');
  const content = ['Error after login', 'Resolution:', 'Updated session validation.', 'Owner: Service team']
    .map(text => ({ type: 'paragraph', content: [{ type: 'text', text }] }));
  expect(resolutionExcerpt({ type: 'doc', content })).toBe('Updated session validation.');
});

it('joins resolution notes by key and leaves the cached records untouched', async () => {
  const history = ['CLSD-7', 'CLSD-10'].map(key => ({
    key, summary: 'Login failure', status: 'Done', resolutionSummary: 'Fixed', url: '', overlapScore: 100,
  }));
  requestJira.mockResolvedValueOnce({ ok: true, json: async () => ({
    issues: [{ key: 'CLSD-10', fields: { description: 'Resolution: Renew session' } }],
  }) });
  const results = await withResolutionNotes(history);
  expect(results.map(result => result.resolutionNotes)).toEqual(['', 'Renew session']);
  expect(history[1]).not.toHaveProperty('resolutionNotes');
});
