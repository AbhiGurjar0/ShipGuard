import type { AnalysisResult, CheckAnswer, CheckEvent, InvestigationCheck } from '../types';

export function followUp(report: AnalysisResult): string | undefined {
  const { investigation: decision, triage } = report;
  if (decision && decision.status !== 'matched' && decision.status !== 'partial')
    return 'Which build handled the failed request, in which environment, and at what time including time zone?';
  if (decision?.status === 'partial')
    return 'Can you confirm the full change list for the affected build or link its release record?';
  if (!triage.hasReproSteps && /saved cart/i.test(triage.redactedText))
    return 'Did checkout fail with a saved cart, a new cart, or both?';
  if (!triage.hasReproSteps && decision)
    return 'What action immediately preceded the failure, and what happened instead of the expected result?';
  return triage.missingQuestions[0];
}

// Hash keys on Forge. The local sample uses the same rules with synthetic inputs.
export function checksFor(report: AnalysisResult, digest: (text: string) => string): InvestigationCheck[] {
  const checks: InvestigationCheck[] = [];
  const d = report.investigation;
  const git = report.gitCheck;
  const scope = [report.issueId ?? report.issueKey, d?.incident?.service, d?.incident?.environment];
  const revision = [report.issueRevision, d?.incident, d?.source?.revision, d?.status];
  function add(key: unknown[], evidence: unknown, title: string, question: string,
    yes: string, no: string, unsure: string, link?: string, url?: string) {
    checks.push({
      id: digest(JSON.stringify([...scope, ...key])),
      revision: digest(JSON.stringify([...revision, evidence, question])),
      title, question, advice: { yes, no, unsure }, link, url,
    });
  }
  if (d && d.status !== 'matched') {
    add(['release', d.source?.key], d.question, 'Verify the release record', d.question,
      'Correct the source in Jira and re-run to confirm.', 'Ask the release owner for the missing evidence.',
      'Check the build identifier on the failed request.', 'Open release issue', d.source?.url);
  }
  function change(identity: unknown[], title: string, evidence: unknown, link: string, url?: string) {
    add([...identity, 'deployment'], evidence, title, 'Was this change running when the request failed?',
      'Now check whether it touched the failing behavior.', 'Check other versions and confirm the release history.',
      'Compare the request time and build with the deployment record.', link, url);
    add([...identity, 'behavior'], evidence, title, 'Does this change touch the failing behavior?',
      'Compare behavior on the last working build and the affected one.', 'Check another active lead.',
      'Review the relevant code path with its owner.', link, url);
  }
  if (d?.source) {
    // Keep the checklist short even when a release lists many changes.
    for (const lead of d.active.slice(0, 5)) {
      const commit = report.suspectCommits.find(c => c.sha.toLowerCase() === lead.sha);
      change(['release-change', d.source.key, lead.id, lead.sha, lead.sha && git?.provider, lead.sha && git?.repository],
        lead.title, lead.state, commit?.url ? 'View commit' : 'Open release issue', commit?.url || d.source.url);
    }
  } else if (!d) {
    const c = report.suspectCommits.find(c => c.keywordHits || c.riskyPathsMatched.length);
    if (c) change(['commit', git?.provider, git?.repository, c.sha], 'Inspect ' + c.shortSha, c.sha, 'View commit', c.url);
  }
  const prior = report.pastIncidents[0];
  if (prior) add(['history', prior.key], [prior.summary, prior.resolutionNotes], 'Compare with ' + prior.key,
    'Do both issues describe the same failure?', 'Check whether the earlier fix reached the affected build.',
    'Keep these incidents separate.', 'Compare the error code and reproduction steps.', 'Open ' + prior.key, prior.url);
  const guide = report.runbooks[0];
  if (guide) add(['page', guide.id], [guide.title, guide.excerpt], guide.title,
    'Does this guide describe the failure?', 'Record which diagnostic matched.', 'Look for a different guide.',
    'Compare the symptoms with the runbook.', 'Open runbook', guide.url);
  const question = followUp(report);
  if (question && (!d || d.status === 'matched')) add(['reporter'], question, 'Ask the reporter',
    'Do you have the missing details?', 'Add them to the ticket and re-run.', 'Review the question before posting.',
    'Check the latest replies first.', 'Review question', '#ticket-details');
  if (!checks.length) add(['reproduce'], report.summary, 'Reproduce the failure',
    'Can you reproduce it in a test environment?', 'Record steps and sanitized logs.', 'Compare environments.',
    'Ask for the exact steps.', 'Open issue', '/browse/' + report.issueKey);
  return checks;
}

export function visibleHistory(history: CheckEvent[], checks: InvestigationCheck[]) {
  const allowed = new Set(checks.map(c => c.id));
  return history.filter(event => allowed.has(event.id));
}

export function recordAnswer(history: CheckEvent[], checks: InvestigationCheck[], input: {
  id?: unknown; revision?: unknown; answer?: unknown;
}): CheckEvent[] {
  const check = checks.find(c => c.id === input.id);
  if (!check || input.revision !== check.revision) throw new Error('Evidence changed. Re-run before answering.');
  if (!['yes', 'no', 'unsure', 'undo'].some(a => a === input.answer)) throw new Error('Invalid answer');
  const latest = history.find(event => event.id === check.id);
  if (input.answer === 'undo' && (!latest || latest.answer === 'undo' || latest.revision !== check.revision))
    throw new Error('No current answer to undo.');
  return [{ id: check.id, revision: check.revision, answer: input.answer as CheckAnswer,
    at: new Date().toISOString() }, ...history].slice(0, 100);
}

export function checkState(check: InvestigationCheck, history: CheckEvent[]) {
  const last = history.find(e => e.id === check.id);
  if (!last || last.answer === 'undo') return { stale: false };
  if (last.revision !== check.revision) return { stale: true };
  return { stale: false, answer: last.answer };
}

// Only compare changes still visible on the same issue and release source.
// Labels always come from the new, authorized report.
export function decisionDelta(previous: AnalysisResult | undefined, current: AnalysisResult) {
  const before = previous?.investigation;
  const after = current.investigation;
  if (previous?.issueKey !== current.issueKey || !before?.source || !after?.source ||
      before.source.key !== after.source.key) return [];
  const states = new Map([...before.active, ...before.setAside].map(lead => [lead.id, lead.state]));
  return [...after.active, ...after.setAside].flatMap(lead => {
    if (!states.has(lead.id) || states.get(lead.id) === lead.state) return [];
    const label = lead.state === 'absent-in-record' ? 'set aside' :
      lead.state === 'present' ? 'present on the reported build' : 'needs confirmation';
    return [lead.title + ' · ' + label];
  });
}
