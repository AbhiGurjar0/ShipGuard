import { Regression } from './Regression';
import { IncidentEditor } from './IncidentEditor';
import { followUp, decisionDelta } from '../../forge/src/services/checks';
import { ReleaseDecision } from './ReleaseDecision';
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
import type { AnalysisResult, RepoConfig, PanelReport, InvestigationCheck, CheckAnswer } from '../../forge/src/types';
import { getChecks, recordCheck, saveIncident, config, demo, post, timed } from './client';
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
        <p>{r.investigation ? 'Advisory assessment · Root cause unconfirmed.' : verdictReason(r)}</p>
      </div>
      <Repository
        check={r.gitCheck}
        count={r.suspectCommits.length}
        configure={configure}
        retry={retry}
      />
      <details className="scoring"><summary>How we decided · {r.confidenceScore} evidence points · {r.triage.completenessScore}% complete</summary>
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
      <p>Evidence uses the strongest relevant Git, Jira and runbook matches weighted 40%, 40% and 20%. Completeness adds stack trace (35), steps (30), environment (20) and error code (15).</p>
      </details>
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
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const suggested = followUp(report);
  const [text, setText] = useState(suggested ?? '');
  const facts = JSON.stringify([report.issueRevision, report.investigation?.source?.revision, suggested]);
  const [reviewed, setReviewed] = useState(facts);
  const stale = reviewed !== facts;
  useEffect(() => {
    if (!editing) { setText(suggested ?? ''); setReviewed(facts); setState('idle'); }
  }, [facts, editing]);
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
        (suggested || editing) &&
        (editing ? (
          <div className="editor">
            <label>
              Review question for {report.issueKey}
              <textarea
                value={text}
                rows={7}
                maxLength={3000}
                disabled={sending}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <small>Each line becomes a bullet in one Jira comment under your name.</small>
            {state === 'error' && (
              <p role="alert">Posting unconfirmed. Check the ticket before trying again.</p>
            )}
            {stale && <p role="alert">Evidence changed. Suggested question: {suggested || 'No further details needed.'}
              <button disabled={sending || refreshing} onClick={() => setReviewed(facts)}>Keep my edited draft</button></p>}
            <div className="actions">
              <button disabled={sending} onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button
                className="primary"
                disabled={sending || refreshing || stale || !text.trim()}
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
            Review question
          </button>
        ))
      )}
    </section>
  );
}

function App() {
  const [report, setReport] = useState<PanelReport>();
  const [settings, setSettings] = useState<RepoConfig>();
  const [showSettings, setShowSettings] = useState(false);
  const [busy, setBusy] = useState(true);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState(false);
  const [configError, setConfigError] = useState(false);
  const [changes, setChanges] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const latestRequest = useRef(0);
  async function load() {
    const request = ++latestRequest.current;
    setBusy(true);

    setError(false);
    try {
      const next = await timed(getChecks());
      if (request === latestRequest.current) {
        setChanges(decisionDelta(report, next));
        setReport(next);
      }
    } catch {
      if (request === latestRequest.current) { setReport(undefined); setError(true); }
    } finally {
      if (request === latestRequest.current) setBusy(false);
    }
  }
  async function saveCheck(check: InvestigationCheck, answer: CheckAnswer) {
    setPosting(true);
    setNotice('');
    try {
      const next = await timed(recordCheck({ id: check.id, revision: check.revision, answer }));
      setChanges(decisionDelta(report, next));
      setReport(next);
    } catch {
      await load();
      setNotice('Answer unconfirmed. Review the latest evidence before trying again.');
    } finally { setPosting(false); }
  }
  async function editIncident(block: string) {
    setPosting(true);
    setNotice('');
    try {
      await timed(saveIncident(block, report?.issueRevision));
      await load();
      setNotice(demo ? 'Sample updated in this browser.' : 'Jira incident details updated.');
      return true;
    } catch {
      await load();
      setNotice('Save unconfirmed. Check access and the latest description. Edit rich formatting directly in Jira.');
      return false;
    } finally { setPosting(false); }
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
        {demo && <a className="demo" href="?release=complete">Release demo</a>}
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
                void load();
              }}
            >
              <RefreshCw className={busy ? 'spin' : ''} />
              {busy ? 'Analyzing…' : 'Re-run analysis'}
            </button>
          </div>
        )}
      </header>
      {demo && !showSettings && location.search.includes('release=') && (
        <nav className="releaseScenarios" aria-label="Sample release records">
          {Object.entries({
            partial: 'Partial list',
            complete: 'Complete list',
            conflict: 'Conflict',
            later: 'Later build',
          }).map(([scenario, label]) => (
            <a key={scenario} href={'?release=' + scenario}
              aria-current={new URLSearchParams(location.search).get('release') === scenario ? 'page' : undefined}>
              {label}
            </a>
          ))}
          <button className="plain" disabled={posting || busy} onClick={() => {
            localStorage.removeItem('shipguard:sample:incident:' + location.search);
            localStorage.removeItem('shipguard:sample:checks:SHOP-142');
            if (report?.regression) localStorage.removeItem('shipguard:sample:test:' + report.regression.version);
            location.reload();
          }}>Reset release demo</button>
        </nav>
      )}
      {showSettings && settings && (
        <Settings
          initial={settings}
          close={(saved) => {
            setShowSettings(false);
            if (saved) {
              setSettings(saved);
              setNotice('Repository settings saved.');
              void load();
            }
          }}
        />
      )}
      <div hidden={showSettings}>
        {notice && (
          <div className="banner" role="status">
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
            <button onClick={() => load()}>Retry</button>
          </div>
        )}
        {busy && !report && (
          <div className="loading card" role="status">
            <RefreshCw className="spin" />
            Gathering investigation evidence…
          </div>
        )}
        {report && (
          <div className="report" key={report.issueKey} aria-busy={busy || posting}>
            {busy && <p role="status" className="banner">Refreshing · Showing previous evidence</p>}
            <div className="incidentTools">
              <IncidentEditor report={report} disabled={busy || posting} save={editIncident} />
            </div>
            <div role="status" aria-live="polite">
              {!!changes.length && <div className="banner"><strong>Changed since last check</strong>
                <ul>{changes.map((change, index) => <li key={index}>{change}</li>)}</ul></div>}
            </div>
            {report.investigation && <ReleaseDecision key={report.analyzedAt} decision={report.investigation} />}
            <Overview
              report={report}
              configure={settings && !posting ? configure : undefined}
              retry={!posting && !busy ? () => load() : undefined}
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
            {report.regression ? <Regression key={report.regression.version}
              context={report.regression} report={report} disabled={busy || posting} onBusy={setPosting} />
              : <p role="alert">Test history unavailable. Re-run to retry.</p>}
            <Plan report={report} disabled={busy || posting} save={saveCheck} />
            <div className="layout">
              <Evidence
                key={report.analyzedAt}
                report={report}
                configure={settings && !posting ? configure : undefined}
              />
              <aside>
                <Diagnostics

                  report={report}
                  onBusy={setPosting}
                  refreshing={busy || posting}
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
