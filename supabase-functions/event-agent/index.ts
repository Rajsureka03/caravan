// Supabase Edge Function: event-agent (Dec 3, 2026, Raj) — in-app registration for outside events.
//   POST {action:'start', event:{id,url,title,start,end,venue,school,source}}   member's JWT -> Result (see agent.ts)
//   POST {action:'status', event:{url,title,start}}                              member's JWT -> {row}
// Reads the member's own profile and email, their Eventbrite token (Vault, via link_token_get) and their school's
// Engage key (Vault, via engage_tenant_for). Writes only the member's own row in event_registrations.
// Deploy with "Enforce JWT verification" OFF; the function checks the member's token itself.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { runAgent, evKeys } from './agent.ts';

const SB_URL = Deno.env.get('SUPABASE_URL')!, SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(SB_URL, SRK, { auth: { persistSession: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json' } });
const clip = (s: unknown, n: number) => String(s ?? '').slice(0, n);
const hits = new Map<string, number[]>();

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: ud } = await admin.auth.getUser(jwt); const user = ud && ud.user; if (!user) return json({ error: 'not_signed_in' }, 401);
  const now = Date.now(), recent = (hits.get(user.id) || []).filter(t => now - t < 60e3); if (recent.length >= 20) return json({ error: 'busy' }, 429); recent.push(now); hits.set(user.id, recent);
  let b: any = {}; try { b = await req.json(); } catch (_) { /* empty */ }
  const e = b && b.event ? { id: clip(b.event.id, 100), url: clip(b.event.url, 1000), title: clip(b.event.title, 300), start: clip(b.event.start, 40), end: clip(b.event.end, 40),
    venue: clip(b.event.venue, 300), school: clip(b.event.school, 200), source: clip(b.event.source, 40) } : null;
  if (!e || !/^https:\/\//.test(e.url)) return json({ error: 'bad_event' }, 400);

  if (b.action === 'status') {
    const { data } = await admin.from('event_registrations').select('event_key,external_registration_status,external_confirmation_id,action_type,handoff_url,platform,error_reason,updated_at')
      .eq('user_id', user.id).in('event_key', evKeys(e.url, e.title, e.start)).limit(1);
    return json({ row: (data || [])[0] || null });
  }
  if (b.action !== 'start') return json({ error: 'bad_action' }, 400);

  try {
    const result = await runAgent(e, {
      findRows: async keys => { const { data } = await admin.from('event_registrations').select('event_key,external_registration_status,external_confirmation_id').eq('user_id', user.id).in('event_key', keys); return data || []; },
      saveRow: async row => { const { error } = await admin.from('event_registrations').upsert({ ...row, user_id: user.id, origin: 'manual' }, { onConflict: 'user_id,event_key' }); if (error) throw error; },
      profile: async () => {
        const { data: p } = await admin.from('profiles').select('first_name,last_name,school,school_unitid,major,degree,grad_year').eq('id', user.id).maybeSingle();
        let unit = (p as any)?.school_unitid ?? null;
        if (!unit && user.email) { const { data: r } = await admin.rpc('resolve_school_from_email', { p_email: user.email }); unit = r ?? null; }
        return { first_name: (p as any)?.first_name || '', last_name: (p as any)?.last_name || '', email: user.email || '', school: (p as any)?.school || '', school_unitid: unit,
          major: (p as any)?.major || '', degree: (p as any)?.degree || '', grad_year: (p as any)?.grad_year || '' };
      },
      eventbriteToken: async () => { const { data } = await admin.rpc('link_token_get', { p_uid: user.id, p_provider: 'eventbrite' }); return (data as string) || null; },
      eventbriteConfigured: !!(Deno.env.get('EVENTBRITE_CLIENT_ID') && Deno.env.get('EVENTBRITE_CLIENT_SECRET')),
      engageTenant: async unit => { const { data } = await admin.rpc('engage_tenant_for', { p_unitid: unit }); return (data as any) || null; },
      fetch: (u, init) => { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 10000); return fetch(u, { ...init, signal: ac.signal }).finally(() => clearTimeout(t)); },
    });
    console.log('event-agent', user.id.slice(0, 8), result.platform, result.state, result.action_type || '');
    return json(result);
  } catch (err) {
    console.error('event-agent', String(err));
    return json({ state: 'FAILED', error_reason: 'server_error', handoff_url: e.url, steps: [] }, 200);
  }
});
