// Apple Messages for Business provider — PLANNED, switched off.
// Apple has no public iMessage API. The only sanctioned route is Apple Messages for Business (MfB):
//   1. Register Caravan at https://register.apple.com/resources/messages (Apple Business Register) and get approved.
//   2. Pick an Apple-certified Messaging Service Provider (MSP) — MfB traffic goes through it.
//   3. The member always starts the conversation (tapping a "Message us" link). Apple gives the business an
//      opaque, per-business id for them — never their phone number or Apple ID.
// Every MSP has its own send API and webhook format, so this file is the adapter seam: fill in send()/parseInbound()
// for the MSP you pick. Until APPLE_MFB_ENABLED=true and the values below exist, configured() is false and nothing runs.
//
// Env (Edge Function secrets, once approved):
//   APPLE_MFB_ENABLED      'true' to switch on
//   APPLE_MFB_BUSINESS_ID  the business id Apple assigns (used in the "Message us" link)
//   APPLE_MFB_SEND_URL     the MSP's send endpoint
//   APPLE_MFB_TOKEN        the MSP API token
//   APPLE_MFB_WEBHOOK_SECRET  shared secret the MSP signs webhooks with
import { env, clip, Outgoing, Provider, SendResult } from './bridge.ts';

export const apple: Provider & { startLink(code: string): string; parseInbound(body: any): Inbound[] } = {
  channel: 'imessage',
  configured: () => env('APPLE_MFB_ENABLED') === 'true' && !!(env('APPLE_MFB_BUSINESS_ID') && env('APPLE_MFB_SEND_URL') && env('APPLE_MFB_TOKEN')),

  // MfB has no 24h template rule, but the member must have messaged Caravan first; linking guarantees that.
  async send(m: Outgoing): Promise<SendResult> {
    try {
      const r = await fetch(env('APPLE_MFB_SEND_URL'), {
        method: 'POST',
        headers: { authorization: `Bearer ${env('APPLE_MFB_TOKEN')}`, 'content-type': 'application/json' },
        // ADAPTER: reshape to the chosen MSP's payload.
        body: JSON.stringify({ destinationId: m.to, type: 'text', body: clip(`${m.senderName} on Caravan:\n${m.body}`, 4000) }),
        signal: AbortSignal.timeout(10_000),
      });
      const d: any = await r.json().catch(() => ({}));
      if (r.ok) return { ok: true, providerId: String(d.id || d.messageId || crypto.randomUUID()) };
      return { ok: false, retry: r.status === 429 || r.status >= 500, code: String(r.status), message: String(d.error || r.statusText).slice(0, 200) };
    } catch (e) {
      return { ok: false, retry: true, code: 'network', message: String(e).slice(0, 200) };
    }
  },

  // Linking for MfB is reversed: we can't message first, so Settings shows a link that opens Messages with the code typed in.
  async sendCode(): Promise<SendResult> {
    return { ok: false, retry: false, code: 'member_starts', message: 'Apple Messages for Business: the member sends the code to us.' };
  },
  startLink(code: string) {
    return `https://bcrw.apple.com/urn:biz:${encodeURIComponent(env('APPLE_MFB_BUSINESS_ID'))}?body=${encodeURIComponent('Link my Caravan account: ' + code)}`;
  },

  // ADAPTER: map the MSP's webhook body to Inbound[].
  parseInbound(body: any): Inbound[] {
    const list = Array.isArray(body?.messages) ? body.messages : body?.message ? [body.message] : [];
    return list.filter((x: any) => x && x.sourceId && x.body).map((x: any) => ({
      from: String(x.sourceId), text: String(x.body), providerId: String(x.id || ''), replyTo: x.replyToId ? String(x.replyToId) : undefined,
    }));
  },
};

export type Inbound = { from: string; text: string; providerId: string; replyTo?: string };
