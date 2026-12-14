export interface RepoConfig {
  provider: 'github' | 'bitbucket';
  owner: string;
  repo: string;
  token?: string;
  riskyFolders: string[];
  lookbackHours: number;
}

export interface IssueSnapshot {
  key: string;
  projectKey: string;
  siteUrl: string;
  summary: string;
  description: string;
  createdAt: string;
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

export interface AnalysisResult {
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
  historyStatus?: 'searched' | 'unavailable' | 'no-keywords';
  runbooks: RunbookMatch[];
  fixPlan: string[];
  cached: boolean;
}
