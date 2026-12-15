import { buildTestBrief, blockedReason } from '../services/regression';
import { followUp } from '../services/checks';
import type { AnalysisResult } from '../types';
import { investigateForUser } from '../services/orchestrator';

interface ActionPayload {
  issueKey?: string;
}

export async function handler(payload: ActionPayload) {
  const issueKey = typeof payload?.issueKey === 'string' ? payload.issueKey.trim().toUpperCase() : '';
  if (!/^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(issueKey)) {
    return { error: 'issueKey is required' };
  }
  const analysis = await investigateForUser(issueKey).catch(() => null);
  if (!analysis) return { error: 'Investigation unavailable. Check the issue key and Jira access.' };
  return formatInvestigation(analysis);
}

export function formatInvestigation(analysis: AnalysisResult) {
  const decision = analysis.investigation;
  const plan = buildTestBrief(analysis);
  const blocked = blockedReason(analysis);
  return {
    issueKey: analysis.issueKey,
    issueUrl: analysis.issueUrl,
    active: decision?.active ?? [],
    setAside: decision?.setAside ?? [],
    question: decision?.question ?? followUp(analysis) ?? null,
    runbookStatus: analysis.runbookStatus,
    provenance: {
      issue: { key: analysis.issueKey, url: analysis.issueUrl, revision: analysis.issueRevision },
      release: decision?.source ?? null,
      analyzedAt: analysis.analyzedAt,
      git: 'Public repository data only',
    },
    testBrief: {
      source: analysis.issueKey,
      status: blocked ? 'blocked' : 'proposed',
      action: plan.action || null, condition: plan.condition || null,
      expected: plan.expected || null, observed: plan.observed || null,
      control: plan.alternative || 'Change only the suspected condition and repeat the same action.',
      keepConstant: plan.fixed || 'Keep the environment and all other inputs identical.',
      affectedBuild: decision?.incident?.affectedBuild ?? null,
      instruction: blocked || 'Confirm missing inputs. Run the scenario and control on baseline, affected and candidate builds. Compare the exact failure signature and report any failing control.',
    },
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
