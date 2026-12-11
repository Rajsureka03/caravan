// Storage for the Caravan MCP server. Two implementations behind one interface:
//  - SupabaseStore: the real one. Uses the member's own Supabase session (access token), so Postgres row-level
//    security limits every read and write to that member. The service key is never used here.
//  - MemoryStore: in-process, for tests and local demos.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_NICHE_SETTINGS, type NicheSettings, type RawSources } from './niche/schemas.js';

export type EntityType = 'job' | 'event' | 'person' | 'company' | 'place' | 'listing' | 'topic';
export type SignalKind = 'view' | 'dwell' | 'save' | 'unsave' | 'dismiss' | 'apply' | 'rsvp' | 'attend' | 'skip'
  | 'draft' | 'send' | 'ignore' | 'reply' | 'follow' | 'goal';
export type Features = { tags?: string[]; company?: string; cat?: string; format?: string; city?: string; archetype?: string; role?: string; title?: string; subtitle?: string };
export type Signal = { kind: SignalKind; entity_type: EntityType; entity_id: string; features: Features; created_at: string };
export type ReminderKind = 'job' | 'event' | 'outreach';
export type ReminderStatus = 'pending' | 'sent' | 'snoozed' | 'done' | 'dismissed';
export type Reminder = { id: string; kind: ReminderKind; ref_id: string; title: string; due_at: string; status: ReminderStatus;
  payload: Record<string, unknown>; created_by: 'member' | 'agent' };
export type Outreach = { id: string; entity_type: 'job' | 'event' | 'person'; entity_id: string; channel: 'linkedin' | 'caravan' | 'email';
  target_name: string; target_position: string | null; company: string | null; role_title: string | null; target_url: string | null;
  context: Record<string, unknown>; draft: string; status: string; follow_up_at: string | null; created_at: string };
export type Recommendation = { id: string; entity_type: 'job' | 'event' | 'person'; entity_id: string; score: number; rationale: string;
  features: Features; surfaced_at: string; feedback: 'up' | 'down' | 'dismissed' | 'acted' | null };
export type Settings = { nudges_muted: boolean; mute_until: string | null; learning_paused: boolean; max_nudges_per_day: number;
  linkedin_daily_cap: number; quiet_start: number; quiet_end: number; tz: string };
export type Profile = { explicit: { tag: string; weight: number; primary: boolean }[]; learned: Record<string, number>; signals_90d: number;
  settings: Partial<Settings>; half_life_days: number };
export type DispatchAction = 'staged' | 'opened' | 'copied' | 'confirmed_sent' | 'replied' | 'no_reply';

export const DEFAULT_SETTINGS: Settings = { nudges_muted: false, mute_until: null, learning_paused: false, max_nudges_per_day: 3,
  linkedin_daily_cap: 10, quiet_start: 22, quiet_end: 8, tz: 'America/New_York' };
export const HALF_LIFE_DAYS = 21;
// Same weights as agent_interest_profile() in sql/273_agent_memory.sql, so tests and production agree.
export const SIGNAL_WEIGHT: Record<SignalKind, number> = { apply: 3, attend: 3, reply: 3, goal: 3, rsvp: 2.5, send: 2, save: 2, follow: 1.5,
  draft: 1, dwell: 0.6, view: 0.25, unsave: -1, skip: -1, ignore: -0.5, dismiss: -2 };

