import { repositoryMessage } from './Repository';
import { useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  FileText,
  GitCommitHorizontal,
  History,
  Layers3,
} from 'lucide-react';
import type { AnalysisResult } from '../../forge/src/types';
import { openLink } from './client';

export function Evidence({
  report,
  configure,
}: {
  report: AnalysisResult;
  configure?: () => void;
}) {
  const { pastIncidents, runbooks, suspectCommits, historyStatus } = report;
  const groups = [
    {
      label: 'Past bugs',
      icon: History,
      empty:
        historyStatus === 'unavailable'
          ? 'Jira history is unavailable. Re-run the analysis to retry.'
          : historyStatus === 'no-keywords'
            ? 'Add descriptive words to the ticket summary.'
            : 'No matching resolved tickets in this project.',
      rows: pastIncidents.map((i) => ({
        key: i.key,
        title: i.summary,
        url: i.url,
        tag: i.status,
        detail: i.resolutionNotes || 'No resolution notes available.',
        caption: 'Resolution · ' + i.resolutionSummary,
      })),
    },
    {
      label: 'Runbooks',
      icon: BookOpen,
      empty: ({
        'no-keywords': 'Add a symptom or component to the summary.',
        'not-connected': 'Connect Confluence to search runbooks.',
        unavailable: 'Runbooks could not be checked. Check access and re-run.',
        partial: 'Only some records could be checked.',
        searched: 'No matching pages found. Try the service name.',
      })[report.runbookStatus ?? 'searched'],
      rows: runbooks.map((r) => ({
        key: '',
        title: r.title,
        url: r.url,
        tag: '',
        detail: r.excerpt || 'Open the page to review recovery steps.',
        caption: 'Confluence · Relevance ' + r.relevanceScore + '/100',
      })),
    },
    {
      label: 'Commits',
      icon: GitCommitHorizontal,
      empty:
        report.gitCheck?.status === 'empty'
          ? 'No commits found in the selected window before ticket creation.'
          : repositoryMessage(report.gitCheck).message,
      rows: suspectCommits.map((c) => ({
        key: c.shortSha,
        title: c.message,
        url: c.url,
        tag: 'Risk ' + c.riskScore,
        detail: [
          c.touchedFiles.join(', ') || 'No file details available.',
          c.riskyPathsMatched.length ? 'High-risk paths: ' + c.riskyPathsMatched.join(', ') : '',
        ].join(' '),
        caption: c.author + ' · ' + new Date(c.committedAt).toLocaleString(),
      })),
    },
  ];
  const [selected, setSelected] = useState(
    Math.max(
      0,
      groups.findIndex((g) => g.rows.length),
    ),
  );
  const group = groups[selected];
  const [error, setError] = useState(false);
  return (
    <section className="card evidence">
      <h2>
        <Layers3 />
        Evidence
      </h2>
      <div className="tabs">
        {groups.map(({ label, icon: Icon, rows }, i) => (
          <button
            key={label}
            aria-pressed={selected === i}
            onClick={() => {
              setSelected(i);
              setError(false);
            }}
          >
            <Icon />
            {label}
            <b>{rows.length}</b>
          </button>
        ))}
      </div>
      {error && <p role="alert">Couldn’t open the source. Check your access and try again.</p>}
      {selected === 1 && report.runbookStatus === 'partial' && !!group.rows.length &&
        <p role="status">Only some records could be checked.</p>}
      {!group.rows.length && (
        <div className="empty">
          <FileText />
          <p>{group.empty}</p>
          {selected === 2 && configure && <button onClick={configure}>Repository settings</button>}
        </div>
      )}
      {group.rows.map((row, i) => (
        <details key={selected + '-' + i} open={i === 0}>
          <summary>
            <span className={'source s' + selected}>
              <group.icon />
            </span>
            <span className="rowtitle">
              {row.key && <strong>{row.key}</strong>}
              {row.title}
            </span>
            {row.tag && <span className={selected === 0 ? 'done' : 'risk'}>{row.tag}</span>}
            <ChevronDown className="chevron" />
          </summary>
          <div className="detail">
            <small>{row.caption}</small>
            <p>{row.detail}</p>
            {row.url && (
              <button
                className="plain"
                onClick={() => openLink(row.url).catch(() => setError(true))}
              >
                {['Open in Jira', 'Open in Confluence', 'View commit'][selected]}
                <ArrowUpRight />
              </button>
            )}
          </div>
        </details>
      ))}
    </section>
  );
}
