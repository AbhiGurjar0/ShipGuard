import { createHash } from 'node:crypto';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { authorizedIssue } from './access';
import { redactSecrets } from './triageChecks';

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const property = 'shipguard.request';
interface Reservation { hash: string; commentId?: string }
interface Comment {
  id: string;
  author?: { accountId?: string };
  properties?: { key: string; value: unknown }[];
}

export async function postReviewed(key: string, viewer: string, input: { text?: unknown; requestId?: unknown }) {
  const { text, requestId } = input;
  if (!viewer || typeof text !== 'string' || !text.trim() || text.length > 3000 || redactSecrets(text).count ||
      typeof requestId !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(requestId))
    return { posted: false, rejected: true };
  const issue = await authorizedIssue(key, 'ADD_COMMENTS');
  if (!issue) return { posted: false, rejected: true };
  const marker = digest(JSON.stringify([issue.id, viewer, requestId]));
  const storage = 'shipguard:comment:' + marker;
  const hash = digest(text);
  const client = api.asUser();
  const confirm = async (commentId: string) => {
    await kvs.set(storage, { hash, commentId });
    return { posted: true, commentId };
  };
  try {
    await kvs.set(storage, { hash }, { keyPolicy: 'FAIL_IF_EXISTS' });
  } catch {
    const saved = await kvs.get<Reservation>(storage);
    if (!saved) return { posted: false };
    if (saved.hash !== hash) return { posted: false, rejected: true };
    if (saved.commentId) return { posted: true, commentId: saved.commentId };
    const recent = await client.requestJira(
      route`/rest/api/3/issue/${issue.id}/comment?orderBy=-created&maxResults=50&expand=properties`);
    if (recent.ok) {
      const { comments } = await recent.json() as { comments: Comment[] };
      const match = comments.find(c => c.author?.accountId === viewer &&
        c.properties?.some(p => p.key === property && p.value === marker));
      if (match?.id) return confirm(match.id);
    }
    return { posted: false };
  }
  try {
    const result = await client.requestJira(route`/rest/api/3/issue/${issue.id}/comment`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        properties: [{ key: property, value: marker }],
        body: { type: 'doc', version: 1, content: text.split('\n').map(line => ({
          type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [],
        })) },
      }),
    });
    const id = result.ok && (await result.json()).id;
    if (id) return await confirm(id);
  } catch { /* Keep the reservation even when Jira's response is lost. */ }
  return { posted: false };
}
