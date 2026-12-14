import { useState } from 'react';
import {
  ArrowUpRight,
  ArrowDown,
  Check,
  ListChecks,
  BookOpen,
  History,
  GitCommitHorizontal,
  MessageSquare,
  Search,
} from 'lucide-react';
import type { AnalysisResult } from '../../forge/src/types';
import { openLink } from './client';
import './plan.css';

type Step = {
  icon: typeof BookOpen;
  label: string;
  title: string;
  url?: string;
  instructions: string[];
  question: string;
  yes: string;
  no: string;
  unsure: string;
};

function stepsFor({
  issueKey,
  summary,
  suspectCommits,
  pastIncidents,
  runbooks,
  triage,
}: AnalysisResult) {
  const steps: Step[] = [];
  const change = suspectCommits.find((c) => (c.keywordHits ?? 0) > 0 || c.riskyPathsMatched.length);
  const incident = pastIncidents[0];
  const doc = runbooks[0];
  const error = triage.redactedText?.match(/\bHTTP\s*[: -]?\s*([45]\d\d)\b/i)?.[1];
  const symptom = error ? 'HTTP ' + error : 'the reported error';
  if (change)
    steps.push({
      icon: GitCommitHorizontal,
      label: 'Open commit',
      url: change.url,
      title: 'Inspect commit ' + change.shortSha,
      instructions: [
        change.url
          ? 'Read the changed lines in ' +
            (change.riskyPathsMatched[0] || change.touchedFiles[0] || 'the affected files') +
            '.'
          : 'Find ' + change.shortSha + ' in your repository and open its changed files.',
        'Check the deployment history. Was this version live when the error first appeared?',
      ],
      question: 'Did the deployed change touch the failing feature?',
      yes: 'Test the same steps before and after the change in a test environment.',
      no: 'Set this commit aside and check other changes that were live.',
      unsure: 'Ask the release owner which version was running.',
    });
  if (incident)
    steps.push({
      icon: History,
      label: 'Open ' + incident.key,
      url: incident.url || '/browse/' + incident.key,
      title: 'Compare with ' + incident.key,
      instructions: [
        'Open the past Jira ticket “' + incident.summary + '”.',
        'Read the comments and resolution. Compare the action that failed and the error with ' +
          issueKey +
          '.',
      ],
      question: 'Do both tickets describe the same failure?',
      yes: 'Check whether the previous fix is already in the affected version.',
      no: 'Keep the two issues separate. Look for a closer match under Past bugs.',
      unsure: 'Look for an error code or log entry in the older ticket.',
    });
  if (doc) {
    const checkout =
      /checkout/i.test(summary || '') && /log[ -]?in|sign[ -]?in/i.test(summary || '');
    steps.push({
      icon: BookOpen,
      label: 'Open runbook',
      url: doc.url,
      title: 'Check the Confluence runbook',
      instructions: [
        'Open “' + doc.title + '” in Confluence.',
        'Find the troubleshooting steps. Look for ' + symptom + ' or the action that failed.',
        checkout
          ? 'In a test account, sign in and open checkout without paying. Compare what happens with the guide.'
          : 'Compare the guide’s symptoms with the steps and logs in ' + issueKey + '.',
      ],
      question: 'Does the guide describe the failure in ' + issueKey + '?',
      yes: 'Note which check matched and the result you observed. Verify the cause before applying a fix.',
      no: 'Skip this guide’s fix. Try another page under Runbooks below.',
      unsure:
        'Ask for the exact error and when it appears. If the page is restricted, request access in Confluence.',
    });
  }
  if (triage.missingQuestions.length)
    steps.push({
      icon: MessageSquare,
      label: 'Go to ticket details',
      title: 'Fill in missing details',
      instructions: [
        'Check what’s missing in ' + issueKey + ' — ' + triage.missingItems.join(', ') + '.',
        'Select Review questions under Ticket details. Edit the draft before posting it to Jira.',
      ],
      question: 'Do you have the missing details?',
      yes: 'Add the details to the ticket description and re-run the analysis.',
      no: 'Wait for the reporter to reply, then update the ticket.',
      unsure: 'Review the latest Jira comments before asking again.',
    });
  if (!steps.length)
    steps.push({
      icon: Search,
      title: 'Reproduce the failure',
      label: 'Open ' + issueKey,
      url: '/browse/' + issueKey,
      instructions: [
        'Repeat the reported steps in a test environment.',
        'Compare the error and timestamp with service logs.',
      ],
      question: 'Can you reproduce the same error?',
      yes: 'Record the steps and a sanitized log excerpt in Jira.',
      no: 'Compare the test version and environment with the reporter’s.',
      unsure: 'Ask for the exact steps and time of failure.',
    });
  return steps;
}

const options = { yes: 'Yes', no: 'No', unsure: 'Not sure' };
type Answer = keyof typeof options;
export function Plan({ report }: { report: AnalysisResult }) {
  const steps = stepsFor(report);
  const [answers, setAnswers] = useState<Record<number, Answer | undefined>>({});
  const [failed, setFailed] = useState<number>();
  const count = Object.values(answers).filter((a) => a && a !== 'unsure').length;
  return (
    <section className="card plan">
      <h2>
        <ListChecks />
        Suggested fix plan
        <small aria-live="polite">
          {count}/{steps.length} checked
        </small>
      </h2>
      <div className="guides">
        {steps.map(({ icon: Icon, ...step }, i) => {
          const answer = answers[i];
          const done = answer && answer !== 'unsure';
          return (
            <article key={i} className="guide">
              <h3>
                <span className={done ? 'finished' : ''} aria-label={'Step ' + (i + 1)}>
                  {done ? <Check /> : i + 1}
                </span>
                {step.title}
              </h3>
              <button
                className="planSource"
                onClick={async () => {
                  setFailed(undefined);
                  if (!step.url) {
                    document.getElementById('ticket-details')?.focus();
                    return;
                  }
                  try {
                    await openLink(step.url);
                  } catch {
                    setFailed(i);
                  }
                }}
              >
                <Icon />
                {step.label}
                {step.url ? <ArrowUpRight /> : <ArrowDown />}
              </button>
              {failed === i && (
                <p role="alert">Couldn’t open the page. Check your access and try again.</p>
              )}
              <ol>
                {step.instructions.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ol>
              <div className="outcome" role="group" aria-label={step.question}>
                <strong>{step.question}</strong>
                <div>
                  {(Object.keys(options) as Answer[]).map((key) => (
                    <button
                      key={key}
                      aria-pressed={answer === key}
                      onClick={() =>
                        setAnswers({ ...answers, [i]: answer === key ? undefined : key })
                      }
                    >
                      {options[key]}
                    </button>
                  ))}
                </div>
                <p role="status">{answer && step[answer]}</p>
              </div>
            </article>
          );
        })}
      </div>
      <p className="sessionNote">
        Answers stay in this view until you reload or re-run analysis. They won’t update Jira.
      </p>
    </section>
  );
}
