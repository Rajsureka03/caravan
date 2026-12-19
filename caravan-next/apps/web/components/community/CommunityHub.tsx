'use client';
/**
 * Caravan Community (Dec 16, 2026): the community hub that /next/chat opens on, for international students.
 * One self-contained React + Tailwind file (imports only react and lucide-react), so it also runs on its own: render
 * <CommunityHub /> anywhere. Inside Caravan the page passes `onAsk` (switch to the Ask Caravan workspace) and
 * `findSources` (Caravan's real search, used only when the writer asks for it).
 *
 * - Channels with flair (Reddit), up/down votes and threaded replies two levels deep.
 * - Visual multi-card posts you swipe through, reactions and saves (Instagram).
 * - Discover: one full-height card at a time with snap scrolling, plus "Remix" replies that quote the original (TikTok).
 * - Composer with three formats (Post, Cards, Prompt), channel / flair / stage / language, meetup time shown in each
 *   reader's own time zone, and optional drafting help that only suggests: nothing changes until the writer taps it.
 * - Saved and Yours views, inline Edit and Delete for your own posts and replies, live search and sort.
 * State lives in localStorage (`caravan_community_v1`) behind async `communityRepo` methods, ready to move to an API.
 * Seed posts and replies are invented examples and carry a "Sample" tag (Caravan rule: sample data is always labelled).
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { dropIn, scrimIn, sheetIn } from '@/components/motion/primitives';
import {
  ArrowBigDown, ArrowBigUp, Bookmark, Check, ChevronLeft, ChevronRight, Clock, Compass, CornerDownRight, Flame, Hash, Home, Layers,
  Link2, MapPin, MessageSquare, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Pencil, Plus, Repeat2, Scale, Search, Sparkles, Trash2,
  Share2, TrendingUp, User, Wand2, X,
} from 'lucide-react';
import { useListMotion } from '@/components/motion/useListMotion';
import { CATEGORY_LABEL, cleanAlt, reviewCurated, rowHubs, useCurated, type CuratedRow } from '@/lib/curated';
import { basePath } from '@/lib/countries';
import { HUB_GUIDES, HUB_RANK, HUBS, hubOf, sourceHost, useHub, type HubChoice, type HubGuide, type HubId, type HubImage } from '@/lib/hubs';

/* ------------------------------------------------------------------ model */

type ChannelId = 'housing' | 'finds' | 'meetups' | 'visa' | 'firstyear' | 'grad' | 'uxlab';
type Kind = 'post' | 'cards' | 'prompt';
type Stage = 'Incoming' | 'First-year' | 'Undergrad' | 'Grad' | 'Alumni';
type Reaction = '🔥' | '🫶' | '😂';
type Tone = 'ink' | 'sand' | 'sky' | 'moss' | 'rose';
export type View = 'feed' | 'discover' | 'saved' | 'mine' | 'options';
/** What the hub hands a host's Yours view: your posts and your saved posts, already rendered as cards. */
export interface YoursCtx { posts: ReactNode; postCount: number; saved: ReactNode; savedCount: number; newPost: () => void }
/** What the hub hands a host's Discover view: the community swipe (kept as is) and a way to open Yours. */
export interface DiscoverCtx { swipe: ReactNode; openYours: () => void }
type Sort = 'hot' | 'new' | 'top';

interface Author { name: string; handle: string; flag: string; school: string; stage: Stage; tz: string }
interface Slide { text: string; tone: Tone }
interface SourceLink { title: string; url: string }
interface Post {
  id: string; channel: ChannelId; kind: Kind; title: string; body: string; slides?: Slide[]; flair: string[]; stage: Stage; lang: string;
  when?: string; where?: string; sources?: SourceLink[]; remixOf?: string;
  author: Author; at: string; votes: number; reacts: Record<Reaction, number>; sample?: boolean; mine?: boolean; edited?: boolean;
  /** Dec 18, 2026 (socialFeedV2): the hub a post belongs to, its credited photo, and whether the Caravan team wrote it. */
  hub?: HubId; image?: HubImage; team?: boolean;
  /** Dec 19, 2026: feed-curator posts can belong to several hubs or to all of them, and carry the DSO note on visa posts. */
  hubs?: HubId[] | 'all'; note?: string;
}
interface Reply { id: string; postId: string; parentId: string | null; author: Author; text: string; at: string; votes: number; sample?: boolean; mine?: boolean; edited?: boolean }
interface State { posts: Post[]; replies: Reply[]; myVotes: Record<string, 1 | -1>; myReacts: Record<string, Reaction[]>; saved: string[]; railOpen: boolean }

export const CHANNELS: { id: ChannelId; name: string; blurb: string }[] = [
  { id: 'housing', name: 'Housing & sublets', blurb: 'Rooms, sublets, roommates' },
  { id: 'finds', name: 'Local finds', blurb: 'Food, groceries, cheap things' },
  { id: 'meetups', name: 'Meetups', blurb: 'Campus and city plans' },
  { id: 'visa', name: 'Visa & work', blurb: 'F-1, OPT, CPT, H-1B' },
  { id: 'firstyear', name: 'First year', blurb: 'Arriving and settling in' },
  { id: 'grad', name: 'Grad life', blurb: 'Labs, TA work, research' },
  { id: 'uxlab', name: 'UX/UI lab', blurb: 'Design crits and product experiments' },
];
const FLAIRS: Record<ChannelId, string[]> = {
  housing: ['Sublet', 'Roommate wanted', 'Move-out sale', 'Lease question'],
  finds: ['Food', 'Groceries', 'Free stuff', 'Deal'],
  meetups: ['This week', 'Language exchange', 'Festival', 'Study group'],
  visa: ['OPT', 'CPT', 'H-1B', 'Travel', 'Taxes'],
  firstyear: ['Arrival', 'Bank & phone', 'Classes', 'Homesick'],
  grad: ['Research', 'TA / RA', 'Funding', 'Conference'],
  uxlab: ['Crit wanted', 'Case study', 'Prototype', 'Job hunt'],
};
const STAGES: Stage[] = ['Incoming', 'First-year', 'Undergrad', 'Grad', 'Alumni'];
const LANGS = ['English', 'Hindi', 'Mandarin', 'Spanish', 'Portuguese', 'Arabic', 'Korean', 'Vietnamese', 'Yoruba', 'French', 'Turkish'];
const REACTIONS: Reaction[] = ['🔥', '🫶', '😂'];
const TONES: Record<Tone, string> = {
  ink: 'bg-zinc-900 text-zinc-100 border-white/15', sand: 'bg-[#E9DFC9] text-[#2A2116] border-black/10', sky: 'bg-[#CFE3F7] text-[#0F2338] border-black/10',
  moss: 'bg-[#D4E5C8] text-[#16240E] border-black/10', rose: 'bg-[#F4D3D3] text-[#3A1414] border-black/10',
};
const chName = (id: ChannelId) => CHANNELS.find(c => c.id === id)?.name ?? id;

const ME: Author = { name: 'Rohan Mehta', handle: '@rohan_m', flag: '🇮🇳', school: 'NYU', stage: 'Grad', tz: 'America/New_York' };
const A = (name: string, handle: string, flag: string, school: string, stage: Stage, tz: string): Author => ({ name, handle, flag, school, stage, tz });
const P = {
  mei: A('Mei Lin', '@mei_l', '🇨🇳', 'Northeastern', 'Grad', 'America/New_York'),
  kofi: A('Kofi Mensah', '@kofi_m', '🇬🇭', 'Georgia Tech', 'Undergrad', 'America/New_York'),
  ana: A('Ana Souza', '@ana_souza', '🇧🇷', 'UT Austin', 'Incoming', 'America/Chicago'),
  omar: A('Omar Haddad', '@omar_h', '🇯🇴', 'Columbia', 'Grad', 'America/New_York'),
  jiwoo: A('Ji-woo Park', '@jiwoo_p', '🇰🇷', 'UCLA', 'First-year', 'America/Los_Angeles'),
  priya: A('Priya Shah', '@priya_s', '🇮🇳', 'Purdue', 'Grad', 'America/Indiana/Indianapolis'),
  lucia: A('Lucía Gómez', '@lucia_g', '🇨🇴', 'UIUC', 'First-year', 'America/Chicago'),
  minh: A('Minh Tran', '@minh_t', '🇻🇳', 'UW Seattle', 'Alumni', 'America/Los_Angeles'),
  aylin: A('Aylin Kaya', '@aylin_k', '🇹🇷', 'CMU', 'Grad', 'America/New_York'),
  tunde: A('Tunde Bello', '@tunde_b', '🇳🇬', 'ASU', 'Undergrad', 'America/Phoenix'),
};

/** The Caravan team: writes the hub guides from official pages (lib/hubs). Not a student, so no school or stage is shown. */
const TEAM: Author = { name: 'Caravan team', handle: '@caravan', flag: '', school: 'Caravan', stage: 'Alumni', tz: 'America/New_York' };
const guidePost = (g: HubGuide): Post => ({
  id: g.id, channel: g.channel, kind: 'post', title: g.title, body: g.body, flair: [g.flair], stage: 'Alumni', lang: 'English',
  sources: [g.source], author: TEAM, at: g.at, votes: 0, reacts: { '🔥': 0, '🫶': 0, '😂': 0 }, hub: g.hub, image: g.image, team: true,
});
/** Dec 19, 2026: a feed-curator row (Supabase curated_posts) as a Caravan team post. Real counts only: zero votes and reactions. */
const CURATED_CHANNEL: Record<string, ChannelId> = { visa_work: 'visa', arrival: 'firstyear', housing: 'housing', money: 'finds', campus_life: 'firstyear', events: 'meetups', safety: 'firstyear' };
export const curatedPost = (r: CuratedRow): Post => {
  const hubs = rowHubs(r);
  return {
    id: 'cur-' + r.id, channel: CURATED_CHANNEL[r.category] ?? 'firstyear', kind: 'post', title: r.title, body: r.body, flair: [CATEGORY_LABEL[r.category] ?? 'Update', ...(r.post_type === 'evergreen' ? ['Tip'] : [])],
    stage: 'Alumni', lang: 'English', sources: r.source_url ? [{ title: r.source_name || sourceHost(r.source_url), url: r.source_url }] : [], author: TEAM,
    at: r.reviewed_at || r.created_at || new Date().toISOString(), votes: 0, reacts: { '🔥': 0, '🫶': 0, '😂': 0 }, team: true,
    hub: hubs !== 'all' && hubs.length === 1 ? hubs[0] : undefined, hubs, note: r.disclaimer || undefined,
    image: r.image_url ? { src: r.image_url, alt: cleanAlt(r.image_alt), credit: (r.image_credit || '').replace(/^Photo:\s*/, ''), license: '', href: r.image_credit_url || r.image_url, w: 1280, h: 720 } : undefined,
  };
};
/** Guides as posts, Atlanta first. Real counts only: they start at zero votes and reactions. */
export const GUIDE_POSTS: Post[] = HUB_GUIDES.map(guidePost);
/** Dec 18, 2026 (socialFeedV2): what the Feed shows: the team's guides plus members' own posts. The invented Sample posts stay
 *  in the store for the old view but are never shown here. */
const v2Posts = (st: State) => [...GUIDE_POSTS, ...st.posts.filter(p => !p.sample && !GUIDE_POSTS.some(g => g.id === p.id))];

