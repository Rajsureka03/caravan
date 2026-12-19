'use client';
/**
 * Caravan Search Agent: the client side of supabase-migrations/20261218_action_receipts.sql (Dec 18, 2026). Every call goes
 * through a security-definer function. Until the migration is applied (function missing → 404), preferences fall back to
 * the safe defaults (everything off) and receipts are kept on this device, so the receipt feed still has an undo path.
 */
import { getSession } from './auth';
import { missingFn, rpc } from './sb';
import { DEFAULT_PREFS, type AgentPrefs, type ConsentTier } from './agentPolicy';

// ---------------------------------------------------------------- preferences
export interface CommunityPrivacy { community: string; visible: boolean; tier: ConsentTier | null }
export interface AgentSettings extends AgentPrefs { communities: CommunityPrivacy[]; stored: 'server' | 'device' }
const PREFS_KEY = 'caravan-next.agentPrefs';
const local = <T,>(k: string, fallback: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : fallback; } catch { return fallback; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };
const userKey = (k: string) => `${k}.${getSession()?.user.id ?? 'anon'}`;

function clean(p: Partial<AgentPrefs> | null | undefined): AgentPrefs {
  const tier = p?.introTier;
  return {
    autoRsvpEnabled: p?.autoRsvpEnabled === true,
    autoRsvpTags: Array.isArray(p?.autoRsvpTags) ? p!.autoRsvpTags.filter(t => typeof t === 'string').map(t => t.toLowerCase()).slice(0, 30) : [],
    autoRsvpDailyCap: Math.min(5, Math.max(0, Number.isFinite(p?.autoRsvpDailyCap) ? Number(p!.autoRsvpDailyCap) : DEFAULT_PREFS.autoRsvpDailyCap)),
    introTier: tier === 'double_opt_in' || tier === 'auto_request' ? tier : 'shortlist',
  };
}

export async function loadAgentSettings(): Promise<AgentSettings> {
  if (getSession()) {
    try {
      const r = await rpc<Partial<AgentPrefs> & { communities?: CommunityPrivacy[] }>('agent_prefs_get', {});
      return { ...clean(r), communities: Array.isArray(r.communities) ? r.communities : [], stored: 'server' };
    } catch (e) { if (!missingFn(e)) throw e; }
  }
  return { ...clean(local<Partial<AgentPrefs>>(userKey(PREFS_KEY), DEFAULT_PREFS)), communities: [], stored: 'device' };
}

export async function saveAgentSettings(p: Partial<AgentPrefs>): Promise<AgentSettings> {
  if (getSession()) {
    try { const r = await rpc<Partial<AgentPrefs> & { communities?: CommunityPrivacy[] }>('agent_prefs_set', { p }); return { ...clean(r), communities: r.communities ?? [], stored: 'server' }; }
    catch (e) { if (!missingFn(e)) throw e; }
  }
  const next = clean({ ...local<Partial<AgentPrefs>>(userKey(PREFS_KEY), DEFAULT_PREFS), ...p });
  save(userKey(PREFS_KEY), next);
  return { ...next, communities: [], stored: 'device' };
}

export const setCommunityPrivacy = (community: string, visible: boolean, tier: ConsentTier | null) =>
  rpc<void>('community_privacy_set', { p_community: community, p_visible: visible, p_tier: tier });

// ---------------------------------------------------------------- receipts
export type ReceiptKind = 'tsenta_handoff' | 'auto_rsvp' | 'rsvp_confirmed' | 'intro_request' | 'auto_intro';
export type ReceiptStatus = 'sent' | 'applied' | 'not_applied' | 'undone' | 'done' | 'cancelled' | 'pending' | 'accepted' | 'declined' | 'revoked';
export interface Receipt { id: string; kind: ReceiptKind; ref: string; meta: Record<string, unknown>; status: ReceiptStatus; created_at: string; updated_at: string; device?: boolean }
const REC_KEY = 'caravan-next.receipts';
const subs = new Set<() => void>();
const changed = () => subs.forEach(f => f());
export const onReceiptsChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

function deviceReceipts(): Receipt[] { return local<Receipt[]>(userKey(REC_KEY), []); }
function putDevice(list: Receipt[]) { save(userKey(REC_KEY), list.slice(0, 200)); }

