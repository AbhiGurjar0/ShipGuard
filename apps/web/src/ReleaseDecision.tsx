import { useState } from 'react';
import type { Investigation } from '../../forge/src/types';
import { openLink } from './client';

const headings = {
  matched: 'Check the affected build',
  partial: 'Change list incomplete',
  conflict: 'Conflicting release details',
  invalid: 'Check the record format',
  unknown: 'More release evidence needed',
};

export function ReleaseDecision({ decision }: { decision: Investigation }) {
  const { incident, source, status, question, active, setAside } = decision;
  const [utc, setUtc] = useState(true);
  const [failed, setFailed] = useState(false);
  return (
    <section className="card release" aria-label="Release investigation">
      <h2>{headings[status]}</h2>
      <p role="status">{question}</p>
      {incident && <>
        <div className="timeHeading">
          <strong>{incident.service} · {incident.environment}</strong>
          <button aria-pressed={!utc} onClick={() => setUtc(!utc)}>{utc ? 'Show local time' : 'Show UTC'}</button>
        </div>
        <ol className="releaseTimes">
          {[
            ...(decision.builds ?? []).map(b => ({
              at: b.start, id: b.version, label: 'Build ' + b.version, end: b.end,
              changes: b.included.map(id => [...active, ...setAside].find(c => c.id === id)?.title ?? id),
            })),
            { at: incident.firstObserved, id: '', label: 'First failure · build ' + incident.affectedBuild, end: '', changes: [] },
          ].sort((a, b) => a.at.localeCompare(b.at)).map(row => {
            const format = (time: string) => new Date(time).toLocaleString(undefined, {
              timeZone: utc ? 'UTC' : undefined, month: 'short', day: 'numeric', year: 'numeric',
              hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short',
            });
            return <li key={row.id} className={row.end ? '' : 'failure'}>
              <time dateTime={row.at}>{format(row.at)}</time>
              {row.end ? <details>
                <summary>{row.label}</summary>
                <p>{row.changes.join(' · ') || 'No changes listed'}</p>
                <small>Until {format(row.end)}</small>
              </details> : <strong>{row.label}</strong>}
              <small>{row.end ? 'Team record · ' + source?.key : 'Reported on this issue'}</small>
            </li>;
          })}
        </ol>
      </>}
      {[...active, ...setAside].map(lead => (
        <div className="releaseLead" key={lead.id}>
          <strong className={lead.state === 'present' ? 'success' : ''}>
            {lead.state === 'present' ? 'Present' : lead.state === 'absent-in-record' ? 'Set aside' : 'Unresolved'}
          </strong>
          <div>{lead.title} {lead.sha && <code>{lead.sha.slice(0, 7)}</code>}
            {lead.reason !== question && <small>{lead.reason}</small>}
          </div>
        </div>
      ))}
      {source && <div className="actions">
        <small>Team-reported release history</small>
        {source.url ? <button className="plain" onClick={() => openLink(source.url).catch(() => setFailed(true))}>
          Open {source.key}
        </button> : <small>{source.key} · Sample</small>}
      </div>}
      {failed && <p role="alert">Couldn’t open the release record.</p>}
    </section>
  );
}
