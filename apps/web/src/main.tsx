import { Repository, verdictReason } from './Repository';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CircleCheck,
  CircleDashed,
  Clock3,
  ClipboardCheck,
  MessageSquare,
  RefreshCw,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AnalysisResult, RepoConfig } from '../../forge/src/types';
import { analyze, config, demo, post, timed } from './client';
import { Settings } from './Settings';
import { Plan } from './Plan';
import { Evidence } from './Evidence';
import './style.css';

function Overview({
  report: r,
  configure,
  retry,
}: {
  report: AnalysisResult;
  configure?: () => void;
  retry?: () => void;
}) {
  const Icon = { SHIP: ShieldCheck, WARN: AlertTriangle, BLOCK: ShieldAlert }[r.verdict];
  const scores = [
    ['Git', r.evidencePoints.git, 40],
    ['Jira', r.evidencePoints.history, 40],
    ['Runbooks', r.evidencePoints.runbooks, 20],
  ] as const;
  return (
    <section className="overview card">
      <div className="hero">
        <div className="eyebrow">
          <span className={'verdict ' + r.verdict}>
            <Icon />
            {r.verdict}
          </span>
          <span>{r.issueKey}</span>
        </div>
        <h1>{r.summary || 'Incident investigation'}</h1>
        <p>{verdictReason(r)}</p>
      </div>
      <Repository
        check={r.gitCheck}
        count={r.suspectCommits.length}
        configure={configure}
        retry={retry}
      />
      <div className="metrics">
        <div className="score">
          <div className="metricTitle">
            Evidence score{' '}
            <strong>
              {r.confidenceScore}
              <small>/100</small>
            </strong>
          </div>
          <div className="bar">
            {scores.map(([source, points, max]) => (
              <progress
                key={source}
                className={source}
                max={max}
                value={points}
                aria-label={source + ' evidence'}
              />
            ))}
          </div>
          <div className="legend">
            {scores.map(([source, points, max]) => (
              <span key={source}>
                <i className={source} />
                {source} {points}/{max}
              </span>
            ))}
          </div>
        </div>
        <div className="score">
          <div className="metricTitle">
            Ticket completeness{' '}
            <strong>
              {r.triage.completenessScore}
              <small>/100</small>
            </strong>
          </div>
          <div className="bar">
            <progress max="100" value={r.triage.completenessScore} aria-label="Completeness" />
          </div>
          <div className="legend">
            {r.triage.missingItems.length ? (
              <span>{r.triage.missingItems.length} of 4 diagnostic details missing</span>
            ) : (
              <span className="success">
                <CircleCheck />
                All 4 diagnostic details present
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function Diagnostics({
  report,
  onBusy,
  refreshing,
}: {
  report: AnalysisResult;
  refreshing: boolean;
  onBusy: (value: boolean) => void;
}) {
  const t = report.triage;
  const checks = [
    ['Stack trace', t.hasStacktrace],
    ['Reproduction steps', t.hasReproSteps],
    ['Environment', t.hasEnvironment],
    ['Error code', t.hasErrorCode],
  ] as const;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(t.missingQuestions.join('\n'));
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const sending = state === 'sending';
  async function submit() {
    onBusy(true);
    setState('sending');
    try {
      const result = await timed(
        post(
          report.issueKey,
          text
            .split('\n')
            .map((q) => q.trim())
            .filter(Boolean),
        ),
      );
      setState(result.posted ? 'sent' : 'error');
    } catch {
      setState('error');
    } finally {
      onBusy(false);
    }
  }
  return (
    <section id="ticket-details" tabIndex={-1} className="card diagnostics">
      <h2>
        <ClipboardCheck />
        Ticket details
      </h2>
      {checks.map(([label, present]) => (
        <div key={label} className="check">
          {present ? <CircleCheck className="success" /> : <CircleDashed className="missing" />}
          {label}
          {!present && <small className="missing">Missing</small>}
        </div>
      ))}
      {state === 'sent' ? (
        <p className="success" role="status">
          <Check />
          {demo ? 'Demo complete. No comment sent.' : 'Questions posted to ' + report.issueKey}
        </p>
      ) : (
        t.missingQuestions.length > 0 &&
        (editing ? (
          <div className="editor">
            <label>
              Review questions for {report.issueKey}
              <textarea
                value={text}
                rows={7}
                maxLength={3000}
                disabled={sending}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <small>Each line becomes a bullet in one Jira comment from ShipGuard.</small>
            {state === 'error' && (
              <p role="alert">Posting unconfirmed. Check the ticket before trying again.</p>
            )}
            <div className="actions">
              <button disabled={sending} onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button
                className="primary"
                disabled={sending || refreshing || !text.trim()}
                onClick={submit}
              >
                <Send />
                {sending ? 'Posting…' : demo ? 'Simulate post' : 'Post to Jira'}
              </button>
            </div>
          </div>
        ) : (
          <button onClick={() => setEditing(true)}>
            <MessageSquare />
            Review questions
          </button>
        ))
      )}
    </section>
  );
}

function App() {
  const [report, setReport] = useState<AnalysisResult>();
  const [settings, setSettings] = useState<RepoConfig>();
  const [showSettings, setShowSettings] = useState(false);
  const [busy, setBusy] = useState(true);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState(false);
  const [configError, setConfigError] = useState(false);
  const [notice, setNotice] = useState('');
  const latestRequest = useRef(0);
  async function load(force = false) {
    const request = ++latestRequest.current;
    setBusy(true);
    setReport(undefined);
    setError(false);
    try {
      const next = await timed(analyze(force));
      if (request === latestRequest.current) setReport(next);
    } catch {
      if (request === latestRequest.current) setError(true);
    } finally {
      if (request === latestRequest.current) setBusy(false);
    }
  }
  async function loadSettings() {
    setConfigError(false);
    try {
      setSettings(await timed(config()));
    } catch {
      setConfigError(true);
    }
  }
  useEffect(() => {
    void load();
    void loadSettings();
  }, []);
  const configure = () => {
    setNotice('');
    setShowSettings(true);
  };
  return (
    <main>
      <header>
        <div className="brand">
          <img src="./shield.svg" alt="" />
          ShipGuard
        </div>
        {demo && (
          <a
            className="demo"
            href={location.search ? './' : '?incomplete'}
            title="Switch sample ticket state"
          >
            {location.search ? 'Complete demo' : 'Incomplete demo'} <ArrowUpRight />
          </a>
        )}
        {!showSettings && (
          <div className="actions">
            <button
              disabled={!settings || posting || (busy && !!report)}
              aria-label="Repository settings"
              title="Repository settings"
              onClick={configure}
            >
              <Settings2 />
              <span>Settings</span>
            </button>
            <button
              className="primary"
              disabled={busy || posting}
              onClick={() => {
                setNotice('');
                void load(true);
              }}
            >
              <RefreshCw className={busy ? 'spin' : ''} />
              {busy ? 'Analyzing…' : 'Re-run analysis'}
            </button>
          </div>
        )}
      </header>
      {showSettings && settings && (
        <Settings
          initial={settings}
          close={(saved) => {
            setShowSettings(false);
            if (saved) {
              setSettings(saved);
              setNotice('Repository settings saved.');
              void load(true);
            }
          }}
        />
      )}
      <div hidden={showSettings}>
        {notice && (
          <div className="banner success" role="status">
            {notice}
            <button className="plain" aria-label="Dismiss" onClick={() => setNotice('')}>
              <X />
            </button>
          </div>
        )}
        {configError && (
          <div className="banner" role="alert">
            Settings unavailable.<button onClick={loadSettings}>Retry settings</button>
          </div>
        )}
        {error && (
          <div className="banner" role="alert">
            Analysis failed. Check Jira access and retry.
            <button onClick={() => load(true)}>Retry</button>
          </div>
        )}
        {busy && !report && (
          <div className="loading card" role="status">
            <RefreshCw className="spin" />
            Gathering investigation evidence…
          </div>
        )}
        {report && (
          <div className="report" aria-busy={busy}>
            <Overview
              report={report}
              configure={settings && !posting ? configure : undefined}
              retry={!posting ? () => load(true) : undefined}
            />
            <div className="meta">
              <Clock3 />
              {report.cached ? 'Saved report' : 'Analyzed'} ·{' '}
              {new Date(report.analyzedAt).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}
            </div>
            <Plan key={report.analyzedAt} report={report} />
            <div className="layout">
              <Evidence
                key={report.analyzedAt}
                report={report}
                configure={settings && !posting ? configure : undefined}
              />
              <aside>
                <Diagnostics
                  key={report.analyzedAt + '-details'}
                  report={report}
                  onBusy={setPosting}
                  refreshing={busy}
                />
              </aside>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
