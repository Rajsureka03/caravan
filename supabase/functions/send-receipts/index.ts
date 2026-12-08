// send-receipts — Pass 223 (Dec 8, 2026, Raj): sends Caravan's confirmation receipts (event registered, application
// sent / marked applied) from public.email_outbox (sql/223_confirmations.sql). Called every 5 minutes by pg_cron.
// Email provider: Resend (https://resend.com), via secrets RESEND_API_KEY + RECEIPTS_FROM (e.g. "Caravan <hello@yourdomain>").
// Without them every due receipt is marked 'skipped' with last_error 'no_email_provider': nothing is ever reported as
// sent that wasn't. Failures retry with back-off (5, 10, 20, 40 min) and become 'failed' after 5 tries.
import { createClient } from 'jsr:@supabase/supabase-js@2';
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const KEY = Deno.env.get('RESEND_API_KEY') || '', FROM = Deno.env.get('RECEIPTS_FROM') || '';
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  let b: Record<string, string> = {}; try { b = await req.json(); } catch { /* empty */ }
  if (b.action !== 'send_due') return json({ error: 'unknown_action' }, 400);
  const now = new Date().toISOString();
  const { data: due } = await db.from('email_outbox').select('id,to_email,subject,body_text,attempts').eq('status', 'queued').lte('next_at', now).order('created_at').limit(25);
  const out: Record<string, number> = { sent: 0, skipped: 0, retry: 0, failed: 0 };
  for (const m of due || []) {
    // claim it (a second overlapping run can't take the same receipt)
    const { data: got } = await db.from('email_outbox').update({ next_at: new Date(Date.now() + 10 * 60e3).toISOString() }).eq('id', m.id).eq('status', 'queued').lte('next_at', now).select('id').maybeSingle();
    if (!got) continue;
    if (!KEY || !FROM) { await db.from('email_outbox').update({ status: 'skipped', last_error: 'no_email_provider' }).eq('id', m.id); out.skipped++; continue; }
    let ok = false, err = '';
    try {
      const r = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(15000), headers: { authorization: 'Bearer ' + KEY, 'content-type': 'application/json' },
        body: JSON.stringify({ from: FROM, to: [m.to_email], subject: m.subject, text: m.body_text }) });
      ok = r.ok; if (!ok) err = r.status + ' ' + (await r.text()).slice(0, 200);
    } catch (e) { err = String((e as Error).message || e).slice(0, 200); }
    const n = (m.attempts || 0) + 1;
    if (ok) { await db.from('email_outbox').update({ status: 'sent', sent_at: new Date().toISOString(), attempts: n, last_error: null }).eq('id', m.id); out.sent++; }
    else if (n >= 5) { await db.from('email_outbox').update({ status: 'failed', attempts: n, last_error: err }).eq('id', m.id); out.failed++; }
    else { await db.from('email_outbox').update({ attempts: n, last_error: err, next_at: new Date(Date.now() + 5 * 60e3 * 2 ** (n - 1)).toISOString() }).eq('id', m.id); out.retry++; }
  }
  return json({ ok: true, ...out });
});
