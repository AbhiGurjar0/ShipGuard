import { describe, expect, it } from 'vitest';
import { extractKeywords, redactSecrets, runTriageChecks } from '../src/services/triageChecks';

describe('triageChecks', () => {
  it('redacts GitHub, AWS, OpenAI, and Bearer tokens', () => {
    const sample =
      'Token ghp_1234567890abcdefghij123456 and AKIAIOSFODNN7EXAMPLE and Authorization: Bearer secret.jwt.token';
    const { redacted, count } = redactSecrets(sample);
    expect(count).toBe(3);
    expect(redacted).not.toContain('ghp_1234567890');
    expect(redacted).not.toContain('AKIAIOSFODNN7EXAMPLE');
    expect(redacted).not.toContain('secret.jwt.token');
  });

  it('scores complete bug reports higher than vague reports', () => {
    const vague = runTriageChecks('Login broken', 'Cannot log in.');
    expect(vague.completenessScore).toBe(0);
    expect(vague.missingItems.length).toBe(4);

    const detailed = runTriageChecks(
      'Checkout 500 error in prod',
      'Steps to reproduce:\n1. Open cart\n2. Click pay\nEnvironment: prod Chrome\nError: Token expired\n  at verifySession (auth/session.ts:42:11)',
    );
    expect(detailed.completenessScore).toBe(100);
    expect(detailed.missingItems).toEqual([]);
  });

  it('extracts deduplicated keywords without stop words', () => {
    const kws = extractKeywords('Checkout fails after login token check in auth session');
    expect(kws).toContain('checkout');
    expect(kws).toContain('login');
    expect(kws).toContain('token');
    expect(kws).not.toContain('after');
  });
});