/** Invented examples, labelled Sample. Times are relative to first launch; meetup dates are in the coming days. */
function seed(now: number): { posts: Post[]; replies: Reply[] } {
  const ago = (m: number) => new Date(now - m * 60000).toISOString();
  const inDays = (d: number, h: number) => { const t = new Date(now); t.setDate(t.getDate() + d); t.setHours(h, 0, 0, 0); return t.toISOString(); };
  const r = (a: number, b: number, c: number): Record<Reaction, number> => ({ '🔥': a, '🫶': b, '😂': c });
  const s = (p: Omit<Post, 'sample'>): Post => ({ ...p, sample: true });
  const posts: Post[] = [
    s({ id: 's1', channel: 'firstyear', kind: 'cards', title: 'Week one, in five cards', body: 'What I wish someone had told me before I landed at JFK.', flair: ['Arrival'], stage: 'Grad', lang: 'English', author: P.mei, at: ago(40), votes: 212, reacts: r(64, 88, 9),
      slides: [{ text: 'Get a US number before anything else. Bank, housing and 2FA all ask for it.', tone: 'sky' }, { text: 'Your I-20 and passport live in one folder. Not your checked bag.', tone: 'sand' }, { text: 'Groceries: buy rice in 20 lb bags from the Asian market, not the campus store.', tone: 'moss' }, { text: 'Say yes to the first three invites, even when you’re tired.', tone: 'rose' }, { text: 'Homesick in week 3 is normal. Call home on a schedule, not on impulse.', tone: 'ink' }] }),
    s({ id: 's2', channel: 'housing', kind: 'post', title: 'Summer sublet near Home Park, $780/mo', body: '1BR in a 3BR, 6 min walk to campus. Furnished, in-unit laundry, quiet roommates (both grad students). May 15 to Aug 10. DM me for photos.', flair: ['Sublet'], stage: 'Undergrad', lang: 'English', author: P.kofi, at: ago(95), votes: 47, reacts: r(6, 11, 0) }),
    s({ id: 's3', channel: 'visa', kind: 'prompt', title: 'When did you file for OPT, and how long did the card take?', body: 'Comment with your filing month and how many weeks until the card arrived. Helps the people filing this spring.', flair: ['OPT'], stage: 'Grad', lang: 'English', author: P.omar, at: ago(180), votes: 138, reacts: r(12, 30, 2) }),
    s({ id: 's4', channel: 'meetups', kind: 'post', title: 'Spanish ↔ English exchange, Thursday', body: 'Half an hour each language, then dinner. All levels. I’ll bring arepas if enough people come.', flair: ['Language exchange'], stage: 'First-year', lang: 'Spanish', when: inDays(2, 18), where: 'Illini Union, 2nd floor lounge', author: P.lucia, at: ago(230), votes: 73, reacts: r(14, 22, 3) }),
    s({ id: 's5', channel: 'uxlab', kind: 'cards', title: 'Crit wanted: onboarding for a roommate-matching app', body: 'Three screens from my class project. Be honest, I can take it.', flair: ['Crit wanted', 'Prototype'], stage: 'Grad', lang: 'English', author: P.aylin, at: ago(300), votes: 96, reacts: r(20, 7, 1),
      slides: [{ text: 'Screen 1: “What’s your sleep schedule?” with a slider from early bird to night owl.', tone: 'ink' }, { text: 'Screen 2: pick 3 of 12 house rules that matter most to you.', tone: 'sky' }, { text: 'Screen 3: matches ranked, with the two rules you disagree on shown first.', tone: 'sand' }] }),
    s({ id: 's6', channel: 'finds', kind: 'post', title: 'Tteokbokki that tastes like Seoul, 25 min from Westwood', body: 'Koreatown, take the 720 bus. Order the rosé tteokbokki. Cash is faster at lunch.', flair: ['Food'], stage: 'First-year', lang: 'Korean', author: P.jiwoo, at: ago(410), votes: 158, reacts: r(71, 19, 4) }),
    s({ id: 's7', channel: 'grad', kind: 'post', title: 'TA offer says 20 hours. It’s never 20 hours.', body: 'Second-year PhD here. Track your hours for two weeks and bring the log to your advisor early. On F-1, on-campus work is capped at 20 hours a week during the semester, so it matters.', flair: ['TA / RA'], stage: 'Grad', lang: 'English', author: P.priya, at: ago(620), votes: 201, reacts: r(33, 41, 27) }),
    s({ id: 's8', channel: 'meetups', kind: 'post', title: 'Afrobeats night + jollof, Saturday', body: 'African Students Union kickoff. Free entry with student ID, food until it runs out.', flair: ['Festival'], stage: 'Undergrad', lang: 'Yoruba', when: inDays(4, 20), where: 'Memorial Union, Tempe', author: P.tunde, at: ago(700), votes: 119, reacts: r(58, 15, 6) }),
    s({ id: 's9', channel: 'housing', kind: 'prompt', title: 'Incoming in Fall: how did you find housing without seeing it?', body: 'Reply with what worked, and one red flag you’d warn us about.', flair: ['Lease question'], stage: 'Incoming', lang: 'Portuguese', author: P.ana, at: ago(900), votes: 88, reacts: r(4, 26, 0) }),
    s({ id: 's10', channel: 'uxlab', kind: 'post', title: 'Got the offer: product design, H-1B sponsored', body: 'Two years of portfolio rewrites. What finally worked: one deep case study instead of five shallow ones, and asking about sponsorship in the first recruiter call, not the last.', flair: ['Job hunt'], stage: 'Alumni', lang: 'English', author: P.minh, at: ago(1300), votes: 344, reacts: r(120, 96, 3) }),
  ];
  const rep = (id: string, postId: string, parentId: string | null, author: Author, text: string, m: number, votes: number): Reply => ({ id, postId, parentId, author, text, at: ago(m), votes, sample: true });
  const replies: Reply[] = [
    rep('r1', 's3', null, P.priya, 'Filed in February, card came in 9 weeks. Apply as soon as your DSO puts the recommendation in SEVIS.', 150, 41),
    rep('r2', 's3', 'r1', P.omar, 'Did you add premium processing? I keep hearing mixed things.', 140, 6),
    rep('r3', 's3', 'r2', P.priya, 'No, it wasn’t available for my category then. Check the USCIS page for yours.', 132, 9),
    rep('r4', 's3', null, P.minh, 'March filing, 11 weeks. Start the job search before the card, offers can start after it arrives.', 120, 18),
    rep('r5', 's9', null, P.kofi, 'Video tour on a call, plus the lease checked by the school’s off-campus housing office. Red flag: anyone asking for a deposit by wire before a lease exists.', 800, 33),
    rep('r6', 's9', 'r5', P.ana, 'Didn’t know the housing office reviews leases. Thank you!', 790, 4),
    rep('r7', 's5', null, P.mei, 'Screen 2 is the strongest. Showing disagreements first is honest, but test whether it scares people off.', 280, 12),
    rep('r8', 's1', null, P.lucia, 'Card 4 is so real. Said yes to a hiking trip with strangers, now they’re my closest friends here.', 20, 15),
  ];
  return { posts, replies };
}

/* ------------------------------------------------------------------ store */

const KEY = 'caravan_community_v1';
const listeners = new Set<() => void>();
let mem: State | null = null;
const fresh = (): State => ({ ...seed(Date.now()), myVotes: {}, myReacts: {}, saved: [], railOpen: true });
function read(): State {
  if (mem) return mem;
  if (typeof window === 'undefined') return (mem = fresh());
  try { const raw = window.localStorage.getItem(KEY); mem = raw ? { ...fresh(), ...(JSON.parse(raw) as State) } : fresh(); } catch { mem = fresh(); }
  return mem!;
}
function write(next: State) {
  mem = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full or private mode: keep in memory */ }
  listeners.forEach(l => l());
}
const set = (f: (s: State) => Partial<State>) => write({ ...read(), ...f(read()) });
const toggle = <T,>(xs: T[], v: T) => xs.includes(v) ? xs.filter(x => x !== v) : [...xs, v];
const useCommunity = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, read, read);
const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** The n newest Feed posts, for the "From the community" list on Community's welcome (Dec 17, 2026). */
export function useLatestPosts(n: number) {
  const st = useCommunity();
  return useMemo(() => [...st.posts].sort((a, b) => b.at.localeCompare(a.at)).slice(0, n)
    .map(p => ({ id: p.id, title: p.title, channel: CHANNELS.find(c => c.id === p.channel)?.name ?? '', sample: !!p.sample })), [st.posts, n]);
}

/** Community home (socialFeedV2): the hub's circles (channels with real post counts) and its newest guides. */
export function useHubCircles(hub: HubChoice) {
  const st = useCommunity();
  return useMemo(() => {
    const ps = v2Posts(st).filter(p => hub === 'all' || p.hub === hub);
    return {
      circles: CHANNELS.map(c => ({ id: c.id, name: c.name, blurb: c.blurb, count: ps.filter(p => p.channel === c.id).length })).filter(c => c.count > 0),
      guides: ps.filter(p => p.team).sort((a, b) => HUB_RANK[a.hub!] - HUB_RANK[b.hub!]).slice(0, 3),
    };
  }, [st, hub]);
}

export type Draft = Omit<Post, 'id' | 'at' | 'votes' | 'reacts' | 'author' | 'mine' | 'sample' | 'edited'>;
/** Async on purpose: the page won't change when this moves to a Workers / D1 API. Only your own items can be edited or deleted. */
export const communityRepo = {
  async createPost(d: Draft) { const p: Post = { ...d, id: uid('p'), at: new Date().toISOString(), votes: 0, reacts: { '🔥': 0, '🫶': 0, '😂': 0 }, author: ME, mine: true }; set(s => ({ posts: [p, ...s.posts] })); return p; },
  async updatePost(id: string, d: Partial<Draft>) { set(s => ({ posts: s.posts.map(p => p.id === id && p.mine ? { ...p, ...d, edited: true } : p) })); },
  async deletePost(id: string) { set(s => s.posts.some(p => p.id === id && p.mine) ? { posts: s.posts.filter(p => p.id !== id), replies: s.replies.filter(r => r.postId !== id), saved: s.saved.filter(x => x !== id) } : {}); },
  async addReply(postId: string, parentId: string | null, text: string) { const r: Reply = { id: uid('r'), postId, parentId, author: ME, text: text.trim().slice(0, 1000), at: new Date().toISOString(), votes: 0, mine: true }; set(s => ({ replies: [...s.replies, r] })); return r; },
  async updateReply(id: string, text: string) { set(s => ({ replies: s.replies.map(r => r.id === id && r.mine ? { ...r, text: text.trim().slice(0, 1000), edited: true } : r) })); },
  /** Deleting a reply also removes the replies under it. */
  async deleteReply(id: string) { set(s => { if (!s.replies.some(r => r.id === id && r.mine)) return {}; const gone = new Set([id]); let grew = true; while (grew) { grew = false; for (const r of s.replies) if (r.parentId && gone.has(r.parentId) && !gone.has(r.id)) { gone.add(r.id); grew = true; } } return { replies: s.replies.filter(r => !gone.has(r.id)) }; }); },
  async vote(id: string, dir: 1 | -1) { set(s => { const cur = s.myVotes[id]; const next = { ...s.myVotes }; if (cur === dir) delete next[id]; else next[id] = dir; return { myVotes: next }; }); },
  async react(id: string, r: Reaction) { set(s => ({ myReacts: { ...s.myReacts, [id]: toggle(s.myReacts[id] ?? [], r) } })); },
  async toggleSave(id: string) { set(s => ({ saved: toggle(s.saved, id) })); return read().saved.includes(id); },
  async setRail(open: boolean) { set(() => ({ railOpen: open })); },
};

/* ------------------------------------------------------------------ drafting help (suggests only) */

