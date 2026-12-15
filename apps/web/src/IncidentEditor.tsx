import { useState } from 'react';
import type { PanelReport } from '../../forge/src/types';
import { parseIncident } from '../../forge/src/services/releaseRecord';
import { validatedBlock } from '../../forge/src/services/incidentEdit';
import { demo } from './client';

const names = {
  service: 'Service',
  environment: 'Environment',
  firstObserved: 'First failure (ISO time with zone)',
  affectedBuild: 'Affected build',
  releaseIssue: 'Release issue key',
};

function initial(report: PanelReport) {
  const empty = { service: '', environment: '', firstObserved: '', affectedBuild: '', releaseIssue: '' };
  try {
    const incident = report.editorIncident ?? parseIncident(report.triage.redactedText);
    return incident ? { ...incident, releaseIssue: incident.releaseIssue ?? '' } : empty;
  } catch { return empty; }
}

export function IncidentEditor({ report, disabled, save }: {
  report: PanelReport; disabled: boolean; save: (block: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<ReturnType<typeof initial>>();
  const [review, setReview] = useState('');
  const [revision, setRevision] = useState('');
  const [error, setError] = useState('');
  const before = initial(report);
  const current = report.issueRevision ?? '';
  if (demo && !report.investigation) return null;
  if (report.investigation?.status === 'invalid' && !before.service)
    return <p>Correct the malformed block in the Jira description, then re-run.</p>;
  if (!draft) return <button disabled={disabled} onClick={() => {
    setDraft(before); setRevision(current); setReview(''); setError('');
  }}>{report.investigation ? 'Correct details' : 'Add release details'}</button>;
  const stale = revision !== current;
  return <form className="incidentEditor" onSubmit={async event => {
    event.preventDefault();
    setError('');
    if (stale) { setRevision(current); setReview(''); return; }
    if (review) {
      if (await save(review)) setDraft(undefined);
      else setReview('');
      return;
    }
    try {
      const block = ['ShipGuard incident v1', ...Object.entries(draft).map(([k, v]) => k + '=' + v.trim())].join('\n');
      setReview(validatedBlock(block, report.issueKey));
    } catch (e) { setError(e instanceof Error ? e.message : 'Check your entries.'); }
  }}>
    <fieldset disabled={disabled}>
      {(Object.keys(names) as (keyof typeof names)[]).map(k => <label key={k}>{names[k]}
        <input value={draft[k]} required maxLength={80}
          placeholder={k === 'firstObserved' ? '2026-12-16T09:12:00Z' : undefined}
          onChange={e => {setDraft({ ...draft, [k]: e.target.value }); setReview('');}}/>
        {before[k] !== draft[k] && <small>Current · {before[k] || 'Empty'}</small>}
      </label>)}
    </fieldset>
    {stale && <p role="alert">The ticket changed. Compare your edits with the current details before continuing.</p>}
    {error && <p role="alert">{error}</p>}
    {review && !stale && <div><strong>{demo ? 'Save sample in this browser' : 'Update the shared Jira description on ' + report.issueKey}</strong>
      <pre>{review}</pre></div>}
    <div className="actions">
      <button type="button" disabled={disabled} onClick={() => setDraft(undefined)}>Cancel</button>
      <button className="primary" disabled={disabled}>{stale ? 'Review current values' : review ?
        (demo ? 'Save sample' : 'Save to Jira') : 'Preview changes'}</button>
    </div>
  </form>;
}
