import api, { route } from '@forge/api';
import { PastIncident } from '../types';

/**
 * Searches Jira for previously resolved issues sharing keywords with the current ticket.
 */
export async function findSimilarPastIncidents(
  currentIssueKey: string,
  projectKey: string,
  keywords: string[],
): Promise<PastIncident[]> {
  if (keywords.length === 0) return [];

  const textTerms = keywords.slice(0, 4).map((k) => `"${k.replace(/"/g, '')}"`).join(' OR ');
  const jql = `project = "${projectKey}" AND key != "${currentIssueKey}" AND statusCategory = Done AND (${textTerms}) ORDER BY updated DESC`;

  try {
    const res = await api
      .asApp()
      .requestJira(
        route`/rest/api/3/search/jql?jql=${jql}&maxResults=5&fields=summary,status,resolution`,
      );
    if (!res.ok) return [];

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

    const lowerKeywords = keywords.map((k) => k.toLowerCase());
    return (payload.issues || []).map((issue) => {
      const summary = issue.fields?.summary || '';
      const lowerSum = summary.toLowerCase();
      const hits = lowerKeywords.filter((k) => lowerSum.includes(k)).length;
      const overlapScore = Math.min(100, Math.round((hits / Math.max(1, lowerKeywords.length)) * 100));
      return {
        key: issue.key,
        summary,
        status: issue.fields?.status?.name || 'Done',
        resolutionSummary: issue.fields?.resolution?.name || 'Resolved',
        url: `/browse/${issue.key}`,
        overlapScore,
      };
    });
  } catch {
    return [];
  }
}
