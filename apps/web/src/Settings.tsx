import { Repository } from './Repository';
import { useState, type FormEvent } from 'react';
import { ArrowLeft, Save } from 'lucide-react';
import type { RepoConfig, GitCheck } from '../../forge/src/types';
import { demo, save, timed, testRepository } from './client';

export function Settings({
  initial,
  close,
}: {
  initial: RepoConfig;
  close: (saved?: RepoConfig) => void;
}) {
  const [busy, setBusy] = useState<'test' | 'save'>();
  const [checked, setChecked] = useState<GitCheck>();
  const [error, setError] = useState(false);
  const [provider, setProvider] = useState(initial.provider);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (key: string) => String(data.get(key) ?? '').trim();
    const testing = (event.nativeEvent as SubmitEvent).submitter?.id === 'test-repository';
    setBusy(testing ? 'test' : 'save');
    setChecked(undefined);
    setError(false);
    try {
      const draft = {
        provider,
        owner: field('owner'),
        repo: field('repo'),
        riskyFolders: field('folders')
          .split(',')
          .map((path) => path.trim())
          .filter(Boolean),
        lookbackHours: Number(field('hours')),
      };
      if (testing) {
        setChecked(await timed(testRepository(draft)));
      } else close(await timed(save(draft)));
    } catch {
      setError(true);
    } finally {
      setBusy(undefined);
    }
  }
  return (
    <form
      className="settings card"
      onSubmit={submit}
      onChange={() => {
        setChecked(undefined);
        setError(false);
      }}
    >
      <button type="button" className="plain" disabled={!!busy} onClick={() => close()}>
        <ArrowLeft /> Investigation
      </button>
      <h1>Repository settings</h1>
      <p>
        {demo
          ? 'Preview only. Changes last until you reload. The report uses sample data.'
          : 'Project admins can connect a public repository for this Jira project. Private Git access is disabled.'}
      </p>
      <fieldset disabled={!!busy}>
        <label>
          Git provider
          <select
            value={provider}
            onChange={(e) => {
              setProvider(e.target.value as RepoConfig['provider']);
            }}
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
            min="1" max="8760"
            step="1"
            name="hours"
            defaultValue={initial.lookbackHours}
          />
        </label>
        {checked && <Repository check={checked} />}
        {error && <p role="alert">Request failed. Check your settings and try again.</p>}
        <div className="actions">
          <button type="button" onClick={() => close()}>
            Cancel
          </button>
          <button type="submit" id="test-repository">
            {busy === 'test' ? 'Testing…' : 'Test connection'}
          </button>
          <button className="primary">
            <Save />
            {busy === 'save' ? 'Saving…' : 'Save & re-run'}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
