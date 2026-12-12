import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  ButtonGroup,
  Heading,
  Inline,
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

const App = () => {
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [config, setConfig] = useState<RepoConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [commentNotice, setCommentNotice] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const loadData = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const [res, cfg] = await Promise.all([
        invoke<AnalysisResult>('analyzeIssue', { forceRefresh }),
        invoke<RepoConfig>('getConfig'),
      ]);
      setAnalysis(res);
      setConfig(cfg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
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

  if (loading && !analysis) {
    return (
      <Box padding="space.200">
        <Inline space="space.100" alignBlock="center">
          <Spinner size="medium" />
          <Text>Running ShipGuard root-cause checks...</Text>
        </Inline>
      </Box>
    );
  }

  if (!analysis) {
    return (
      <SectionMessage appearance="warning" title="No analysis available">
        <Text>Unable to load issue context. Click Re-run analysis to retry.</Text>
      </SectionMessage>
    );
  }

  const verdictAppearance =
    analysis.verdict === 'BLOCK' ? 'removed' : analysis.verdict === 'WARN' ? 'moved' : 'success';

  return (
    <Box padding="space.150">
      <Stack space="space.150">
        <Inline spread="space-between" alignBlock="center">
          <Heading as="h3">ShipGuard Root-Cause Context</Heading>
          <Button appearance="subtle" onClick={() => setSettingsOpen(true)}>
            Settings
          </Button>
        </Inline>

        <Box padding="space.100" backgroundColor="color.background.neutral">
          <Stack space="space.075">
            <Inline spread="space-between" alignBlock="center">
              <Inline space="space.100" alignBlock="center">
                <Lozenge appearance={verdictAppearance}>{analysis.verdict}</Lozenge>
                <Text>Confidence {analysis.confidenceScore}%</Text>
              </Inline>
              <Badge appearance="primary">{`Ticket ${analysis.triage.completenessScore}/100`}</Badge>
            </Inline>
            <Text>{analysis.likelyCause}</Text>
          </Stack>
        </Box>

        <Stack space="space.050">
          <Heading as="h4">Suspect Commits</Heading>
          {analysis.suspectCommits.length === 0 ? (
            <Text>No recent commits found (configure repository in Settings).</Text>
          ) : (
            analysis.suspectCommits.map((c) => (
              <Inline key={c.sha} spread="space-between" alignBlock="center">
                <Text>{`${c.shortSha} · ${c.message}`}</Text>
                <Lozenge appearance={c.riskScore >= 60 ? 'removed' : 'default'}>
                  {`${c.hoursBeforeIssue}h ago`}
                </Lozenge>
              </Inline>
            ))
          )}
        </Stack>

        <Stack space="space.050">
          <Heading as="h4">Similar Past Bugs</Heading>
          {analysis.pastIncidents.length === 0 ? (
            <Text>No matching resolved Jira tickets found.</Text>
          ) : (
            analysis.pastIncidents.map((inc) => (
              <Inline key={inc.key} spread="space-between" alignBlock="center">
                <Text>{`${inc.key} · ${inc.summary}`}</Text>
                <Lozenge appearance="success">{inc.status}</Lozenge>
              </Inline>
            ))
          )}
        </Stack>

        <Stack space="space.050">
          <Heading as="h4">Runbooks (Confluence)</Heading>
          {analysis.runbooks.length === 0 ? (
            <Text>No matching Confluence runbook pages found.</Text>
          ) : (
            analysis.runbooks.map((rb) => <Text key={rb.id}>{`• ${rb.title}`}</Text>)
          )}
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
      </Stack>

      <SettingsModal
        isOpen={settingsOpen}
        initialConfig={config}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveConfig}
      />
    </Box>
  );
};

ForgeReconciler.render(<App />);
