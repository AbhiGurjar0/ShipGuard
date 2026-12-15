import { descriptionText, JiraNode, plainText } from './jiraText';
import { parseIncident } from './releaseRecord';

export function validatedBlock(value: unknown, issueKey: string) {
  if (typeof value !== 'string' || value.length > 800 || !value.startsWith('ShipGuard incident v1\n') ||
      /\n\s*\n/.test(value)) throw new Error('Invalid incident block');
  const incident = parseIncident(value);
  if (!incident?.releaseIssue || incident.releaseIssue === issueKey ||
      incident.releaseIssue.split('-')[0] !== issueKey.split('-')[0])
    throw new Error('Choose a different issue in the same project.');
  return value;
}

// Replace only contiguous plain paragraphs or a code block. Never flatten other Jira content.
export function updatedDescription(original: JiraNode | null, block: string) {
  const doc = original ?? { type: 'doc', version: 1, content: [] };
  if (doc.type !== 'doc' || !Array.isArray(doc.content)) throw new Error('Unsupported Jira description');
  const content = [...doc.content];
  const old = descriptionText(original);
  const previous = parseIncident(old);
  const replacement = { type: 'codeBlock', content: [{ type: 'text', text: block }] };
  if (!previous) {
    content.push({ type: 'paragraph' }, replacement);
  } else {
    const lines = old.split(/\r?\n/);
    const start = lines.findIndex(line => line.trim() === 'ShipGuard incident v1');
    let end = start;
    while (end < lines.length && lines[end].trim()) end++;
    const target = lines.slice(start, end).join('\n').trim();
    const index = content.findIndex(n => plainText(n).trim().startsWith('ShipGuard incident v1'));
    const manual = new Error('Edit the formatted incident block directly in Jira.');
    if (index < 0) throw manual;
    let found = '';
    let cursor = index;
    while (found.trim() !== target) {
      const node = content[cursor++];
      if (!node || !['paragraph', 'codeBlock'].includes(node.type ?? '') ||
        node.content?.some(c => !['text', 'hardBreak'].includes(c.type ?? '') || 'marks' in c)) throw manual;
      found += plainText(node);
      if (!target.startsWith(found.trim())) throw manual;
    }
    content.splice(index, cursor - index, replacement);
  }
  const result = { ...doc, content };
  if (!parseIncident(descriptionText(result))) throw new Error('Invalid updated incident.');
  return result;
}
