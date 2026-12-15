/**
 * Official sources for immigration answers (Dec 14, 2026). This list, plus the member's own school's .edu domain looked up
 * server-side from IPEDS, is the ONLY place immigration answers may come from. It is enforced twice, never by the model:
 *  1. the web search tool is locked to these domains (`allowed_domains`), and
 *  2. every source the model cites is re-checked here: https only, host on the list, and every redirect hop on the list.
 * A source that fails either check is dropped; an answer left with no valid source is not shown.
 */

/** U.S. government sites for study, work and immigration status. Subdomains count (studyinthestates.dhs.gov, travel.state.gov). */
export const GOV_DOMAINS = [
  'uscis.gov', 'state.gov', 'dhs.gov', 'ice.gov', 'cbp.gov', 'dol.gov', 'irs.gov', 'ssa.gov',
  'federalregister.gov', 'ecfr.gov', 'justice.gov', 'usa.gov',
] as const;

/** Lower-case host of an https URL, or null for anything else (http, javascript:, malformed, credentials in the URL). */
export function httpsHost(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  return u.hostname.toLowerCase().replace(/\.$/, '');
}

/** True when `host` is one of `domains` or a subdomain of one ("isss.oie.gatech.edu" is on "gatech.edu"; "gatech.edu.evil.com" is not). */
export function onDomains(host: string, domains: readonly string[]): boolean {
  return domains.some(d => host === d || host.endsWith('.' + d));
}

/**
 * A school's official domain from its IPEDS web address: registrable .edu only ("www.gatech.edu" → "gatech.edu",
 * "umich.edu" → "umich.edu"). Anything that isn't .edu returns null, so a school can never widen the list to a non-school site.
 */
export function eduDomain(web: string | null | undefined): string | null {
  const h = String(web || '').trim().toLowerCase().replace(/^https?:\/\//, '').split(/[/?#:]/)[0] ?? '';
  if (!/^[a-z0-9.-]+\.edu$/.test(h)) return null;
  const parts = h.split('.');
  return parts.length >= 2 ? parts.slice(-2).join('.') : null;
}

/** The full allowlist for one member: government sites plus their school's domain, when known. */
export function immigrationDomains(school: string | null): string[] {
  return school ? [...GOV_DOMAINS, school] : [...GOV_DOMAINS];
}

export type HopCheck = 'ok' | 'offsite' | 'gone' | 'unreachable';
type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Follows a cited page's redirects by hand (at most 5 hops). Every hop must stay on the allowlist ("offsite" otherwise); a 404/410
 * is "gone". A site that refuses automated requests or times out is "unreachable": its own address already passed the domain
 * check, so it is kept, but it cannot have redirected anywhere we saw.
 */
export async function checkRedirects(url: string, domains: readonly string[], fetcher: Fetcher = fetch, hops = 5): Promise<HopCheck> {
  let cur = url;
  for (let i = 0; i <= hops; i++) {
    const host = httpsHost(cur);
    if (!host || !onDomains(host, domains)) return 'offsite';
    let r: Response;
    try {
      r = await fetcher(cur, { method: 'GET', redirect: 'manual', headers: { 'user-agent': 'CaravanSourceCheck/1.0 (+official-source verification)' }, signal: AbortSignal.timeout(6000) });
    } catch { return 'unreachable'; }
    if (r.status >= 300 && r.status < 400) {
      const loc = r.headers.get('location');
      if (!loc) return 'unreachable';
      try { cur = new URL(loc, cur).toString(); } catch { return 'offsite'; }
      continue;
    }
    if (r.status === 404 || r.status === 410) return 'gone';
    if (r.status >= 200 && r.status < 300) return 'ok';
    return 'unreachable';
  }
  return 'offsite';   // too many hops: treat as unsafe
}

export interface Source { url: string; title: string; host: string; official: boolean; check?: HopCheck }

/**
 * Keeps only allowlisted, de-duplicated sources whose redirect chain stays on the list. Order is preserved.
 */
export async function validateSources(cands: { url: string; title?: string }[], domains: readonly string[], fetcher: Fetcher = fetch, max = 6): Promise<Source[]> {
  const seen = new Set<string>(), out: Source[] = [];
  const first = cands.filter(c => {
    const host = httpsHost(c.url);
    if (!host || !onDomains(host, domains)) return false;
    const key = c.url.replace(/#.*$/, '');
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).slice(0, max + 4);
  const checks = await Promise.all(first.map(c => checkRedirects(c.url, domains, fetcher)));
  first.forEach((c, i) => {
    const check = checks[i]!;
    if ((check === 'ok' || check === 'unreachable') && out.length < max)
      out.push({ url: c.url, title: (c.title || httpsHost(c.url) || c.url).slice(0, 200), host: httpsHost(c.url)!, official: true, check });
  });
  return out;
}
