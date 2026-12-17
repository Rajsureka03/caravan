'use client';
import { createLocalStore } from './localStore';

/**
 * Caravan v3 social tabs (Dec 16, 2026): one device-local store for the new Events, Jobs, People and Questions pages.
 * Everything here stays on this device (localStorage key `caravan_v3_state`). Signed-in members' event registrations and
 * connection requests go to Supabase instead (see the pages); this store covers the preview profile and the actions that
 * have no server table yet. Each mutation is an async repository method so it can move to a Workers / D1 API later
 * without changing the pages.
 */
/** Where a member is with a job they're tracking. 'closed' = rejected, withdrawn or no longer open. */
export type JobStage = 'applied' | 'interviewing' | 'offer' | 'closed';
export const JOB_STAGES: { k: JobStage; label: string }[] = [
  { k: 'applied', label: 'Applied' }, { k: 'interviewing', label: 'Interviewing' }, { k: 'offer', label: 'Offer' }, { k: 'closed', label: 'Closed' },
];
export interface JobTrack { stage: JobStage; at: string }
/** A question posted from the Questions page. `anon` = shown without the member's name. */
export interface AskPost { id: string; topic: string; context: string; question: string; at: string; anon?: boolean; visa?: string; degree?: string }
export interface ThreadReply { id: string; text: string; at: string; anon?: boolean }
export interface CaravanState {
  /** Event ids marked going on this device (preview profile only). */
  rsvps: string[];
  /** Apply links of saved jobs. */
  savedJobs: string[];
  /** Apply links the member said they applied to (kept in step with jobTrack for older readers). */
  appliedJobs: string[];
  /** Apply link -> where the member is with that job, and when it last changed. */
  jobTrack: Record<string, JobTrack>;
  /** Sample student ids: 'requested' after Connect. Sample students never accept on their own. */
  connections: Record<string, 'requested'>;
  /** Sample student ids waved at. */
  waves: string[];
  /** When each connection request was made (sample student id -> ISO time). */
  connectedAt: Record<string, string>;
  /** "Say hi" messages written to sample students; kept here, never sent (sample profiles). */
  hellos: Record<string, { text: string; at: string }>;
  /** Invites this device shared, by channel (copy, share, whatsapp, sms). Caravan can't see who joins from them yet. */
  invites: { via: string; at: string }[];
  /** Feed card id -> reactions this member added. */
  reactions: Record<string, string[]>;
  /** Questions asked from the Questions page, newest first. */
  questions: AskPost[];
  /** Peer answer and question ids upvoted. */
  upvotes: string[];
  /** Thread id (a sample thread or one of `questions`) -> replies this member wrote. */
  threadReplies: Record<string, ThreadReply[]>;
  /** Apply link -> when the member asked for a peer intro at that company. Kept on this device; nobody is contacted yet. */
  peerIntros: Record<string, string>;
}

export const EMPTY: CaravanState = { rsvps: [], savedJobs: [], appliedJobs: [], jobTrack: {}, connections: {}, waves: [], connectedAt: {}, hellos: {}, invites: [], reactions: {}, questions: [], upvotes: [], threadReplies: {}, peerIntros: {} };

const store = createLocalStore<CaravanState>('caravan_v3_state', EMPTY);
// Dec 17, 2026: a member's on-device activity goes with them when they sign out (lib/auth SIGNED_OUT_EVENT).
if (typeof window !== 'undefined') window.addEventListener('caravan:signed-out', () => store.reset());
/** Older saved states may miss newer fields; jobs marked applied before jobTrack existed count as 'applied'. */
const cur = (): CaravanState => {
  const s = { ...EMPTY, ...store.get() };
  const missing = s.appliedJobs.filter(u => !s.jobTrack[u]);
  return missing.length ? { ...s, jobTrack: { ...Object.fromEntries(missing.map(u => [u, { stage: 'applied' as const, at: '' }])), ...s.jobTrack } } : s;
};
const toggleIn = (list: string[], v: string) => list.includes(v) ? list.filter(x => x !== v) : [...list, v];

export function useCaravan(): CaravanState {
  const s = { ...EMPTY, ...store.use() };
  const missing = s.appliedJobs.filter(u => !s.jobTrack[u]);
  return missing.length ? { ...s, jobTrack: { ...Object.fromEntries(missing.map(u => [u, { stage: 'applied' as const, at: '' }])), ...s.jobTrack } } : s;
}

