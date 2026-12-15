import type { AnalysisResult } from '../types';
import { investigateForUser } from '../services/orchestrator';

interface ActionPayload {
  issueKey?: string;
}

export async function handler(payload: ActionPayload) {
  const issueKey = String(payload?.issueKey || '').trim();
  if (!issueKey) {
    return { error: 'issueKey is required' };
  }
  const analysis = await investigateForUser(issueKey, false);
  return formatInvestigation(analysis);
}

export function formatInvestigation(analysis: AnalysisResult) {
  return {
    issueKey: analysis.issueKey,
    verdict: analysis.verdict,
    investigation: analysis.investigation,
    confidenceScore: analysis.confidenceScore,
    evidencePoints: analysis.evidencePoints,
    scoreMeaning: 'Investigation evidence points out of 100. Causality is unverified.',
    completenessScore: analysis.triage.completenessScore,
    likelyCause: analysis.likelyCause,
    suspectCommits: analysis.suspectCommits.filter(c => (c.keywordHits ?? 0) > 0 || c.riskyPathsMatched.length > 0).map((c) => ({
      sha: c.shortSha,
      message: c.message,
      url: c.url,
      committedAt: c.committedAt,
      files: c.touchedFiles,
      keywordHits: c.keywordHits,
      riskScore: c.riskScore,
      riskyPaths: c.riskyPathsMatched,
      hoursBeforeIssue: c.hoursBeforeIssue,
    })),
    gitStatus: analysis.gitCheck?.status,
    historyStatus: analysis.historyStatus,
    matchedIncidents: analysis.pastIncidents.map((i) => ({
      key: i.key,
      summary: i.summary,
      status: i.status,
      url: i.url,
      resolutionLabel: i.resolutionSummary,
      resolutionNotes: i.resolutionNotes || null,
    })),
    runbooks: analysis.runbooks.map((r) => ({
      title: r.title,
      url: r.url,
    })),
    missingItems: analysis.triage.missingItems,
    fixPlan: analysis.fixPlan,
  };
}
