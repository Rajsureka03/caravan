// restaurant-promos — Pass 213 (Dec 7, 2026, Raj): live deals + coupon codes for Caravan's restaurant cards.
// Reads only sources the Caravan team added (restaurant_sources), never scrapes from the browser:
//   website    the restaurant's own open site: home page + up to 3 same-site pages whose link text or path says
//              deals / specials / promotions / offers / coupons / happy hour. robots.txt is respected; 8 s timeouts;
//              ≤ 600 KB per page; text only (scripts, styles, nav stripped).
//   instagram  Meta's official Business Discovery API (public Business / Creator accounts only): the last 12 captions.
//              Needs secrets IG_BUSINESS_USER_ID + IG_ACCESS_TOKEN (Caravan's own Instagram business account, set by Raj
//              in Supabase → Edge Functions → Secrets). Missing or refused → the source is marked blocked, nothing breaks.
//   tiktok     TikTok has no API to read another business's posts, so TikTok deals are only the ones the team submits
//              (with the post link as proof). This function never fetches tiktok.com.
// Extraction: rules first (codes, % / $ off, BOGO, happy hour, free item, expiry dates), then, when ANTHROPIC_API_KEY is
// set, an LLM pass that returns strict JSON for the same text (only codes that literally appear in the text are kept).
// Deals already expired are dropped; a deal not seen again on a successful rescan is marked removed; every row carries
// last_checked_at. A promo that exists only as a picture / video (no text code) is kept as media_only with its link.
// Actions (POST JSON):
//   {action:'scan_due'}                       no auth (cron): sources not checked in 12 h, at most 15 per run
//   {action:'scan', restaurant_id}            Caravan team JWT: scan one restaurant now (at most once a minute)
import { createClient } from 'jsr:@supabase/supabase-js@2';

const SB_URL = Deno.env.get('SUPABASE_URL')!, SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, ANON = Deno.env.get('SUPABASE_ANON_KEY') || '';
const IG_USER = Deno.env.get('IG_BUSINESS_USER_ID') || '', IG_TOKEN = Deno.env.get('IG_ACCESS_TOKEN') || '';
const LLM_KEY = Deno.env.get('ANTHROPIC_API_KEY') || '';
const admin = createClient(SB_URL, SRK, { auth: { persistSession: false } });
const UA = 'CaravanDeals/1.0 (+https://caravan.rajsureka03.workers.dev; restaurant deals for students)';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json' } });

export type Deal = { title: string; code: string | null; terms: string | null; expires_at: string | null; media_only: boolean; source_url: string | null };

// ---------- fetching (server side only) ----------
function safeHttps(raw: string): string { try { const u = new URL(raw); if (u.protocol !== 'https:' || /^[\d.]+$/.test(u.hostname) || /(^|\.)(localhost|local|internal)$/.test(u.hostname)) return ''; u.hash = ''; return u.toString(); } catch { return ''; } }
async function getText(url: string, max = 600_000): Promise<{ html: string; url: string } | null> {
  let u = safeHttps(url);
  for (let hop = 0; hop < 4 && u; hop++) {
    const r = await fetch(u, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'manual', signal: AbortSignal.timeout(8000) });
    if (r.status >= 300 && r.status < 400) { const l = r.headers.get('location'); u = l ? safeHttps(new URL(l, u).toString()) : ''; continue; }
    if (r.status === 429 || r.status === 403) throw new Error('blocked:' + r.status);
    if (!r.ok || !/html/i.test(r.headers.get('content-type') || '')) return null;
    const buf = new Uint8Array(await r.arrayBuffer()); return { html: new TextDecoder().decode(buf.slice(0, max)), url: u };
  }
  return null;
}
const robotsCache = new Map<string, string[]>();
async function robotsOk(url: string): Promise<boolean> {
  const u = new URL(url); let dis = robotsCache.get(u.host);
  if (!dis) { dis = [];
    try { const r = await fetch(u.origin + '/robots.txt', { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(5000) });
      if (r.ok) { let on = false; for (const line of (await r.text()).split(/\r?\n/)) { const [k, ...v] = line.split(':'), val = v.join(':').trim();
        if (/^user-agent$/i.test(k.trim())) on = val === '*' || /caravan/i.test(val); else if (on && /^disallow$/i.test(k.trim()) && val) dis.push(val); } } } catch { /* no robots.txt */ }
    robotsCache.set(u.host, dis); }
  return !dis.some(p => u.pathname.startsWith(p));
}
export function pageText(html: string): string {
  return html.replace(/<(script|style|noscript|svg|nav|footer)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|section)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}
