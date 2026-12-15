import { TriageChecklist } from '../types';

const SECRET_PATTERNS: RegExp[] = [
  /\bgithub_pat_[\w]{20,}\b/g,
  /\b(?:password|api[_-]?key|access[_-]?token|token|secret)["']?\s*[:=]\s*(?:"[^"\n]+"|'[^'\n]+'|[^\s,;]+)/gi,
  /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bsk-[A-Za-z0-9_-]{20,}\b/g,
  /\bAIza[0-9A-Za-z_-]{35}\b/g,
  /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
  /(Authorization\s*:\s*Bearer\s+)[A-Za-z0-9._-]+/gi,
];

const STACKTRACE_PATTERN =
  /(Traceback \(most recent call last\)|at\s+[\w.$<>]+\s*\([^)]+:\d+:\d+\)|Exception:|Error:\s+.+\n\s+at\s+|\.ts:\d+|\.py", line \d+)/i;

const REPRO_PATTERN =
  /((?:steps to reproduce|repro steps|how to reproduce)[ \t]*(?::|-)?[ \t]*(?:\r?\n[ \t]*)?(?![a-z ]{2,20}:)\w|\b1\.\s+.+\n\s*2\.\s+|expected\b.*\bactual\b)/is;

const ENV_PATTERN =
  /(\benvironment[ \t]*[:=][ \t]*\w+|\b(?:prod|production|staging)\b|browser|chrome|firefox|safari|node\s*v?\d+|os\s*:|macOS|windows|ubuntu|ios|android|version\s*[:=]?\s*v?\d+)/i;

const ERROR_CODE_PATTERN =
  /(\b[45]\d{2}\b|\bERR_[A-Z0-9_]+\b|\bECONNREFUSED\b|\bETIMEDOUT\b|\bHTTP\s+[45]\d{2}\b)/i;

/**
 * Redacts common API keys and bearer tokens before text leaves Jira or enters AI prompts.
 */
export function redactSecrets(input: string): { redacted: string; count: number } {
  let count = 0;
  let redacted = input;
  for (const pattern of SECRET_PATTERNS) {
    redacted = redacted.replace(pattern, (...args) => {
      count += 1;
      // Preserve header prefix for Authorization: Bearer <masked>
      if (args.length > 3 && typeof args[1] === 'string' && args[1].toLowerCase().includes('bearer')) {
        return `${args[1]}[REDACTED]`;
      }
      return '[REDACTED_SECRET]';
    });
  }
  return { redacted, count };
}

/**
 * Extracts significant keywords from a Jira issue summary/description for search queries.
 */
export function extractKeywords(text: string, maxKeywords = 6): string[] {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'after', 'when',
    'fails', 'error', 'issue', 'bug', 'broken', 'cannot', 'cant', 'does',
    'not', 'into', 'onto', 'upon', 'have', 'has', 'been', 'being',
  ]);
  const tokens = redactSecrets(text).redacted.replace(/\[REDACTED(?:_SECRET)?\]/g, " ")
    .toLowerCase()
    .replace(/[^a-z0-9_\-/\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));

  const seen = new Set<string>();
  const result: string[] = [];
  for (const token of tokens) {
    if (!seen.has(token)) {
      seen.add(token);
      result.push(token);
      if (result.length >= maxKeywords) break;
    }
  }
  return result;
}

/**
 * Deterministic ticket completeness & secret-leak validator (no AI required).
 */
export function runTriageChecks(summary: string, description: string): TriageChecklist {
  const combined = `${summary}\n${description}`.trim();
  const { redacted, count } = redactSecrets(combined);

  const hasStacktrace = STACKTRACE_PATTERN.test(redacted);
  const hasReproSteps = REPRO_PATTERN.test(redacted);
  const hasEnvironment = ENV_PATTERN.test(redacted);
  const hasErrorCode = ERROR_CODE_PATTERN.test(redacted);

  let completenessScore = 0;
  if (hasStacktrace) completenessScore += 35;
  if (hasReproSteps) completenessScore += 30;
  if (hasEnvironment) completenessScore += 20;
  if (hasErrorCode) completenessScore += 15;

  const missingItems: string[] = [];
  const missingQuestions: string[] = [];

  if (!hasStacktrace) {
    missingItems.push('Stacktrace / error log');
    missingQuestions.push('Could you share the error log or stacktrace (with any tokens removed)?');
  }
  if (!hasReproSteps) {
    missingItems.push('Steps to reproduce');
    missingQuestions.push('What exact steps reproduce this issue, and what was expected vs actual behavior?');
  }
  if (!hasEnvironment) {
    missingItems.push('Environment / version');
    missingQuestions.push('Which environment (prod/staging), app version, or browser/OS did this occur on?');
  }
  if (!hasErrorCode) {
    missingItems.push('HTTP / error code');
    missingQuestions.push('Did you observe a specific HTTP status code (e.g., 500/403) or error code?');
  }

  return {
    hasStacktrace,
    hasReproSteps,
    hasEnvironment,
    hasErrorCode,
    completenessScore,
    missingItems,
    missingQuestions,
    redactedText: redacted,
    secretsRedactedCount: count,
  };
}
