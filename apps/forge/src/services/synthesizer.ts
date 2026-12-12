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
  issueKey: string;
  triage: TriageChecklist;
  suspectCommits: CommitSignal[];
  pastIncidents: PastIncident[];
  runbooks: RunbookMatch[];
  cached?: boolean;
}): AnalysisResult {
  const { issueKey, triage, suspectCommits, pastIncidents, runbooks, cached = false } = params;
  const topCommit = suspectCommits[0];
  const topIncident = pastIncidents[0];
  const topRunbook = runbooks[0];

  let confidenceScore = 20;
  if (topCommit) confidenceScore += Math.round(topCommit.riskScore * 0.45);
  if (topIncident) confidenceScore += 20;
  if (topRunbook) confidenceScore += 10;
  if (triage.completenessScore >= 60) confidenceScore += 15;
  confidenceScore = Math.min(98, confidenceScore);

  let verdict: VerdictLevel = 'SHIP';
  if ((topCommit && topCommit.riskScore >= 65) || triage.completenessScore < 40) {
    verdict = 'BLOCK';
  } else if ((topCommit && topCommit.riskScore >= 35) || triage.completenessScore < 75) {
    verdict = 'WARN';
  }

  const causeParts: string[] = [];
  if (topCommit) {
    const pathHint =
      topCommit.riskyPathsMatched.length > 0
        ? topCommit.riskyPathsMatched[0]
        : topCommit.touchedFiles[0] || 'recent changes';
    causeParts.push(`Commit ${topCommit.shortSha} modified ${pathHint} (${topCommit.hoursBeforeIssue}h before ticket)`);
  }
  if (topIncident) {
    causeParts.push(`matches past resolved ticket ${topIncident.key}`);
  }
  if (causeParts.length === 0) {
    causeParts.push(
      triage.completenessScore < 50
        ? 'Insufficient diagnostic context in ticket; request missing logs/repro steps first'
        : 'No high-risk recent commit detected; check runbooks and service logs',
    );
  }

  const fixPlan: string[] = [];
  if (topCommit) {
    fixPlan.push(`Inspect diff for ${topCommit.shortSha} (${topCommit.message}) and verify rollback impact.`);
  }
  if (topIncident) {
    fixPlan.push(`Review resolution of ${topIncident.key}: "${topIncident.summary}".`);
  }
  if (topRunbook) {
    fixPlan.push(`Follow Confluence runbook "${topRunbook.title}".`);
  }
  if (triage.missingQuestions.length > 0) {
    fixPlan.push(`Ask reporter for ${triage.missingItems.join(', ')}.`);
  }

  return {
    issueKey,
    analyzedAt: new Date().toISOString(),
    verdict,
    confidenceScore,
    likelyCause: causeParts.join('; '),
    triage,
    suspectCommits,
    pastIncidents,
    runbooks,
    fixPlan,
    cached,
  };
}