function dealLinks(html: string, base: string): string[] {
  const out: string[] = [], host = new URL(base).host;
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = m[1], txt = m[2].replace(/<[^>]+>/g, ' ');
    if (!/(deal|special|promo|offer|coupon|happy[- ]?hour|discount|student)/i.test(href + ' ' + txt)) continue;
    try { const u = new URL(href, base); if (u.host === host && !out.includes(u.toString())) out.push(u.toString()); } catch { /* bad link */ }
    if (out.length >= 3) break;
  }
  return out;
}

// ---------- rule-based extraction ----------
const OFFER = /(\d{1,2}\s?% ?off|\$\s?\d{1,3}(?:\.\d\d)? ?off|bogo|buy one,? get one|half[- ]price|happy hour|free [a-z][a-z ]{2,25}|student (?:discount|deal|special)|\d{1,2} ?% (?:discount|student))/i;
const CODE = /\b(?:promo|coupon|discount|offer)?\s*code[:\s"'“”]*([A-Z0-9][A-Z0-9_-]{2,23})\b|\buse\s+["'“]?([A-Z0-9][A-Z0-9_-]{2,23})["'”]?\s+(?:at checkout|for|to get|when)/g;
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
export function parseExpiry(t: string, now = new Date()): string | null {
  const m1 = /(?:until|thru|through|ends?|expires?|valid (?:until|through)|by)\s+(?:(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?|([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?)/i.exec(t);
  if (!m1) return null;
  let y = now.getFullYear(), mo: number, d: number;
  if (m1[1]) { mo = +m1[1] - 1; d = +m1[2]; if (m1[3]) y = +m1[3] < 100 ? 2000 + +m1[3] : +m1[3]; }
  else { mo = MONTHS.indexOf(m1[4].toLowerCase()); d = +m1[5]; if (m1[6]) y = +m1[6]; if (mo < 0) return null; }
  const dt = new Date(Date.UTC(y, mo, d, 23, 59)); if (isNaN(+dt)) return null;
  if (!m1[3] && !m1[6] && +dt < +now - 60 * 864e5) dt.setUTCFullYear(y + 1);   // "until Jan 5" read in December
  return dt.toISOString();
}
export function extractRules(text: string, sourceUrl: string | null, now = new Date()): Deal[] {
  const out: Deal[] = [], seen = new Set<string>();
  const lines = text.split(/\n|(?<=[.!?])\s+(?=[A-Z])/).map(s => s.trim()).filter(s => s.length >= 8 && s.length <= 400);
  const TERMS = /(dine[- ]in|takeout|valid|min(?:imum)?|excludes?|with (?:student )?id|per (?:person|table|order)|orders? over|mon|tue|wed|thu|fri|sat|sun|expires?|until|through)/i;
  lines.forEach((ln, i) => {
    const next = lines[i + 1] || '', nextOffer = OFFER.test(next) || /\bcode\b/i.test(next);
    const offer = OFFER.exec(ln); CODE.lastIndex = 0; let cm = CODE.exec(ln);
    if (!cm && offer && !nextOffer) { CODE.lastIndex = 0; cm = CODE.exec(next); }   // "20% off everything" / "Code: BITE20" on the next line
    const code = cm ? (cm[1] || cm[2] || '').toUpperCase() : null;
    if (!offer && !code) return;
    if (code && /^(HTTP|HTTPS|WWW|THE|AND|FOR|YOUR|CODE)$/.test(code)) return;
    if (!code && ln.length <= 24 && nextOffer) return;                              // a heading ("Student Special") above the real deal
    const title = (offer ? ln : ('Use code ' + code)).replace(/\s+/g, ' ').slice(0, 140);
    const key = (code || '') + '|' + title.toLowerCase().slice(0, 60); if (seen.has(key)) return; seen.add(key);
    const ctx = nextOffer ? ln : (ln + ' ' + next);
    const terms = TERMS.test(ln) ? ln : (!nextOffer && TERMS.test(next) ? next : null);
    out.push({ title, code: code || null, terms: terms ? terms.slice(0, 380) : null, expires_at: parseExpiry(ctx, now), media_only: false, source_url: sourceUrl });
  });
  // the same code found twice: keep the richer entry
  const byCode = new Map<string, Deal>(); const rest: Deal[] = [];
  for (const d of out) { if (!d.code) { rest.push(d); continue; } const o = byCode.get(d.code); if (!o || d.title.length > o.title.length) byCode.set(d.code, d); }
  out.length = 0; out.push(...byCode.values(), ...rest);
  return out.slice(0, 8);
}
// ---------- optional LLM pass (strict JSON; codes must appear in the text) ----------
async function extractLLM(text: string, sourceUrl: string | null): Promise<Deal[] | null> {
  if (!LLM_KEY || text.length < 40) return null;
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(20000),
      headers: { 'content-type': 'application/json', 'x-api-key': LLM_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: 'claude-haiku-4-5', max_tokens: 800, messages: [{ role: 'user', content:
        'From this restaurant text, list current customer deals as JSON only: {"deals":[{"title":"short offer, e.g. 20% off chili dogs","code":"exact coupon code or null","terms":"conditions or null","expires":"YYYY-MM-DD or null"}]}. Only deals stated in the text; never invent a code. Empty list if none.\n\nTEXT:\n' + text.slice(0, 12000) }] }) });
    if (!r.ok) return null; const d = await r.json(); const raw = (d.content || []).map((c: { text?: string }) => c.text || '').join('');
    const j = JSON.parse((raw.match(/\{[\s\S]*\}/) || ['{}'])[0]);
    return (j.deals || []).slice(0, 8).map((x: Record<string, string>) => {
      const code = x.code && new RegExp('\\b' + String(x.code).replace(/[^A-Za-z0-9_-]/g, '') + '\\b', 'i').test(text) ? String(x.code).toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24) : null;
      const exp = /^\d{4}-\d\d-\d\d$/.test(x.expires || '') ? new Date(x.expires + 'T23:59:00Z').toISOString() : null;
      return { title: String(x.title || '').slice(0, 140), code: code && code.length >= 3 ? code : null, terms: x.terms ? String(x.terms).slice(0, 380) : null, expires_at: exp, media_only: false, source_url: sourceUrl };
    }).filter((x: Deal) => x.title.length >= 4);
  } catch { return null; }
}
async function extract(text: string, url: string | null): Promise<Deal[]> { return (await extractLLM(text, url)) || extractRules(text, url); }

