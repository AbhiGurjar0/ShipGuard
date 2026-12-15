import api, { route } from '@forge/api';
import { redactSecrets } from './triageChecks';
import { AnalysisResult, RunbookMatch } from '../types';

/**
 * Searches Confluence pages matching issue keywords for recovery runbooks or architecture docs.
 */
export async function findMatchingRunbooks(keywords: string[], client = api.asUser()): Promise<{ runbooks: RunbookMatch[]; status: NonNullable<AnalysisResult["runbookStatus"]> }> {
  const terms = keywords.slice(0, 4).map(k => k.replace(/[^a-z0-9_ -]/gi, ' ').trim()).filter(Boolean);
  if (!terms.length) return { runbooks: [], status: 'no-keywords' };
  const clauses = terms.map(term => `(title ~ "${term}" OR text ~ "${term}")`);
  const cql = `type = page AND (${clauses.join(' OR ')})`;

  try {
    const res = await client
      .requestConfluence(route`/wiki/rest/api/content/search?cql=${cql}&limit=25`);
    if (!res.ok) return { runbooks: [], status: res.status === 404 ? 'not-connected' : 'unavailable' };

    const data = (await res.json()) as {
      _links?: { next?: string };
      results?: Array<{
        id: string;
        title?: string;
        excerpt?: string;
      }>;
    };

    if (!Array.isArray(data.results)) return { runbooks: [], status: 'unavailable' };
    const valid = data.results.filter(page => page?.id && typeof page.title === 'string');
    const runbooks = valid.map(page => {
      const title = redactSecrets(page.title || '').redacted;
      const excerpt = redactSecrets(String(page.excerpt || '').replace(/<[^>]+>/g, '')).redacted;
      const words = new Set(title.toLowerCase().split(/[^a-z0-9]+/));
      const titleHits = terms.filter(term => words.has(term.toLowerCase())).length;
      const guide = /runbook|troubleshoot|recovery|playbook/i.test(title);
      const bodyHits = terms.filter(term => excerpt.toLowerCase().includes(term.toLowerCase())).length;
      const coverage = (titleHits + 0.25 * bodyHits) / terms.length;
      const score = Math.round(80 * coverage) + (guide ? 20 : 0);
      const path = '/pages/viewpage.action?pageId=' + encodeURIComponent(page.id);
      return {
        id: page.id,
        title,
        excerpt: excerpt.slice(0, 180),
        url: '/wiki' + path,
        relevanceScore: titleHits || (guide && bodyHits) ? Math.min(100, score) : 0,
      };
    }).filter(page => page.relevanceScore > 0)
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .slice(0, 4);
    return { runbooks, status: data._links?.next || valid.length < data.results.length ? 'partial' : 'searched' };
  } catch {
    return { runbooks: [], status: 'unavailable' };
  }
}
