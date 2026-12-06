// msg-apple-webhook — inbound Apple Messages for Business traffic from the Messaging Service Provider (MSP). OFF until approved.
// Two jobs: (1) finish linking when a member sends "Link my Caravan account: 123456", (2) deliver replies into Caravan.
// The MSP signs each request; set APPLE_MFB_WEBHOOK_SECRET and adapt the header name below to the MSP's docs.
// Deploy with --no-verify-jwt (the signature is the authentication).
import { admin, env, hmacSha256, json, safeEqual, sha256 } from '../_shared/bridge.ts';
import { apple } from '../_shared/apple.ts';
import { deliverInbound } from '../_shared/inbound.ts';

const LINK_RE = /link my caravan account:\s*(\d{6})/i;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  if (!apple.configured() || !env('APPLE_MFB_WEBHOOK_SECRET')) return json({ error: 'not_configured' }, 503);

  const raw = await req.text();
  const sig = (req.headers.get('x-signature') || '').replace(/^sha256=/, '');   // ADAPTER: MSP-specific header/format
  if (!sig || !safeEqual(sig, await hmacSha256(env('APPLE_MFB_WEBHOOK_SECRET'), raw))) return new Response('bad signature', { status: 401 });

  let body: any; try { body = JSON.parse(raw); } catch { return new Response('bad json', { status: 400 }); }
  const db = admin(), out: string[] = [];
  try {
    for (const m of apple.parseInbound(body)) {
      const code = LINK_RE.exec(m.text)?.[1];
      if (code) {
        // find the pending iMessage link whose hash matches this code
        const { data: pend } = await db.from('msg_links').select('id,verify_hash,verify_expires_at').eq('channel', 'imessage').eq('status', 'pending');
        let hit: string | null = null;
        for (const l of pend || []) {
          if (l.verify_expires_at && Date.parse(l.verify_expires_at) > Date.now() && l.verify_hash && safeEqual(await sha256(l.id + ':' + code), l.verify_hash)) { hit = l.id; break; }
        }
        if (hit) {
          const iso = new Date().toISOString();
          await db.from('msg_links').update({ handle: m.from, handle_last4: null, status: 'connected', verify_hash: null, verify_expires_at: null, opted_in_at: iso, last_inbound_at: iso, updated_at: iso }).eq('id', hit);
          await apple.send({ to: m.from, senderName: 'Caravan', body: 'You’re linked. New Caravan messages will show up here, and you can reply right in this chat.', windowOpen: true });
          out.push('linked');
        } else out.push('bad_code');
        continue;
      }
      out.push(await deliverInbound(db, apple, m));
    }
  } catch (e) {
    console.error('msg-apple-webhook', String(e));
    return json({ ok: false }, 500);
  }
  return json({ ok: true, results: out });
});
