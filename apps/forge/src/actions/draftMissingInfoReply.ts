import { followUp } from '../services/checks';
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
  const question = followUp(analysis);
  if (!question) {
    return {
      issueKey,
      draft: 'Ticket already has stacktrace, repro steps, environment, and error code.',
      missingQuestions: [],
    };
  }
  const draft = [
    `Hi — to help investigate ${issueKey} faster, could you share:`,
    question,
  ].join('\n');
  return {
    issueKey,
    draft,
    missingQuestions: [question],
  };
}
