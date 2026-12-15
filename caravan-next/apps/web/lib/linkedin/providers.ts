'use client';
/**
 * LinkedIn match providers (Dec 15, 2026). Everything that brings people from outside Caravan into People matching goes
 * through this boundary, so core matching (lib/matching.ts) and the UI never call LinkedIn or any lead tool directly.
 * Each provider says whether it may run (and why not) and returns CandidateMatchProfile records, scored with the same rules
 * as Caravan members. No scraping, and no assumption that LinkedIn offers people search: its standard API doesn't.
 *
 *   linkedin_import · the member's OWN connections file (LinkedIn › Settings › Data privacy › Get a copy of your data ›
 *                     Connections). Read on this device, kept on this device under their account, removable any time.
 *   linkedin_oauth  · "Sign in with LinkedIn" (OpenID Connect) returns only the member's own name and photo, never their
 *                     connections, so it never adds candidates. Kept as a provider so the boundary is complete.
 *   compleadly      · CompLeadly, a third-party lead tool. OFF unless all of: the build flag NEXT_PUBLIC_COMPLEADLY=1, a
 *                     Caravan server proxy configured in NEXT_PUBLIC_COMPLEADLY_PROXY (the key lives on that server, never
 *                     here), the member's own consent on this device, and the rate limit. Not configured today.
 *   partner         · an approved partner or opt-in directory: any fetcher registered with registerPartner().
 */
import { accessToken, getSession } from '@/lib/auth';
import type { CandidateMatchProfile, CandidateSource } from '@/lib/matching';

export interface ProviderContext { userId: string | null; query: string; city: string | null; remote: boolean }
export interface ProviderStatus { enabled: boolean; reason: string }
export interface LinkedInMatchProvider {
  id: CandidateSource; label: string;
  status(ctx: ProviderContext): ProviderStatus;
  fetchCandidates(ctx: ProviderContext): Promise<CandidateMatchProfile[]>;
}

/* ---------------------------------------------------------------- the member's own connections file */

export interface ImportedConnection { first: string; last: string; url: string | null; company: string | null; position: string | null; connectedOn: string | null }
const importKey = (uid: string) => `caravan-next.linkedin-import.v1:${uid}`;

/** Parses LinkedIn's Connections.csv. Email addresses are dropped, never stored. Notes lines before the header are skipped. */
export function parseConnectionsCsv(text: string): ImportedConnection[] {
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const h = rows.findIndex(r => r.some(c => /^first name$/i.test(c.trim())) && r.some(c => /^last name$/i.test(c.trim())));
  if (h < 0) throw new Error('not_connections');
  const head = rows[h]!.map(c => c.trim().toLowerCase()), at = (n: string) => head.indexOf(n);
  const [fi, li, ui, ci, pi, di] = [at('first name'), at('last name'), at('url'), at('company'), at('position'), at('connected on')];
  return rows.slice(h + 1).map(r => ({
    first: (r[fi] ?? '').trim(), last: (r[li] ?? '').trim(),
    url: /^https:\/\/(www\.)?linkedin\.com\/in\//.test((r[ui] ?? '').trim()) ? r[ui]!.trim() : null,
    company: (r[ci] ?? '').trim() || null, position: (r[pi] ?? '').trim() || null, connectedOn: (r[di] ?? '').trim() || null,
  })).filter(c => c.first || c.last).slice(0, 5000);
}
export const linkedinImport = {
  get(uid: string): ImportedConnection[] { try { return JSON.parse(localStorage.getItem(importKey(uid)) || '[]'); } catch { return []; } },
  save(uid: string, rows: ImportedConnection[]) { localStorage.setItem(importKey(uid), JSON.stringify(rows)); },
  remove(uid: string) { localStorage.removeItem(importKey(uid)); },
};
const SCHOOLISH = /\b(university|college|institute|school|academy)\b/i;
/** A connection as a candidate. LinkedIn's file has no city, school, major or year: only company and position, used as is. */
export function fromImported(c: ImportedConnection): CandidateMatchProfile {
  const studentAt = c.company && SCHOOLISH.test(c.company) ? c.company : null;
  return {
    key: `li:${c.url ?? `${c.first} ${c.last}`}`, source: 'linkedin_import', name: `${c.first} ${c.last}`.trim(),
    headline: [c.position, c.company].filter(Boolean).join(' at ') || null, city: null, school: studentAt, schoolId: null,
    major: null, gradYear: null, country: null, languages: [], interests: c.position ? [c.position] : [],
    stage: studentAt && /student|intern|research|assistant|candidate/i.test(c.position ?? '') ? 'student' : c.company ? 'professional' : null, url: c.url,
  };
}
export const ConsentedImportProvider: LinkedInMatchProvider = {
  id: 'linkedin_import', label: 'Your LinkedIn connections',
  status: ctx => !ctx.userId ? { enabled: false, reason: 'Sign in to use your LinkedIn connections.' }
    : linkedinImport.get(ctx.userId).length ? { enabled: true, reason: 'From the file you imported, kept on this device.' } : { enabled: false, reason: 'Not imported.' },
  async fetchCandidates(ctx) { return ctx.userId ? linkedinImport.get(ctx.userId).map(fromImported) : []; },
};

/* ---------------------------------------------------------------- Sign in with LinkedIn (no connections) */