const KEYWORDS: { ch: ChannelId; flair?: string; rx: RegExp }[] = [
  { ch: 'housing', flair: 'Sublet', rx: /\bsublet|sublease\b/i }, { ch: 'housing', flair: 'Roommate wanted', rx: /\broommate/i }, { ch: 'housing', flair: 'Lease question', rx: /\blease|landlord|deposit\b/i },
  { ch: 'housing', rx: /\b(rent|apartment|room|\dbr|studio)\b/i },
  { ch: 'visa', flair: 'OPT', rx: /\b(stem )?opt\b|i-765|ead/i }, { ch: 'visa', flair: 'CPT', rx: /\bcpt\b/i }, { ch: 'visa', flair: 'H-1B', rx: /h-?1b|cap[- ]exempt|lottery/i },
  { ch: 'visa', flair: 'Travel', rx: /\b(re-?entry|travel signature|visa stamp|consulate)\b/i }, { ch: 'visa', flair: 'Taxes', rx: /\b(tax|1040|8843|w-?2)\b/i },
  { ch: 'meetups', flair: 'Language exchange', rx: /language exchange|practice (english|spanish|mandarin)/i }, { ch: 'meetups', flair: 'Study group', rx: /study group|study session/i },
  { ch: 'meetups', flair: 'Festival', rx: /\b(diwali|lunar new year|eid|holi|nowruz|festival|party|night)\b/i },
  { ch: 'finds', flair: 'Food', rx: /\b(food|restaurant|eat|dumpling|biryani|taco|pho|ramen|bbq)\b/i }, { ch: 'finds', flair: 'Groceries', rx: /\b(grocery|groceries|market|halal|h mart|patel)\b/i },
  { ch: 'finds', flair: 'Free stuff', rx: /\bfree\b/i },
  { ch: 'firstyear', flair: 'Arrival', rx: /\b(arriv|landed|airport|jet ?lag|first week)\b/i }, { ch: 'firstyear', flair: 'Bank & phone', rx: /\b(bank|ssn|sim|phone plan|credit card)\b/i },
  { ch: 'grad', flair: 'TA / RA', rx: /\b(ta|ra|teaching assistant|stipend)\b/i }, { ch: 'grad', flair: 'Research', rx: /\b(lab|advisor|thesis|paper|phd)\b/i },
  { ch: 'uxlab', flair: 'Crit wanted', rx: /\b(crit|feedback on|roast my)\b/i }, { ch: 'uxlab', flair: 'Case study', rx: /case study|portfolio/i }, { ch: 'uxlab', flair: 'Prototype', rx: /\b(figma|prototype|wireframe|ux|ui)\b/i },
];
/** On-device keyword rules: which channel and flair the draft sounds like. */
export function suggestTags(text: string): { channel: ChannelId | null; flair: string[] } {
  const score: Partial<Record<ChannelId, number>> = {}, flair: string[] = [];
  for (const k of KEYWORDS) if (k.rx.test(text)) { score[k.ch] = (score[k.ch] ?? 0) + 1; if (k.flair && !flair.includes(k.flair)) flair.push(k.flair); }
  const best = (Object.entries(score) as [ChannelId, number][]).sort((a, b) => b[1] - a[1])[0];
  return { channel: best ? best[0] : null, flair: best ? flair.filter(f => FLAIRS[best[0]].includes(f)).slice(0, 3) : [] };
}
/** On-device checks the writer can act on before posting. */
export function draftChecks(d: Pick<Draft, 'channel' | 'title' | 'body' | 'when' | 'where' | 'kind' | 'slides'>): string[] {
  const all = `${d.title}\n${d.body}\n${(d.slides ?? []).map(s => s.text).join('\n')}`, out: string[] = [];
  if (/\b([A-Z]{3}\d{10}|N\d{10})\b/.test(all)) out.push('This looks like a SEVIS or USCIS case number. Remove it before posting.');
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(all)) out.push('This looks like a Social Security number. Remove it before posting.');
  if (/\b(\+?1[ -]?)?\(?\d{3}\)?[ -]\d{3}-\d{4}\b/.test(all)) out.push('Your phone number will be public. Consider “DM me” instead.');
  if (d.channel === 'housing' && !/\$\s?\d|free\b/i.test(all) && d.kind !== 'prompt') out.push('Housing posts get more replies with a price, e.g. “$780/mo”.');
  if (d.channel === 'housing' && !/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\d{1,2}\/\d{1,2}/i.test(all) && d.kind !== 'prompt') out.push('Add move-in and move-out dates.');
  if (d.channel === 'meetups' && (!d.when || !d.where)) out.push('Meetups need a time and a place.');
  if (d.title.length > 90) out.push('Shorter titles get read: aim for under 90 characters.');
  if (d.channel === 'visa') out.push('Visa posts are experiences, not legal advice. Linking official sources helps readers check.');
  return out;
}

/* ------------------------------------------------------------------ helpers */

const rel = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - +new Date(iso)) / 60000)); return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };
const initials = (n: string) => n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const viewerTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'UTC'; } };
const fmtIn = (iso: string, tz: string) => { try { return new Date(iso).toLocaleString(undefined, { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }); } catch { return new Date(iso).toLocaleString(); } };
const score = (s: State, p: Post) => p.votes + (s.myVotes[p.id] ?? 0);
const hot = (s: State, p: Post, replies: number) => (score(s, p) + replies * 3 + Object.values(p.reacts).reduce((a, b) => a + b, 0) / 2) / Math.pow((Date.now() - +new Date(p.at)) / 3.6e6 + 2, 1.4);
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
const GLASS = 'border border-white/10 bg-zinc-900/60 backdrop-blur-xl';
const PILL = 'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition-colors';
const pillCls = (on: boolean) => `${PILL} ${on ? 'border-white bg-white text-zinc-950' : 'border-white/12 text-zinc-300 hover:border-white/30 hover:text-white'} ${FOCUS}`;
const ICONBTN = `grid h-11 w-11 shrink-0 place-items-center rounded-full text-zinc-300 transition-colors hover:bg-white/[0.07] hover:text-white ${FOCUS}`;

function Avatar({ a, size = 36 }: { a: Author; size?: number }) {
  return (
    <span aria-hidden className="relative grid shrink-0 place-items-center rounded-full bg-zinc-800 font-bold text-zinc-100" style={{ width: size, height: size, fontSize: size * 0.34 }}>
      {initials(a.name)}<span className="absolute -bottom-0.5 -right-1 text-[12px] leading-none">{a.flag}</span>
    </span>
  );
}
const SampleTag = () => <span className="cv-sample inline-flex h-5 items-center rounded border border-dashed border-white/25 px-1.5 text-[11px] font-medium text-zinc-400">Sample</span>;

function Menu({ label, items }: { label: string; items: { label: string; icon: typeof Pencil; danger?: boolean; run: () => void }[] }) {
  const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className={ICONBTN}><MoreHorizontal size={18} aria-hidden /></button>
      <AnimatePresence>{open && (
        <motion.div {...dropIn} style={{ transformOrigin: 'top right' }} role="menu" className="absolute right-0 top-12 z-30 min-w-[150px] rounded-xl border border-white/10 bg-zinc-950/95 p-1 shadow-2xl backdrop-blur-xl">
          {items.map(i => (
            <button key={i.label} role="menuitem" type="button" onClick={() => { setOpen(false); i.run(); }}
              className={`flex h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-[14px] hover:bg-white/[0.07] ${i.danger ? 'text-red-400' : 'text-zinc-100'} ${FOCUS}`}><i.icon size={16} aria-hidden />{i.label}</button>
          ))}
        </motion.div>
      )}</AnimatePresence>
    </div>
  );
}

/** Two-tap delete: the first tap asks, the second (within 4 s) deletes. No modal for something this small. */
function useConfirm() {
  const [armed, setArmed] = useState<string | null>(null);
  useEffect(() => { if (!armed) return; const t = window.setTimeout(() => setArmed(null), 4000); return () => window.clearTimeout(t); }, [armed]);
  return { armed, arm: setArmed };
}

function Votes({ id, base, row }: { id: string; base: number; row?: boolean }) {
  const s = useCommunity(), mine = s.myVotes[id];
  return (
    <div className={`flex items-center ${row ? 'gap-0.5 rounded-full border border-white/10' : 'flex-col'}`}>
      <button type="button" aria-label="Upvote" aria-pressed={mine === 1} onClick={() => communityRepo.vote(id, 1)} className={`grid h-11 w-11 place-items-center rounded-full ${mine === 1 ? 'text-orange-400' : 'text-zinc-400 hover:text-white'} hover:bg-white/[0.07] ${FOCUS}`}>
        <ArrowBigUp size={22} aria-hidden className={mine === 1 ? 'fill-current' : ''} /></button>
      <span className="min-w-[2ch] text-center text-[13px] font-bold tabular-nums">{base + (mine ?? 0)}</span>
      <button type="button" aria-label="Downvote" aria-pressed={mine === -1} onClick={() => communityRepo.vote(id, -1)} className={`grid h-11 w-11 place-items-center rounded-full ${mine === -1 ? 'text-sky-400' : 'text-zinc-400 hover:text-white'} hover:bg-white/[0.07] ${FOCUS}`}>
        <ArrowBigDown size={22} aria-hidden className={mine === -1 ? 'fill-current' : ''} /></button>
    </div>
  );
}

/** Swipeable multi-card preview: native horizontal scroll with snap, plus buttons and dots for mouse and keyboard users. */
function Slides({ slides, big }: { slides: Slide[]; big?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), [i, setI] = useState(0);
  const go = (n: number) => { const el = ref.current; if (!el) return; const k = Math.max(0, Math.min(slides.length - 1, n)); el.scrollTo({ left: k * el.clientWidth, behavior: 'smooth' }); setI(k); };
  return (
    <div className="relative min-w-0" role="group" aria-roledescription="carousel" aria-label={`${slides.length} cards`}>
      <div ref={ref} onScroll={e => { const el = e.currentTarget; setI(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}
        className="flex snap-x snap-mandatory overflow-x-auto rounded-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {slides.map((sl, k) => (
          <div key={k} role="group" aria-roledescription="card" aria-label={`Card ${k + 1} of ${slides.length}`}
            className={`grid w-full shrink-0 snap-center place-items-center border p-6 ${big ? 'min-h-[260px]' : 'aspect-[4/3] sm:aspect-auto sm:h-[240px]'} ${TONES[sl.tone]} rounded-2xl`}>
            <p className={`max-w-[28ch] text-center font-bold leading-snug tracking-[-0.01em] ${big ? 'text-[22px]' : 'text-[19px] sm:text-[21px]'}`}>{sl.text}</p>
          </div>
        ))}
      </div>
      {slides.length > 1 && <>
        <button type="button" aria-label="Previous card" disabled={i === 0} onClick={() => go(i - 1)} className={`absolute left-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur disabled:opacity-0 sm:grid ${FOCUS}`}><ChevronLeft size={18} aria-hidden /></button>
        <button type="button" aria-label="Next card" disabled={i === slides.length - 1} onClick={() => go(i + 1)} className={`absolute right-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur disabled:opacity-0 sm:grid ${FOCUS}`}><ChevronRight size={18} aria-hidden /></button>
        <div className="mt-2 flex justify-center gap-1.5" aria-hidden>{slides.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-4 bg-white' : 'w-1.5 bg-white/30'}`} />)}</div>
      </>}
    </div>
  );
}

function MeetupBox({ p }: { p: Post }) {
  if (!p.when && !p.where) return null;
  const here = viewerTz(), same = here === p.author.tz;
  return (
    <div className="grid gap-1 rounded-xl border border-white/10 p-3 text-[13px] text-zinc-200">
      {p.when && <span className="flex items-start gap-2"><Clock size={15} aria-hidden className="mt-0.5 shrink-0" /><span><span className="tabular-nums">{fmtIn(p.when, here)}</span> <span className="text-zinc-400">your time</span>
        {!same && <span className="block text-zinc-400 tabular-nums">{fmtIn(p.when, p.author.tz)} where it happens</span>}</span></span>}
      {p.where && <span className="flex items-center gap-2"><MapPin size={15} aria-hidden className="shrink-0" />{p.where}</span>}
    </div>
  );
}

/* ------------------------------------------------------------------ post card */

interface CardActions { open: (p: Post) => void; edit: (p: Post) => void; remix: (p: Post) => void; toast: (m: string) => void; channel: (c: ChannelId) => void }