export interface Store {
  addSignal(s: Omit<Signal, 'created_at'>): Promise<void>;
  profile(): Promise<Profile>;
  resetLearning(scope: 'signals' | 'recommendations' | 'all'): Promise<Record<string, unknown>>;
  settings(): Promise<Settings>;
  updateSettings(p: Partial<Settings>): Promise<Settings>;
  setExplicitTags(tags: { tag: string; weight: number; primary?: boolean }[]): Promise<void>;
  createReminder(r: Omit<Reminder, 'id' | 'status'>): Promise<Reminder>;
  listReminders(o: { dueBefore?: string; status?: ReminderStatus[]; limit?: number }): Promise<Reminder[]>;
  updateReminder(id: string, p: Partial<Pick<Reminder, 'status' | 'due_at'>>): Promise<Reminder | null>;
  saveOutreach(o: Omit<Outreach, 'id' | 'created_at' | 'status'> & { status?: string }): Promise<Outreach>;
  getOutreach(id: string): Promise<Outreach | null>;
  listOutreach(limit: number): Promise<Outreach[]>;
  stageDispatch(id: string, action: DispatchAction): Promise<{ ok: boolean; reason?: string; cap?: number; used?: number }>;
  saveRecommendations(r: Omit<Recommendation, 'id' | 'surfaced_at' | 'feedback'>[]): Promise<Recommendation[]>;
  recentRecommendations(days: number): Promise<Recommendation[]>;
  recommendationFeedback(id: string, f: NonNullable<Recommendation['feedback']>): Promise<void>;
  // Pass 282: niche content agent
  nicheSources(): Promise<RawSources>;
  nicheSettings(): Promise<NicheSettings>;
  saveNicheSettings(p: Partial<NicheSettings>): Promise<NicheSettings>;
}
export const EMPTY_SOURCES: RawSources = { feed_posts: [], saved_places: [], place_reviews: [], event_registrations: [], threads: [], thread_replies: [], thread_saves: [], class_posts: [], signals: [] };
const mergeNiche = (a: NicheSettings, p: Partial<NicheSettings>): NicheSettings => ({ ...a, ...p, sources: { ...a.sources, ...(p.sources || {}) }, renamed: { ...a.renamed, ...(p.renamed || {}) } });

// ---------- learned weights, computed the same way in memory and in SQL ----------
export function learnedWeights(signals: Signal[], now = Date.now()): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of signals) {
    const age = (now - Date.parse(s.created_at)) / 864e5; if (age > 180) continue;
    const w = SIGNAL_WEIGHT[s.kind] * Math.pow(0.5, age / HALF_LIFE_DAYS), f = s.features || {};
    const keys = [...(f.tags || []).map(t => 'tag:' + t.toLowerCase())];
    for (const k of ['company', 'cat', 'format', 'archetype'] as const) if (f[k]) keys.push(k + ':' + String(f[k]).toLowerCase());
    for (const k of keys) out[k] = (out[k] || 0) + w;
  }
  for (const k of Object.keys(out)) { out[k] = Math.round(out[k] * 1000) / 1000; if (Math.abs(out[k]) < 0.05) delete out[k]; }
  return out;
}

// job_outreach.job_key is unique per member: the job's key for a job, '<type>:<id>' for a person or event
export const outreachKey = (o: { entity_type: string; entity_id: string }) => o.entity_type === 'job' ? o.entity_id : o.entity_type + ':' + o.entity_id;
const uid = () => (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2));