export const LinkedInOAuthProvider: LinkedInMatchProvider = {
  id: 'linkedin_oauth', label: 'LinkedIn sign-in',
  status: () => ({ enabled: false, reason: 'Sign in with LinkedIn shares only your own name and photo, not your connections.' }),
  async fetchCandidates() { return []; },
};

/* ---------------------------------------------------------------- CompLeadly, behind a flag, config, consent and a rate limit */

const CL_FLAG = process.env.NEXT_PUBLIC_COMPLEADLY === '1';
const CL_PROXY = (process.env.NEXT_PUBLIC_COMPLEADLY_PROXY || '').replace(/\/$/, '');
const CL_MAX_PER_HOUR = 10;
const clConsentKey = (uid: string) => `caravan-next.compleadly-consent.v1:${uid}`;
const clCallsKey = (uid: string) => `caravan-next.compleadly-calls.v1:${uid}`;
export const compleadly = {
  flagOn: () => CL_FLAG, configured: () => !!CL_PROXY,
  hasConsent: (uid: string) => { try { return localStorage.getItem(clConsentKey(uid)) === '1'; } catch { return false; } },
  setConsent: (uid: string, on: boolean) => { if (on) localStorage.setItem(clConsentKey(uid), '1'); else localStorage.removeItem(clConsentKey(uid)); },
  /** Calls in the last hour, recorded on this device; the proxy enforces its own limit too. */
  recent(uid: string) { try { const t: number[] = JSON.parse(localStorage.getItem(clCallsKey(uid)) || '[]'); return t.filter(x => Date.now() - x < 3_600_000); } catch { return []; } },
};
export function makeCompLeadlyProvider(fetcher: typeof fetch = (...a) => fetch(...a)): LinkedInMatchProvider {
  return {
    id: 'compleadly', label: 'CompLeadly',
    status(ctx) {
      if (!compleadly.flagOn()) return { enabled: false, reason: 'Switched off.' };
      if (!compleadly.configured()) return { enabled: false, reason: 'Not configured.' };
      if (!ctx.userId) return { enabled: false, reason: 'Sign in first.' };
      if (!compleadly.hasConsent(ctx.userId)) return { enabled: false, reason: 'Needs your OK first.' };
      if (compleadly.recent(ctx.userId).length >= CL_MAX_PER_HOUR) return { enabled: false, reason: 'Hourly limit reached. Try again later.' };
      return { enabled: true, reason: 'On, with your OK.' };
    },
    async fetchCandidates(ctx) {
      if (!this.status(ctx).enabled || !ctx.userId) return [];
      localStorage.setItem(clCallsKey(ctx.userId), JSON.stringify([...compleadly.recent(ctx.userId), Date.now()]));
      const t = await accessToken();
      const r = await fetcher(`${CL_PROXY}/candidates`, { method: 'POST', headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) },
        body: JSON.stringify({ query: ctx.query.slice(0, 200), city: ctx.remote ? null : ctx.city }) });
      if (!r.ok) return [];
      const j = await r.json().catch(() => ({})) as { candidates?: Partial<CandidateMatchProfile>[] };
      // Only the shared shape crosses the boundary; anything else the tool returns is dropped.
      return (j.candidates ?? []).slice(0, 50).filter(c => c.name).map((c, i) => ({
        key: `cl:${c.url ?? i}`, source: 'compleadly' as const, name: String(c.name), headline: c.headline ?? null, city: c.city ?? null, school: c.school ?? null, schoolId: null,
        major: c.major ?? null, gradYear: typeof c.gradYear === 'number' ? c.gradYear : null, country: c.country ?? null, languages: c.languages ?? [], interests: c.interests ?? [],
        stage: c.stage ?? null, url: typeof c.url === 'string' && /^https:\/\/(www\.)?linkedin\.com\/in\//.test(c.url) ? c.url : null,
      }));
    },
  };
}
export const CompLeadlyProvider = makeCompLeadlyProvider();

/* ---------------------------------------------------------------- approved partner / opt-in directories */

const partners: LinkedInMatchProvider[] = [];
/** Plugs in an approved partner integration or opt-in profile dataset. None are registered today. */
export function registerPartner(label: string, fetchCandidates: (ctx: ProviderContext) => Promise<CandidateMatchProfile[]>) {
  partners.push({ id: 'partner', label, status: () => ({ enabled: true, reason: 'Opt-in directory.' }), fetchCandidates });
}

export const providers = (): LinkedInMatchProvider[] => [ConsentedImportProvider, LinkedInOAuthProvider, CompLeadlyProvider, ...partners];

/** Every enabled provider's candidates. One failing or slow provider (over 6 s) never blocks the rest. */
export async function gatherExternal(ctx: ProviderContext): Promise<{ candidates: CandidateMatchProfile[]; used: string[] }> {
  const on = providers().filter(p => p.status(ctx).enabled);
  const got = await Promise.all(on.map(p => Promise.race([
    p.fetchCandidates(ctx).catch(() => [] as CandidateMatchProfile[]),
    new Promise<CandidateMatchProfile[]>(r => setTimeout(() => r([]), 6000)),
  ])));
  return { candidates: got.flat(), used: on.map(p => p.label) };
}
export const currentUserId = () => getSession()?.user.id ?? null;
