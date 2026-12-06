// Inbound: a member replied on WhatsApp / iMessage → put it into the right Caravan conversation.
import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { clip, Provider } from './bridge.ts';

const STOP = /^\s*(stop|unsubscribe|unlink|cancel)\s*$/i;
const START = /^\s*(start|resume|unstop)\s*$/i;

export type InboundResult = 'delivered' | 'duplicate' | 'unknown_sender' | 'no_thread' | 'opted_out' | 'resumed' | 'paused';

export async function deliverInbound(
  db: SupabaseClient, provider: Provider,
  m: { from: string; text: string; providerId: string; replyTo?: string },
): Promise<InboundResult> {
  const { data: link } = await db.from('msg_links').select('*')
    .eq('channel', provider.channel).eq('handle', m.from).in('status', ['connected', 'paused']).maybeSingle();
  if (!link) return 'unknown_sender';

  const now = new Date().toISOString();
  await db.from('msg_links').update({ last_inbound_at: now, updated_at: now }).eq('id', link.id);   // opens the 24h window

  // opt-out / opt-in keywords (required for business messaging; also just polite)
  if (STOP.test(m.text)) {
    await db.from('msg_links').update({ status: 'paused', paused_reason: 'opt_out', updated_at: now }).eq('id', link.id);
    await provider.send({ to: m.from, senderName: 'Caravan', body: 'Done — Caravan messages won’t come here any more. Reply START to turn them back on, or manage this in Caravan › Settings.', windowOpen: true });
    return 'opted_out';
  }
  if (START.test(m.text) && link.status === 'paused') {
    await db.from('msg_links').update({ status: 'connected', paused_reason: null, last_error: null, updated_at: now }).eq('id', link.id);
    await provider.send({ to: m.from, senderName: 'Caravan', body: 'You’re back on. New Caravan messages will show up here.', windowOpen: true });
    return 'resumed';
  }
  if (link.status !== 'connected') return 'paused';

  // webhooks can be delivered more than once: skip anything already stored
  if (m.providerId) {
    const { count } = await db.from('messages').select('id', { count: 'exact', head: true })
      .eq('sender_id', link.user_id).contains('metadata', { provider_id: m.providerId });
    if ((count ?? 0) > 0) return 'duplicate';
  }

  // which conversation? the message they swiped-to-reply on, else the last one we forwarded to them
  let target: string | null = null;
  if (m.replyTo) {
    const { data } = await db.from('msg_outbox').select('sender_id').eq('link_id', link.id).eq('provider_message_id', m.replyTo).maybeSingle();
    target = data?.sender_id ?? null;
  }
  if (!target) {
    const { data } = await db.from('msg_outbox').select('sender_id').eq('link_id', link.id)
      .not('provider_message_id', 'is', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
    target = data?.sender_id ?? null;
  }
  if (!target) {
    await provider.send({ to: m.from, senderName: 'Caravan', body: 'There’s no Caravan conversation to reply to yet. When someone messages you on Caravan, reply to that message here.', windowOpen: true });
    return 'no_thread';
  }

  const { error } = await db.from('messages').insert({
    sender_id: link.user_id, recipient_id: target, body: clip(m.text, 4000), message_type: 'text',
    metadata: { via: provider.channel, provider_id: m.providerId || null },
  });
  if (error) throw new Error('insert failed: ' + error.message);   // non-2xx → the provider retries the webhook
  return 'delivered';
}
