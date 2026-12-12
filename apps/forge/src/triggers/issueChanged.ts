import { analyzeJiraIssue } from '../services/orchestrator';

export async function handler(event: { issue?: { key?: string } }): Promise<void> {
  const issueKey = event?.issue?.key;
  if (!issueKey) return;
  await analyzeJiraIssue(issueKey, true);
}
