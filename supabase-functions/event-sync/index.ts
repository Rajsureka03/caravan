// event-sync — Dec 1, 2026 (Raj): a member's registrations from Eventbrite (OAuth) and their CampusGroups personal calendar
// feed, stored in public.event_registrations so Caravan's Events page shows them as Registered on every device.
// Routes:  POST {action:'status'|'eb_start'|'sync'|'feed'|'disconnect'} with the member's Supabase JWT
//          GET  /event-sync/eventbrite-callback?code&state   (Eventbrite redirects here; no JWT, state is HMAC-signed)
// Secrets (set by Raj in Supabase → Edge Functions → Secrets): EVENTBRITE_CLIENT_ID, EVENTBRITE_CLIENT_SECRET.
// Dec 3, 2026 (Pass 83): Eventbrite tokens live encrypted in Supabase Vault (link_token_put / link_token_get /
// link_token_forget), never in plain text; synced rows carry the Eventbrite order id as external_confirmation_id.
// Feed links stay in public.event_link_accounts, which has RLS on and no policies: only this function reads them.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const SB_URL = Deno.env.get('SUPABASE_URL')!, SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const EB_ID = Deno.env.get('EVENTBRITE_CLIENT_ID') || '', EB_SECRET = Deno.env.get('EVENTBRITE_CLIENT_SECRET') || '';
const SITE = 'https://caravan.rajsureka03.workers.dev';
const CB = SB_URL + '/functions/v1/event-sync/eventbrite-callback';
const admin = createClient(SB_URL, SRK, { auth: { persistSession: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json' } });

// ---------- keys shared with the app (same rules in the browser) ----------
const norm = (t: string) => String(t || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export function evKeys(url: string, title: string, start: string): string[] {
  const k: string[] = [];
  try {
    const u = new URL(url), host = u.hostname.replace(/^www\./, '').toLowerCase(), path = u.pathname.replace(/\/+$/, '');
    if (/(^|\.)eventbrite\./.test(host)) { const m = path.match(/(\d{9,})$/) || path.match(/(\d{9,})/); if (m) k.push('eb:' + m[1]); }
    else if (/(^|\.)meetup\.com$/.test(host)) { const m = path.match(/\/events\/(\d+)/); if (m) k.push('mu:' + m[1]); }
    const id = u.searchParams.get('id') || u.searchParams.get('event_id');
    if (id && /^\d+$/.test(id)) k.push('cg:' + host + ':' + id);
    else if (!k.length) k.push('u:' + host + path.toLowerCase());
  } catch (_) { /* no usable link */ }
  const d = start ? new Date(start) : null;
  if (title && d && !isNaN(+d)) k.push('t:' + norm(title).slice(0, 120) + '|' + d.toISOString().slice(0, 10));
  return k;
}

// ---------- signed OAuth state ----------
const enc = new TextEncoder();
const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(s: string) { const key = await crypto.subtle.importKey('raw', enc.encode('event-sync:' + SRK), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(s))); }
async function makeState(uid: string) { const p = b64u(enc.encode(JSON.stringify({ u: uid, t: Date.now(), n: crypto.randomUUID() }))); return p + '.' + await hmac(p); }
async function readState(st: string): Promise<string | null> {
  const [p, sig] = String(st || '').split('.'); if (!p || !sig || sig !== await hmac(p)) return null;
  try { const o = JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/'))); return Date.now() - o.t < 15 * 60e3 ? o.u : null; } catch (_) { return null; }
}

// ---------- storage helpers ----------
type Row = { event_key: string; source: string; url: string | null; title: string | null; starts_at: string | null; external_confirmation_id?: string | null; external_event_id?: string | null; platform?: string | null };
async function replaceSynced(uid: string, source: string, rows: Row[]) {   // the synced set for one source = exactly what the platform says now
  const seen = new Map<string, Row>(); rows.forEach(r => { if (!seen.has(r.event_key)) seen.set(r.event_key, r); });
  const keep = [...seen.keys()];
  let del = admin.from('event_registrations').delete().eq('user_id', uid).eq('source', source).eq('origin', 'sync');
  if (keep.length) del = del.not('event_key', 'in', '(' + keep.map(k => '"' + k.replace(/"/g, '') + '"').join(',') + ')');
  await del;
  if (keep.length) await admin.from('event_registrations').upsert([...seen.values()].map(r => ({ ...r, user_id: uid, origin: 'sync', external_registration_status: 'confirmed', last_synced_at: new Date().toISOString() })), { onConflict: 'user_id,event_key', ignoreDuplicates: true });
  return keep.length;
}
const setLink = (uid: string, provider: string, patch: Record<string, unknown>) => admin.from('event_link_accounts').update(patch).eq('user_id', uid).eq('provider', provider);
async function tokenFor(uid: string, provider: string): Promise<string | null> { const { data } = await admin.rpc('link_token_get', { p_uid: uid, p_provider: provider }); return (data as string) || null; }

// ---------- Eventbrite ----------
async function syncEventbrite(uid: string, token: string) {
  const rows: Row[] = []; let cont = '', pages = 0;
  do {
    const r = await fetch('https://www.eventbriteapi.com/v3/users/me/orders/?time_filter=current_future&expand=event' + (cont ? '&continuation=' + encodeURIComponent(cont) : ''), { headers: { Authorization: 'Bearer ' + token } });
    if (r.status === 401 || r.status === 403) { await setLink(uid, 'eventbrite', { last_error: 'expired' }); return { ok: false, error: 'eventbrite_expired' }; }
    if (!r.ok) { await setLink(uid, 'eventbrite', { last_error: 'http_' + r.status }); return { ok: false, error: 'eventbrite_' + r.status }; }
    const j = await r.json();
    for (const o of j.orders || []) {
      if (o.status && !/placed|completed/i.test(o.status)) continue;   // refunded / deleted orders don't count
      const ev = o.event || {}, url = ev.url || '', title = (ev.name && ev.name.text) || '', start = (ev.start && ev.start.utc) || '';
      const keys = evKeys(url || ('https://www.eventbrite.com/e/' + o.event_id), title, start);
      for (const k of keys) rows.push({ event_key: k, source: 'eventbrite', url: url || null, title: title.slice(0, 300) || null, starts_at: start || null,
        external_confirmation_id: o.id ? String(o.id).slice(0, 200) : null, external_event_id: o.event_id ? String(o.event_id).slice(0, 100) : null, platform: 'EVENTBRITE' });
    }
    cont = j.pagination && j.pagination.has_more_items ? j.pagination.continuation : ''; pages++;
  } while (cont && pages < 10);
  const n = await replaceSynced(uid, 'eventbrite', rows);
  await setLink(uid, 'eventbrite', { last_sync: new Date().toISOString(), last_error: null });
  return { ok: true, n };
}

// ---------- CampusGroups personal calendar feed (ICS) ----------
function feedUrlOk(raw: string): string | null {
  let s = String(raw || '').trim().replace(/^webcal:\/\//i, 'https://'); if (!/^https:\/\//i.test(s)) return null;
  try { const u = new URL(s), h = u.hostname.toLowerCase();
    if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(':') || h === 'localhost') return null;
    if (!(/\.edu$/.test(h) || /(^|\.)campusgroups\.com$/.test(h) || /(^|\.)campuslabs\.com$/.test(h))) return null;
    return u.toString(); } catch (_) { return null; }
}
function icsDate(v: string): string | null {   // 20261201T170000Z | 20261201T120000 (local, treated as UTC-5 when no zone) | 20261201
  const m = String(v || '').match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/); if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4] || '12'}:${m[5] || '00'}:${m[6] || '00'}${m[7] ? 'Z' : '-05:00'}`; const d = new Date(iso); return isNaN(+d) ? null : d.toISOString();
}
function parseIcs(text: string) {
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/), out: { title: string; start: string | null; url: string }[] = [];
  let cur: Record<string, string> | null = null;
  for (const ln of lines) {
    if (ln === 'BEGIN:VEVENT') { cur = {}; continue; }
    if (ln === 'END:VEVENT') { if (cur) out.push({ title: (cur.SUMMARY || '').replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' '), start: icsDate(cur.DTSTART || ''), url: cur.URL || '' }); cur = null; continue; }
    if (!cur) continue; const i = ln.indexOf(':'); if (i < 0) continue;
    const name = ln.slice(0, i).split(';')[0].toUpperCase(), val = ln.slice(i + 1);
    if (['SUMMARY', 'DTSTART', 'URL'].includes(name) && !(name in cur)) cur[name] = val;
    if (name === 'DESCRIPTION' && !cur.URL) { const m = val.match(/https:\/\/[^\s\\]+/); if (m) cur.URL = m[0]; }
  }
  return out;
}
async function fetchFeed(url: string) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 12000);
  try { const r = await fetch(url, { signal: ac.signal, redirect: 'follow', headers: { 'User-Agent': 'Caravan event sync' } }); if (!r.ok) return { error: 'http_' + r.status };
    const txt = (await r.text()).slice(0, 3_000_000); if (!/BEGIN:VCALENDAR/.test(txt)) return { error: 'not_a_calendar' }; return { events: parseIcs(txt) }; }
  catch (_) { return { error: 'unreachable' }; } finally { clearTimeout(t); }
}
async function syncCampus(uid: string, url: string) {
  const f = await fetchFeed(url); if (f.error) { await setLink(uid, 'campus', { last_error: f.error }); return { ok: false, error: f.error }; }
  const since = Date.now() - 864e5, rows: Row[] = [];
  for (const e of f.events!) { if (!e.start || +new Date(e.start) < since) continue;
    for (const k of evKeys(e.url, e.title, e.start)) rows.push({ event_key: k, source: 'campus', url: e.url || null, title: e.title.slice(0, 300) || null, starts_at: e.start, platform: 'CAMPUS_LABS' }); }
  const n = await replaceSynced(uid, 'campus', rows);
  await setLink(uid, 'campus', { last_sync: new Date().toISOString(), last_error: null });
  return { ok: true, n };
}

async function syncAll(uid: string) {
  const { data } = await admin.from('event_link_accounts').select('provider,feed_url').eq('user_id', uid); const res: Record<string, unknown> = {};
  for (const l of data || []) {
    if (l.provider === 'eventbrite') { const tok = await tokenFor(uid, 'eventbrite'); if (tok) res.eventbrite = await syncEventbrite(uid, tok); }
    if (l.provider === 'campus' && l.feed_url) res.campus = await syncCampus(uid, l.feed_url);
  }
  return res;
}
async function status(uid: string) {
  const { data } = await admin.from('event_link_accounts').select('provider,feed_url,last_sync,last_error,connected_at').eq('user_id', uid);
  return { eventbrite_ready: !!(EB_ID && EB_SECRET), links: (data || []).map(l => ({ provider: l.provider, last_sync: l.last_sync, last_error: l.last_error, connected_at: l.connected_at, feed_host: l.feed_url ? new URL(l.feed_url).hostname : null })) };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const u = new URL(req.url);
  if (req.method === 'GET' && u.pathname.endsWith('/eventbrite-callback')) {   // the member's browser comes back from Eventbrite
    const back = (q: string) => Response.redirect(SITE + '/?eventbrite=' + q + '#profile', 302);
    const uid = await readState(u.searchParams.get('state') || ''), code = u.searchParams.get('code');
    if (!uid) return back('expired'); if (!code) return back(u.searchParams.get('error') === 'access_denied' ? 'cancelled' : 'error');
    const r = await fetch('https://www.eventbrite.com/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', client_id: EB_ID, client_secret: EB_SECRET, code, redirect_uri: CB }) });
    if (!r.ok) return back('error'); const tok = (await r.json()).access_token; if (!tok) return back('error');
    await admin.from('event_link_accounts').upsert({ user_id: uid, provider: 'eventbrite', access_token: null, feed_url: null, connected_at: new Date().toISOString(), last_error: null }, { onConflict: 'user_id,provider' });
    const { error: ve } = await admin.rpc('link_token_put', { p_uid: uid, p_provider: 'eventbrite', p_token: tok });   // encrypted in Vault
    if (ve) { console.error('event-sync vault', ve.message); return back('error'); }
    await syncEventbrite(uid, tok);
    return back('connected');
  }
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: ud } = await admin.auth.getUser(jwt); const uid = ud && ud.user && ud.user.id; if (!uid) return json({ error: 'not_signed_in' }, 401);
  let b: Record<string, string> = {}; try { b = await req.json(); } catch (_) { /* empty body */ }
  switch (b.action) {
    case 'status': return json(await status(uid));
    case 'eb_start':
      if (!EB_ID || !EB_SECRET) return json({ error: 'eventbrite_not_configured' }, 503);
      return json({ url: 'https://www.eventbrite.com/oauth/authorize?' + new URLSearchParams({ response_type: 'code', client_id: EB_ID, redirect_uri: CB, state: await makeState(uid) }) });
    case 'sync': return json({ ok: true, results: await syncAll(uid), ...(await status(uid)) });
    case 'feed': {
      const url = feedUrlOk(b.url); if (!url) return json({ error: 'bad_feed_url' }, 400);
      const f = await fetchFeed(url); if (f.error) return json({ error: f.error }, 400);
      await admin.from('event_link_accounts').upsert({ user_id: uid, provider: 'campus', feed_url: url, access_token: null, connected_at: new Date().toISOString(), last_error: null }, { onConflict: 'user_id,provider' });
      const res = await syncCampus(uid, url); return json({ ok: true, result: res, ...(await status(uid)) });
    }
    case 'disconnect': {
      const p = b.provider === 'eventbrite' ? 'eventbrite' : b.provider === 'campus' ? 'campus' : ''; if (!p) return json({ error: 'bad_provider' }, 400);
      await admin.rpc('link_token_forget', { p_uid: uid, p_provider: p });   // delete the encrypted token too
      await admin.from('event_link_accounts').delete().eq('user_id', uid).eq('provider', p);
      await admin.from('event_registrations').delete().eq('user_id', uid).eq('source', p).eq('origin', 'sync');
      return json({ ok: true, ...(await status(uid)) });
    }
    default: return json({ error: 'bad_action' }, 400);
  }
});
