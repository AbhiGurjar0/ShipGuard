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
  investigation?: AnalysisResult['investigation'];
  gitCheck?: AnalysisResult['gitCheck'];
  issueKey: string;
  triage: TriageChecklist;
  suspectCommits: CommitSignal[];
  pastIncidents: PastIncident[];
  runbooks: RunbookMatch[];
  cached?: boolean;
}): AnalysisResult {
  const { investigation, gitCheck, issueKey, triage, pastIncidents, runbooks, cached = false } = params;
  // Only exact full IDs from this repository can change Git ranking.
  const excluded = new Set(investigation?.setAside.map(c => c.sha));
  const present = new Set(investigation?.active.filter(c => c.state === 'present').map(c => c.sha));
  const suspectCommits = params.suspectCommits
    .filter(c => !excluded.has(c.sha.toLowerCase()))
    .sort((a, b) => Number(present.has(b.sha.toLowerCase())) - Number(present.has(a.sha.toLowerCase())));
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
  } else if (investigation || gitCheck?.status !== 'connected' || !topCommit || topCommit.riskScore >= 35 || triage.completenessScore < 75) {
    verdict = 'WARN';
  }

  const leads: string[] = [];
  const fixPlan: string[] = [];
  if (investigation) {
    leads.push(investigation.question);
    fixPlan.push(investigation.question);
  }
  if (topCommit && !investigation) {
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
    investigation,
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
