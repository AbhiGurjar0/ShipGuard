import api, { route } from '@forge/api';
import { RunbookMatch } from '../types';

/**
 * Searches Confluence pages matching issue keywords for recovery runbooks or architecture docs.
 */
export async function findMatchingRunbooks(keywords: string[], client = api.asApp()): Promise<RunbookMatch[]> {
  if (keywords.length === 0) return [];

  const terms = keywords.slice(0, 4).map(k => k.replace(/[^a-z0-9_ -]/gi, ' ').trim()).filter(Boolean);
  if (!terms.length) return [];
  const clauses = terms.map(term => `(title ~ "${term}" OR text ~ "${term}")`);
  const cql = `type = page AND (${clauses.join(' OR ')})`;

  try {
    const res = await client
      .requestConfluence(route`/wiki/rest/api/content/search?cql=${cql}&limit=25`);
    if (!res.ok) return [];

    const data = (await res.json()) as {
      results?: Array<{
        id: string;
        title?: string;
        excerpt?: string;
        _links?: { webui?: string };
      }>;
    };

    return (data.results || []).map(page => {
      const title = page.title || '';
      const excerpt = (page.excerpt || '').replace(/<[^>]+>/g, '');
      const words = new Set(title.toLowerCase().split(/[^a-z0-9]+/));
      const titleHits = terms.filter(term => words.has(term.toLowerCase())).length;
      const guide = /runbook|troubleshoot|recovery|playbook/i.test(title);
      const bodyHits = terms.filter(term => excerpt.toLowerCase().includes(term.toLowerCase())).length;
      const coverage = (titleHits + 0.25 * bodyHits) / terms.length;
      const score = Math.round(80 * coverage) + (guide ? 20 : 0);
      const path = page._links?.webui || `/pages/viewpage.action?pageId=${page.id}`;
      return {
        id: page.id,
        title,
        excerpt: excerpt.slice(0, 180),
        url: path.startsWith('/wiki/') ? path : `/wiki${path}`,
        relevanceScore: titleHits || (guide && bodyHits) ? Math.min(100, score) : 0,
      };
    }).filter(page => page.relevanceScore > 0)
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .slice(0, 4);
  } catch {
    return [];
  }
}
