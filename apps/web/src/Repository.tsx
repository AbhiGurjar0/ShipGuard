import { CircleCheck, CircleAlert, RefreshCw, Settings2, GitBranch } from 'lucide-react';
import type { GitCheck, GitStatus, AnalysisResult } from '../../forge/src/types';
import './repository.css';

const messages: Record<GitStatus, [string, string]> = {
  unconfigured: [
    'Not connected',
    'Enter the repository owner and name to check the code behind this ticket.',
  ],
  invalid: [
    'Invalid repository details',
    'Enter the owner and repository separately, without the full URL.',
  ],
  unauthorized: ['Token rejected', 'Replace the saved token or remove it for a public repository.'],
  forbidden: [
    'Access denied',
    'Check that the account and token can read commits in this repository.',
  ],
  'not-found': [
    'Repository not found or private',
    'Check the owner and repository name. For a private repository, add a token with read access.',
  ],
  'rate-limited': [
    'Request limit reached',
    'Wait a few minutes before retrying. A read token may help with limits on public requests.',
  ],
  unavailable: [
    'Connection failed',
    'We couldn’t read the commit history. Retry the check or review the repository settings.',
  ],
  partial: [
    'Incomplete commit details',
    'Some changed files couldn’t be read. Check repository permissions and retry.',
  ],
  empty: [
    'Connected · No commits found',
    'Confirm this is the right repository or increase the time window in Settings.',
  ],
  connected: [
    'Connected',
    'Commit history is accessible. Confirm this repository belongs to the affected service.',
  ],
};

export function repositoryMessage(check?: GitCheck) {
  const [title, message] = messages[check?.status ?? 'unavailable'];
  return { title, message };
}

export function verdictReason(report: AnalysisResult) {
  const commit = report.suspectCommits.find((c) => c.keywordHits || c.riskyPathsMatched.length);
  if (report.triage.completenessScore < 40)
    return 'Essential ticket details are missing. Ask the reporter for the information below.';
  if (commit && commit.riskScore >= 65)
    return (
      'Review high-risk commit ' +
      commit.shortSha +
      ' before release. Its role in the failure is unconfirmed.'
    );
  const status = report.gitCheck?.status;
  if (status !== 'connected' && status !== 'empty')
    return 'Code review is incomplete. Resolve the repository issue below before release.';
  if (!commit)
    return (
      'No related commit found. ' +
      (report.pastIncidents[0]
        ? 'Compare symptoms with ' + report.pastIncidents[0].key + '.'
        : 'Check the repository and time window.')
    );
  if (report.triage.completenessScore < 75)
    return 'Collect the missing ticket details before release.';
  if (report.verdict === 'SHIP')
    return 'No high-risk change detected in the commits reviewed. The root cause is still unconfirmed.';
  return report.likelyCause;
}

export function Repository({
  check,
  count,
  configure,
  retry,
}: {
  check?: GitCheck;
  count?: number;
  configure?: () => void;
  retry?: () => void;
}) {
  const { title, message } = repositoryMessage(check);
  const status = check?.status;
  const success = status === 'connected';
  const Icon = success ? CircleCheck : status === 'empty' ? GitBranch : CircleAlert;
  const canRetry = ['unavailable', 'partial', 'rate-limited'].includes(status || 'unavailable');
  const name =
    check?.provider === 'github' ? 'GitHub' : check?.provider === 'bitbucket' ? 'Bitbucket' : 'Git';
  const windowText = check?.lookbackHours + 'h before ticket creation';
  return (
    <div
      className={'repository ' + (success ? 'ready' : status === 'empty' ? 'quiet' : 'attention')}
      role="status"
    >
      <Icon />
      <div className="repoBody">
        <strong>
          {name} · {title}
        </strong>
        {check?.repository && <div className="repoName">{check.repository}</div>}
        <p>
          {success && count !== undefined
            ? count + ' commit' + (count === 1 ? '' : 's') + ' reviewed · ' + windowText
            : (status === 'empty' ? 'Search window of ' + windowText + '. ' : '') + message}
        </p>
      </div>
      {canRetry && retry ? (
        <button onClick={retry}>
          <RefreshCw />
          Retry analysis
        </button>
      ) : (
        configure && (
          <button onClick={configure}>
            <Settings2 />
            {success
              ? 'Change'
              : status === 'unconfigured'
                ? 'Connect ' + name
                : status === 'empty'
                  ? 'Adjust search'
                  : 'Fix settings'}
          </button>
        )
      )}
    </div>
  );
}