// ---------- sources ----------
async function scanWebsite(url: string): Promise<Deal[]> {
  if (!(await robotsOk(url))) throw new Error('blocked:robots');
  const home = await getText(url); if (!home) throw new Error('unreachable');
  let deals = await extract(pageText(home.html), home.url);
  for (const link of dealLinks(home.html, home.url)) {
    if (!(await robotsOk(link))) continue;
    const pg = await getText(link).catch(() => null); if (!pg) continue;
    deals = deals.concat(await extract(pageText(pg.html), pg.url));
    const imgs = /<img\b[^>]*(alt|title)\s*=\s*["'][^"']*(deal|special|promo|offer|happy hour)[^"']*["']/i.exec(pg.html);
    if (imgs && !deals.some(d => d.source_url === pg.url)) deals.push({ title: 'Specials on the restaurant’s deals page', code: null, terms: 'Shown as a picture on their site; open the page for details.', expires_at: null, media_only: true, source_url: pg.url });
  }
  return deals;
}
async function scanInstagram(handle: string): Promise<Deal[]> {
  if (!IG_USER || !IG_TOKEN) throw new Error('blocked:not_configured');
  const u = `https://graph.facebook.com/v21.0/${IG_USER}?fields=business_discovery.username(${encodeURIComponent(handle)}){media.limit(12){caption,permalink,timestamp,media_type}}&access_token=${encodeURIComponent(IG_TOKEN)}`;
  const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
  if (r.status === 429) throw new Error('blocked:rate_limited');
  if (!r.ok) { let m = ''; try { const e = (await r.json()).error || {}; m = [e.code, e.error_subcode, e.type, String(e.message || '').replace(/access_token=\S+/g, '').slice(0, 140)].filter(Boolean).join(' '); } catch { /* not json */ }
    throw new Error('blocked:' + r.status + (m ? ' ' + m : '')); }   // private / personal accounts, bad token or missing permission: Meta's reason is kept (never the token)
  const d = await r.json(), media = (d.business_discovery && d.business_discovery.media && d.business_discovery.media.data) || [];
  let deals: Deal[] = [];
  for (const m of media) {
    if (!m.timestamp || Date.now() - Date.parse(m.timestamp) > 30 * 864e5) continue;   // last 30 days only
    const cap = String(m.caption || ''); const found = await extract(cap, m.permalink || null);
    if (found.length) deals = deals.concat(found);
    else if (OFFER.test(cap) || /\b(promo(?:tion)? code|coupon|discount|limited[- ]time (?:offer|deal)|deal of the (?:day|week)|\d+ ?% off)\b/i.test(cap)) deals.push({ title: cap.split('\n')[0].slice(0, 120) || 'Special in a recent post', code: null, terms: 'Details are in the post’s picture or video.', expires_at: null, media_only: true, source_url: m.permalink || null });
  }
  return deals;
}

// ---------- store ----------
const fp = async (d: Deal) => { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode((d.code || '') + '|' + d.title.toLowerCase().replace(/\W+/g, ' ').trim().slice(0, 80))); return Array.from(new Uint8Array(h)).slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join(''); };
async function scanSource(src: { id: string; restaurant_id: string; kind: string; value: string }) {
  const now = new Date().toISOString();
  let deals: Deal[] = [], status = 'ok', err: string | null = null;
  try {
    if (src.kind === 'website') deals = await scanWebsite(src.value);
    else if (src.kind === 'instagram') deals = await scanInstagram(src.value);
    else { await admin.from('restaurant_sources').update({ status: 'manual', last_checked_at: now }).eq('id', src.id); return { kind: src.kind, skipped: 'tiktok_manual' }; }
  } catch (e) { const m = String((e as Error).message || e); status = /^blocked/.test(m) ? 'blocked' : 'error'; err = m.slice(0, 200); }
  await admin.from('restaurant_sources').update({ status, last_error: err, last_checked_at: now }).eq('id', src.id);
  if (status !== 'ok') return { kind: src.kind, status, err };
  const live = deals.filter(d => !d.expires_at || Date.parse(d.expires_at) > Date.now());
  const keep: string[] = [];
  for (const d of live) {
    const f = await fp(d); keep.push(f);
    await admin.from('restaurant_promos').upsert({ restaurant_id: src.restaurant_id, source_kind: src.kind, source_url: d.source_url && /^https:\/\//.test(d.source_url) ? d.source_url : null,
      title: d.title, code: d.code, terms: d.terms, expires_at: d.expires_at, media_only: d.media_only, fingerprint: f, status: 'active', origin: 'scan', last_seen_at: now, last_checked_at: now },
      { onConflict: 'restaurant_id,fingerprint' });
  }
  // a scanned deal that is gone from its source now -> removed (team-submitted deals are left alone)
  let q = admin.from('restaurant_promos').update({ status: 'removed', last_checked_at: now }).eq('restaurant_id', src.restaurant_id).eq('source_kind', src.kind).eq('origin', 'scan').eq('status', 'active');
  if (keep.length) q = q.not('fingerprint', 'in', '(' + keep.map(k => '"' + k + '"').join(',') + ')');
  await q;
  await admin.from('restaurant_promos').update({ status: 'expired' }).eq('restaurant_id', src.restaurant_id).lt('expires_at', now).eq('status', 'active');
  return { kind: src.kind, status, found: live.length };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  let body: Record<string, string> = {}; try { body = await req.json(); } catch { /* empty */ }
  if (body.action === 'scan_due') {
    const cutoff = new Date(Date.now() - 12 * 3600e3).toISOString();
    const { data } = await admin.from('restaurant_sources').select('id,restaurant_id,kind,value,last_checked_at').neq('kind', 'tiktok')
      .or(`last_checked_at.is.null,last_checked_at.lt.${cutoff}`).order('last_checked_at', { ascending: true, nullsFirst: true }).limit(15);
    const out: unknown[] = []; for (const s of (data || []) as { id: string; restaurant_id: string; kind: string; value: string }[]) out.push(await scanSource(s));
    return json({ ok: true, scanned: out.length, results: out });
  }
  if (body.action === 'scan') {
    const jwt = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
    const user = createClient(SB_URL, ANON, { global: { headers: { Authorization: 'Bearer ' + jwt } }, auth: { persistSession: false } });
    const t = await user.rpc('is_caravan_team'); if (!t.data) return json({ error: 'team_only' }, 403);
    const { data } = await admin.from('restaurant_sources').select('id,restaurant_id,kind,value,last_checked_at').eq('restaurant_id', body.restaurant_id || '');
    if (!data || !data.length) return json({ error: 'no_sources' }, 404);
    if ((data as { last_checked_at: string | null }[]).some(s => s.last_checked_at && Date.now() - Date.parse(s.last_checked_at) < 60e3)) return json({ error: 'too_soon', retry_after_s: 60 }, 429);
    const out: unknown[] = []; for (const s of data as { id: string; restaurant_id: string; kind: string; value: string }[]) out.push(await scanSource(s));
    return json({ ok: true, results: out });
  }
  return json({ error: 'unknown_action' }, 400);
});
