import { useState, type FormEvent } from 'react';
import { ArrowLeft, LockKeyhole, Save } from 'lucide-react';
import type { RepoConfig } from '../../forge/src/types';
import { demo, save, timed } from './client';

export function Settings({
  initial,
  close,
}: {
  initial: RepoConfig;
  close: (saved?: RepoConfig) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [provider, setProvider] = useState(initial.provider);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (key: string) => String(data.get(key) ?? '').trim();
    setBusy(true);
    setError(false);
    try {
      const saved = await timed(
        save({
          provider,
          owner: field('owner'),
          repo: field('repo'),
          token: field('token'),
          riskyFolders: field('folders')
            .split(',')
            .map((path) => path.trim())
            .filter(Boolean),
          lookbackHours: Number(field('hours')),
        }),
      );
      close(saved);
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  return (
    <form className="settings card" onSubmit={submit}>
      <button type="button" className="plain" disabled={busy} onClick={() => close()}>
        <ArrowLeft /> Investigation
      </button>
      <h1>Repository settings</h1>
      <p>
        {demo
          ? 'Preview only. Changes last until you reload. The report uses sample data.'
          : 'These settings apply to all projects on this ShipGuard installation.'}
      </p>
      <fieldset disabled={busy}>
        <label>
          Git provider
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value as RepoConfig['provider'])}
          >
            <option value="github">GitHub</option>
            <option value="bitbucket">Bitbucket</option>
          </select>
        </label>
        <div className="pair">
          <label>
            {provider === 'github' ? 'Owner or organization' : 'Workspace'}
            <input
              name="owner"
              defaultValue={initial.owner}
              required
              pattern="[^/\s]+"
              placeholder="acme"
            />
          </label>
          <label>
            Repository
            <input
              name="repo"
              defaultValue={initial.repo}
              required
              pattern="[^/\s]+"
              placeholder="checkout"
            />
          </label>
        </div>
        {!demo && (
          <label>
            <span>
              <LockKeyhole /> Read token
            </span>
            <input
              name="token"
              autoComplete="new-password"
              type="password"
              placeholder={
                initial.token
                  ? 'Leave blank to keep saved token'
                  : 'Optional for public repositories'
              }
            />
          </label>
        )}
        <label>
          High-risk paths
          <input
            name="folders"
            defaultValue={initial.riskyFolders.join(', ')}
            placeholder="auth/, billing/"
          />
          <small>Separate paths with commas. Leave blank to restore defaults.</small>
        </label>
        <label>
          Hours before ticket creation
          <input
            type="number"
            required
            min="1"
            step="1"
            name="hours"
            defaultValue={initial.lookbackHours}
          />
        </label>
        {error && <p role="alert">Couldn’t confirm the save. Check your settings and try again.</p>}
        <div className="actions">
          <button type="button" onClick={() => close()}>
            Cancel
          </button>
          <button className="primary">
            <Save />
            {busy ? 'Saving…' : 'Save & re-run'}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
