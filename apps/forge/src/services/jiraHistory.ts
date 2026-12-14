import api, { route } from '@forge/api';
import { redactSecrets } from './triageChecks';
import { PastIncident } from '../types';

/**
 * Searches Jira for previously resolved issues sharing keywords with the current ticket.
 */
export async function findSimilarPastIncidents(
  currentIssueKey: string,
  projectKey: string,
  keywords: string[],
  client = api.asApp(),
): Promise<PastIncident[] | null> {
  if (keywords.length === 0) return [];

  const textTerms = keywords.slice(0, 4).map((k) => `text ~ "${k.replace(/"/g, '')}"`).join(' OR ');
  const jql = `project = "${projectKey}" AND key != "${currentIssueKey}" AND statusCategory = Done AND (${textTerms}) ORDER BY updated DESC`;

  try {
    const res = await client
      .requestJira(
        route`/rest/api/3/search/jql?jql=${jql}&maxResults=20&fields=summary,status,resolution`,
      );
    if (!res.ok) {
      console.warn('Jira history search failed', res.status);
      return null;
    }

    const payload = (await res.json()) as {
      issues?: Array<{
        key: string;
        fields?: {
          summary?: string;
          status?: { name?: string };
          resolution?: { name?: string; description?: string };
        };
      }>;
    };

    if (!Array.isArray(payload.issues)) return null;
    const lowerKeywords = keywords.map((k) => k.toLowerCase());
    return payload.issues.map((issue) => {
      const summary = issue.fields?.summary || '';
      const lowerSum = summary.toLowerCase();
      const hits = lowerKeywords.filter((k) => lowerSum.includes(k)).length;
      const overlapScore = Math.min(100, Math.round((hits / Math.max(1, lowerKeywords.length)) * 100));
      return {
        key: issue.key,
        summary,
        status: issue.fields?.status?.name || 'Done',
        resolutionSummary: issue.fields?.resolution?.name || 'Unspecified',
        url: `/browse/${issue.key}`,
        overlapScore,
      };
    }).sort((a, b) => b.overlapScore - a.overlapScore).slice(0, 5);
  } catch {
    console.warn('Jira history request or response failed');
    return null;
  }
}

interface JiraNode {
  type?: string;
  text?: string;
  content?: JiraNode[];
}

function plainText(node: JiraNode): string {
  if (node.type === 'hardBreak') return '\n';
  if (node.text) return node.text;
  const text = (node.content ?? []).map(plainText).join('');
  return ['paragraph', 'heading', 'codeBlock'].includes(node.type ?? '') ? text + '\n' : text;
}

export function resolutionExcerpt(description?: JiraNode | string | null): string {
  if (!description) return '';
  const text = typeof description === 'string' ? description : plainText(description);
  const lines = text.split(/\r?\n/).map(line => line.trim());
  const label = /^(?:resolution(?: notes)?|fix(?: applied)?|how it was resolved|solution)\s*(?::\s*|$)/i;
  const start = lines.findIndex(line => label.test(line));
  if (start < 0) return '';
  const notes = [lines[start].replace(label, '')];
  for (const line of lines.slice(start + 1)) {
    if ((!line && notes.some(Boolean)) || /^[\w ]{1,40}:/.test(line)) break;
    notes.push(line);
  }
  return redactSecrets(notes.join(' ').trim()).redacted.slice(0, 400);
}

export async function withResolutionNotes(incidents: PastIncident[]): Promise<PastIncident[]> {
  if (!incidents.length) return incidents;
  const keys = incidents.map(i => i.key).join(', ');
  const jql = `key in (${keys})`;
  try {
    const response = await api.asUser().requestJira(
      route`/rest/api/3/search/jql?jql=${jql}&fields=description&maxResults=5`,
    );
    if (!response.ok) return incidents;
    const data = await response.json() as {
      issues: Array<{ key: string; fields?: { description?: JiraNode | string } }>;
    };
    const notes = new Map(data.issues.map(issue => [issue.key, resolutionExcerpt(issue.fields?.description)]));
    return incidents.map(incident => ({ ...incident, resolutionNotes: notes.get(incident.key) || '' }));
  } catch {
    console.warn('Unable to retrieve Jira resolution notes for this user');
    return incidents;
  }
}