export const caravanStore = {
  get: cur,
  async toggleEventRsvp(id: string) { store.set(s => ({ ...EMPTY, ...s, rsvps: toggleIn(cur().rsvps, id) })); return cur().rsvps.includes(id); },
  async toggleSaveJob(url: string) { store.set(s => ({ ...EMPTY, ...s, savedJobs: toggleIn(cur().savedJobs, url) })); return cur().savedJobs.includes(url); },
  async toggleAppliedJob(url: string) { return (await caravanStore.setJobStage(url, cur().jobTrack[url] ? null : 'applied')) !== null; },
  /** Sets where the member is with a job (null stops tracking it). Returns the new stage. */
  async setJobStage(url: string, stage: JobStage | null) {
    store.set(s => {
      const c = cur(), t = { ...c.jobTrack };
      if (stage) t[url] = { stage, at: new Date().toISOString() }; else delete t[url];
      return { ...EMPTY, ...s, jobTrack: t, appliedJobs: stage ? (c.appliedJobs.includes(url) ? c.appliedJobs : [...c.appliedJobs, url]) : c.appliedJobs.filter(x => x !== url) };
    });
    return cur().jobTrack[url]?.stage ?? null;
  },
  async togglePeerConnect(id: string) {
    store.set(s => {
      const c = { ...cur().connections }, at = { ...cur().connectedAt };
      if (c[id]) { delete c[id]; delete at[id]; } else { c[id] = 'requested'; at[id] = new Date().toISOString(); }
      return { ...EMPTY, ...s, connections: c, connectedAt: at };
    });
    return !!cur().connections[id];
  },
  async waveAtPeer(id: string) { store.set(s => ({ ...EMPTY, ...s, waves: cur().waves.includes(id) ? cur().waves : [...cur().waves, id] })); },
  async sayHi(id: string, text: string) {
    store.set(s => ({ ...EMPTY, ...s, hellos: { ...cur().hellos, [id]: { text: text.trim().slice(0, 500), at: new Date().toISOString() } } }));
  },
  async logInvite(via: string) {
    store.set(s => ({ ...EMPTY, ...s, invites: [...cur().invites, { via, at: new Date().toISOString() }].slice(-200) }));
    return cur().invites.length;
  },
  async addSocialReaction(cardId: string, emoji: string) {
    store.set(s => { const r = { ...cur().reactions }; r[cardId] = toggleIn(r[cardId] ?? [], emoji); return { ...EMPTY, ...s, reactions: r }; });
  },
  async replyToThread(threadId: string, text: string, anon = false) {
    const r: ThreadReply = { id: 'r' + Date.now().toString(36), text: text.trim().slice(0, 1000), at: new Date().toISOString(), ...(anon ? { anon } : {}) };
    store.set(s => { const all = { ...cur().threadReplies }; all[threadId] = [...(all[threadId] ?? []), r]; return { ...EMPTY, ...s, threadReplies: all }; });
    return r;
  },
  /** Removes one of the member's own questions and the replies on it. */
  async deleteQuestion(id: string) {
    store.set(s => { const r = { ...cur().threadReplies }; delete r[id]; return { ...EMPTY, ...s, questions: cur().questions.filter(q => q.id !== id), threadReplies: r }; });
  },
  async submitAskQuestion(p: Omit<AskPost, 'id' | 'at'>) {
    const post: AskPost = { ...p, id: 'q' + Date.now().toString(36), at: new Date().toISOString() };
    store.set(s => ({ ...EMPTY, ...s, questions: [post, ...cur().questions].slice(0, 50) }));
    return post;
  },
  /** Toggles a peer-intro request for a job; returns true when it is now requested. */
  async requestPeerIntro(url: string) {
    const was = !!cur().peerIntros[url];
    store.set(s => { const r = { ...cur().peerIntros }; if (was) delete r[url]; else r[url] = new Date().toISOString(); return { ...EMPTY, ...s, peerIntros: r }; });
    return !was;
  },
  async upvoteAnswer(id: string) { store.set(s => ({ ...EMPTY, ...s, upvotes: toggleIn(cur().upvotes, id) })); },
  /** Testing and "start over". */
  reset() { store.set(EMPTY); },
};