function PostCard({ p, act }: { p: Post; act: CardActions }) {
  const s = useCommunity(), saved = s.saved.includes(p.id), mineR = s.myReacts[p.id] ?? [], { armed, arm } = useConfirm();
  const replies = s.replies.filter(r => r.postId === p.id).length, [more, setMore] = useState(false);
  const remixed = p.remixOf ? s.posts.find(x => x.id === p.remixOf) : undefined;
  const long = p.body.length > 260;
  return (
    <article aria-label={p.title} className={`flex gap-2 rounded-[22px] p-3 sm:p-4 ${GLASS}`}>
      <div className="hidden sm:block"><Votes id={p.id} base={p.votes} /></div>
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-2.5">
        <header className="flex items-start gap-2.5">
          <Avatar a={p.author} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px]">
              <span className="font-bold text-white">{p.mine ? 'You' : p.author.name}</span>
              <span className="text-zinc-400">{p.author.handle}</span>{p.sample && <SampleTag />}
            </p>
            <p className="text-[12px] text-zinc-400">{p.author.school} · {p.author.stage} · <span className="tabular-nums">{rel(p.at)}</span>{p.edited ? ' · edited' : ''}</p>
          </div>
          {p.mine && (armed === p.id
            ? <button type="button" onClick={() => { void communityRepo.deletePost(p.id); act.toast('Post deleted.'); }} className={`h-10 rounded-full bg-red-600 px-3.5 text-[13px] font-bold text-white ${FOCUS}`}>Delete post?</button>
            : <Menu label="Post actions" items={[{ label: 'Edit', icon: Pencil, run: () => act.edit(p) }, { label: 'Delete', icon: Trash2, danger: true, run: () => arm(p.id) }]} />)}
        </header>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => act.channel(p.channel)} className={`relative inline-flex h-7 items-center gap-1 rounded-full before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] before:rounded-full bg-white/[0.08] px-2.5 text-[12px] font-bold text-zinc-100 hover:bg-white/[0.14] ${FOCUS}`}><Hash size={12} aria-hidden />{chName(p.channel)}</button>
          {p.kind !== 'post' && <span className="inline-flex h-7 items-center gap-1 rounded-full border border-white/12 px-2.5 text-[12px] font-semibold text-zinc-300">{p.kind === 'cards' ? <><Layers size={12} aria-hidden />Cards</> : <><MessageSquare size={12} aria-hidden />Prompt</>}</span>}
          {p.flair.map(f => <span key={f} className="inline-flex h-7 items-center rounded-full border border-orange-400/40 px-2.5 text-[12px] font-semibold text-orange-200">{f}</span>)}
          {p.lang !== 'English' && <span className="inline-flex h-7 items-center rounded-full border border-white/12 px-2.5 text-[12px] text-zinc-300">{p.lang}</span>}
        </div>
        <h2 className="text-[17px] font-bold leading-snug tracking-[-0.01em] text-white">
          <button type="button" onClick={() => act.open(p)} className={`text-left hover:underline ${FOCUS} rounded`}>{p.title}</button>
        </h2>
        {remixed && <p className="flex items-center gap-1.5 text-[12px] text-zinc-400"><Repeat2 size={13} aria-hidden />Remix of “{remixed.title}”</p>}
        {p.body && <p className={`whitespace-pre-line text-[15px] leading-relaxed text-zinc-200 ${long && !more ? 'line-clamp-4' : ''}`}>{p.body}</p>}
        {long && <button type="button" onClick={() => setMore(!more)} className={`justify-self-start text-[13px] font-semibold text-zinc-300 underline underline-offset-4 ${FOCUS}`}>{more ? 'Less' : 'More'}</button>}
        {p.slides?.length ? <Slides slides={p.slides} /> : null}
        <MeetupBox p={p} />
        {p.sources?.length ? (
          <ul className="grid gap-1 rounded-xl border border-white/10 p-3 text-[13px]" aria-label="Sources the writer attached">
            {p.sources.map(src => <li key={src.url} className="flex items-center gap-2"><Link2 size={14} aria-hidden className="shrink-0 text-zinc-400" /><a href={src.url} target="_blank" rel="noopener noreferrer" className="truncate text-zinc-100 underline underline-offset-4">{src.title}</a></li>)}
          </ul>
        ) : null}
        <footer className="-ml-1 flex flex-wrap items-center gap-1">
          <div className="sm:hidden"><Votes id={p.id} base={p.votes} row /></div>
          <button type="button" onClick={() => act.open(p)} className={`inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-zinc-300 hover:bg-white/[0.07] hover:text-white ${FOCUS}`}>
            <MessageSquare size={17} aria-hidden /><span className="tabular-nums">{replies}</span><span className="sr-only">replies</span></button>
          {REACTIONS.map(r => { const on = mineR.includes(r); return (
            <button key={r} type="button" aria-pressed={on} aria-label={`React ${r}`} onClick={() => communityRepo.react(p.id, r)}
              className={`inline-flex h-11 items-center gap-1 rounded-full border px-2.5 text-[13px] tabular-nums transition-transform active:scale-95 ${on ? 'border-white/40 bg-white/[0.1]' : 'border-transparent hover:bg-white/[0.07]'} ${FOCUS}`}>
              <span aria-hidden>{r}</span><span className="text-zinc-400">{p.reacts[r] + (on ? 1 : 0)}</span></button>); })}
          <span className="ml-auto flex">
            <button type="button" onClick={() => act.remix(p)} aria-label="Remix: reply with your own post" className={ICONBTN}><Repeat2 size={18} aria-hidden /></button>
            <button type="button" aria-pressed={saved} aria-label={saved ? 'Remove from saved' : 'Save'} onClick={async () => act.toast((await communityRepo.toggleSave(p.id)) ? 'Saved.' : 'Removed from saved.')} className={ICONBTN}>
              <Bookmark size={18} aria-hidden className={saved ? 'fill-current text-white' : ''} /></button>
          </span>
        </footer>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ media card (socialFeedV2) */

/** A credited photo. Never a broken frame: if the file fails to load, a quiet tile with the hub's name takes its place. */
function Photo({ image, label }: { image: HubImage; label?: string }) {
  const [bad, setBad] = useState(false);
  if (bad) return <div role="img" aria-label={image.alt} className="grid h-full w-full place-items-center bg-[radial-gradient(120%_90%_at_20%_10%,rgb(255_255_255/0.08),transparent_60%),linear-gradient(160deg,#18181b,#09090b)] text-[13px] font-semibold text-zinc-300"><span className="flex items-center gap-1.5"><MapPin size={15} aria-hidden />{label ?? 'Caravan'}</span></div>;
  // eslint-disable-next-line @next/next/no-img-element -- static export: images are pre-sized files in public/hubs
  return <img src={/^https?:\/\//.test(image.src) ? image.src : `${basePath()}${image.src}`} referrerPolicy="no-referrer" alt={image.alt} width={image.w} height={image.h} loading="lazy" decoding="async" onError={() => setBad(true)} className="h-full w-full object-cover" />;
}
const Credit = ({ image }: { image: HubImage }) => (
  <a href={image.href} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
    className={`absolute bottom-1 left-2 z-10 inline-flex min-h-6 items-center rounded px-1 text-[11px] text-white/85 [text-shadow:0_1px_2px_rgb(0_0_0/0.8)] hover:text-white hover:underline ${FOCUS}`}>
    Photo: {image.credit}{image.license ? ` · ${image.license}` : ''}</a>
);
const TeamMark = () => <span aria-hidden className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-fill text-[11px] font-bold text-white">C</span>;

/** Copy (or, on phones, share) a link that opens this post in the Feed. */
async function sharePost(p: Post, toast: (m: string) => void) {
  const url = `${window.location.origin}${basePath()}/feed/?post=${encodeURIComponent(p.id)}`;
  try {
    if (typeof navigator.share === 'function' && window.matchMedia?.('(pointer: coarse)').matches) { await navigator.share({ title: p.title, url }); return; }
  } catch (e) { if ((e as Error)?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Link copied.'); } catch { toast('Couldn’t copy the link.'); }
}

/** Dec 18, 2026 (socialFeedV2): image-first card. The photo takes most of the card; one tap anywhere opens the detail
 *  drawer, while vote, reply count, save and share act in place (they sit above the card's tap area). */
function MediaCard({ p, act }: { p: Post; act: CardActions }) {
  const s = useCommunity(), saved = s.saved.includes(p.id), hub = hubOf(p.hub);
  const replies = s.replies.filter(r => r.postId === p.id).length;
  return (
    <article aria-label={p.title} data-media-card className={`relative overflow-hidden rounded-[22px] transition-colors duration-150 hover:border-white/20 ${GLASS}`}>
      <div className="relative aspect-[4/3] overflow-hidden bg-zinc-900 sm:aspect-[16/9]">
        <Photo image={p.image!} label={hub?.label} />
        <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/70 to-transparent" />
        <Credit image={p.image!} />
      </div>
      <div className="grid gap-1 px-3.5 pt-2.5">
        <p className="flex min-w-0 items-center gap-1.5 text-[12px] text-zinc-400">
          {p.team ? <><TeamMark /><span className="font-semibold text-zinc-200">Caravan team</span></> : <span className="font-semibold text-zinc-200">{p.mine ? 'You' : p.author.name}</span>}
          {hub && <><span aria-hidden>·</span><span className="truncate">{hub.label}</span></>}
          <span aria-hidden>·</span><span className="shrink-0">{chName(p.channel)}</span>
        </p>
        <h2 className="text-[17px] font-semibold leading-snug tracking-tight text-white">
          <button type="button" onClick={() => act.open(p)} aria-haspopup="dialog"
            className={`line-clamp-2 rounded text-left after:absolute after:inset-0 after:content-[''] ${FOCUS}`}>{p.title}</button>
        </h2>
        <p className="line-clamp-1 text-[14px] text-zinc-400">{p.body}</p>
      </div>
      <footer className="relative z-10 flex items-center gap-1 px-2 pb-2 pt-1" onClick={e => e.stopPropagation()}>
        <Votes id={p.id} base={p.votes} row />
        <button type="button" onClick={() => act.open(p)} aria-haspopup="dialog" className={`inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-zinc-300 hover:bg-white/[0.07] hover:text-white active:scale-[0.96] ${FOCUS}`}>
          <MessageSquare size={17} aria-hidden /><span className="tabular-nums">{replies}</span><span className="sr-only">replies</span></button>
        <span className="ml-auto flex">
          <button type="button" aria-pressed={saved} aria-label={saved ? 'Remove from saved' : 'Save'} onClick={async () => act.toast((await communityRepo.toggleSave(p.id)) ? 'Saved.' : 'Removed from saved.')} className={`${ICONBTN} active:scale-[0.94]`}>
            <Bookmark size={18} aria-hidden className={saved ? 'fill-current text-white' : ''} /></button>
          <button type="button" aria-label="Share or copy link" onClick={() => void sharePost(p, act.toast)} className={`${ICONBTN} active:scale-[0.94]`}><Share2 size={18} aria-hidden /></button>
        </span>
      </footer>
    </article>
  );
}

/* ------------------------------------------------------------------ curated drafts (owner only) */

/** Dec 19, 2026: the Caravan owner's review list for feed-curator drafts. The database decides who is the owner
 *  (market_is_owner); everyone else never receives drafts, so this never renders for them. */
function CuratedReview({ drafts, toast }: { drafts: CuratedRow[]; toast: (m: string) => void }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState('');
  const go = async (id: string, st: 'published' | 'rejected') => {
    setBusy(id);
    try { await reviewCurated(id, st); toast(st === 'published' ? 'Published to the Feed.' : 'Draft rejected.'); }
    catch { toast('Couldn’t save that. Try again.'); } finally { setBusy(''); }
  };
  const where = (r: CuratedRow) => { const h = rowHubs(r); return h === 'all' ? 'All hubs' : h.map(x => hubOf(x)?.label ?? x).join(', '); };
  return (
    <section aria-label="Feed drafts to review" className="grid gap-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className={`flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[18px] border border-dashed border-white/25 px-4 py-2.5 text-left ${FOCUS}`}>
        <span className="text-[15px] font-semibold text-white">{drafts.length} Feed draft{drafts.length === 1 ? '' : 's'} waiting for your review</span>
        <span className="text-[13px] text-zinc-400">Only you see this</span>
      </button>
      {open && <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">{drafts.map(r => (
        <li key={r.id}>
          <article aria-label={`Draft: ${r.title}`} className={`grid gap-2 overflow-hidden rounded-[22px] p-3.5 ${GLASS}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-zinc-400"><TeamMark /><span className="font-semibold text-zinc-200">Caravan team</span><span aria-hidden>·</span><span>{CATEGORY_LABEL[r.category] ?? 'Update'}</span>
              <span className="ml-auto rounded-full border border-amber-300/40 px-2 text-[12px] font-semibold text-amber-200">Draft</span></p>
            {r.image_url && <div className="relative aspect-[16/9] overflow-clip rounded-2xl bg-zinc-900"><Photo image={curatedPost(r).image!} /><span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/70 to-transparent" /><Credit image={curatedPost(r).image!} /></div>}
            <h3 className="text-[17px] font-semibold leading-snug tracking-tight text-white">{r.title}</h3>
            <p className="text-[14px] leading-relaxed text-zinc-300">{r.body}</p>
            {r.disclaimer && <p className="rounded-xl border border-white/10 px-3 py-2 text-[13px] text-zinc-300">{r.disclaimer}</p>}
            {r.source_url ? <p className="flex flex-wrap items-center gap-x-3 text-[13px]"><a href={r.source_url} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center font-semibold text-white underline underline-offset-4 ${FOCUS}`}>Read on {sourceHost(r.source_url)}</a><span className="text-zinc-400">From {r.source_name || sourceHost(r.source_url)}</span></p> : <p className="text-[13px] text-zinc-400">Caravan team tip · no source link</p>}
            <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5">
              <span className="w-full text-[13px] text-zinc-400">Shows in: {where(r)}</span>
              <button type="button" disabled={busy === r.id} onClick={() => void go(r.id, 'rejected')} className={`ml-auto h-11 rounded-full border border-white/15 px-4 text-[14px] font-semibold text-white disabled:opacity-40 ${FOCUS}`}>Reject</button>
              <button type="button" disabled={busy === r.id} onClick={() => void go(r.id, 'published')} className={`btn-primary h-11 rounded-full px-5 text-[14px] font-bold disabled:opacity-40 ${FOCUS}`}>Publish</button>
            </div>
          </article>
        </li>))}</ul>}
    </section>
  );
}

