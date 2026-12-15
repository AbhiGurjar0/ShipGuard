import { followUp } from '../services/checks';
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
