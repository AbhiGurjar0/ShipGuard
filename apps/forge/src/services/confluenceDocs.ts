import api, { route } from '@forge/api';
import { RunbookMatch } from '../types';

/**
 * Searches Confluence pages matching issue keywords for recovery runbooks or architecture docs.
 */
export async function findMatchingRunbooks(keywords: string[]): Promise<RunbookMatch[]> {
  if (keywords.length === 0) return [];

  const term = keywords.slice(0, 4).map((k) => k.replace(/["\\]/g, '')).join(' OR ');
  const cql = `type = page AND (title ~ "${term}" OR text ~ "${term}")`;

  try {
    const res = await api
      .asApp()
      .requestConfluence(route`/wiki/rest/api/content/search?cql=${cql}&limit=4`);
    if (!res.ok) return [];

    const data = (await res.json()) as {
      results?: Array<{
        id: string;
        title?: string;
        excerpt?: string;
        _links?: { webui?: string };
      }>;
    };

    return (data.results || []).map((page, idx) => ({
      id: page.id,
      title: page.title || 'Untitled Runbook',
      excerpt: (page.excerpt || '').replace(/<[^>]+>/g, '').slice(0, 180),
      url: page._links?.webui ? `/wiki${page._links.webui}` : '',
      relevanceScore: Math.max(50, 95 - idx * 15),
    }));
  } catch {
    return [];
  }
}
