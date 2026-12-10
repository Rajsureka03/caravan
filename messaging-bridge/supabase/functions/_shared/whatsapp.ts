// WhatsApp Business Cloud API provider (Meta). Caravan's own business number sends; members reply to it.
// Env (Supabase Edge Function secrets — set by Raj in the dashboard, never in code or chat):
//   WA_PHONE_NUMBER_ID      the Cloud API phone number id (not the phone number itself)
//   WA_ACCESS_TOKEN         a System User permanent token with whatsapp_business_messaging
//   WA_APP_SECRET           Meta app secret, used to verify webhook signatures
//   WA_VERIFY_TOKEN         any random string; typed once into Meta's webhook setup
//   WA_GRAPH_VERSION        optional, default v27.0 (Meta retires old versions; v21 and older are past end of life)
//   WA_TEMPLATE_NEW_MESSAGE optional, default caravan_new_message   (utility template, params: {{1}} sender, {{2}} preview)
//   WA_TEMPLATE_VERIFY      optional, default caravan_verify_code   (authentication template, param: code)
//   WA_TEMPLATE_LANG        optional, default en_US
import { env, clip, Outgoing, Provider, SendResult } from './bridge.ts';

const graph = () => `https://graph.facebook.com/${env('WA_GRAPH_VERSION', 'v27.0')}/${env('WA_PHONE_NUMBER_ID')}/messages`;

// Meta error codes worth special handling (https://developers.facebook.com/docs/whatsapp/cloud-api/support/error-codes)
const RETRY_CODES = new Set([1, 2, 4, 80007, 130429, 131000, 131016, 131048, 131056, 133004]);   // transient / rate limits
const OUTSIDE_WINDOW = new Set([131047, 470]);                                              // 24h window closed → template
const UNDELIVERABLE = new Set([131026, 131021]);                                            // not on WhatsApp / can't receive

async function post(payload: unknown): Promise<SendResult> {
  let r: Response;
  try {
    r = await fetch(graph(), {
      method: 'POST',
      headers: { authorization: `Bearer ${env('WA_ACCESS_TOKEN')}`, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    return { ok: false, retry: true, code: 'network', message: String(e).slice(0, 200) };
  }
  let d: any = null; try { d = await r.json(); } catch { /* empty */ }
  if (r.ok && d?.messages?.[0]?.id) return { ok: true, providerId: d.messages[0].id };
  const code = Number(d?.error?.code ?? 0), msg = String(d?.error?.message ?? `HTTP ${r.status}`).slice(0, 300);
  if (OUTSIDE_WINDOW.has(code)) return { ok: false, retry: false, needsTemplate: true, code: String(code), message: msg };
  if (UNDELIVERABLE.has(code)) return { ok: false, retry: false, undeliverable: true, code: String(code), message: msg };
  const retry = r.status === 429 || r.status >= 500 || RETRY_CODES.has(code);
  return { ok: false, retry, code: String(code || r.status), message: msg };
}

export const whatsapp: Provider = {
  channel: 'whatsapp',
  configured: () => !!(env('WA_PHONE_NUMBER_ID') && env('WA_ACCESS_TOKEN') && env('WA_APP_SECRET') && env('WA_VERIFY_TOKEN')),

  send(m: Outgoing) {
    if (m.windowOpen && m.plain) return post({ messaging_product: 'whatsapp', recipient_type: 'individual', to: m.to, type: 'text',
      ...(m.replyToProviderId ? { context: { message_id: m.replyToProviderId } } : {}), text: { preview_url: false, body: clip(m.body, 4000) } });
    if (m.windowOpen) {
      return post({
        messaging_product: 'whatsapp', recipient_type: 'individual', to: m.to, type: 'text',
        ...(m.replyToProviderId ? { context: { message_id: m.replyToProviderId } } : {}),
        text: { preview_url: false, body: clip(`${m.senderName} on Caravan:\n${m.body}\n\n↩ Reply here to answer ${m.senderName}.`, 4000) },
      });
    }
    // Outside the 24-hour window Meta only allows an approved template.
    return post({
      messaging_product: 'whatsapp', to: m.to, type: 'template',
      template: {
        name: env('WA_TEMPLATE_NEW_MESSAGE', 'caravan_new_message'),
        language: { code: env('WA_TEMPLATE_LANG', 'en_US') },
        components: [{ type: 'body', parameters: [
          { type: 'text', text: clip(m.senderName, 30) },
          { type: 'text', text: clip(m.body.replace(/\s+/g, ' '), 60) },
        ] }],
      },
    });
  },

  sendCode(to: string, code: string) {
    // Authentication templates take the code in the body and in the copy-code button.
    return post({
      messaging_product: 'whatsapp', to, type: 'template',
      template: {
        name: env('WA_TEMPLATE_VERIFY', 'caravan_verify_code'),
        language: { code: env('WA_TEMPLATE_LANG', 'en_US') },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: code }] },
          { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
        ],
      },
    });
  },
};

// Mark a member's message as read on WhatsApp (blue ticks) once it's in Caravan. Best effort.
export async function markRead(providerMessageId: string) {
  try {
    await fetch(graph(), {
      method: 'POST',
      headers: { authorization: `Bearer ${env('WA_ACCESS_TOKEN')}`, 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', status: 'read', message_id: providerMessageId }),
      signal: AbortSignal.timeout(5_000),
    });
  } catch { /* ignore */ }
}
