import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  ButtonGroup,
  Heading,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { AnalysisResult, RepoConfig } from '../types';
import { SettingsModal } from './SettingsModal';

const DEFAULT_CONFIG: RepoConfig = {
  provider: 'github',
  owner: '',
  repo: '',
  token: '',
  riskyFolders: ['auth/', 'billing/', 'migrations/', 'config/'],
  lookbackHours: 72,
};

async function withTimeout<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Request timed out')), 30000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

const App = () => {
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [config, setConfig] = useState<RepoConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [commentNotice, setCommentNotice] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [analysisError, setAnalysisError] = useState(false);
  const [configReady, setConfigReady] = useState(false);
  const [configError, setConfigError] = useState(false);

  const loadConfig = async () => {
    setConfigError(false);
    try {
      setConfig(await withTimeout(invoke<RepoConfig>('getConfig')));
      setConfigReady(true);
    } catch {
      setConfigError(true);
    }
  };

  const loadData = async (forceRefresh = false) => {
    setLoading(true);
    setAnalysisError(false);
    try {
      setAnalysis(await withTimeout(invoke<AnalysisResult>('analyzeIssue', { forceRefresh })));
    } catch {
      setAnalysisError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
    void loadData(false);
  }, []);

  const handlePostQuestions = async () => {
    if (!analysis || analysis.triage.missingQuestions.length === 0) return;
    setPosting(true);
    try {
      const res = await invoke<{ posted: boolean }>('postClarification', {
        issueKey: analysis.issueKey,
        questions: analysis.triage.missingQuestions,
      });
      setCommentNotice(res.posted ? 'Clarification questions posted to ticket.' : 'Failed to post comment.');
    } finally {
      setPosting(false);
    }
  };

  const handleSaveConfig = async (next: RepoConfig) => {
    const saved = await invoke<RepoConfig>('saveConfig', next);
    setConfig(saved);
    await loadData(true);
  };

  const verdictAppearance =
    analysis?.verdict === 'BLOCK' ? 'removed' : analysis?.verdict === 'WARN' ? 'moved' : 'success';

  return (
    <Box padding="space.150">
      <Stack space="space.150">
        <Inline spread="space-between" alignBlock="center">
          <Heading as="h3">ShipGuard Root-Cause Context</Heading>
          <Button appearance="subtle" isDisabled={!configReady || posting} onClick={() => setSettingsOpen(true)}>
            Settings
          </Button>
        </Inline>

        {configError && (
          <SectionMessage appearance="warning" title="Repository settings could not load">
            <Button onClick={loadConfig}>Retry settings</Button>
          </SectionMessage>
        )}
        {loading && <Inline space="space.100"><Spinner size="small" /><Text>Loading issue analysis…</Text></Inline>}
        {analysisError && (
          <SectionMessage appearance="warning" title="Issue analysis could not load">
            <Button onClick={() => loadData(true)}>Retry analysis</Button>
          </SectionMessage>
        )}
        {analysis && <>
        <Box padding="space.100" backgroundColor="color.background.neutral">
          <Stack space="space.075">
            <Inline spread="space-between" alignBlock="center">
              <Inline space="space.100" alignBlock="center">
                <Lozenge appearance={verdictAppearance}>{analysis.verdict}</Lozenge>
                <Text>Evidence {analysis.confidenceScore}/100</Text>
              </Inline>
              <Badge appearance="primary">{`Ticket ${analysis.triage.completenessScore}/100`}</Badge>
            </Inline>
            <Text>{`Git ${analysis.evidencePoints.git}/40 · Jira ${analysis.evidencePoints.history}/40 · Runbooks ${analysis.evidencePoints.runbooks}/20`}</Text>
            <Text>{analysis.likelyCause}</Text>
          </Stack>
        </Box>

        <Stack space="space.050">
          <Heading as="h4">Recent Commits</Heading>
          {analysis.suspectCommits.length === 0 ? (
            <Text>No commits available in the lookback window before ticket creation.</Text>
          ) : (
            analysis.suspectCommits.map((c) => (
              <Inline key={c.sha} spread="space-between" alignBlock="center">
                <Text>{c.url ? <Link href={c.url}>{c.shortSha}</Link> : c.shortSha} · {c.message}</Text>
                <Lozenge appearance={c.riskScore >= 60 ? 'removed' : 'default'}>
                  {c.hoursBeforeIssue === 0 ? 'Within 3 min of ticket' : `${c.hoursBeforeIssue}h before ticket`}
                </Lozenge>
              </Inline>
            ))
          )}
        </Stack>

        <Stack space="space.050">
          <Heading as="h4">Similar Past Bugs</Heading>
          {analysis.historyStatus === 'unavailable' ? (
            <Text>Jira search failed. Click Re-run analysis to try again.</Text>
          ) : analysis.historyStatus === 'no-keywords' ? (
            <Text>Add descriptive words to the issue summary and re-run analysis.</Text>
          ) : analysis.pastIncidents.length === 0 ? (
            <Text>No matching tickets in this project’s Done status category.</Text>
          ) : (
            analysis.pastIncidents.map((inc) => (
              <Stack key={inc.key} space="space.025">
                <Text><Link href={inc.url}>{inc.key}</Link> · {inc.summary}</Text>
                <Text>{`${inc.status} · Resolution: ${inc.resolutionSummary}`}</Text>
                <Text>{inc.resolutionNotes || 'No resolution notes available.'}</Text>
              </Stack>
            ))
          )}
        </Stack>

        <Stack space="space.050">
          <Heading as="h4">Runbooks (Confluence)</Heading>
          {analysis.runbooks.length === 0 ? (
            <Text>No matching Confluence runbook pages found.</Text>
          ) : (
            analysis.runbooks.map((rb) => <Link key={rb.id} href={rb.url}>{rb.title}</Link>)
          )}
        </Stack>

        <Stack space="space.050">
          <Heading as="h4">Suggested Fix Plan</Heading>
          {analysis.fixPlan.map((step, index) => (
            <Text key={step}>{`${index + 1}. ${step}`}</Text>
          ))}
        </Stack>

        <Stack space="space.050">
          <Heading as="h4">Missing Ticket Info</Heading>
          {analysis.triage.missingItems.length === 0 ? (
            <Text>All diagnostic fields present.</Text>
          ) : (
            <Text>{`Missing: ${analysis.triage.missingItems.join(' · ')}`}</Text>
          )}
        </Stack>

        {commentNotice && (
          <SectionMessage appearance="success">
            <Text>{commentNotice}</Text>
          </SectionMessage>
        )}

        <ButtonGroup>
          <Button
            appearance="primary"
            isDisabled={posting || analysis.triage.missingQuestions.length === 0}
            onClick={handlePostQuestions}
          >
            {posting ? 'Posting...' : 'Post questions to ticket'}
          </Button>
          <Button appearance="default" isDisabled={loading} onClick={() => loadData(true)}>
            Re-run analysis
          </Button>
        </ButtonGroup>
        </>}
      </Stack>

      {settingsOpen && <SettingsModal
        isOpen={settingsOpen}
        initialConfig={config}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveConfig}
      />}
    </Box>
  );
};

ForgeReconciler.render(<App />);
