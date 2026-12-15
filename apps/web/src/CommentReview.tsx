import { useRef, useState } from 'react';
import { demo, post, timed } from './client';
import { redactSecrets } from '../../forge/src/services/triageChecks';

export function CommentReview({ issueKey, label, suggestion, revision, disabled, onBusy }: {
  issueKey: string; label: string; suggestion: string; revision: string;
  disabled: boolean; onBusy: (busy: boolean) => void;
}) {
  const [stage, setStage] = useState<'closed' | 'edit' | 'review' | 'sending' | 'unknown' | 'rejected' | 'sent'>('closed');
  const [text, setText] = useState('');
  const facts = JSON.stringify([issueKey, revision, suggestion]);
  const [opened, setOpened] = useState('');
  const request = useRef('');
  const sending = stage === 'sending';
  const stale = opened !== facts;
  const unsafe = !!redactSecrets(text).count;

  async function send() {
    if (sending || disabled || stale || unsafe || !text.trim()) return;
    setStage('sending');
    onBusy(true);
    try {
      // A reload in this tab can recover an uncertain approval without storing comment text.
      if (!request.current) {
        const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([issueKey, label, text])));
        const key = 'shipguard:approval:' + Array.from(new Uint8Array(bytes)).join('.');
        request.current = crypto.randomUUID();
        try {
          request.current = sessionStorage.getItem(key) || request.current;
          sessionStorage.setItem(key, request.current);
        } catch { /* Sandboxed browsers may only support in-memory retries. */ }
      }
      const result = await timed(post(request.current, text));
      setStage(result.posted ? 'sent' : result.rejected ? 'rejected' : 'unknown');
    } catch {
      setStage('unknown');
    } finally {
      onBusy(false);
    }
  }

  if (stage === 'sent' && !stale) return <p role="status" className="success">
    {demo ? 'Demo complete. No comment sent.' : 'Comment confirmed on ' + issueKey}
  </p>;
  if (stage === 'closed' || stage === 'sent') return <button disabled={disabled} onClick={() => {
    setText(suggestion); setOpened(facts); request.current = ''; setStage('edit');
  }}>Review {label}</button>;
  return <div className="editor">
    <label>Comment on {issueKey} under your name
      <textarea rows={5} maxLength={3000} value={text} readOnly={stage !== 'edit'}
        onChange={e => { request.current = ''; setText(e.target.value); }} />
    </label>
    <small>Anyone who can read the issue may see this. Remove private details before sharing.</small>
    {unsafe && <p role="alert">Remove possible credentials.</p>}
    {stale && <p role="alert">Evidence changed. Cancel and review the new draft.</p>}
    {stage === 'unknown' && <p role="alert">Posting unconfirmed. Check the issue before starting another draft.</p>}
    {stage === 'rejected' && <p role="alert">Check your comment permission and the draft.</p>}
    <div className="actions">
      <button disabled={sending} onClick={() => setStage('closed')}>Cancel</button>
      {stage === 'edit' ? <button disabled={disabled || stale || unsafe || !text.trim()}
        onClick={() => setStage('review')}>Review final text</button> : <>
        {stage !== 'unknown' && <button disabled={sending} onClick={() => setStage('edit')}>Edit</button>}
        <button className="primary" disabled={disabled || stale || sending} onClick={send}>
          {sending ? 'Posting…' : stage === 'unknown' ? 'Retry same approval' : demo ? 'Simulate post' : 'Post to ' + issueKey}
        </button>
      </>}
    </div>
  </div>;
}
