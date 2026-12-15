import { describe, expect, it, beforeEach, vi } from 'vitest';
import { desiredBackground, fromDirectory, rankCandidates, resolveLocation, scoreCandidate, type CandidateMatchProfile, type DirectoryRow, type Seeker } from '../lib/matching';
import { fromImported, makeCompLeadlyProvider, parseConnectionsCsv } from '../lib/linkedin/providers';

const own = { device: null, profile: 'Atlanta' };
const me: Seeker = { city: 'Atlanta', school: 'Georgia Institute of Technology', schoolId: 139755, major: 'Computer Science', gradYear: 2027, country: 'India', languages: ['English', 'Hindi'], interests: ['Cricket', 'Hiking'] };
const row = (id: string, x: Partial<DirectoryRow> = {}): DirectoryRow => ({ id, first_name: id, last_name: null, country: null, current_city: null, school: null, school_unitid: null,
  grad_year: null, major: null, avatar_url: null, interests: [], languages: [], verified: false, state: 'none', request_id: null, hidden: false, ...x });

describe('location', () => {
  it('defaults to the member’s own city, never the school', () => {
    expect(resolveLocation('find people', own)).toMatchObject({ mode: 'own', city: 'Atlanta', from: 'profile' });
    expect(resolveLocation('find people', { device: 'Decatur', profile: 'Atlanta' })).toMatchObject({ mode: 'own', city: 'Decatur', from: 'device' });
  });
  it('moves only when the prompt names a place or asks for remote', () => {
    expect(resolveLocation('students in Boston', own)).toMatchObject({ mode: 'prompt', city: 'Boston' });
    expect(resolveLocation('people to meet online', own).mode).toBe('remote');
    expect(resolveLocation('people from India', own).mode).toBe('own');
    expect(resolveLocation('students in Computer Science', own).mode).toBe('own');
  });
  it('a typed place drops people known to live elsewhere', () => {
    const l = resolveLocation('students in Boston', own), w = desiredBackground('students in Boston');
    expect(scoreCandidate(fromDirectory(row('a', { current_city: 'Atlanta' })), me, l, w).meetsAsk).toBe(false);
    expect(scoreCandidate(fromDirectory(row('b', { current_city: null })), me, l, w).meetsAsk).toBe(true);
  });
  it('says so when there is no location at all', () => {
    expect(resolveLocation('find people', { device: null, profile: null }).mode).toBe('unknown');
  });
});

describe('scoring', () => {
  const loc = resolveLocation('find people', own);
  it('ranks close matches first and explains each point', () => {
    const near = fromDirectory(row('a', { current_city: 'Atlanta', school: 'Georgia Institute of Technology', school_unitid: 139755, major: 'Computer Science', grad_year: '2027', interests: ['Cricket'] }));
    const far = fromDirectory(row('b', { current_city: 'Seattle', major: 'Biology' }));
    const [first, second] = rankCandidates([far, near], me, loc, desiredBackground('find people'));
    expect(first!.c.key).toBe('caravan:a');
    expect(first!.reasons).toEqual(expect.arrayContaining(['Near you in Atlanta', 'Same school: Georgia Institute of Technology', 'Same major: Computer Science', 'Both into Cricket']));
    expect(second!.score).toBe(0);
  });
  it('treats asked-for background as a must and missing facts as neutral', () => {
    const w = desiredBackground('people from Nigeria');
    expect(scoreCandidate(fromDirectory(row('x', { country: 'Nigeria' })), me, loc, w)).toMatchObject({ meetsAsk: true });
    expect(scoreCandidate(fromDirectory(row('y', { country: null })), me, loc, w).meetsAsk).toBe(false);
    expect(scoreCandidate(fromDirectory(row('z')), null, loc, desiredBackground('find people'))).toMatchObject({ score: 0, meetsAsk: true });
  });
  it('reads stage, major and year from prospective-student prompts', () => {
    expect(desiredBackground('alumni in data science').stage).toBe('alum');
    expect(desiredBackground('prospective students like me').stage).toBe('prospective');
    expect(desiredBackground('class of 2026 mechanical engineering students').gradYear).toBe(2026);
  });
  it('scores imported LinkedIn people by the same rules, Caravan members first on a tie', () => {
    const li = fromImported({ first: 'Ravi', last: 'K', url: 'https://www.linkedin.com/in/ravi', company: 'Georgia Institute of Technology', position: 'Graduate Research Assistant', connectedOn: null });
    expect(li).toMatchObject({ source: 'linkedin_import', school: 'Georgia Institute of Technology', stage: 'student', city: null });
    const cm = fromDirectory(row('c', { school: 'Georgia Institute of Technology' }));
    const ranked = rankCandidates([li, cm], me, loc, desiredBackground('find people'));
    expect(ranked.map(r => r.c.source)).toEqual(['caravan', 'linkedin_import']);
  });
});

describe('LinkedIn providers', () => {
  beforeEach(() => { const m = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }); });
  it('parses LinkedIn’s Connections.csv, skipping its notes and dropping emails', () => {
    const csv = 'Notes:\n"When exporting, some emails may be missing"\n\nFirst Name,Last Name,URL,Email Address,Company,Position,Connected On\nAsha,"Rao, Jr",https://www.linkedin.com/in/asha,asha@x.com,Emory University,Student,01 Dec 2026\n';
    const [c] = parseConnectionsCsv(csv);
    expect(c).toEqual({ first: 'Asha', last: 'Rao, Jr', url: 'https://www.linkedin.com/in/asha', company: 'Emory University', position: 'Student', connectedOn: '01 Dec 2026' });
    expect(JSON.stringify(c)).not.toMatch(/@/);
    expect(() => parseConnectionsCsv('a,b\n1,2')).toThrow('not_connections');
  });
  it('keeps CompLeadly off without the flag, config and consent, and never calls it', async () => {
    const f = vi.fn();
    const p = makeCompLeadlyProvider(f as never);
    expect(p.status({ userId: 'me', query: 'x', city: null, remote: false })).toEqual({ enabled: false, reason: 'Switched off.' });
    expect(await p.fetchCandidates({ userId: 'me', query: 'x', city: null, remote: false })).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });
  it('runs CompLeadly only with the flag, a proxy, the member’s OK and under the hourly limit; only the shared shape comes back', async () => {
    vi.stubEnv('NEXT_PUBLIC_COMPLEADLY', '1'); vi.stubEnv('NEXT_PUBLIC_COMPLEADLY_PROXY', 'https://proxy.example/cl/');
    vi.resetModules();
    const m = await import('../lib/linkedin/providers');
    const f = vi.fn(async () => Response.json({ candidates: [{ name: 'Lee', city: 'Atlanta', url: 'https://evil.example/x', email: 'lee@x.com' }] }));
    const p = m.makeCompLeadlyProvider(f as never), ctx = { userId: 'me', query: 'q', city: 'Atlanta', remote: false };
    expect(p.status(ctx).reason).toBe('Needs your OK first.');
    m.compleadly.setConsent('me', true);
    const out = await p.fetchCandidates(ctx);
    expect(f).toHaveBeenCalledWith('https://proxy.example/cl/candidates', expect.anything());
    expect(out[0]).toMatchObject({ source: 'compleadly', name: 'Lee', city: 'Atlanta', url: null });
    expect(JSON.stringify(out)).not.toMatch(/lee@x/);
    for (let i = 0; i < 9; i++) await p.fetchCandidates(ctx);
    expect(p.status(ctx).reason).toMatch(/Hourly limit/);
    vi.unstubAllEnvs();
  });
});
