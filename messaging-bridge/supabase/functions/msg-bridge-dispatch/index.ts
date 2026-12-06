// msg-bridge-dispatch — sends queued Caravan messages out to WhatsApp (and, once approved, Apple Messages for Business).
// Called by the database (trigger on new message + a 2-minute cron) with {"key": <vault msg_bridge_key>}.
// Retries: exponential backoff with jitter (30s → 1m → 2m → 4m → 8m), then 'failed'. Rate limits and 5xx are retried;
// permanent errors are not. A failure here never affects Caravan's own messaging — the message is already in Caravan.
// Deploy with --no-verify-jwt (authenticated by the vault key instead).
import { admin, backoffMs, firstName, json, MAX_ATTEMPTS, Provider } from '../_shared/bridge.ts';
import { whatsapp } from '../_shared/whatsapp.ts';
import { apple } from '../_shared/apple.ts';

const PROVIDERS: Record<string, Provider> = { whatsapp, imessage: apple };
const RUN_BUDGET_MS = 40_000;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  let key = ''; try { key = String((await req.json()).key || ''); } catch { /* empty */ }
  const db = admin();
  const { data: ok } = await db.rpc('msg_bridge_key_ok', { k: key });
  if (!ok) return json({ error: 'forbidden' }, 403);

  const started = Date.now(), tally: Record<string, number> = {};
  const bump = (k: string) => (tally[k] = (tally[k] || 0) + 1);

  while (Date.now() - started < RUN_BUDGET_MS) {
    const { data: rows, error } = await db.rpc('msg_bridge_claim', { n: 25 });
    if (error) { console.error('claim', error.message); break; }
    if (!rows?.length) break;

    for (const row of rows) {
      const p = PROVIDERS[row.channel];
      const now = new Date().toISOString();
      const done = (patch: Record<string, unknown>) => db.from('msg_outbox').update({ ...patch, updated_at: now }).eq('id', row.id);

      const { data: link } = await db.from('msg_links').select('*').eq('id', row.link_id).maybeSingle();
      if (!p || !p.configured() || !link || link.status !== 'connected' || !row.body) {
        await done({ status: 'skipped', body: null, last_error: !p?.configured() ? 'provider not configured' : 'link not connected' });
        bump('skipped'); continue;
      }
      const { data: who } = await db.from('profiles').select('first_name').eq('id', row.sender_id).maybeSingle();
      const windowOpen = !!link.last_inbound_at && Date.now() - Date.parse(link.last_inbound_at) < 23.5 * 3600_000;

      let r = await p.send({ to: link.handle, senderName: firstName(who?.first_name || 'Someone'), body: row.body, windowOpen });
      if (!r.ok && r.needsTemplate && windowOpen) {   // our clock said open, Meta's said closed: use the template now
        await db.from('msg_links').update({ last_inbound_at: null }).eq('id', link.id);
        r = await p.send({ to: link.handle, senderName: firstName(who?.first_name || 'Someone'), body: row.body, windowOpen: false });
      }

      if (r.ok) {
        // keep the text until Meta confirms delivery (the webhook clears it); the nightly purge clears anything left
        await done({ status: 'sent', provider_message_id: r.providerId, sent_at: now, last_error: null });
        bump('sent');
      } else if (r.retry && row.attempts < MAX_ATTEMPTS) {
        await done({ status: 'queued', next_attempt_at: new Date(Date.now() + backoffMs(row.attempts)).toISOString(), last_error: `${r.code} ${r.message}` });
        bump('retry');
      } else {
        await done({ status: 'failed', body: null, last_error: `${r.code} ${r.message}` });
        if (r.undeliverable) await db.from('msg_links').update({ status: 'paused', paused_reason: 'undeliverable', last_error: 'Couldn’t deliver to this number', updated_at: now }).eq('id', link.id);
        bump('failed');
      }
    }
  }
  return json({ ok: true, ...tally, ms: Date.now() - started });
});