/* ------------------------------------------------------------------ thread */

function ReplyItem({ r, all, depth, postId, toast }: { r: Reply; all: Reply[]; depth: number; postId: string; toast: (m: string) => void }) {
  const [replying, setReplying] = useState(false), [editing, setEditing] = useState(false), [text, setText] = useState(r.text), { armed, arm } = useConfirm();
  const kids = all.filter(x => x.parentId === r.id).sort((a, b) => +new Date(a.at) - +new Date(b.at));
  return (
    <li className="grid gap-2">
      <div className="flex gap-2.5">
        <Avatar a={r.author} size={30} />
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="flex flex-wrap items-center gap-x-1.5 text-[13px]"><span className="font-bold text-white">{r.mine ? 'You' : r.author.name}</span><span className="text-zinc-400">{r.author.school} · <span className="tabular-nums">{rel(r.at)}</span>{r.edited ? ' · edited' : ''}</span>{r.sample && <SampleTag />}</p>
          {editing ? (
            <form className="grid gap-2" onSubmit={async e => { e.preventDefault(); if (!text.trim()) return; await communityRepo.updateReply(r.id, text); setEditing(false); toast('Reply updated.'); }}>
              <label className="sr-only" htmlFor={`edit-${r.id}`}>Edit reply</label>
              <textarea id={`edit-${r.id}`} value={text} onChange={e => setText(e.target.value)} rows={2} className="w-full rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-[15px] text-white" />
              <div className="flex gap-2"><button type="submit" className={`h-10 rounded-full bg-white px-4 text-[13px] font-bold text-zinc-950 ${FOCUS}`}>Save</button><button type="button" onClick={() => { setEditing(false); setText(r.text); }} className={`h-10 rounded-full border border-white/12 px-4 text-[13px] font-semibold ${FOCUS}`}>Cancel</button></div>
            </form>
          ) : <p className="whitespace-pre-line text-[15px] leading-relaxed text-zinc-200">{r.text}</p>}
          <div className="-ml-2 flex flex-wrap items-center gap-1">
            <Votes id={r.id} base={r.votes} row />
            {depth < 2 && <button type="button" onClick={() => setReplying(!replying)} className={`inline-flex h-10 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-zinc-300 hover:bg-white/[0.07] ${FOCUS}`}><CornerDownRight size={15} aria-hidden />Reply</button>}
            {r.mine && !editing && <>
              <button type="button" onClick={() => setEditing(true)} className={`inline-flex h-10 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-zinc-300 hover:bg-white/[0.07] ${FOCUS}`}><Pencil size={14} aria-hidden />Edit</button>
              {armed === r.id
                ? <button type="button" onClick={() => { void communityRepo.deleteReply(r.id); toast('Reply deleted.'); }} className={`h-10 rounded-full bg-red-600 px-3 text-[13px] font-bold text-white ${FOCUS}`}>Delete reply?</button>
                : <button type="button" onClick={() => arm(r.id)} className={`inline-flex h-10 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-red-400 hover:bg-white/[0.07] ${FOCUS}`}><Trash2 size={14} aria-hidden />Delete</button>}
            </>}
          </div>
          {replying && <ReplyBox postId={postId} parentId={r.id} label={`Reply to ${r.mine ? 'yourself' : r.author.name}`} onDone={() => setReplying(false)} toast={toast} />}
        </div>
      </div>
      {kids.length > 0 && <ul className="ml-4 grid gap-3 border-l border-white/10 pl-3 sm:ml-6">{kids.map(k => <ReplyItem key={k.id} r={k} all={all} depth={depth + 1} postId={postId} toast={toast} />)}</ul>}
    </li>
  );
}

function ReplyBox({ postId, parentId, label, onDone, toast }: { postId: string; parentId: string | null; label: string; onDone?: () => void; toast: (m: string) => void }) {
  const [t, setT] = useState(''), id = useMemo(() => uid('rb'), []);
  const send = async () => { if (!t.trim()) return; await communityRepo.addReply(postId, parentId, t); setT(''); toast('Reply posted.'); onDone?.(); };
  return (
    <form className="grid gap-2" onSubmit={e => { e.preventDefault(); void send(); }}>
      <label htmlFor={id} className="text-[12px] font-semibold text-zinc-400">{label}</label>
      <textarea id={id} value={t} onChange={e => setT(e.target.value)} rows={2} maxLength={1000} placeholder="Share what worked for you"
        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send(); } }}
        className="w-full rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-base text-white placeholder:text-zinc-500 sm:text-[15px]" />
      <button type="submit" disabled={!t.trim()} className={`h-10 justify-self-end rounded-full bg-white px-4 text-[13px] font-bold text-zinc-950 disabled:opacity-40 ${FOCUS}`}>Reply</button>
    </form>
  );
}

function Sheet({ label, onClose, children, wide }: { label: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],textarea,input,select');
        const first = f[0], last = f[f.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end">
      <motion.button {...scrimIn} type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <motion.div {...sheetIn} ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label}
        className={`relative grid max-h-[92dvh] w-full content-start gap-4 overflow-y-auto rounded-t-[26px] border border-white/10 bg-zinc-950/95 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-zinc-100 shadow-2xl backdrop-blur-xl outline-none sm:max-h-none sm:rounded-none sm:rounded-l-[26px] ${wide ? 'sm:w-[620px]' : 'sm:w-[520px]'}`}>
        <div className="mx-auto h-1 w-10 rounded-full bg-white/20 sm:hidden" aria-hidden />
        {children}
      </motion.div>
    </div>
  );
}