export class MemoryStore implements Store {
  signals: Signal[] = []; reminders: Reminder[] = []; outreach: Outreach[] = []; recs: Recommendation[] = [];
  dispatch: { id: string; action: DispatchAction; channel: string; at: number }[] = [];
  explicit: Profile['explicit'] = []; set: Settings = { ...DEFAULT_SETTINGS };
  async addSignal(s: Omit<Signal, 'created_at'>) { if (!this.set.learning_paused) this.signals.push({ ...s, created_at: new Date().toISOString() }); }
  async profile(): Promise<Profile> {
    const d90 = Date.now() - 90 * 864e5;
    return { explicit: this.explicit, learned: learnedWeights(this.signals), signals_90d: this.signals.filter(s => Date.parse(s.created_at) > d90).length,
      settings: this.set, half_life_days: HALF_LIFE_DAYS };
  }
  async resetLearning(scope: 'signals' | 'recommendations' | 'all') {
    const n1 = scope !== 'recommendations' ? this.signals.length : 0, n2 = scope !== 'signals' ? this.recs.length : 0;
    if (n1) this.signals = []; if (n2) this.recs = [];
    return { signals_deleted: n1, recommendations_deleted: n2, profile_cleared: scope === 'all' };
  }
  async settings() { return this.set; }
  async updateSettings(p: Partial<Settings>) { this.set = { ...this.set, ...p }; return this.set; }
  async setExplicitTags(tags: { tag: string; weight: number; primary?: boolean }[]) { this.explicit = tags.map(t => ({ tag: t.tag, weight: t.weight, primary: !!t.primary })); }
  async createReminder(r: Omit<Reminder, 'id' | 'status'>) {
    const dup = this.reminders.find(x => x.kind === r.kind && x.ref_id === r.ref_id && x.due_at === r.due_at); if (dup) return dup;
    const x: Reminder = { ...r, id: uid(), status: 'pending' }; this.reminders.push(x); return x;
  }
  async listReminders(o: { dueBefore?: string; status?: ReminderStatus[]; limit?: number }) {
    return this.reminders.filter(r => (!o.status || o.status.includes(r.status)) && (!o.dueBefore || r.due_at <= o.dueBefore))
      .sort((a, b) => a.due_at.localeCompare(b.due_at)).slice(0, o.limit ?? 50);
  }
  async updateReminder(id: string, p: Partial<Pick<Reminder, 'status' | 'due_at'>>) {
    const r = this.reminders.find(x => x.id === id); if (!r) return null; Object.assign(r, p); return r;
  }
  async saveOutreach(o: Omit<Outreach, 'id' | 'created_at' | 'status'> & { status?: string }) {
    const k = outreachKey(o), old = this.outreach.find(x => outreachKey(x) === k);
    if (old) { Object.assign(old, o, { status: old.status === 'sent' ? old.status : 'draft_ready' }); return old; }
    const x: Outreach = { ...o, status: o.status ?? 'draft_ready', id: uid(), created_at: new Date().toISOString() }; this.outreach.push(x); return x;
  }
  async getOutreach(id: string) { return this.outreach.find(o => o.id === id) ?? null; }
  async listOutreach(limit: number) { return [...this.outreach].reverse().slice(0, limit); }
  async stageDispatch(id: string, action: DispatchAction) {
    const o = this.outreach.find(x => x.id === id); if (!o) throw new Error('not_found');
    const cap = this.set.linkedin_daily_cap, used = this.dispatch.filter(d => d.channel === o.channel && d.action === 'confirmed_sent' && Date.now() - d.at < 864e5).length;
    if (action === 'confirmed_sent' && o.channel === 'linkedin' && used >= cap) return { ok: false, reason: 'daily_cap', cap, used };
    this.dispatch.push({ id, action, channel: o.channel, at: Date.now() });
    if (action === 'confirmed_sent') { o.status = 'sent'; o.follow_up_at = o.follow_up_at ?? new Date(Date.now() + 5 * 864e5).toISOString();
      await this.createReminder({ kind: 'outreach', ref_id: o.id, title: 'Follow up with ' + o.target_name, due_at: o.follow_up_at, payload: { company: o.company, target_url: o.target_url }, created_by: 'agent' }); }
    if (action === 'opened' && o.status === 'draft_ready') o.status = 'opened';
    if (action === 'replied') o.status = 'done'; if (action === 'no_reply') o.status = 'follow_up_due';
    return { ok: true, cap, used: used + (action === 'confirmed_sent' ? 1 : 0) };
  }
  async saveRecommendations(r: Omit<Recommendation, 'id' | 'surfaced_at' | 'feedback'>[]) {
    const out = r.map(x => ({ ...x, id: uid(), surfaced_at: new Date().toISOString(), feedback: null })); this.recs.push(...out); return out;
  }
  async recentRecommendations(days: number) { const t = Date.now() - days * 864e5; return this.recs.filter(r => Date.parse(r.surfaced_at) > t); }
  async recommendationFeedback(id: string, f: NonNullable<Recommendation['feedback']>) { const r = this.recs.find(x => x.id === id); if (r) r.feedback = f; }
  raw: RawSources = EMPTY_SOURCES; niche: NicheSettings = { ...DEFAULT_NICHE_SETTINGS };
  async nicheSources() { return this.raw; }
  async nicheSettings() { return this.niche; }
  async saveNicheSettings(p: Partial<NicheSettings>) { this.niche = mergeNiche(this.niche, p); return this.niche; }
}

