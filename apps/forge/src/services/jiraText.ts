export interface JiraNode {
  type?: string;
  text?: string;
  content?: JiraNode[];
}

export function plainText(node: JiraNode): string {
  if (node.type === 'hardBreak') return '\n';
  if (node.text) return node.text;
  const text = (node.content ?? []).map(plainText).join('');
  return ['paragraph', 'heading', 'codeBlock'].includes(node.type ?? '') ? text + '\n' : text;
}

export function descriptionText(value: unknown): string {
  if (typeof value === 'string') return value;
  return value && typeof value === 'object' ? plainText(value as JiraNode).trim() : '';
}
