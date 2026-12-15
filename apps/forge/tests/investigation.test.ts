import { describe, expect, it, vi } from 'vitest';
import { scoreCommit } from '../src/services/gitContext';
import { decideInvestigation, investigateRelease } from '../src/services/investigation';
import { descriptionText } from '../src/services/jiraText';
import { parseIncident, parseReleases, RecordError } from '../src/services/releaseRecord';
import { synthesizeAnalysis } from '../src/services/synthesizer';
import { extractKeywords, runTriageChecks } from '../src/services/triageChecks';

const a = 'a'.repeat(40);
const b = 'b'.repeat(40);
const incident = `HTTP 500 in production
ShipGuard incident v1
service=checkout
environment=production
firstObserved=2026-12-16T09:12:00Z
affectedBuild=181
releaseIssue=SHOP-77`;
const releases = `ShipGuard releases v1
service=checkout
environment=production
baseline=180
coverage=all-traffic
changes=complete-since-baseline
candidate=login|Refresh checkout after login|${a}
candidate=cart|Restore cart at checkout|${b}
build=181|2026-12-16T08:50:00Z|2026-12-16T09:22:00Z|cart
build=182|2026-12-16T09:22:00Z|2026-12-16T10:00:00Z|cart,login`;
const summary = 'Checkout fails after login';
const commits = [
  { sha: a, message: 'Refresh checkout after login', files: ['auth/session.ts', 'auth/refresh.ts'] },
  { sha: b, message: 'Restore cart at checkout', files: ['cart/restore.ts'] },
].map(c => scoreCommit({ ...c, author: 'test', url: '', committedAt: '2026-12-16T09:00:00Z' },
  '2026-12-16T09:30:00Z', [], extractKeywords(summary)));

function decide(bug = incident, record = releases) {
  return decideInvestigation(parseIncident(bug)!, parseReleases(record), commits);
}

describe('release evidence', () => {
  it('sets aside the stronger text match before verdict, evidence and plan', () => {
    const params = {
      issueKey: 'SHOP-142', suspectCommits: commits, runbooks: [], pastIncidents: [],
      triage: runTriageChecks(summary, incident + '\n\nSteps to reproduce: sign in. Error at cart.ts:42'),
    };
    expect(commits.map(c => c.riskScore)).toEqual([95, 45]);
    expect(synthesizeAnalysis(params)).toMatchObject({ verdict: 'BLOCK', evidencePoints: { git: 38 } });
    const result = synthesizeAnalysis({ ...params, investigation: decide() });
    expect(result).toMatchObject({
      verdict: 'WARN', evidencePoints: { git: 18 }, suspectCommits: [{ sha: b }],
      investigation: { active: [{ id: 'cart' }], setAside: [{ id: 'login' }] },
    });
    expect(result.fixPlan[0]).toContain('Restore cart');
    expect(result.likelyCause).not.toContain('login');
    expect(commits.length).toBe(2);
  });
  it('keeps missing changes unresolved on partial inventories', () => {
    const result = decide(incident, releases.replace('complete-since-baseline', 'partial'));
    expect(result.active.map(c => c.state)).toEqual(['present', 'unknown']);
    expect(result.setAside).toEqual([]);
  });
  it('uses the later build at the exact boundary with an offset timestamp', () => {
    const later = incident.replace('09:12:00Z','14:52:00+05:30').replace('181','182');
    expect(decide(later).active.map(c => c.id)).toEqual(['login', 'cart']);
  });
  it.each([
    [incident.replace('09:12','09:25'), releases, 'conflict'],
    [incident, releases.replace('09:22:00Z|2026', '09:10:00Z|2026'), 'conflict'],
    [incident.replace('09:12','07:12'), releases, 'unknown'],
    [incident, releases.replace('production','staging'), 'unknown'],
    [incident, releases.replace('checkout','payment'), 'unknown'],
    [incident, releases.replace('all-traffic','partial'), 'unknown'],
    [incident, releases.replace('coverage=all-traffic\n',''), 'unknown'],
  ])('does not exclude on inconsistent or insufficient evidence %#', (bug, record, status) => {
    expect(decide(bug, record)).toMatchObject({ status, setAside: [] });
  });
  it('has a next check even when all candidates are absent', () => {
    expect(decide(incident, releases.replace('|cart\n','|none\n')).question).toContain('configuration');
  });
  it.each(['2026-02-30T12:30:00Z', '2026-12-16T09:12:00', 'invalid'])('rejects invalid time %s', value => {
    expect(() => parseIncident(incident.replace('2026-12-16T09:12:00Z', value))).toThrow(RecordError);
  });
  it.each([
    releases.replace('|cart\n','|\n'), releases.replace('|cart\n','|missing\n'),
    releases.replace('candidate=cart','candidate=login'), releases.replace(a,'a1b2c3d'),
    releases.replace('build=182','build=181'), releases + '\ncoverage=partial',
  ])('rejects ambiguous or malformed records %#', value => {
    expect(() => parseReleases(value)).toThrow(RecordError);
  });
  it('preserves Jira lines, ending the block on a blank line', () => {
    const text = descriptionText({ type: 'doc', content: [
      { type: 'paragraph', content: [{ text: 'Issue' }, { type: 'hardBreak' }, { text: 'Details' }] },
      { type: 'codeBlock', content: [{ text: incident }] }, { type: 'paragraph' },
      { type: 'paragraph', content: [{ text: 'Extra context' }] },
    ] });
    expect(text.startsWith('Issue\nDetails\n')).toBe(true);
    expect(parseIncident(text)).toEqual(parseIncident(incident));
  });
  it('never follows invalid, cross-project or recursive references', async () => {
    const read = vi.fn();
    for (const key of ['OTHER-1', 'SHOP-142', 'SHOP-1?extra']) {
      expect(await investigateRelease(incident.replace('SHOP-77',key), 'SHOP-142','SHOP',[],read))
        .toMatchObject({ status: 'invalid' });
    }
    expect(await investigateRelease('Ordinary bug', 'SHOP-142','SHOP',[],read)).toBeUndefined();
    expect(read).not.toHaveBeenCalled();
  });
  it('does not treat the prod in reproduce as an environment', () => {
    expect(runTriageChecks('Cart stuck', 'Steps to reproduce: open cart.').completenessScore).toBe(30);
  });
});