export class SupabaseStore implements Store {
  sb: SupabaseClient; token: string;
  constructor(url: string, publishableKey: string, accessToken: string) {
    this.token = accessToken;
    this.sb = createClient(url, publishableKey, { global: { headers: { Authorization: 'Bearer ' + accessToken } }, auth: { persistSession: false, autoRefreshToken: false } });
  }
  private async q<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> { const r = await p; if (r.error) throw new Error(r.error.message); return r.data as T; }
  async addSignal(s: Omit<Signal, 'created_at'>) { if ((await this.settings()).learning_paused) return; await this.q(this.sb.from('agent_signals').insert(s)); }
  async profile() { return this.q<Profile>(this.sb.rpc('agent_interest_profile')); }
  async resetLearning(scope: 'signals' | 'recommendations' | 'all') { return this.q<Record<string, unknown>>(this.sb.rpc('agent_reset_learning', { p_scope: scope })); }
  async settings() { const r = await this.q<Settings[]>(this.sb.from('agent_settings').select('*').limit(1)); return { ...DEFAULT_SETTINGS, ...(r[0] || {}) }; }
  async updateSettings(p: Partial<Settings>) { await this.q(this.sb.from('agent_settings').upsert({ ...p, updated_at: new Date().toISOString() })); return this.settings(); }
  async setExplicitTags(tags: { tag: string; weight: number; primary?: boolean }[]) {
    const { data } = await this.sb.auth.getUser(this.token); const user_id = data.user?.id; if (!user_id) throw new Error('sign_in');
    await this.q(this.sb.from('user_interests').delete().eq('user_id', user_id));
    if (tags.length) await this.q(this.sb.from('user_interests').insert(tags.map(t => ({ user_id, tag_slug: t.tag, weight: t.weight, is_primary: !!t.primary }))));
  }
  async createReminder(r: Omit<Reminder, 'id' | 'status'>) {
    return this.q<Reminder>(this.sb.from('agent_reminders').upsert(r, { onConflict: 'user_id,kind,ref_id,due_at', ignoreDuplicates: false }).select().single());
  }
  async listReminders(o: { dueBefore?: string; status?: ReminderStatus[]; limit?: number }) {
    let q = this.sb.from('agent_reminders').select('*').order('due_at').limit(o.limit ?? 50);
    if (o.status) q = q.in('status', o.status); if (o.dueBefore) q = q.lte('due_at', o.dueBefore);
    return this.q<Reminder[]>(q);
  }
  async updateReminder(id: string, p: Partial<Pick<Reminder, 'status' | 'due_at'>>) {
    const r = await this.q<Reminder[]>(this.sb.from('agent_reminders').update({ ...p, updated_at: new Date().toISOString() }).eq('id', id).select()); return r[0] ?? null;
  }
  async saveOutreach(o: Omit<Outreach, 'id' | 'created_at' | 'status'> & { status?: string }) {
    return this.q<Outreach>(this.sb.from('job_outreach').upsert({ ...o, job_key: outreachKey(o), status: o.status ?? 'draft_ready', updated_at: new Date().toISOString() }, { onConflict: 'user_id,job_key' }).select().single());
  }
  async getOutreach(id: string) { const r = await this.q<Outreach[]>(this.sb.from('job_outreach').select('*').eq('id', id)); return r[0] ?? null; }
  async listOutreach(limit: number) { return this.q<Outreach[]>(this.sb.from('job_outreach').select('*').order('created_at', { ascending: false }).limit(limit)); }
  async stageDispatch(id: string, action: DispatchAction) { return this.q<{ ok: boolean; reason?: string; cap?: number; used?: number }>(this.sb.rpc('outreach_stage_dispatch', { p_outreach: id, p_action: action })); }
  async saveRecommendations(r: Omit<Recommendation, 'id' | 'surfaced_at' | 'feedback'>[]) { return r.length ? this.q<Recommendation[]>(this.sb.from('agent_recommendations').insert(r).select()) : []; }
  async recentRecommendations(days: number) {
    return this.q<Recommendation[]>(this.sb.from('agent_recommendations').select('*').gte('surfaced_at', new Date(Date.now() - days * 864e5).toISOString()).order('surfaced_at', { ascending: false }).limit(500));
  }
  async recommendationFeedback(id: string, f: NonNullable<Recommendation['feedback']>) { await this.q(this.sb.from('agent_recommendations').update({ feedback: f, feedback_at: new Date().toISOString() }).eq('id', id)); }
  async nicheSources() { const r = await this.q<RawSources | null>(this.sb.rpc('niche_sources')); return { ...EMPTY_SOURCES, ...(r || {}) }; }   // sql/282
  async nicheSettings() { const r = await this.q<{ niche: Partial<NicheSettings> | null }[]>(this.sb.from('agent_settings').select('niche').limit(1)); return mergeNiche(DEFAULT_NICHE_SETTINGS, r[0]?.niche || {}); }
  async saveNicheSettings(p: Partial<NicheSettings>) { const next = mergeNiche(await this.nicheSettings(), p); await this.q(this.sb.from('agent_settings').upsert({ niche: next, updated_at: new Date().toISOString() })); return next; }
}
