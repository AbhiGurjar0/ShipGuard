import type { AnalysisResult, RepoConfig } from '../../forge/src/types';

export const demo =
  import.meta.env.DEV &&
  window.self === window.top &&
  ['localhost', '127.0.0.1'].includes(location.hostname);
const bridge = demo ? null : import('@forge/bridge');
export const config = async () =>
  demo ? (await import('./demo')).settings : (await bridge!).invoke<RepoConfig>('getConfig');
export const analyze = async (forceRefresh: boolean) =>
  demo
    ? (await import('./demo')).sample()
    : (await bridge!).invoke<AnalysisResult>('analyzeIssue', { forceRefresh });
export const save = async (value: RepoConfig) =>
  demo
    ? (await import('./demo')).update(value)
    : (await bridge!).invoke<RepoConfig, RepoConfig>('saveConfig', { ...value });
export const post = async (issueKey: string, questions: string[]) =>
  demo
    ? { posted: true }
    : (await bridge!).invoke<{ posted: boolean }>('postClarification', { issueKey, questions });
export async function openLink(url: string) {
  if (!url.startsWith('https://') && !/^\/(browse|wiki)\//.test(url)) throw new Error();
  if (demo) window.open(url, '_blank', 'noopener,noreferrer');
  else await (await bridge!).router.open(url);
}
export async function timed<T>(task: Promise<T>): Promise<T> {
  let timer: number | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('Timed out')), 30000);
      }),
    ]);
  } finally {
    window.clearTimeout(timer);
  }
}