export async function logReceipt(kind: ReceiptKind, ref: string, meta: Record<string, unknown>, status: ReceiptStatus): Promise<Receipt> {
  const now = new Date().toISOString();
  if (getSession()) {
    try {
      const id = await rpc<string>('receipt_log', { p_kind: kind, p_ref: ref, p_meta: meta, p_status: status });
      changed(); return { id, kind, ref, meta, status, created_at: now, updated_at: now };
    } catch (e) { if (!missingFn(e)) throw e; }
  }
  const r: Receipt = { id: `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, kind, ref, meta, status, created_at: now, updated_at: now, device: true };
  putDevice([r, ...deviceReceipts()]); changed();
  return r;
}

export async function listReceipts(limit = 50): Promise<Receipt[]> {
  let server: Receipt[] = [];
  if (getSession()) { try { server = await rpc<Receipt[]>('receipts_mine', { p_limit: limit }); } catch (e) { if (!missingFn(e)) throw e; } }
  return [...server, ...deviceReceipts()].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit);
}

export async function setReceiptStatus(r: Receipt, status: ReceiptStatus) {
  if (r.device) putDevice(deviceReceipts().map(x => x.id === r.id ? { ...x, status, updated_at: new Date().toISOString() } : x));
  else await rpc<void>('receipt_set_status', { p_id: r.id, p_status: status });
  changed();
}

/** Ids of events the member cancelled or undid: auto-RSVP never picks them again. */
export const undoneEvents = (list: Receipt[]) => list.filter(r => (r.kind === 'auto_rsvp' || r.kind === 'rsvp_confirmed') && r.status === 'cancelled').map(r => r.ref);
/** Automatic RSVPs made since local midnight. */
export const autoRsvpsToday = (list: Receipt[], now = new Date()) => {
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
  return list.filter(r => r.kind === 'auto_rsvp' && Date.parse(r.created_at) >= midnight.getTime()).length;
};

// ---------------------------------------------------------------- metrics (best effort, never blocks the UI)
export type MetricName = 'card_shown' | 'gated_shown' | 'gate_confirmed' | 'not_a_match' | 'tsenta_click';
export function metric(name: MetricName, ref?: string) {
  if (!getSession()) return;
  rpc<void>('agent_metric', { p_name: name, p_ref: ref ?? null }).catch(() => { /* metrics never get in the way */ });
}

// ---------------------------------------------------------------- RSVP, intros, block / mute
export const setRsvp = (eventId: string, on: boolean) => rpc<number>('event_rsvp_set', { p_event: eventId, p_on: on });
export const requestIntro = (to: string, community: string | null, auto = false) => rpc<string>('request_intro', { p_to: to, p_community: community, p_auto: auto });
export const revokeIntro = (id: string) => rpc<void>('revoke_intro', { p_id: id });
export const respondIntro = (id: string, accept: boolean) => rpc<string>('respond_intro', { p_id: id, p_accept: accept });
export const setBlocked = (who: string, on: boolean) => rpc<void>('member_block_set', { p_who: who, p_on: on });
export const setMuted = (who: string, on: boolean) => rpc<void>('member_mute_set', { p_who: who, p_on: on });
export const blocksAndMutes = () => rpc<{ blocked: string[]; muted: string[] }>('my_blocks_mutes', {});

/** Plain words for the server's refusal codes. */
export function introError(e: unknown): string {
  const m = e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : e instanceof Error ? e.message : String(e);
  const k = ['blocked', 'hidden_in_community', 'peer_not_taking_intros', 'my_tier_shortlist', 'rate_limited', 'already_linked', 'cross_border_needs_both', 'not_signed_in'].find(c => m.includes(c));
  return ({
    blocked: 'You can’t send this request.',
    hidden_in_community: 'They aren’t taking intros in this community.',
    peer_not_taking_intros: 'They aren’t taking intro requests right now.',
    my_tier_shortlist: 'Your intro setting is Shortlist only. Change it in Settings › Privacy to send requests.',
    rate_limited: 'You’ve sent the most requests for now. Try again tomorrow.',
    already_linked: 'You’re already connected, or a request is waiting.',
    cross_border_needs_both: 'Intros across countries are never sent automatically. Send it yourself instead.',
    not_signed_in: 'Sign in to send intro requests.',
  } as Record<string, string>)[k ?? ''] ?? 'That didn’t work. Try again.';
}
