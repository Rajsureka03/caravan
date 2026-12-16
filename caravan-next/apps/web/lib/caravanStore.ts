'use client';
import { createLocalStore } from './localStore';

/**
 * Caravan v3 social tabs (Dec 16, 2026): one device-local store for the new Events, Jobs, People and Questions pages.
 * Everything here stays on this device (localStorage key `caravan_v3_state`). Signed-in members' event registrations and
 * connection requests go to Supabase instead (see the pages); this store covers the preview profile and the actions that
 * have no server table yet. Each mutation is an async repository method so it can move to a Workers / D1 API later
 * without changing the pages.
 */
export interface AskPost { id: string; topic: string; context: string; question: string; at: string }
export interface CaravanState {
  /** Event ids marked going on this device (preview profile only). */
  rsvps: string[];
  /** Apply links of saved jobs. */
  savedJobs: string[];
  /** Apply links the member said they applied to. */
  appliedJobs: string[];
  /** Sample student ids: 'requested' after Connect. Sample students never accept on their own. */
  connections: Record<string, 'requested'>;
  /** Sample student ids waved at. */
  waves: string[];
  /** Feed card id -> reactions this member added. */
  reactions: Record<string, string[]>;
  /** Questions asked from the Questions page, newest first. */
  questions: AskPost[];
  /** Peer answer ids upvoted. */
  upvotes: string[];
}

export const EMPTY: CaravanState = { rsvps: [], savedJobs: [], appliedJobs: [], connections: {}, waves: [], reactions: {}, questions: [], upvotes: [] };

const store = createLocalStore<CaravanState>('caravan_v3_state', EMPTY);
/** Older saved states may miss newer fields. */
const cur = (): CaravanState => ({ ...EMPTY, ...store.get() });
const toggleIn = (list: string[], v: string) => list.includes(v) ? list.filter(x => x !== v) : [...list, v];

export function useCaravan(): CaravanState { return { ...EMPTY, ...store.use() }; }

export const caravanStore = {
  get: cur,
  async toggleEventRsvp(id: string) { store.set(s => ({ ...EMPTY, ...s, rsvps: toggleIn(cur().rsvps, id) })); return cur().rsvps.includes(id); },
  async toggleSaveJob(url: string) { store.set(s => ({ ...EMPTY, ...s, savedJobs: toggleIn(cur().savedJobs, url) })); return cur().savedJobs.includes(url); },
  async toggleAppliedJob(url: string) { store.set(s => ({ ...EMPTY, ...s, appliedJobs: toggleIn(cur().appliedJobs, url) })); return cur().appliedJobs.includes(url); },
  async togglePeerConnect(id: string) {
    store.set(s => { const c = { ...cur().connections }; if (c[id]) delete c[id]; else c[id] = 'requested'; return { ...EMPTY, ...s, connections: c }; });
    return !!cur().connections[id];
  },
  async waveAtPeer(id: string) { store.set(s => ({ ...EMPTY, ...s, waves: cur().waves.includes(id) ? cur().waves : [...cur().waves, id] })); },
  async addSocialReaction(cardId: string, emoji: string) {
    store.set(s => { const r = { ...cur().reactions }; r[cardId] = toggleIn(r[cardId] ?? [], emoji); return { ...EMPTY, ...s, reactions: r }; });
  },
  async submitAskQuestion(p: Omit<AskPost, 'id' | 'at'>) {
    const post: AskPost = { ...p, id: 'q' + Date.now().toString(36), at: new Date().toISOString() };
    store.set(s => ({ ...EMPTY, ...s, questions: [post, ...cur().questions].slice(0, 50) }));
    return post;
  },
  async upvoteAnswer(id: string) { store.set(s => ({ ...EMPTY, ...s, upvotes: toggleIn(cur().upvotes, id) })); },
  /** Testing and "start over". */
  reset() { store.set(EMPTY); },
};
