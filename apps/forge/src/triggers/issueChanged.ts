import { kvs } from '@forge/kvs';

// Interactive reads always rebuild. Discard any report from older installations.
export async function handler(event: { issue?: { key?: string } }): Promise<void> {
  const key = event?.issue?.key;
  if (key) await kvs.delete('shipguard:analysis:v6:' + key);
}
