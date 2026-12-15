import { useState } from 'react';
import { Check, ListChecks } from 'lucide-react';
import type { CheckAnswer, InvestigationCheck, PanelReport } from '../../forge/src/types';
import { checkState } from '../../forge/src/services/checks';
import { demo, openLink } from './client';
import './plan.css';

const labels = { yes: 'Yes', no: 'No', unsure: 'Not sure', undo: 'Undo' };
const choices = ['yes', 'no', 'unsure'] as const;

export function Plan({ report, disabled, save }: {
  report: PanelReport;
  disabled: boolean;
  save: (check: InvestigationCheck, answer: CheckAnswer) => void;
}) {
  const [failed, setFailed] = useState('');
  const { checks, history } = report;
  const rows = checks.map(check => ({ check, ...checkState(check, history) }));
  const pending = rows.filter(r => !r.answer || r.answer === 'unsure');
  const current = pending.find(r => !r.answer) ?? pending[0];
  function renderRow({ check, answer, stale }: typeof rows[number]) {
    return (
      <article className="guide" key={check.id}>
        <h3>{answer && answer !== 'unsure' && <Check />} {check.title}</h3>
        {check.url && <button className="planSource" onClick={() => {
          if (check.url === '#ticket-details') document.getElementById('ticket-details')?.focus();
          else openLink(check.url!).catch(() => setFailed(check.id));
        }}>{check.link}</button>}
        {failed === check.id && <small role="alert">Unable to open the source.</small>}
        <div className="outcome" role="group" aria-label={check.question}>
          {stale && <p className="missing">Needs recheck · Evidence changed</p>}
          <strong>{check.question}</strong>
          <div>
            {choices.map(choice => <button key={choice} aria-pressed={answer === choice}
              disabled={disabled || report.historyUnavailable || answer === choice}
              onClick={() => save(check, choice)}>{labels[choice]}</button>)}
            {answer && <button disabled={disabled} onClick={() => save(check, 'undo')}>Undo</button>}
          </div>
          {answer && <p role="status">{check.advice[answer]}</p>}
        </div>
      </article>
    );
  }
  const previous = rows.filter(x => x !== current);
  const last = rows.find(r => r.check.id === history[0]?.id);
  return (
    <section className="card plan">
      <h2><ListChecks />Investigation plan <small>{rows.length - pending.length}/{rows.length} checked</small></h2>
      {report.historyUnavailable && <p role="alert">Private checks unavailable. Re-run to retry.</p>}
      {last?.answer && last !== current && <p role="status" className="lastAnswer">
        {last.check.title} · {labels[last.answer]}. {last.check.advice[last.answer]}
        <button className="plain" disabled={disabled} onClick={() => save(last.check, 'undo')}>Undo</button>
      </p>}
      {current ? renderRow(current) : <p role="status">All checks answered. Review the findings before acting.</p>}
      {!!previous.length && <details><summary>Other checks ({previous.length})</summary>
        <div className="guides">{previous.map(renderRow)}</div></details>}
      {!!history.length && <details><summary>Answer history ({history.length})</summary>
        {history.map((event, i) => {
          const item = checks.find(c => c.id === event.id);
          return <p key={i}>{new Date(event.at).toLocaleString()} · {item?.title} · {item?.question} ·
            <strong> {event.answer === 'undo' ? 'Cleared' : labels[event.answer]}</strong>
            {event.revision !== item?.revision && ' · Previous evidence'}</p>;
        })}</details>}
      <p className="sessionNote">{demo ? 'Demo answers saved in this browser.' : 'Private to you in ShipGuard.'} Answers never change Jira or verify a deployment.</p>
    </section>
  );
}
