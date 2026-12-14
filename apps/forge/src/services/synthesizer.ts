import {
  AnalysisResult,
  CommitSignal,
  PastIncident,
  RunbookMatch,
  TriageChecklist,
  VerdictLevel,
} from '../types';

/**
 * Deterministic root-cause & confidence synthesizer (also acts as zero-AI fallback).
 */
export function synthesizeAnalysis(params: {
  gitCheck?: AnalysisResult['gitCheck'];
  issueKey: string;
  triage: TriageChecklist;
  suspectCommits: CommitSignal[];
  pastIncidents: PastIncident[];
  runbooks: RunbookMatch[];
  cached?: boolean;
}): AnalysisResult {
  const { gitCheck, issueKey, triage, suspectCommits, pastIncidents, runbooks, cached = false } = params;
  const topCommit = suspectCommits.find(commit =>
    (commit.keywordHits ?? 0) > 0 || commit.riskyPathsMatched.length > 0,
  );
  const topIncident = pastIncidents[0];
  const topRunbook = runbooks[0];

  // Evidence points measure relevance. Recency alone earns no points.
  const evidencePoints = {
    git: topCommit ? Math.round(topCommit.riskScore * 0.4) : 0,
    history: Math.round((topIncident?.overlapScore ?? 0) * 0.4),
    runbooks: Math.round((topRunbook?.relevanceScore ?? 0) * 0.2),
  };
  const confidenceScore = evidencePoints.git + evidencePoints.history + evidencePoints.runbooks;

  let verdict: VerdictLevel = 'SHIP';
  if ((topCommit && topCommit.riskScore >= 65) || triage.completenessScore < 40) {
    verdict = 'BLOCK';
  } else if (gitCheck?.status !== 'connected' || !topCommit || topCommit.riskScore >= 35 || triage.completenessScore < 75) {
    verdict = 'WARN';
  }

  const leads: string[] = [];
  const fixPlan: string[] = [];
  if (topCommit) {
    leads.push(`Inspect commit ${topCommit.shortSha} for related changes.`);
    fixPlan.push(`Compare the diff for ${topCommit.shortSha} with the failing code path and verify deployment timing.`);
  }
  if (topIncident) {
    leads.push(`Compare symptoms with ${topIncident.key}.`);
    fixPlan.push(`Review ${topIncident.key} and check whether its resolution applies here.`);
  }
  if (topRunbook) {
    fixPlan.push(`Check “${topRunbook.title}” for applicable diagnostic steps.`);
  }
  if (triage.missingQuestions.length) {
    fixPlan.push(`Ask the reporter for ${triage.missingItems.join(', ')}.`);
  }
  if (!fixPlan.length) fixPlan.push('Reproduce the issue and compare the stack trace with service logs.');

  return {
    issueKey,
    gitCheck,
    analyzedAt: new Date().toISOString(),
    verdict,
    confidenceScore,
    evidencePoints,
    likelyCause: ['Root cause unconfirmed.', ...leads].join(' '),
    triage,
    suspectCommits,
    pastIncidents,
    runbooks,
    fixPlan,
    cached,
  };
}
