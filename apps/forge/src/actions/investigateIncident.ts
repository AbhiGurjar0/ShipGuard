import { analyzeJiraIssue } from '../services/orchestrator';

interface ActionPayload {
  issueKey?: string;
}

export async function handler(payload: ActionPayload) {
  const issueKey = String(payload?.issueKey || '').trim();
  if (!issueKey) {
    return { error: 'issueKey is required' };
  }
  const analysis = await analyzeJiraIssue(issueKey, false);
  return {
    issueKey: analysis.issueKey,
    verdict: analysis.verdict,
    confidenceScore: analysis.confidenceScore,
    completenessScore: analysis.triage.completenessScore,
    likelyCause: analysis.likelyCause,
    suspectCommits: analysis.suspectCommits.map((c) => ({
      sha: c.shortSha,
      message: c.message,
      riskyPaths: c.riskyPathsMatched,
      hoursBeforeIssue: c.hoursBeforeIssue,
    })),
    matchedIncidents: analysis.pastIncidents.map((i) => ({
      key: i.key,
      summary: i.summary,
      status: i.status,
    })),
    runbooks: analysis.runbooks.map((r) => ({
      title: r.title,
      url: r.url,
    })),
    missingItems: analysis.triage.missingItems,
    fixPlan: analysis.fixPlan,
  };
}
