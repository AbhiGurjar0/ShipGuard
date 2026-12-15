import { CommentReview } from './CommentReview';
import { useEffect, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import type { PanelReport } from '../../forge/src/types';
import type { GithubEvidence } from '../../forge/src/services/testEvidence';
import {
  blockedReason, cases, outcomeOf, roles, shaPattern, validateManual, validatePlan, verdict,
  type ExperimentContext, type Result, type TestPlan,
} from '../../forge/src/services/regression';
import { demo, importGithub, openLink, saveExperiment, timed } from './client';
import './regression.css';

const fields: Record<keyof TestPlan, string> = {
  action: 'Action to repeat', condition: 'Failing condition', alternative: 'Control condition',
  expected: 'Expected behavior', observed: 'Observed failure', fixed: 'Keep constant',
  testId: 'Test ID', revision: 'Test revision', environment: 'Test environment', signature: 'Failure signature',
  baseline: 'Last good build', affected: 'Affected build', fix: 'Proposed fix',
};
const outcomes = {
  pass: 'Pass', 'matching-failure': 'Matching failure', failure: 'Other failure',
  unverified: 'Unverified', inconsistent: 'Inconsistent',
};
const caseName = { scenario: 'Scenario', control: 'Control' };

function Source({ url, label }: { url: string; label: string }) {
  const [failed, setFailed] = useState(false);
  return <button type="button" className="plain" onClick={() => openLink(url).catch(() => setFailed(true))}>
    {failed ? 'Unable to open source' : label}
  </button>;
}

function Matrix({ rows, plan, title }: { rows: Result[]; plan: TestPlan; title: string }) {
  return <section className="matrix">
    <h3>{title}</h3>
    <table>
      <thead><tr><th>Check</th>{roles.map(role => <th key={role}>{fields[role]}
        <code title={plan[role]}>{plan[role].slice(0, 9)}</code></th>)}</tr></thead>
      <tbody>{cases.map(test => <tr key={test}><th scope="row">{caseName[test]}</th>
        {roles.map(role => {
          const outcome = outcomeOf(rows, role, test);
          return <td key={role} data-outcome={outcome}>{outcomes[outcome]}</td>;
        })}</tr>)}</tbody>
    </table>
    <p role="status">{title.startsWith('Reported') ? 'Developer report · ' : ''}{verdict(rows)}</p>
    {!!rows.length && <details><summary>Inspect results ({rows.length})</summary>
      {rows.map((r, i) => <div className="resultLine" key={i}>
        <span>{plan[r.role]} · {caseName[r.test]} · {outcomes[r.outcome]} · {r.detail}
          {r.at && <time> {new Date(r.at).toLocaleString()}</time>}</span>
        {r.url && <Source url={r.url} label="Open result" />}
      </div>)}</details>}
  </section>;
}

function GithubResults({ data, plan }: { data: GithubEvidence; plan: TestPlan }) {
  const r = data.releases;
  const root = 'https://github.com/' + data.repository;
  return <div>
    <Matrix title="GitHub check runs" rows={data.results} plan={plan} />
    <small>{data.repository} · Read {new Date(data.fetchedAt).toLocaleString()}</small>
    {data.gaps.map(gap => <p key={gap}>{gap}</p>)}
    <details><summary>Changes since last good build · {r.comparison} · {r.commits.length} commits</summary>
      <Source label="Review comparison" url={root + '/compare/' + plan.baseline + '...' + plan.affected} />
      {r.commits.map(sha => <Source key={sha} url={root + '/commit/' + sha} label={sha} />)}
    </details>
    <details><summary>Affected deployment history · {r.coverage}</summary>
      {r.deployments.length === 0 && <p>No matching status evidence available.</p>}
      {r.deployments.map((event, i) => <p key={i}>#{event.id} · {event.state} · {event.at}</p>)}
      <small>Deployment events alone cannot identify the version that served a specific request.</small>
    </details>
  </div>;
}

export function Regression({ report, context, disabled, onBusy }: {
  report: PanelReport; context: ExperimentContext; disabled: boolean; onBusy: (v: boolean) => void;
}) {
  const [initiallyOpen] = useState(!context.experiment.plan.action);
  const [saved, setSaved] = useState(context);
  const [plan, setPlan] = useState(context.experiment.plan);
  const [example, setExample] = useState<Result[]>();
  const [followGithub, setFollowGithub] = useState(false);
  const [github, setGithub] = useState<GithubEvidence>();
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const dirty = (Object.keys(fields) as (keyof TestPlan)[]).some(k => plan[k] !== saved.experiment.plan[k]);
  const blocked = blockedReason(report);
  const handoff = [
    example && 'Synthetic checkout example — ' + verdict(example),
    github && 'Public GitHub checks — ' + verdict(github.results),
    saved.experiment.manual.length > 0 && 'Developer observations (unverified) — ' + verdict(saved.experiment.manual),
  ].filter(Boolean).join('\n');
  useEffect(() => {
    setGithub(undefined);
    setExample(undefined);
    setSaved(context);
    setMessage('');
    // Refresh only after the viewer has opted into GitHub for this exact saved brief.
    if (!followGithub || dirty || blocked) return;
    setWorking(true);
    let cancelled = false;
    setMessage('Refreshing GitHub checks…');
    timed(importGithub(context.version, context.experiment.plan)).then(result => {
      if (!cancelled) { setWorking(false); setGithub(result); setMessage(''); }
    }).catch(() => {
      if (!cancelled) { setWorking(false); setMessage('GitHub refresh unavailable. Retry the import.'); }
    });
    return () => { cancelled = true; setWorking(false); };
  }, [context]);
  async function perform(operation: 'save' | 'manual' | 'github' | 'example', form?: HTMLFormElement) {
    let clean: TestPlan;
    let manual: Result | undefined;
    try {
      clean = validatePlan(plan);
      if (form) manual = validateManual(Object.fromEntries(new FormData(form)));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Check your inputs.');
      return;
    }
    onBusy(true);
    setWorking(true);
    setMessage('');
    try {
      if (operation === 'example') {
        setExample((await import('./checkoutExperiment')).runExample(report, clean));
      } else if (operation === 'github') {
        setGithub(undefined);
        setGithub(await timed(importGithub(saved.version, clean)));
        setFollowGithub(true);
      } else {
        const result = await timed(saveExperiment(saved, clean, manual));
        setSaved(result);
        setPlan(result.experiment.plan);
        setMessage(manual ? 'Developer observation saved.' : 'Private test brief saved.');
        form?.reset();
      }
    } catch {
      setMessage(operation === 'example' ? 'Reset the release demo to run the original checkout test.'
        : 'Unable to confirm the result. Check the issue, permissions and connection, then re-run.');
    } finally { onBusy(false); setWorking(false); }
  }

  return <section className="card regression">
    <h2><FlaskConical />Regression test</h2>
    {blocked ? <p>{blocked}</p> : <>
      <p>{plan.action && plan.condition && plan.alternative
        ? 'Repeat “' + plan.action + '” with “' + plan.condition + '” and “' + plan.alternative + '”. Keep constant: ' + plan.fixed
        : 'Describe what happened just before failure. Choose a control that changes only one condition.'}</p>
      <details open={initiallyOpen}>
        <summary>Prepare or edit test brief</summary>
        {demo ? <small>Local sample · Synthetic data only</small> :
          <Source url={'/browse/' + report.issueKey} label={'Initial values from ' + report.issueKey + ' · review before saving'} />}
        <p>Use sanitized values. For GitHub, specify three full lowercase commit SHAs. Test ID, revision, environment and signature accept letters, numbers, dots, hyphens and underscores.</p>
        <fieldset disabled={disabled || working}>
          {(Object.keys(fields) as (keyof TestPlan)[]).map(key => <label key={key}>{fields[key]}
            <input value={plan[key]} maxLength={240} onChange={event => {
              setPlan({ ...plan, [key]: event.target.value });
              setFollowGithub(false); setGithub(undefined); setExample(undefined); setMessage('');
            }} />
          </label>)}
        </fieldset>
        {dirty && !!saved.experiment.manual.length && <p role="alert">Saving changed inputs clears earlier manual observations for this brief.</p>}
        <div className="actions">
          <button disabled={disabled || working} onClick={() => setPlan(saved.experiment.plan)}>Discard edits</button>
          <button className="primary" disabled={disabled || working} onClick={() => perform('save')}>Save private brief</button>
        </div>
      </details>
      {!dirty && <>
        {demo && report.investigation && <button className="primary" disabled={disabled || working} onClick={() => perform('example')}>Run checkout example</button>}
        {!demo && (report.gitCheck?.provider === 'github' && report.gitCheck.repository && roles.every(r => shaPattern.test(plan[r])) ?
          <button disabled={disabled || working} onClick={() => perform('github')}>Import GitHub evidence</button>
          : <small>Connect a public GitHub repository and save three full commit SHAs to import checks.</small>)}
        {example && <Matrix rows={example} plan={plan} title="Local checkout example · synthetic data" />}
        {github && <GithubResults data={github} plan={plan} />}
        {!!saved.experiment.manual.length && <Matrix title="Reported by developer · unverified links" rows={saved.experiment.manual} plan={plan} />}
        {handoff && <CommentReview label="handoff" issueKey={report.issueKey} suggestion={handoff}
          revision={saved.version} disabled={disabled || working} onBusy={onBusy} />}
        <details>
          <summary>Record test result</summary>
          <form onSubmit={e => {e.preventDefault(); void perform('manual', e.currentTarget);}}>
            <fieldset disabled={disabled || working}>
              <label>Version<select name="role">{roles.map(r => <option key={r} value={r}>{fields[r]} · {plan[r]}</option>)}</select></label>
              <label>Case<select name="test">{cases.map(c => <option key={c} value={c}>{caseName[c]}</option>)}</select></label>
              <label>Outcome<select name="outcome" required defaultValue=""><option value="">Select result</option>
                <option value="pass">Pass</option><option value="matching-failure">Matching failure</option><option value="failure">Other failure</option>
              </select></label>
              <label>HTTPS result link<input name="url" type="url" required placeholder="No secrets or query string" /></label>
            </fieldset>
            <button disabled={disabled || working}>Save developer observation</button>
          </form>
        </details>
      </>}
      {dirty && <p>Save the edited brief before recording results.</p>}
      <p role="status">{working ? 'Checking evidence…' : message}</p>
      <small>Private to you. A passing test covers only the behavior tested. No release is approved automatically.</small>
    </>}
  </section>;
}