function Thread({ p, onClose, act }: { p: Post; onClose: () => void; act: CardActions }) {
  const s = useCommunity(), all = s.replies.filter(r => r.postId === p.id);
  const top = all.filter(r => !r.parentId).sort((a, b) => (b.votes + (s.myVotes[b.id] ?? 0)) - (a.votes + (s.myVotes[a.id] ?? 0)));
  const live = s.posts.find(x => x.id === p.id) ?? p;
  const hub = hubOf(live.hub), saved = s.saved.includes(live.id), cta = live.team ? live.sources?.[0] : undefined;
  return (
    <Sheet label={live.title} onClose={onClose} wide>
      <header className="flex items-start justify-between gap-3">
        <div className="grid gap-1">
          <p className="flex flex-wrap items-center gap-1.5 text-[12px] font-bold text-zinc-400">{live.team && <><TeamMark /><span className="text-zinc-200">Caravan team</span><span aria-hidden>·</span></>}{hub && <><span>{hub.label}</span><span aria-hidden>·</span></>}<span>#{chName(live.channel)}</span></p>
          <h2 className="text-[20px] font-bold leading-snug tracking-[-0.02em]">{live.title}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className={ICONBTN}><X size={18} aria-hidden /></button>
      </header>
      {/* overflow-clip, not hidden: a clipped (non-scrolling) box keeps its height inside the height-limited sheet grid. */}
      {live.image && <div className="relative aspect-[16/9] overflow-clip rounded-2xl bg-zinc-900"><Photo image={live.image} label={hub?.label} /><span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/70 to-transparent" /><Credit image={live.image} /></div>}
      {live.body && <p className="whitespace-pre-line text-[15px] leading-relaxed text-zinc-200">{live.body}</p>}
      {live.team && <div className="grid gap-2">
        {cta && <a href={cta.url} target="_blank" rel="noopener noreferrer" className={`btn-primary inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-bold ${FOCUS}`}><Link2 size={16} aria-hidden />Read on {sourceHost(cta.url)}</a>}
        <div className="flex items-center gap-1">
          <Votes id={live.id} base={live.votes} row />
          <span className="ml-auto flex">
            <button type="button" aria-pressed={saved} aria-label={saved ? 'Remove from saved' : 'Save'} onClick={async () => act.toast((await communityRepo.toggleSave(live.id)) ? 'Saved.' : 'Removed from saved.')} className={ICONBTN}><Bookmark size={18} aria-hidden className={saved ? 'fill-current text-white' : ''} /></button>
            <button type="button" aria-label="Share or copy link" onClick={() => void sharePost(live, act.toast)} className={ICONBTN}><Share2 size={18} aria-hidden /></button>
          </span>
        </div>
        {live.note && <p className="rounded-xl border border-white/10 px-3 py-2 text-[13px] text-zinc-300">{live.note}</p>}
        {cta && <p className="text-[12px] text-zinc-400">Written by the Caravan team from {cta.title}. Check the page for current details.</p>}
      </div>}
      {live.slides?.length ? <Slides slides={live.slides} /> : null}
      <MeetupBox p={live} />
      {live.kind === 'prompt' && <button type="button" onClick={() => act.remix(live)} className={`inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/15 text-[14px] font-bold ${FOCUS}`}><Repeat2 size={16} aria-hidden />Answer with your own post</button>}
      <ReplyBox postId={live.id} parentId={null} label="Your reply" toast={act.toast} />
      <section aria-label="Replies" className="grid gap-3">
        <h3 className="text-[15px] font-bold">Replies <span className="text-zinc-400 tabular-nums">{all.length}</span></h3>
        {top.length ? <ul className="grid gap-4">{top.map(r => <ReplyItem key={r.id} r={r} all={all} depth={0} postId={live.id} toast={act.toast} />)}</ul>
          : <p className="text-[14px] text-zinc-400">No replies yet. Be the first.</p>}
      </section>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ composer */

type FindSources = (text: string) => Promise<SourceLink[]>;
const blank = (channel: ChannelId): Draft => ({ channel, kind: 'post', title: '', body: '', slides: [{ text: '', tone: 'sky' }], flair: [], stage: ME.stage, lang: 'English', when: undefined, where: '', sources: [] });
const toLocal = (iso?: string) => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

function Composer({ start, editing, onClose, toast, findSources }: { start: Draft; editing: Post | null; onClose: () => void; toast: (m: string) => void; findSources?: FindSources }) {
  const [d, setD] = useState<Draft>(start);
  const [sug, setSug] = useState<ReturnType<typeof suggestTags> | null>(null), [checks, setChecks] = useState<string[] | null>(null);
  const [found, setFound] = useState<{ state: 'idle' | 'loading' | 'done' | 'error'; links: SourceLink[] }>({ state: 'idle', links: [] });
  const up = (p: Partial<Draft>) => setD(x => ({ ...x, ...p }));
  const text = `${d.title}\n${d.body}\n${(d.slides ?? []).map(s => s.text).join('\n')}`;
  const slides = (d.slides ?? []).filter(s => s.text.trim());
  const ok = d.title.trim().length >= 3 && (d.kind !== 'cards' || slides.length > 0) && (d.channel !== 'meetups' || (!!d.when && !!d.where?.trim()));
  const submit = async () => {
    if (!ok) return;
    const out: Draft = { ...d, title: d.title.trim(), body: d.body.trim(), slides: d.kind === 'cards' ? slides : undefined, where: d.where?.trim() || undefined, when: d.channel === 'meetups' ? d.when : undefined };
    if (editing) { await communityRepo.updatePost(editing.id, out); toast('Post updated.'); } else { await communityRepo.createPost(out); toast('Posted.'); }
    onClose();
  };
  const lookUp = async () => {
    if (!findSources) return;
    setFound({ state: 'loading', links: [] });
    try { const links = await findSources(`${d.title} ${d.body}`.trim()); setFound({ state: 'done', links }); } catch { setFound({ state: 'error', links: [] }); }
  };
  const field = `w-full rounded-xl border border-white/12 bg-black/40 px-3 text-base text-white placeholder:text-zinc-500 sm:text-[15px] ${FOCUS}`;
  const preview: Post = { ...d, id: 'preview', slides: d.kind === 'cards' ? slides : undefined, author: ME, at: new Date().toISOString(), votes: 0, reacts: { '🔥': 0, '🫶': 0, '😂': 0 }, mine: true };
  return (
    <Sheet label={editing ? 'Edit post' : 'Create'} onClose={onClose} wide>
      <header className="flex items-center justify-between">
        <h2 className="text-[20px] font-bold tracking-[-0.02em]">{editing ? 'Edit post' : 'Create'}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className={ICONBTN}><X size={18} aria-hidden /></button>
      </header>
      <div role="radiogroup" aria-label="Format" className="grid grid-cols-3 gap-1 rounded-full border border-white/10 p-1">
        {([['post', 'Post'], ['cards', 'Cards'], ['prompt', 'Prompt']] as const).map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={d.kind === k} onClick={() => up({ kind: k })} className={`h-10 rounded-full text-[14px] font-bold ${d.kind === k ? 'bg-white text-zinc-950' : 'text-zinc-300 hover:text-white'} ${FOCUS}`}>{l}</button>
        ))}
      </div>
      <p className="-mt-2 text-[13px] text-zinc-400">{d.kind === 'post' ? 'Text, with a time and place for meetups.' : d.kind === 'cards' ? 'Up to 5 cards people swipe through.' : 'Ask the community a question everyone can answer.'}</p>
      <fieldset className="grid gap-2"><legend className="mb-1.5 text-[12px] font-semibold text-zinc-400">Channel</legend>
        <div className="flex flex-wrap gap-1.5">{CHANNELS.map(c => <button key={c.id} type="button" aria-pressed={d.channel === c.id} onClick={() => up({ channel: c.id, flair: d.flair.filter(f => FLAIRS[c.id].includes(f)) })} className={pillCls(d.channel === c.id)}>{c.name}</button>)}</div>
      </fieldset>
      <label className="grid gap-1.5 text-[12px] font-semibold text-zinc-400">{d.kind === 'prompt' ? 'Your question' : 'Title'}
        <input value={d.title} onChange={e => up({ title: e.target.value })} maxLength={120} placeholder={d.kind === 'prompt' ? 'e.g. What do you wish you’d packed?' : 'Say it in one line'} className={`${field} h-11`} />
      </label>
      <label className="grid gap-1.5 text-[12px] font-semibold text-zinc-400">{d.kind === 'prompt' ? 'How should people answer? (optional)' : d.kind === 'cards' ? 'Caption (optional)' : 'Post'}
        <textarea value={d.body} onChange={e => up({ body: e.target.value })} maxLength={2000} rows={d.kind === 'post' ? 4 : 2} className={`${field} py-2.5`} />
      </label>
      {d.kind === 'cards' && (
        <fieldset className="grid gap-2"><legend className="mb-1.5 text-[12px] font-semibold text-zinc-400">Cards</legend>
          {(d.slides ?? []).map((sl, k) => (
            <div key={k} className="grid gap-1.5 rounded-xl border border-white/10 p-2.5">
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-bold text-zinc-400 tabular-nums">Card {k + 1}</span>
                <div className="ml-auto flex gap-1" role="radiogroup" aria-label={`Card ${k + 1} colour`}>
                  {(Object.keys(TONES) as Tone[]).map(tn => <button key={tn} type="button" role="radio" aria-checked={sl.tone === tn} aria-label={tn}
                    onClick={() => up({ slides: (d.slides ?? []).map((x, j) => j === k ? { ...x, tone: tn } : x) })}
                    className={`h-7 w-7 rounded-full border ${TONES[tn]} ${sl.tone === tn ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-950' : ''} ${FOCUS}`} />)}
                </div>
                {(d.slides ?? []).length > 1 && <button type="button" aria-label={`Remove card ${k + 1}`} onClick={() => up({ slides: (d.slides ?? []).filter((_, j) => j !== k) })} className={`grid h-9 w-9 place-items-center rounded-full text-zinc-400 hover:bg-white/[0.07] ${FOCUS}`}><X size={15} aria-hidden /></button>}
              </div>
              <label className="sr-only" htmlFor={`slide-${k}`}>Card {k + 1} text</label>
              <textarea id={`slide-${k}`} value={sl.text} maxLength={180} rows={2} onChange={e => up({ slides: (d.slides ?? []).map((x, j) => j === k ? { ...x, text: e.target.value } : x) })} className={`${field} py-2`} placeholder="One idea per card" />
            </div>
          ))}
          {(d.slides ?? []).length < 5 && <button type="button" onClick={() => up({ slides: [...(d.slides ?? []), { text: '', tone: (['sand', 'moss', 'rose', 'ink', 'sky'] as Tone[])[(d.slides ?? []).length % 5]! }] })} className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-dashed border-white/20 text-[13px] font-semibold text-zinc-300 ${FOCUS}`}><Plus size={15} aria-hidden />Add a card</button>}
        </fieldset>
      )}
      {d.channel === 'meetups' && (
        <div className="grid gap-3 sm:grid-cols-2 [&>label]:min-w-0">
          <label className="grid gap-1.5 text-[12px] font-semibold text-zinc-400">When (your time)<input type="datetime-local" value={toLocal(d.when)} onChange={e => up({ when: e.target.value ? new Date(e.target.value).toISOString() : undefined })} className={`${field} h-11`} /></label>
          <label className="grid gap-1.5 text-[12px] font-semibold text-zinc-400">Where<input value={d.where ?? ''} onChange={e => up({ where: e.target.value })} placeholder="Building, room or address" className={`${field} h-11`} /></label>
          <p className="text-[12px] text-zinc-400 sm:col-span-2">Readers see this time in their own time zone.</p>
        </div>
      )}
      <fieldset className="grid gap-2"><legend className="mb-1.5 text-[12px] font-semibold text-zinc-400">Flair (up to 3)</legend>
        <div className="flex flex-wrap gap-1.5">{FLAIRS[d.channel].map(f => { const on = d.flair.includes(f); return <button key={f} type="button" aria-pressed={on} disabled={!on && d.flair.length >= 3} onClick={() => up({ flair: toggle(d.flair, f) })} className={`${pillCls(on)} disabled:opacity-40`}>{on && <Check size={13} aria-hidden />}{f}</button>; })}</div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1.5 text-[12px] font-semibold text-zinc-400">You are<select value={d.stage} onChange={e => up({ stage: e.target.value as Stage })} className={`${field} h-11`}>{STAGES.map(s => <option key={s}>{s}</option>)}</select></label>
        <label className="grid gap-1.5 text-[12px] font-semibold text-zinc-400">Written in<select value={d.lang} onChange={e => up({ lang: e.target.value })} className={`${field} h-11`}>{LANGS.map(s => <option key={s}>{s}</option>)}</select></label>
      </div>

      <section aria-labelledby="help-h" className="grid gap-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
        <h3 id="help-h" className="flex items-center gap-1.5 text-[14px] font-bold"><Wand2 size={15} aria-hidden />Drafting help <span className="font-medium text-zinc-400">(optional)</span></h3>
        <p className="text-[12px] text-zinc-400">These only suggest. Nothing in your draft changes, and nothing is posted, until you tap it yourself.</p>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setSug(suggestTags(text))} className={pillCls(false)}>Suggest channel & flair</button>
          <button type="button" onClick={() => setChecks(draftChecks(d))} className={pillCls(false)}>Check before posting</button>
          {findSources && <button type="button" disabled={!`${d.title}${d.body}`.trim() || found.state === 'loading'} onClick={lookUp} className={`${pillCls(false)} disabled:opacity-40`}><Sparkles size={13} aria-hidden />Find official sources</button>}
        </div>
        {sug && (
          <div className="grid gap-1.5 text-[13px]" aria-live="polite">
            <p className="text-[12px] text-zinc-400">Matched from keywords in your draft, on this device.</p>
            {sug.channel ? <div className="flex flex-wrap items-center gap-1.5">
              <span>#{chName(sug.channel)}{sug.flair.length ? ` · ${sug.flair.join(', ')}` : ''}</span>
              <button type="button" onClick={() => { up({ channel: sug.channel!, flair: sug.flair }); setSug(null); }} className={`h-9 rounded-full bg-white px-3.5 text-[13px] font-bold text-zinc-950 ${FOCUS}`}>Use this</button>
            </div> : <p>No clear match. Pick a channel yourself.</p>}
          </div>
        )}
        {checks && <div aria-live="polite" className="text-[13px]">{checks.length ? <ul className="grid gap-1 pl-4 [list-style:disc]">{checks.map(c => <li key={c}>{c}</li>)}</ul> : <p>Looks good to post.</p>}</div>}
        {found.state !== 'idle' && (
          <div aria-live="polite" className="grid gap-1.5 text-[13px]">
            <p className="text-[12px] text-zinc-400">From Caravan search, which reads official government and school pages. Open each link and check it says what you think before attaching.</p>
            {found.state === 'loading' && <p>Looking…</p>}
            {found.state === 'error' && <p>Search isn’t reachable right now. Try again later.</p>}
            {found.state === 'done' && !found.links.length && <p>No official pages found for this draft.</p>}
            {found.links.map(l => { const on = (d.sources ?? []).some(x => x.url === l.url); return (
              <label key={l.url} className="flex min-h-11 items-center gap-2.5">
                <input type="checkbox" checked={on} onChange={() => up({ sources: on ? (d.sources ?? []).filter(x => x.url !== l.url) : [...(d.sources ?? []), l] })} className="h-4 w-4" />
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate underline underline-offset-4">{l.title}</a>
              </label>); })}
          </div>
        )}
      </section>

      <section aria-label="Preview" className="grid gap-1.5">
        <p className="text-[12px] font-semibold text-zinc-400">Preview</p>
        <div className={`grid gap-2 rounded-[20px] p-4 ${GLASS}`}>
          <p className="text-[12px] font-bold text-zinc-400">#{chName(d.channel)}{d.flair.length ? ` · ${d.flair.join(' · ')}` : ''}</p>
          <p className="text-[17px] font-bold">{d.title || 'Your title'}</p>
          {d.body && <p className="line-clamp-3 text-[14px] text-zinc-300">{d.body}</p>}
          {preview.slides?.length ? <Slides slides={preview.slides} /> : null}
          {d.channel === 'meetups' && <MeetupBox p={preview} />}
        </div>
      </section>
      <button type="button" disabled={!ok} onClick={submit} className={`h-12 rounded-full bg-white text-[15px] font-bold text-zinc-950 disabled:opacity-40 ${FOCUS}`}>{editing ? 'Save changes' : 'Post'}</button>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ discover */

function Discover({ list, act }: { list: Post[]; act: CardActions }) {
  const s = useCommunity();
  if (!list.length) return <p className="py-16 text-center text-zinc-400">Nothing here yet.</p>;
  return (
    <ul aria-label="Discover" className="-mx-4 h-[max(420px,calc(100dvh-22rem))] snap-y snap-mandatory overflow-y-auto px-4 [scrollbar-width:none] sm:mx-0 sm:h-[calc(100dvh-13rem)] sm:px-0 [&::-webkit-scrollbar]:hidden">
      {list.map(p => { const saved = s.saved.includes(p.id), replies = s.replies.filter(r => r.postId === p.id).length; return (
        <li key={p.id} className="h-full snap-start snap-always py-1.5">
          <article aria-label={p.title} className={`relative flex h-full flex-col justify-between gap-3 overflow-hidden rounded-[26px] p-5 ${GLASS}`}>
            <div className="grid gap-2 pr-14">
              <p className="flex flex-wrap items-center gap-1.5 text-[12px] font-bold text-zinc-400">#{chName(p.channel)}{p.flair[0] && <span className="rounded-full border border-orange-400/40 px-2 py-0.5 text-orange-200">{p.flair[0]}</span>}{p.sample && <SampleTag />}</p>
              <h3 className="text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-white sm:text-[28px]">{p.title}</h3>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden pr-14">
              {p.slides?.length ? <Slides slides={p.slides} big /> : <p className="line-clamp-[8] text-[17px] leading-relaxed text-zinc-200">{p.body}</p>}
              <div className="mt-3"><MeetupBox p={p} /></div>
            </div>
            <footer className="flex items-center gap-2.5 pr-14"><Avatar a={p.author} size={34} /><p className="min-w-0 text-[13px]"><span className="font-bold">{p.mine ? 'You' : p.author.name}</span> <span className="text-zinc-400">· {p.author.school} · {p.author.stage}</span></p></footer>
            <div className="absolute bottom-5 right-3 grid justify-items-center gap-1.5">
              <Votes id={p.id} base={p.votes} />
              <button type="button" onClick={() => act.open(p)} aria-label={`Replies, ${replies}`} className={`${ICONBTN} flex-col text-[11px]`}><MessageSquare size={19} aria-hidden /></button>
              <button type="button" onClick={() => act.remix(p)} aria-label="Remix: reply with your own post" className={ICONBTN}><Repeat2 size={19} aria-hidden /></button>
              <button type="button" aria-pressed={saved} aria-label={saved ? 'Remove from saved' : 'Save'} onClick={async () => act.toast((await communityRepo.toggleSave(p.id)) ? 'Saved.' : 'Removed from saved.')} className={ICONBTN}><Bookmark size={19} aria-hidden className={saved ? 'fill-current text-white' : ''} /></button>
            </div>
          </article>
        </li>); })}
    </ul>
  );
}

/* ------------------------------------------------------------------ app */

/** showFilterPills: the sort + channel pill row under the search bar (Dec 16, 2026: hidden by default; sorting and channel
 *  filtering still work, and channels stay in the desktop rail). */
export function CommunityHub({ onAsk, findSources, showFilterPills = false, yours, options, discover, initialView = 'feed', onView, hideNav = false, title: pageTitle, v2 = false }: {
  onAsk?: () => void; findSources?: FindSources; showFilterPills?: boolean;
  /** Dec 18, 2026: hub-first Feed (team guides with photos, hub filter, image cards). Decided by lib/rollout. */
  v2?: boolean;
  /** Page heading for the main stream (Dec 16, 2026: "Feed" inside the app). Channel and personal views keep their own names. */
  title?: string;
  /** Dec 16, 2026: inside the app's one navigation the hub draws no tab bar of its own (Create and channels stay). */
  hideNav?: boolean;
  /** Optional host view for Yours (Dec 16, 2026: the student profile hub). When given, Saved folds into it, so the hub's
   *  own Saved tab is dropped and Yours is the one personal tab. Without it the hub works on its own as before. */
  yours?: (ctx: YoursCtx) => ReactNode; initialView?: View; onView?: (v: View) => void;
  /** Optional host views (Dec 16, 2026): Options (compare housing, banking, phone, insurance) sits just left of Yours;
   *  Discover gets personalized modules above the community swipe. Feed is never hosted. */
  options?: () => ReactNode; discover?: (ctx: DiscoverCtx) => ReactNode;
}) {
  const s = useCommunity(), postsRef = useListMotion();
  const [view, setView] = useState<View>(initialView), [channel, setChannel] = useState<ChannelId | 'all'>('all'), [sort, setSort] = useState<Sort>('hot'), [q, setQ] = useState('');
  const [open, setOpen] = useState<Post | null>(null), [compose, setCompose] = useState<{ start: Draft; editing: Post | null } | null>(null), [msg, setMsg] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [hub, setHub] = useHub();
  const cur = useCurated();
  const posts = useMemo(() => (v2 ? [...cur.published.map(curatedPost), ...v2Posts(s)] : s.posts), [v2, s, cur.published]);
  // ?channel= and ?post= (shared links, Community's circles) once the hub-first Feed is on.
  useEffect(() => {
    if (!v2) return;
    const q = new URLSearchParams(window.location.search), ch = q.get('channel'), id = q.get('post');
    if (ch && CHANNELS.some(c => c.id === ch)) setChannel(ch as ChannelId);
    const hit = id ? v2Posts(read()).find(p => p.id === id) : undefined;
    if (hit) setOpen(hit);
  }, [v2]);
  const toast = useCallback((m: string) => { setMsg(m); window.setTimeout(() => setMsg(x => (x === m ? '' : x)), 2200); }, []);
  const closeCompose = useCallback(() => setCompose(null), []), closeThread = useCallback(() => setOpen(null), []);
  const newPost = useCallback(() => setCompose({ start: { ...blank(channel === 'all' ? 'firstyear' : channel), ...(v2 && hub !== 'all' ? { hub } : {}) }, editing: null }), [channel, v2, hub]);
  const act: CardActions = {
    open: setOpen, toast, channel: c => { setChannel(c); setView('feed'); },
    edit: p => setCompose({ start: { channel: p.channel, kind: p.kind, title: p.title, body: p.body, slides: p.slides?.length ? p.slides : [{ text: '', tone: 'sky' }], flair: p.flair, stage: p.stage, lang: p.lang, when: p.when, where: p.where ?? '', sources: p.sources ?? [], remixOf: p.remixOf }, editing: p }),
    remix: p => { setOpen(null); setCompose({ start: { ...blank(p.channel), title: p.kind === 'prompt' ? `Re: ${p.title}`.slice(0, 120) : '', body: '', remixOf: p.id, flair: p.flair.slice(0, 1) }, editing: null }); },
  };

  const inHub = useCallback((p: Post) => !v2 || hub === 'all' || p.hub === hub || p.hubs === 'all' || (Array.isArray(p.hubs) && p.hubs.includes(hub)), [v2, hub]);
  const counts = useMemo(() => Object.fromEntries(CHANNELS.map(c => [c.id, posts.filter(p => p.channel === c.id && inHub(p)).length])) as Record<ChannelId, number>, [posts, inHub]);
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const rc = (id: string) => s.replies.filter(r => r.postId === id).length;
    const base = posts.filter(p => inHub(p) && (view !== 'saved' || s.saved.includes(p.id)) && (view !== 'mine' || p.mine) && (channel === 'all' || p.channel === channel) && words.every(w =>
      `${p.title} ${p.body} ${(p.slides ?? []).map(x => x.text).join(' ')} ${p.flair.join(' ')} ${chName(p.channel)} ${p.author.name} ${p.author.handle} ${p.author.school} ${p.lang} ${p.stage}`.toLowerCase().includes(w)));
    const by = sort === 'new' ? (a: Post, b: Post) => +new Date(b.at) - +new Date(a.at) : sort === 'top' ? (a: Post, b: Post) => score(s, b) - score(s, a) : (a: Post, b: Post) => hot(s, b, rc(b.id)) - hot(s, a, rc(a.id));
    // Hub-first: your own posts, then Atlanta — Georgia Tech, then the other hubs in order (Hot only; New and Top stay as they are).
    // Newly published team posts for every hub sit with the member's own, above the hub guides.
    const rank = (p: Post) => (p.mine ? -1 : p.hubs === 'all' ? -0.5 : p.hub ? HUB_RANK[p.hub] : HUBS.length);
    return base.sort(v2 && sort === 'hot' ? (a, b) => rank(a) - rank(b) || by(a, b) : by);
  }, [s, posts, inHub, v2, view, channel, sort, q]);
  const trending = useMemo(() => [...posts].filter(inHub).sort((a, b) => hot(s, b, 0) - hot(s, a, 0)).slice(0, 3), [s, posts, inHub]);
  const upcoming = useMemo(() => posts.filter(p => p.when && +new Date(p.when) > Date.now()).sort((a, b) => +new Date(a.when!) - +new Date(b.when!)).slice(0, 3), [posts]);

  const go = (v: View) => { setView(v); onView?.(v); if (v !== 'feed' && v !== 'discover') setChannel('all'); };
  const mineList = useMemo(() => s.posts.filter(p => p.mine).sort((a, b) => +new Date(b.at) - +new Date(a.at)), [s.posts]);
  const savedList = useMemo(() => posts.filter(p => s.saved.includes(p.id)), [posts, s.saved]);
  const card = (p: Post) => (v2 && p.image ? <MediaCard p={p} act={act} /> : <PostCard p={p} act={act} />);
  const cards = (ps: Post[], label: string) => ps.length ? <ul aria-label={label} className="grid grid-cols-[minmax(0,1fr)] gap-3">{ps.map(p => <li key={p.id}>{card(p)}</li>)}</ul> : null;
  const hostView = view === 'mine' && yours ? yours({ posts: cards(mineList, 'Your posts'), postCount: mineList.length, saved: cards(savedList, 'Saved posts'), savedCount: savedList.length, newPost })
    : view === 'options' && options ? options()
    : view === 'discover' && discover ? discover({ swipe: ready ? <Discover list={list} act={act} /> : null, openYours: () => go('mine') })
    : null;
  const hosted = hostView !== null;
  const solo = hideNav && hosted;
  const bar = (yours
    ? [['feed', 'Feed', Home], ['discover', 'Discover', Compass], ['create', 'Create', Plus], ...(options ? [['options', 'Options', Scale]] : []), ['mine', 'Yours', User]]
    : [['feed', 'Feed', Home], ['discover', 'Discover', Compass], ['create', 'Create', Plus], ['saved', 'Saved', Bookmark], ['mine', 'Yours', User]]) as [View | 'create', string, typeof Home][];
  const barAt = bar.findIndex(([k]) => k === view);
  const rail = s.railOpen;
  const navBtn = (v: View, label: string, Icon: typeof Home, n?: number) => (
    <button key={v} type="button" onClick={() => go(v)} aria-current={view === v ? 'page' : undefined} title={rail ? undefined : label}
      className={`flex h-11 items-center gap-3 rounded-xl px-3 text-[14px] ${view === v ? 'bg-white/[0.09] font-bold text-white' : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'} ${FOCUS}`}>
      <Icon size={19} aria-hidden className="shrink-0" />{rail && <span className="flex-1 text-left">{label}</span>}{rail && n !== undefined && <span className="text-[12px] text-zinc-400 tabular-nums">{n}</span>}
      {!rail && <span className="sr-only">{label}</span>}
    </button>
  );
  const title = view === 'saved' ? 'Saved' : view === 'mine' ? 'Your posts' : channel === 'all' ? (view === 'discover' ? 'Discover' : pageTitle ?? 'Community') : chName(channel);
  // Inside the app (hideNav) the app rail is the only side menu: channels and sort move into one chip row at every size.
  const chips = hideNav || showFilterPills;

  return (
    <div className="relative text-zinc-100" style={{ fontFamily: 'var(--font-jakarta), "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, system-ui, sans-serif' }}>
      {/* Dec 16, 2026: a hosted page inside the app's own navigation (Account › Yours) stands alone: no rail, no side column. */}
      <div className={`grid gap-5 ${solo ? '' : hideNav ? 'xl:grid-cols-[minmax(0,1fr)_260px]' : rail ? 'lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_260px]' : 'lg:grid-cols-[60px_minmax(0,1fr)] xl:grid-cols-[60px_minmax(0,1fr)_260px]'}`}>
        {!solo && !hideNav && <nav aria-label="Community" className={`cv-hub-glass sticky top-3 hidden h-fit max-h-[calc(100dvh-1.5rem)] content-start gap-1 overflow-y-auto rounded-[22px] p-2 lg:grid ${GLASS}`}>
          <button type="button" onClick={() => communityRepo.setRail(!rail)} aria-label={rail ? 'Collapse navigation' : 'Expand navigation'} aria-expanded={rail} className={`mb-1 flex h-10 items-center gap-2 rounded-xl px-3 text-zinc-400 hover:text-white ${FOCUS}`}>
            {rail ? <PanelLeftClose size={18} aria-hidden /> : <PanelLeftOpen size={18} aria-hidden />}{rail && <span className="text-[12px] font-semibold">Collapse</span>}</button>
          {!hideNav && <>{navBtn('feed', 'Feed', Home)}{navBtn('discover', 'Discover', Compass)}{options && navBtn('options', 'Options', Scale)}{yours ? navBtn('mine', 'Yours', User) : <>{navBtn('saved', 'Saved', Bookmark, s.saved.length)}{navBtn('mine', 'Your posts', User, s.posts.filter(p => p.mine).length)}</>}</>}
          <button type="button" onClick={newPost} className={`my-2 flex h-11 items-center justify-center gap-2 rounded-xl bg-white text-[14px] font-bold text-zinc-950 hover:bg-zinc-200 ${FOCUS}`}><Plus size={18} aria-hidden />{rail && 'Create'}{!rail && <span className="sr-only">Create</span>}</button>
          {rail && <p className="px-3 pb-1 pt-2 text-[12px] font-semibold text-zinc-400">Channels</p>}
          {CHANNELS.map(c => (
            <button key={c.id} type="button" onClick={() => { setChannel(c.id); if (view !== 'discover') setView('feed'); }} aria-current={channel === c.id ? 'true' : undefined} title={rail ? c.blurb : c.name}
              className={`flex h-10 items-center gap-2.5 rounded-xl px-3 text-[13px] ${channel === c.id ? 'bg-white/[0.09] font-bold text-white' : 'text-zinc-300 hover:bg-white/[0.05]'} ${FOCUS}`}>
              <Hash size={16} aria-hidden className="shrink-0" />{rail ? <><span className="min-w-0 flex-1 truncate text-left">{c.name}</span><span className="text-[12px] text-zinc-400 tabular-nums">{counts[c.id]}</span></> : <span className="sr-only">{c.name}</span>}
            </button>
          ))}
        </nav>}

        {hosted ? <div className="min-w-0">{hostView}</div> : (
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className={hideNav ? 'sr-only' : 'mr-auto text-[26px] font-extrabold tracking-[-0.03em] text-white'}>{title}</h1>{/* Feed: the header shows the title (Dec 19, 2026) */}
            {hideNav && <button type="button" onClick={newPost} className={`ml-auto inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-[14px] font-bold text-zinc-950 hover:bg-zinc-200 active:scale-[0.97] ${FOCUS}`}><Plus size={16} aria-hidden />Create</button>}
            {onAsk && <button type="button" onClick={onAsk} className={`inline-flex h-11 items-center gap-2 rounded-full border border-white/15 px-4 text-[14px] font-bold text-zinc-100 hover:border-white/35 ${FOCUS}`}><Sparkles size={16} aria-hidden />Ask Caravan</button>}
          </div>
          {v2 && <div role="group" aria-label="Hub" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden">
            {(['all', ...HUBS.map(h => h.id)] as HubChoice[]).map(h => (
              <button key={h} type="button" aria-pressed={hub === h} onClick={() => setHub(h)} className={`${pillCls(hub === h)} max-sm:h-11`}>{h === 'all' ? 'All hubs' : hubOf(h)!.label}</button>
            ))}
          </div>}
          <label className="relative block">
            <span className="sr-only">Search the community</span>
            <Search size={17} aria-hidden className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-zinc-400" />
            <input type="search" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Escape' && q) { e.preventDefault(); setQ(''); } }} placeholder="Search posts, schools, languages" className={`h-12 w-full rounded-full pl-11 pr-12 text-base text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.14)] placeholder:text-zinc-500 sm:text-[15px] [&::-webkit-search-cancel-button]:appearance-none ${GLASS} ${FOCUS}`} />
            {q && <button type="button" aria-label="Clear search" onClick={() => setQ('')} className={`absolute right-0 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-zinc-300 hover:text-white ${FOCUS}`}><span aria-hidden className="grid h-5 w-5 place-items-center rounded-full bg-white/15"><X size={13} strokeWidth={2.5} /></span></button>}
          </label>
          {chips && <div className="cv-chipbar sticky top-0 z-20 -mx-4 flex items-center gap-2 overflow-x-auto bg-[#08080A]/80 px-4 py-2 backdrop-blur-xl [scrollbar-width:none] lg:mx-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none [&::-webkit-scrollbar]:hidden">
            <div role="group" aria-label="Sort" className="flex shrink-0 gap-1 rounded-full border border-white/10 p-1">
              {([['hot', 'Hot', Flame], ['new', 'New', Clock], ['top', 'Top', TrendingUp]] as const).map(([k, l, I]) => (
                <button key={k} type="button" aria-pressed={sort === k} onClick={() => setSort(k)} className={`inline-flex h-11 items-center sm:h-8 gap-1 rounded-full px-3 text-[13px] font-bold ${sort === k ? 'bg-white text-zinc-950' : 'text-zinc-300 hover:text-white'} ${FOCUS}`}><I size={14} aria-hidden />{l}</button>
              ))}
            </div>
            <span aria-hidden className="h-6 w-px shrink-0 bg-white/10" />
            <div role="group" aria-label="Channel" className="flex gap-1.5">
              <button type="button" aria-pressed={channel === 'all'} onClick={() => setChannel('all')} className={`${pillCls(channel === 'all')} max-sm:h-11`}>All</button>
              {CHANNELS.map(c => <button key={c.id} type="button" aria-pressed={channel === c.id} onClick={() => setChannel(c.id)} className={`${pillCls(channel === c.id)} max-sm:h-11 ${hideNav ? '' : 'lg:hidden'}`}>{c.name}</button>)}
            </div>
          </div>}

          {ready && v2 && view === 'feed' && cur.owner && cur.drafts.length > 0 && <CuratedReview drafts={cur.drafts} toast={toast} />}
          {ready && (view === 'discover'
            ? <Discover list={list} act={act} />
            : list.length
              ? <ul ref={postsRef} aria-label="Posts" className="grid grid-cols-[minmax(0,1fr)] gap-3">{list.map(p => <li key={p.id}>{card(p)}</li>)}</ul>
              : <div className="grid justify-items-center gap-3 rounded-[22px] border border-dashed border-white/15 p-10 text-center">
                  <p className="font-bold">{view === 'saved' ? (s.saved.length ? 'No saved posts match' : 'Nothing saved yet') : view === 'mine' ? (q || channel !== 'all' ? 'None of your posts match' : 'You haven’t posted yet') : 'Nothing matches'}</p>
                  {view === 'saved' && !s.saved.length ? <p className="text-[14px] text-zinc-400">Tap the bookmark on any post to keep it here.</p>
                    : view === 'mine' && !q && channel === 'all' ? <button type="button" onClick={newPost} className={`h-10 rounded-full bg-white px-4 text-[14px] font-bold text-zinc-950 ${FOCUS}`}>Create a post</button>
                    : <button type="button" onClick={() => { setQ(''); setChannel('all'); if (v2) setHub('all'); }} className={`h-10 rounded-full border border-white/15 px-4 text-[14px] font-semibold ${FOCUS}`}>{v2 && hub !== 'all' ? 'Show all hubs' : 'Clear filters'}</button>}
                </div>)}
        </div>)}

        {!solo && <aside aria-label="Around the community" className="sticky top-3 hidden h-fit gap-3 xl:grid">
          <section className={`cv-hub-glass grid gap-2.5 rounded-[22px] p-4 ${GLASS}`}>
            <h2 className="flex items-center gap-1.5 text-[14px] font-bold"><Flame size={15} aria-hidden />Trending</h2>
            {trending.map(p => <button key={p.id} type="button" onClick={() => setOpen(p)} className={`grid gap-0.5 rounded-lg text-left ${FOCUS}`}><span className="text-[13px] font-semibold leading-snug text-white hover:underline">{p.title}</span><span className="text-[12px] text-zinc-400">#{chName(p.channel)}</span></button>)}
          </section>
          <section className={`cv-hub-glass grid gap-2.5 rounded-[22px] p-4 ${GLASS}`}>
            <h2 className="flex items-center gap-1.5 text-[14px] font-bold"><Clock size={15} aria-hidden />Meetups, your time</h2>
            {upcoming.length ? upcoming.map(p => <button key={p.id} type="button" onClick={() => setOpen(p)} className={`grid gap-0.5 rounded-lg text-left ${FOCUS}`}><span className="text-[13px] font-semibold text-white hover:underline">{p.title}</span><span className="text-[12px] text-zinc-400 tabular-nums">{fmtIn(p.when!, viewerTz())}</span></button>)
              : <p className="text-[13px] text-zinc-400">No meetups coming up.</p>}
          </section>
        </aside>}
      </div>

      {/* Phones: thumb-reach bar (not inside the app's own navigation). */}
      {!hideNav && <nav aria-label="Community" className={`cv-hub-glass fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 grid items-center rounded-[24px] border border-white/10 bg-zinc-950/90 p-1.5 shadow-2xl backdrop-blur-xl lg:hidden ${bar.length === 4 ? 'grid-cols-4' : bar.length === 6 ? 'grid-cols-6' : 'grid-cols-5'}`}>
        {/* One active pill that slides between tabs (transform only; no overshoot). */}
        {barAt >= 0 && <span aria-hidden className="pointer-events-none absolute bottom-1.5 left-1.5 top-1.5 rounded-[18px] bg-white/[0.1] transition-transform duration-300 ease-snap motion-reduce:transition-none"
          style={{ width: `calc((100% - 0.75rem) / ${bar.length})`, transform: `translateX(${barAt * 100}%)` }} />}
        {bar.map(([k, l, I]) => k === 'create'
          ? <button key={k} type="button" onClick={newPost} aria-label="Create" className={`relative mx-auto grid h-12 w-12 place-items-center rounded-full bg-white text-zinc-950 transition-transform active:scale-[0.97] ${FOCUS}`}><Plus size={22} aria-hidden /></button>
          : <button key={k} type="button" onClick={() => go(k)} aria-current={view === k ? 'page' : undefined} className={`relative grid h-14 place-items-center content-center gap-0.5 rounded-[18px] text-[11px] font-semibold transition-[color,transform] active:scale-[0.97] ${view === k ? 'text-white' : 'text-zinc-400'} ${FOCUS}`}><I size={20} aria-hidden />{l}</button>)}
      </nav>}

      <AnimatePresence>{open && <Thread key="thread" p={open} onClose={closeThread} act={act} />}</AnimatePresence>
      <AnimatePresence>{compose && <Composer key="compose" start={compose.start} editing={compose.editing} onClose={closeCompose} toast={toast} findSources={findSources} />}</AnimatePresence>
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-[60] flex justify-center lg:bottom-8">
        {msg && <p className="rounded-full border border-white/10 bg-zinc-950/95 px-4 py-2.5 text-[14px] shadow-xl backdrop-blur-xl">{msg}</p>}
      </div>
    </div>
  );
}

export default CommunityHub;
