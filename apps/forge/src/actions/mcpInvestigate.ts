import { investigateForMcp } from '../services/orchestrator';
import { formatInvestigation } from './investigateIncident';

export async function handler(payload: { issueKey?: unknown }) {
  const issueKey = typeof payload?.issueKey === 'string' ? payload.issueKey.trim().toUpperCase() : '';
  if (!/^[A-Z][A-Z0-9_]*-[1-9][0-9]*$/.test(issueKey)) {
    return { error: 'Provide one Jira issue key, for example CLSD-6.' };
  }

  try {
    const report = await investigateForMcp(issueKey);
    console.info('ShipGuard MCP investigation completed');
    return {
      ...formatInvestigation(report),
      analyzedAt: report.analyzedAt,
      gitAccess: 'Public repository data only',
    };
  } catch {
    console.warn('ShipGuard MCP investigation unavailable');
    return { error: 'Investigation unavailable. Check the issue key, site and your Jira access, then retry.' };
  }
}
