export interface RepoConfig {
  provider: 'github' | 'bitbucket';
  owner: string;
  repo: string;
  token?: string;
  riskyFolders: string[];
  lookbackHours: number;
}

export interface IssueSnapshot {
  id?: string;
  key: string;
  projectId?: string;
  projectKey: string;
  siteUrl: string;
  summary: string;
  description: string;
  createdAt: string;
  updatedAt?: string;
  labels: string[];
  components: string[];
}

export interface TriageChecklist {
  hasStacktrace: boolean;
  hasReproSteps: boolean;
  hasEnvironment: boolean;
  hasErrorCode: boolean;
  completenessScore: number;
  missingItems: string[];
  missingQuestions: string[];
  redactedText: string;
  secretsRedactedCount: number;
}

export interface CommitSignal {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  committedAt: string;
  hoursBeforeIssue: number;
  url: string;
  touchedFiles: string[];
  riskyPathsMatched: string[];
  riskScore: number;
  keywordHits?: number;
}

export interface PastIncident {
  key: string;
  summary: string;
  status: string;
  resolutionSummary: string;
  resolutionNotes?: string;
  url: string;
  overlapScore: number;
}

export interface RunbookMatch {
  id: string;
  title: string;
  excerpt: string;
  url: string;
  relevanceScore: number;
}

export type VerdictLevel = 'BLOCK' | 'WARN' | 'SHIP';

export type GitStatus = 'unconfigured' | 'invalid' | 'unauthorized' | 'forbidden' | 'not-found'
  | 'rate-limited' | 'unavailable' | 'partial' | 'empty' | 'connected';

export interface GitCheck {
  status: GitStatus;
  provider: RepoConfig['provider'];
  repository: string;
  lookbackHours: number;
}

export interface AnalysisResult {
  issueId?: string;
  issueRevision?: string;
  investigation?: Investigation;
  gitCheck?: GitCheck;
  summary?: string;
  issueKey: string;
  analyzedAt: string;
  verdict: VerdictLevel;
  confidenceScore: number;
  evidencePoints: { git: number; history: number; runbooks: number };
  likelyCause: string;
  triage: TriageChecklist;
  suspectCommits: CommitSignal[];
  pastIncidents: PastIncident[];
  projectId?: string;
  issueUrl?: string;
  runbookStatus?: 'searched' | 'unavailable' | 'no-keywords' | 'not-connected' | 'partial';
  historyStatus?: 'searched' | 'unavailable' | 'no-keywords';
  runbooks: RunbookMatch[];
  fixPlan: string[];
  cached: boolean;
}

export interface ReleaseLead {
  id: string;
  title: string;
  sha?: string;
  state: 'present' | 'absent-in-record' | 'unknown' | 'conflict';
  reason: string;
}

export interface Investigation {
  builds?: { version: string; start: string; end: string; included: string[] }[];
  status: 'matched' | 'partial' | 'unknown' | 'conflict' | 'invalid';
  question: string;
  active: ReleaseLead[];
  setAside: ReleaseLead[];
  incident?: { service: string; environment: string; firstObserved: string; affectedBuild: string };
  source?: { key: string; url: string; revision: string; origin: 'team' };
}

export type CheckAnswer = 'yes' | 'no' | 'unsure' | 'undo';
export interface CheckEvent {
  id: string;
  revision: string;
  answer: CheckAnswer;
  at: string;
}
export interface InvestigationCheck {
  id: string;
  revision: string;
  title: string;
  question: string;
  url?: string;
  link?: string;
  advice: Record<Exclude<CheckAnswer, 'undo'>, string>;
}
export interface PanelReport extends AnalysisResult {
  editorIncident?: ReturnType<typeof import('./services/releaseRecord').parseIncident>;
  reporterQuestion?: string;
  regression?: import('./services/regression').ExperimentContext;
  checks: InvestigationCheck[];
  history: CheckEvent[];
  historyUnavailable?: boolean;
}
