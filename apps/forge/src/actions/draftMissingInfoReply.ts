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
  if (analysis.triage.missingQuestions.length === 0) {
    return {
      issueKey,
      draft: 'Ticket already has stacktrace, repro steps, environment, and error code.',
      missingQuestions: [],
    };
  }
  const draft = [
    `Hi — to help investigate ${issueKey} faster, could you share:`,
    ...analysis.triage.missingQuestions.map((q) => `- ${q}`),
  ].join('\n');
  return {
    issueKey,
    draft,
    missingQuestions: analysis.triage.missingQuestions,
  };
}
