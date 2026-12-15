import type { AnalysisResult, RepoConfig, GitCheck } from '../../forge/src/types';

export let settings: RepoConfig = {
  provider: 'github',
  owner: 'acme',
  repo: 'checkout',
  lookbackHours: 72,
  riskyFolders: ['auth/', 'billing/'],
};
export function probe(value: RepoConfig): GitCheck {
  return {
    provider: value.provider,
    repository: value.owner + '/' + value.repo,
    lookbackHours: value.lookbackHours,
    status: value.repo === 'wrong' ? 'not-found' : 'connected',
  };
}
export function update(value: RepoConfig) {
  settings = { ...value, token: '' };
  return settings;
}

export async function sample(): Promise<AnalysisResult> {
  const scenario = new URLSearchParams(location.search).get("release");
  if (scenario) return (await import("./releaseDemo")).releaseDemo(scenario, localStorage.getItem('shipguard:sample:incident:' + location.search) ?? undefined);
  await new Promise((resolve) => setTimeout(resolve, 350));
  const site = 'https://one-atlas-arns.atlassian.net';
  const incidents = [
    [
      '10',
      'Checkout fails after login due to expired session',
      'Updated session validation and token refresh logic.',
    ],
    ['9', 'Login session timeout during checkout', 'Updated session expiration settings.'],
    [
      '8',
      'Payment checkout failure after authentication',
      'Updated authentication middleware configuration.',
    ],
  ];
  const docs = [
    [
      '4390913',
      'Checkout Failure After Login: Troubleshooting and Recovery Steps',
      'Check session expiry and review recent checkout changes.',
    ],
    [
      '4489217',
      'Authentication and login failure',
      'Verify session duration and token refresh behavior.',
    ],
    ['4587521', 'Payment gateway timeout', 'Review gateway response times and error logs.'],
  ];
  const incomplete = location.search.includes('incomplete');
  const gitCheck = probe(settings);
  if (!incomplete && gitCheck.status === 'connected') gitCheck.status = 'empty';
  return {
    gitCheck,
    issueKey: 'CLSD-6',
    summary: 'Checkout fails after login',
    analyzedAt: new Date().toISOString(),
    cached: false,
    verdict: incomplete ? 'BLOCK' : 'WARN',
    confidenceScore: incomplete ? 90 : 60,
    evidencePoints: { git: incomplete ? 30 : 0, history: 40, runbooks: 20 },
    likelyCause: incomplete
      ? 'Review the session change and confirm when it reached production.'
      : 'Root cause unconfirmed. Compare symptoms with CLSD-10.',
    triage: {
      hasEnvironment: true,
      hasErrorCode: true,
      hasStacktrace: !incomplete,
      hasReproSteps: !incomplete,
      missingItems: incomplete ? ['Stack trace', 'Reproduction steps'] : [],
      missingQuestions: incomplete
        ? ['Could you share a sanitized error log?', 'What steps reproduce this issue?']
        : [],
      redactedText: 'HTTP 500',
      secretsRedactedCount: 0,
      completenessScore: incomplete ? 35 : 100,
    },
    suspectCommits: incomplete
      ? [
          {
            sha: '86af231',
            shortSha: '86af231',
            message: 'Refresh checkout session before payment',
            author: 'Demo contributor',
            committedAt: new Date(Date.now() - 7200000).toISOString(),
            hoursBeforeIssue: 2,
            url: '',
            touchedFiles: ['auth/session.ts', 'checkout.ts'],
            riskyPathsMatched: ['auth/session.ts'],
            keywordHits: 2,
            riskScore: 75,
          },
        ]
      : [],
    historyStatus: 'searched',
    pastIncidents: incidents.map(([id, summary, resolutionNotes], i) => ({
      key: 'CLSD-' + id,
      summary,
      resolutionNotes,
      status: 'Done',
      resolutionSummary: 'Fixed',
      url: site + '/browse/CLSD-' + id,
      overlapScore: i === 2 ? 50 : 100,
    })),
    runbooks: docs.map(([id, title, excerpt], i) => ({
      id,
      title,
      excerpt,
      url: site + '/wiki/spaces/SE/pages/' + id,
      relevanceScore: 100 - i * 20,
    })),
    fixPlan: [
      ...(incomplete ? ['Review the changes to auth/session.ts in commit 86af231.'] : []),
      'Review CLSD-10 and check whether its resolution applies here.',
      'Check the checkout recovery runbook for applicable diagnostic steps.',
      ...(incomplete ? ['Ask the reporter for a stack trace and reproduction steps.'] : []),
    ],
  };
}
