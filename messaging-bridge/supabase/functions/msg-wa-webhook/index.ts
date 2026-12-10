// msg-wa-webhook — Meta WhatsApp Cloud API webhook.
//   GET  ?hub.mode=subscribe&hub.verify_token=…&hub.challenge=…   one-time verification when Raj adds the webhook in Meta
//   POST  messages (member replies) and statuses (sent / delivered / read / failed for what we sent)
// Every POST must carry X-Hub-Signature-256 = HMAC-SHA256(app secret, raw body); anything else is rejected.
// Public URL: https://javznbuiujiywzavssiw.supabase.co/functions/v1/msg-wa-webhook
//   (alias https://caravan.rajsureka03.workers.dev/api/v1/integrations/whatsapp/webhook forwards here)
// Deploy with --no-verify-jwt: Meta can't send a Supabase JWT; the HMAC signature is the authentication.
import { admin, env, hmacSha256, json, safeEqual, MAX_ATTEMPTS } from '../_shared/bridge.ts';
import { whatsapp, markRead } from '../_shared/whatsapp.ts';
import { deliverInbound } from '../_shared/inbound.ts';

Deno.serve(async (req) => {
  const url = new URL(req.url);

  if (req.method === 'GET') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe' && env('WA_VERIFY_TOKEN')
      && safeEqual(url.searchParams.get('hub.verify_token') || '', env('WA_VERIFY_TOKEN'));
    return ok ? new Response(url.searchParams.get('hub.challenge') || '', { status: 200 }) : new Response('forbidden', { status: 403 });
  }
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  if (!whatsapp.configured()) return json({ error: 'not_configured' }, 503);

  const raw = await req.text();
  const sig = (req.headers.get('x-hub-signature-256') || '').replace(/^sha256=/, '');
  if (!sig || !safeEqual(sig, await hmacSha256(env('WA_APP_SECRET'), raw))) return new Response('bad signature', { status: 401 });

  let body: any; try { body = JSON.parse(raw); } catch { return new Response('bad json', { status: 400 }); }
  if (body?.object !== 'whatsapp_business_account') return json({ ok: true, ignored: true });

  const db = admin();
  const results: string[] = [];
  try {
    for (const entry of body.entry ?? []) for (const ch of entry.changes ?? []) {
      const v = ch.value ?? {};
      if (v.metadata?.phone_number_id && v.metadata.phone_number_id !== env('WA_PHONE_NUMBER_ID')) continue;   // another number on the same app

      // 1) member messages
      for (const m of v.messages ?? []) {
        const text = m.type === 'text' ? m.text?.body
          : m.type === 'button' ? m.button?.text
          : m.type === 'interactive' ? (m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title) : null;
        if (!text) {   // photos, voice notes, stickers… not bridged yet
          results.push('unsupported:' + m.type);
          continue;
        }
        const r = await deliverInbound(db, whatsapp, { from: String(m.from), text: String(text), providerId: String(m.id), replyTo: m.context?.id });
        results.push(r);
        if (r === 'delivered' || r === 'agent') markRead(String(m.id));
      }

      // 2) delivery receipts for what we sent
      for (const s of v.statuses ?? []) {
        const st = String(s.status);   // sent | delivered | read | failed
        if (!['sent', 'delivered', 'read', 'failed'].includes(st)) continue;
        const { data: row } = await db.from('msg_outbox').select('id,status,attempts,link_id').eq('provider_message_id', String(s.id)).maybeSingle();
        if (!row) continue;
        const rank: Record<string, number> = { sending: 0, sent: 1, delivered: 2, read: 3, failed: 9 };
        if (st !== 'failed' && (rank[st] ?? 0) <= (rank[row.status] ?? 0)) continue;   // receipts can arrive out of order
        if (st === 'failed') {
          const err = s.errors?.[0] ?? {};
          const code = Number(err.code ?? 0);
          // 131047 = 24h window closed between our check and Meta's: requeue; the dispatcher will use the template
          if (code === 131047 && row.attempts < MAX_ATTEMPTS) {
            await db.from('msg_outbox').update({ status: 'queued', provider_message_id: null, next_attempt_at: new Date().toISOString(), last_error: '131047 window closed', updated_at: new Date().toISOString() }).eq('id', row.id);
            await db.from('msg_links').update({ last_inbound_at: null }).eq('id', row.link_id);
          } else {
            await db.from('msg_outbox').update({ status: 'failed', body: null, last_error: `${code} ${String(err.title ?? err.message ?? '').slice(0, 160)}`, updated_at: new Date().toISOString() }).eq('id', row.id);
            if (code === 131026) await db.from('msg_links').update({ status: 'paused', paused_reason: 'undeliverable', last_error: 'WhatsApp couldn’t deliver to this number', updated_at: new Date().toISOString() }).eq('id', row.link_id);
          }
        } else {
          // delivered/read = done: the text isn't needed any more (kept until now only in case Meta bounced it)
          await db.from('msg_outbox').update({ status: st, ...(st === 'sent' ? {} : { body: null }), updated_at: new Date().toISOString() }).eq('id', row.id);
        }
        results.push('status:' + st);
      }
    }
  } catch (e) {
    console.error('msg-wa-webhook', String(e));
    return json({ ok: false }, 500);   // Meta retries with backoff
  }
  return json({ ok: true, results });
});
