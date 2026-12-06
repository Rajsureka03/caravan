// Supabase Edge Function: push-send (Dec 2, 2026, Raj). Caravan's "arrival alerts" (Web Push).
//   GET                                -> { publicKey }   the app subscribes with it (keys are made here on first use and kept
//                                         in public.push_config, which only the server can read)
//   POST { key, kind: 'message', id }  -> notify the recipient of a new message           (database trigger)
//   POST { key, kind: 'request', id }  -> notify someone of a new connection request      (database trigger)
//   POST { key, kind: 'tick' }         -> event reminders (2 h before) + checklist items due today (pg_cron, every 10 min)
//   POST { action: 'test' } + the member's own Supabase token -> "Arrival alerts are on" to that member's devices
// `key` is push_config.token (set by the SQL file, never shown). Deploy with JWT verification OFF: the triggers and cron
// have no sign-in; this function checks the key, or the member's token for 'test'.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { makeVapid, sendPush, type Vapid } from './webpush.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const SUBJECT = 'https://caravan.rajsureka03.workers.dev';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json' } });
const clip = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
type Kind = 'messages' | 'requests' | 'events' | 'checklist' | 'test';

let VAPID: Vapid | null = null;
async function vapid(): Promise<Vapid> {
  if (VAPID) return VAPID;
  let { data } = await admin.from('push_config').select('vapid_public, vapid_private').eq('id', 1).maybeSingle();
  if (!data) throw new Error('push_config missing: run the SQL file first');
  if (!data.vapid_public || !data.vapid_private) {
    const v = await makeVapid();
    await admin.from('push_config').update({ vapid_public: v.publicKey, vapid_private: JSON.stringify(v.privateJwk), updated_at: new Date().toISOString() }).eq('id', 1).is('vapid_public', null);
    ({ data } = await admin.from('push_config').select('vapid_public, vapid_private').eq('id', 1).maybeSingle());   // whoever wrote first wins
  }
  VAPID = { publicKey: data!.vapid_public, privateJwk: JSON.parse(data!.vapid_private) };
  return VAPID;
}
async function keyOk(k: unknown) {
  const { data } = await admin.from('push_config').select('token').eq('id', 1).maybeSingle();
  return !!data?.token && typeof k === 'string' && k.length === data.token.length && k === data.token;
}
async function shortName(uid: string) {
  const { data } = await admin.from('profiles').select('first_name, last_name').eq('id', uid).maybeSingle();
  const f = clip(data?.first_name, 40), l = clip(data?.last_name, 40);
  return f ? f + (l ? ' ' + l[0] + '.' : '') : 'A Caravan student';
}
async function notify(uid: string, kind: Kind, msg: { title: string; body: string; url: string; tag?: string }) {
  const { data: subs } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth, prefs, fail_count').eq('user_id', uid);
  let sent = 0; const v = await vapid();
  for (const s of subs || []) {
    if (kind !== 'test' && s.prefs && s.prefs[kind] === false) continue;
    try {
      const r = await sendPush(s, msg, v, SUBJECT);
      if (r.status === 404 || r.status === 410) { await admin.from('push_subscriptions').delete().eq('id', s.id); continue; }   // the device unsubscribed
      if (r.ok) { sent++; await admin.from('push_subscriptions').update({ last_ok_at: new Date().toISOString(), fail_count: 0 }).eq('id', s.id); }
      else { console.error('push', r.status, (await r.text()).slice(0, 200)); const n = (s.fail_count || 0) + 1;
        if (n >= 5) await admin.from('push_subscriptions').delete().eq('id', s.id); else await admin.from('push_subscriptions').update({ fail_count: n }).eq('id', s.id); }
    } catch (e) { console.error('push error', String(e).slice(0, 200)); }
  }
  return sent;
}
function todayNY() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
async function tick() {
  let events = 0, checklist = 0;
  const now = new Date(), since = new Date(Date.now() - 3 * 3600e3).toISOString();
  const { data: due } = await admin.from('event_reminders').select('user_id, event_id, event').is('push_sent_at', null).lte('remind_at', now.toISOString()).gt('remind_at', since).limit(200);
  for (const r of due || []) {
    const { data: claimed } = await admin.from('event_reminders').update({ push_sent_at: now.toISOString() }).eq('user_id', r.user_id).eq('event_id', r.event_id).is('push_sent_at', null).select('event_id');
    if (!claimed?.length) continue;
    const ev = (r.event || {}) as Record<string, unknown>;
    events += await notify(r.user_id, 'events', { title: 'Starting soon: ' + clip(ev.title, 80), body: [clip(ev.when, 60), clip(ev.venue, 80)].filter(Boolean).join(' · ') || 'Your event starts in about 2 hours.', url: '/#events', tag: 'ev-' + clip(r.event_id, 60) });
  }
  const { data: items } = await admin.from('arrival_checklist').select('id, user_id, title, due_on').is('done_at', null).is('notified_at', null).lte('due_on', todayNY()).limit(300);
  for (const it of items || []) {
    const { data: claimed } = await admin.from('arrival_checklist').update({ notified_at: now.toISOString() }).eq('id', it.id).is('notified_at', null).select('id');
    if (!claimed?.length) continue;
    checklist += await notify(it.user_id, 'checklist', { title: it.due_on < todayNY() ? 'Overdue on your checklist' : 'Due today on your checklist', body: clip(it.title, 120), url: '/#student', tag: 'ck-' + it.id });
  }
  return { events, checklist };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    if (req.method === 'GET') return json({ publicKey: (await vapid()).publicKey });
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    const b = await req.json().catch(() => ({})) as Record<string, unknown>;
    if (b.action === 'test') {
      const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const { data } = await admin.auth.getUser(jwt); const uid = data?.user?.id; if (!uid) return json({ error: 'not_signed_in' }, 401);
      return json({ sent: await notify(uid, 'test', { title: 'Arrival alerts are on', body: 'You’ll get messages, connection requests, event reminders and checklist due dates here.', url: '/#home', tag: 'test' }) });
    }
    if (!(await keyOk(b.key))) return json({ error: 'bad key' }, 401);
    if (b.kind === 'tick') return json(await tick());
    const id = clip(b.id, 60); if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: 'bad id' }, 400);
    if (b.kind === 'message') {
      const { data: m } = await admin.from('messages').select('sender_id, recipient_id, body, message_type').eq('id', id).maybeSingle();
      if (!m || m.sender_id === m.recipient_id) return json({ sent: 0 });
      const who = await shortName(m.sender_id), text = m.message_type === 'text' || !m.message_type ? clip(m.body, 110) : '';
      return json({ sent: await notify(m.recipient_id, 'messages', { title: who, body: text || 'Sent you a message', url: '/#messages', tag: 'msg-' + m.sender_id }) });
    }
    if (b.kind === 'request') {
      const { data: q } = await admin.from('connection_requests').select('from_id, to_id, note, status').eq('id', id).maybeSingle();
      if (!q || q.status !== 'pending') return json({ sent: 0 });
      const who = await shortName(q.from_id);
      return json({ sent: await notify(q.to_id, 'requests', { title: who + ' wants to connect', body: clip(q.note, 110) || 'Open Caravan to accept or decline.', url: '/#connect', tag: 'req-' + q.from_id }) });
    }
    return json({ error: 'bad kind' }, 400);
  } catch (e) {
    console.error('push-send', String(e).slice(0, 300));
    return json({ error: 'server_error' }, 500);
  }
});
