'use client';
/**
 * Caravan Campus (Dec 16, 2026): a community social app for international and college students at U.S. universities.
 * One self-contained React + Tailwind file (imports only react and lucide-react), so it also runs as a Claude artifact.
 *
 * - Feed with real-time search, filter pills (For You, Campus Groups, Events, Housing, Local) and a pulse strip of campus and
 *   cultural circles (tap to filter; join from the Groups view).
 * - Composer: bottom sheet on phones, centred modal on desktop, live card preview; also used to edit your own posts.
 * - Likes, reactions, bookmarks (Saved view), ••• menus: Edit / Delete (with confirmation) on your posts, Hide on others.
 * - Light / dark frosted glass, scoped to this app.
 * Everything persists in localStorage (`caravan_campus_v1`) behind async repository methods, ready to move to Workers / D1.
 * Seed posts are invented examples and carry a "Sample" tag (Caravan rule: sample data is always labelled).
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { dropIn, modalIn, scrimIn, sheetIn } from '@/components/motion/primitives';
import {
  ArrowLeft, Bookmark, Calendar, Check, EyeOff, Heart, Home, MapPin, Moon, MoreHorizontal, Pencil, Plus, Search, Sun, Trash2, Users, X,
} from 'lucide-react';

/* ------------------------------------------------------------------ data */

type Cat = 'group' | 'event' | 'housing' | 'eats' | 'ride' | 'tip' | 'update';
type Filter = 'foryou' | 'groups' | 'events' | 'housing' | 'local';
type View = 'feed' | 'groups' | 'saved';
type Reaction = '🔥' | '🙌' | '🫶';
const REACTIONS: Reaction[] = ['🔥', '🙌', '🫶'];

interface Author { name: string; handle: string; uni: string; from: string; flag: string; lang: string }
interface Post {
  id: string; author: Author; cat: Cat; title: string; body: string; circle?: string; uni: string;
  when?: string; where?: string; price?: string; area?: string;
  likes: number; reacts: Record<Reaction, number>; at: string; mine?: boolean; sample?: boolean; edited?: boolean;
}
interface Circle { id: string; name: string; short: string; uni: string; members: number; hue: string }
interface State {
  posts: Post[]; liked: string[]; reacted: Record<string, Reaction[]>; saved: string[]; hidden: string[]; joined: string[]; seen: string[];
  theme: 'dark' | 'light';
  themeSet?: boolean; // true once the member picked a theme here
}

const CAT: Record<Cat, string> = { group: 'Campus group', event: 'Event', housing: 'Sublet', eats: 'Local eats', ride: 'Airport pickup', tip: 'F-1 / OPT tip', update: 'Update' };
const FILTERS: { k: Filter; label: string; cats: Cat[] }[] = [
  { k: 'foryou', label: 'For You', cats: [] }, { k: 'groups', label: 'Campus Groups', cats: ['group'] }, { k: 'events', label: 'Events', cats: ['event'] },
  { k: 'housing', label: 'Housing', cats: ['housing'] }, { k: 'local', label: 'Local', cats: ['eats', 'ride'] },
];
const UNIS = ['Georgia Tech', 'NYU', 'UCLA', 'UT Austin', 'Purdue', 'Columbia', 'UIUC', 'Northeastern', 'UC Berkeley', 'Arizona State'];

/** Monochrome rings tinted per circle so the strip reads as people, not a palette demo. */
const CIRCLES: Circle[] = [
  { id: 'isa', name: 'International Student Assoc.', short: 'ISA', uni: 'Georgia Tech', members: 1840, hue: '#A1A1AA' },
  { id: 'diwali', name: 'Diwali Night', short: 'Diwali', uni: 'Purdue', members: 920, hue: '#F59E0B' },
  { id: 'latinx', name: 'Latinx Grad Network', short: 'Latinx Grad', uni: 'UT Austin', members: 610, hue: '#F97316' },
  { id: 'eastasia', name: 'East Asian Hub', short: 'East Asian', uni: 'UCLA', members: 1310, hue: '#EF4444' },
  { id: 'asu', name: 'African Students Union', short: 'ASU', uni: 'NYU', members: 540, hue: '#22C55E' },
  { id: 'nowruz', name: 'Persian Students · Nowruz', short: 'Nowruz', uni: 'UC Berkeley', members: 380, hue: '#14B8A6' },
  { id: 'arab', name: 'Arab Student Assoc.', short: 'Arab SA', uni: 'Columbia', members: 470, hue: '#84CC16' },
  { id: 'brasil', name: 'Brazilian Students', short: 'Brasil', uni: 'Northeastern', members: 290, hue: '#EAB308' },
  { id: 'kpop', name: 'K-Culture Club', short: 'K-Culture', uni: 'UIUC', members: 760, hue: '#EC4899' },
];

const A = (name: string, handle: string, uni: string, from: string, flag: string, lang: string): Author => ({ name, handle, uni, from, flag, lang });
const ME: Author = A('Rohan Mehta', '@rohan_m', 'NYU', 'Mumbai', '🇮🇳', 'Hindi');

/** Seed posts: invented, culturally diverse examples, all labelled Sample. Times and dates are set relative to first launch. */
function seed(now: number): Post[] {
  const ago = (m: number) => new Date(now - m * 60000).toISOString();
  const day = (d: number, h: number) => { const t = new Date(now); t.setDate(t.getDate() + d); t.setHours(h, 0, 0, 0); return t.toISOString(); };
  const r = (a: number, b: number, c: number): Record<Reaction, number> => ({ '🔥': a, '🙌': b, '🫶': c });
  const s = (p: Omit<Post, 'sample'>): Post => ({ ...p, sample: true });
  return [
    s({ id: 's1', author: A('Priya Shah', '@priya_s', 'Purdue', 'Pune', '🇮🇳', 'Marathi'), cat: 'event', circle: 'diwali', uni: 'Purdue', title: 'Diwali Night 2026 🪔', body: 'Rangoli at 6, dinner at 7, dance off after. Bring your loudest kurta.', when: day(9, 18), where: 'Purdue Memorial Union, Ballroom', likes: 214, reacts: r(88, 41, 30), at: ago(25) }),
    s({ id: 's2', author: A('Kenji Tanaka', '@kenji_t', 'Georgia Tech', 'Osaka', '🇯🇵', 'Japanese'), cat: 'housing', uni: 'Georgia Tech', title: 'Summer sublet, Home Park', body: '1BR in a 3BR, 6 min walk to campus. Furnished, quiet roommates, in-unit laundry.', price: '$780/mo', area: 'Home Park, Atlanta', likes: 41, reacts: r(5, 9, 3), at: ago(70) }),
    s({ id: 's3', author: A('Mei Lin', '@mei_l', 'Northeastern', 'Chengdu', '🇨🇳', 'Mandarin'), cat: 'tip', uni: 'Northeastern', title: 'OPT: file early', body: 'You can file the I-765 up to 90 days before your program ends. Mine took ~2 months. Ask your DSO first.', likes: 389, reacts: r(52, 140, 61), at: ago(180) }),
    s({ id: 's4', author: A('Ana Souza', '@ana_souza', 'UT Austin', 'São Paulo', '🇧🇷', 'Portuguese'), cat: 'group', circle: 'latinx', uni: 'UT Austin', title: 'Latinx Grad coffee hour', body: 'Every Thursday, new grad students especially welcome. Café con leche on us ☕', likes: 96, reacts: r(14, 22, 30), at: ago(240) }),
    s({ id: 's5', author: A('Chidi Okafor', '@chidi_o', 'NYU', 'Lagos', '🇳🇬', 'Igbo'), cat: 'ride', circle: 'asu', uni: 'NYU', title: 'JFK pickups, Jan 10–14', body: 'ASU volunteers are driving new students from JFK to campus housing. Sign-up sheet in our bio.', likes: 132, reacts: r(9, 77, 40), at: ago(320) }),
    s({ id: 's6', author: A('Ji-woo Park', '@jiwoo_p', 'UCLA', 'Seoul', '🇰🇷', 'Korean'), cat: 'eats', circle: 'eastasia', uni: 'UCLA', title: 'Best tteokbokki near Westwood', body: 'Koreatown is a 25-min bus ride. Order the rosé tteokbokki and thank me later.', area: 'Koreatown, LA', likes: 177, reacts: r(66, 12, 25), at: ago(410) }),
    s({ id: 's7', author: A('Omar Haddad', '@omar_h', 'Columbia', 'Amman', '🇯🇴', 'Arabic'), cat: 'event', circle: 'arab', uni: 'Columbia', title: 'Arabic music night 🎶', body: 'Oud, darbuka and too much knafeh. Everyone welcome.', when: day(4, 19), where: 'Lerner Hall, Columbia', likes: 88, reacts: r(31, 18, 12), at: ago(520) }),
    s({ id: 's8', author: A('Sofia Martínez', '@sofia_m', 'Arizona State', 'Monterrey', '🇲🇽', 'Spanish'), cat: 'housing', uni: 'Arizona State', title: 'Room for Spring, Tempe', body: 'Private room, shared bath, utilities included. Looking for a grad student, non-smoker.', price: '$650/mo', area: 'Tempe, AZ', likes: 23, reacts: r(2, 4, 1), at: ago(700) }),
    s({ id: 's9', author: A('Lena Fischer', '@lena_f', 'UC Berkeley', 'Munich', '🇩🇪', 'German'), cat: 'update', uni: 'UC Berkeley', title: 'First Thanksgiving ✔', body: 'Host family made three pies. I now understand stuffing. 10/10 would be adopted again.', likes: 301, reacts: r(40, 25, 150), at: ago(900) }),
    s({ id: 's10', author: A('Arjun Nair', '@arjun_n', 'UIUC', 'Kochi', '🇮🇳', 'Malayalam'), cat: 'group', circle: 'isa', uni: 'UIUC', title: 'Cricket in the Armory', body: 'Indoor nets Sundays 4–6 PM. All levels, bats provided.', likes: 64, reacts: r(20, 9, 4), at: ago(1100) }),
    s({ id: 's11', author: A('Minh Tran', '@minh_t', 'Purdue', 'Hanoi', '🇻🇳', 'Vietnamese'), cat: 'eats', uni: 'Purdue', title: 'Phở that tastes like home', body: 'Small family place on Sagamore Pkwy. Ask for extra herbs.', area: 'Lafayette, IN', likes: 58, reacts: r(19, 6, 14), at: ago(1300) }),
    s({ id: 's12', author: A('Yuna Kim', '@yuna_k', 'UIUC', 'Busan', '🇰🇷', 'Korean'), cat: 'event', circle: 'kpop', uni: 'UIUC', title: 'K-pop random dance play', body: 'No experience needed. We play the song, you dance if you know it.', when: day(2, 17), where: 'Illini Union, Room B', likes: 143, reacts: r(70, 33, 21), at: ago(1500) }),
    s({ id: 's13', author: A('Reza Ahmadi', '@reza_a', 'UC Berkeley', 'Shiraz', '🇮🇷', 'Persian'), cat: 'group', circle: 'nowruz', uni: 'UC Berkeley', title: 'Haft-sin planning crew', body: 'Nowruz is in March and we need hands for the Haft-sin table. First meet next week.', likes: 39, reacts: r(6, 12, 9), at: ago(2000) }),
    s({ id: 's14', author: A('Lucas Oliveira', '@lucas_o', 'Northeastern', 'Recife', '🇧🇷', 'Portuguese'), cat: 'event', circle: 'brasil', uni: 'Northeastern', title: 'Festa Junina in winter', body: 'Quadrilha, pamonha, and a heated room. Wear your best plaid.', when: day(12, 18), where: 'Curry Student Center', likes: 51, reacts: r(17, 8, 11), at: ago(2400) }),
  ];
}

/* ------------------------------------------------------------------ store (localStorage, D1-ready) */

const KEY = 'caravan_campus_v1';
const listeners = new Set<() => void>();
let mem: State | null = null;
// The theme follows the app's look (html[data-look]) until the member picks one here (themeSet). Dec 19, 2026.
const lookTheme = (): State['theme'] => (typeof document !== 'undefined' && document.documentElement.dataset.look === 'dark' ? 'dark' : 'light');
const fresh = (): State => ({ posts: seed(Date.now()), liked: [], reacted: {}, saved: [], hidden: [], joined: [], seen: [], theme: lookTheme() });
function read(): State {
  if (mem) return mem;
  if (typeof window === 'undefined') return (mem = fresh());
  try {
    const raw = window.localStorage.getItem(KEY); mem = raw ? { ...fresh(), ...JSON.parse(raw) as State } : fresh();
    if (!mem.themeSet) mem = { ...mem, theme: lookTheme() };
  }
  catch { mem = fresh(); }
  return mem!;
}
function write(next: State) {
  mem = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: keep in memory */ }
  listeners.forEach(l => l());
}
const set = (f: (s: State) => Partial<State>) => write({ ...read(), ...f(read()) });
const toggle = (xs: string[], v: string) => xs.includes(v) ? xs.filter(x => x !== v) : [...xs, v];
function useCampus(): State {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, read, read);
}

/** Every write is an async repository method, so the page won't change when this moves to a Workers / D1 API. */
export const campusRepo = {
  async createPost(p: Omit<Post, 'id' | 'at' | 'likes' | 'reacts' | 'author' | 'mine'>) {
    const post: Post = { ...p, id: 'p' + Date.now().toString(36), at: new Date().toISOString(), likes: 0, reacts: { '🔥': 0, '🙌': 0, '🫶': 0 }, author: ME, mine: true };
    set(s => ({ posts: [post, ...s.posts] })); return post;
  },
  async updatePost(id: string, patch: Partial<Post>) { set(s => ({ posts: s.posts.map(p => p.id === id && p.mine ? { ...p, ...patch, edited: true } : p) })); },
  async deletePost(id: string) { set(s => ({ posts: s.posts.filter(p => !(p.id === id && p.mine)), saved: s.saved.filter(x => x !== id) })); },
  async hidePost(id: string) { set(s => ({ hidden: toggle(s.hidden, id) })); },
  async unhideAll() { set(() => ({ hidden: [] })); },
  async toggleLike(id: string) { set(s => ({ liked: toggle(s.liked, id) })); },
  async toggleReaction(id: string, r: Reaction) { set(s => ({ reacted: { ...s.reacted, [id]: toggle(s.reacted[id] ?? [], r) as Reaction[] } })); },
  async toggleSave(id: string) { set(s => ({ saved: toggle(s.saved, id) })); return read().saved.includes(id); },
  async toggleJoin(id: string) { set(s => ({ joined: toggle(s.joined, id) })); return read().joined.includes(id); },
  async markSeen(id: string) { set(s => ({ seen: s.seen.includes(id) ? s.seen : [...s.seen, id] })); },
  async setTheme(t: State['theme']) { set(() => ({ theme: t, themeSet: true })); },
};

/* ------------------------------------------------------------------ helpers */

const rel = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};
const fmtWhen = (iso?: string) => iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const initials = (n: string) => n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const circleOf = (id?: string) => CIRCLES.find(c => c.id === id);

/** Theme tokens for the scoped light / dark frosted glass. */
function useTokens(theme: State['theme']) {
  const dark = theme === 'dark';
  return {
    dark,
    canvas: dark ? 'bg-[#0B0B0D] text-zinc-100' : 'bg-[#F6F7F9] text-gray-900',
    grid: dark ? 'rgba(255,255,255,0.045)' : 'transparent', // light: no grid (Dec 18, 2026)
    glass: dark ? 'bg-zinc-900/55 border-white/10 backdrop-blur-xl' : 'bg-white border-slate-900/[0.08] shadow-[0_1px_2px_rgb(15_23_42/0.04)]',
    glassStrong: dark ? 'bg-zinc-950/85 border-white/10 backdrop-blur-xl' : 'bg-white/90 border-slate-900/[0.08] backdrop-blur-xl',
    soft: dark ? 'text-zinc-400' : 'text-gray-600',
    faint: dark ? 'text-zinc-400' : 'text-[#667085]',
    line: dark ? 'border-white/10' : 'border-slate-900/[0.08]',
    hover: dark ? 'hover:bg-white/[0.06]' : 'hover:bg-black/[0.04]',
    chip: dark ? 'border-white/10 text-zinc-300 hover:text-white' : 'border-slate-900/[0.12] bg-white text-gray-700 hover:text-gray-900',
    chipOn: dark ? 'border-white bg-white text-zinc-950' : 'border-blue-600 bg-blue-600 text-white',
    primary: dark ? 'bg-white text-zinc-950 hover:bg-zinc-200' : 'bg-blue-600 text-white hover:bg-blue-700',
    field: dark ? 'bg-zinc-950/60 border-white/10 placeholder:text-zinc-500 text-zinc-100' : 'bg-white border-slate-900/[0.14] placeholder:text-[#667085] text-gray-900',
    ring: dark ? 'focus-visible:outline-white' : 'focus-visible:outline-blue-600',
    tag: dark ? 'bg-white/[0.08] text-zinc-200' : 'bg-black/[0.05] text-zinc-800',
  };
}
type T = ReturnType<typeof useTokens>;
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

/* ------------------------------------------------------------------ pieces */

function Avatar({ a, size = 40, t }: { a: Author; size?: number; t: T }) {
  return (
    <span aria-hidden className={`relative grid shrink-0 place-items-center rounded-full font-semibold ${t.dark ? 'bg-zinc-800 text-zinc-100' : 'bg-zinc-200 text-zinc-800'}`} style={{ width: size, height: size, fontSize: size * 0.34 }}>
      {initials(a.name)}
      <span className="absolute -bottom-0.5 -right-0.5 text-[13px] leading-none">{a.flag}</span>
    </span>
  );
}

function SampleTag({ t }: { t: T }) {
  return <span className={`inline-flex h-5 items-center rounded border border-dashed px-1.5 text-[11px] font-medium ${t.dark ? 'border-white/25 text-zinc-400' : 'border-black/25 text-zinc-500'}`}>Sample</span>;
}

function PulseStrip({ t, active, onPick }: { t: T; active: string; onPick: (id: string) => void }) {
  const s = useCampus();
  return (
    <div role="list" aria-label="Campus and cultural circles" className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {CIRCLES.map(c => {
        const seen = s.seen.includes(c.id), on = active === c.id;
        return (
          <button key={c.id} role="listitem" type="button" aria-pressed={on} aria-label={`${c.name}, ${c.uni}`} onClick={() => onPick(c.id)}
            className={`grid w-[72px] shrink-0 justify-items-center gap-1.5 rounded-2xl py-1 ${FOCUS} ${t.ring}`}>
            <span className="grid h-[62px] w-[62px] place-items-center rounded-full p-[2.5px] transition-transform duration-150 active:scale-95"
              style={{ background: on ? (t.dark ? '#fff' : '#18181B') : seen ? (t.dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.15)') : c.hue }}>
              <span className={`grid h-full w-full place-items-center rounded-full text-[13px] font-bold tracking-tight ${t.dark ? 'bg-[#0B0B0D] text-zinc-100' : 'bg-[#F7F7F8] text-zinc-900'}`}
                style={{ boxShadow: `inset 0 0 0 2px ${t.dark ? '#0B0B0D' : '#F7F7F8'}` }}>{c.short.slice(0, 3).toUpperCase()}</span>
            </span>
            <span className={`w-full truncate text-center text-[12px] ${on ? 'font-semibold' : t.soft}`}>{c.short}</span>
          </button>
        );
      })}
    </div>
  );
}

function Menu({ t, items, label }: { t: T; label: string; items: { label: string; icon: typeof Pencil; danger?: boolean; run: () => void }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        className={`grid h-10 w-10 place-items-center rounded-full ${t.hover} ${FOCUS} ${t.ring}`}><MoreHorizontal size={18} aria-hidden /></button>
      <AnimatePresence>{open && (
        <motion.div {...dropIn} style={{ transformOrigin: 'top right' }} role="menu" className={`absolute right-0 top-11 z-20 min-w-[160px] overflow-hidden rounded-xl border p-1 shadow-xl ${t.glassStrong}`}>
          {items.map(i => (
            <button key={i.label} role="menuitem" type="button" onClick={() => { setOpen(false); i.run(); }}
              className={`flex h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-[14px] ${t.hover} ${i.danger ? 'text-red-500' : ''} ${FOCUS} ${t.ring}`}>
              <i.icon size={16} aria-hidden />{i.label}
            </button>
          ))}
        </motion.div>
      )}</AnimatePresence>
    </div>
  );
}

function PostBody({ p, t }: { p: Pick<Post, 'cat' | 'title' | 'body' | 'when' | 'where' | 'price' | 'area' | 'circle' | 'uni'>; t: T }) {
  const c = circleOf(p.circle);
  const detail = p.cat === 'event' && (p.when || p.where) ? (
    <div className={`grid gap-1 rounded-xl border p-3 text-[13px] ${t.line}`}>
      {p.when && <span className="flex items-center gap-2"><Calendar size={14} aria-hidden /><span className="tabular-nums">{fmtWhen(p.when)}</span></span>}
      {p.where && <span className="flex items-center gap-2"><MapPin size={14} aria-hidden />{p.where}</span>}
    </div>
  ) : p.cat === 'housing' && (p.price || p.area) ? (
    <div className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-[13px] ${t.line}`}>
      <span className="flex items-center gap-2"><MapPin size={14} aria-hidden />{p.area}</span>
      {p.price && <span className="text-[15px] font-semibold tabular-nums">{p.price}</span>}
    </div>
  ) : p.cat === 'eats' && p.area ? <p className={`flex items-center gap-2 text-[13px] ${t.soft}`}><MapPin size={14} aria-hidden />{p.area}</p> : null;
  return (
    <div className="grid gap-2.5">
      <div className="flex flex-wrap gap-1.5">
        <span className={`inline-flex h-6 items-center rounded-md px-2 text-[12px] font-semibold ${t.tag}`}>{CAT[p.cat]}</span>
        <span className={`inline-flex h-6 items-center rounded-md border px-2 text-[12px] ${t.line} ${t.soft}`}>{p.uni}</span>
        {c && <span className={`inline-flex h-6 items-center gap-1.5 rounded-md border px-2 text-[12px] ${t.line} ${t.soft}`}><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: c.hue }} />{c.short}</span>}
      </div>
      {p.title && <h3 className="text-[17px] font-semibold leading-snug tracking-[-0.01em]">{p.title}</h3>}
      {p.body && <p className={`whitespace-pre-line text-[15px] leading-relaxed ${t.dark ? 'text-zinc-200' : 'text-zinc-800'}`}>{p.body}</p>}
      {detail}
    </div>
  );
}

function PostCard({ p, t, onEdit, onDelete, toast }: { p: Post; t: T; onEdit: (p: Post) => void; onDelete: (p: Post) => void; toast: (m: string) => void }) {
  const s = useCampus();
  const liked = s.liked.includes(p.id), saved = s.saved.includes(p.id), mine = s.reacted[p.id] ?? [];
  return (
    <article aria-label={p.title || p.body.slice(0, 60)} className={`grid gap-3 rounded-[22px] border p-4 sm:p-5 ${t.glass}`}>
      <header className="flex items-center gap-3">
        <Avatar a={p.author} t={t} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px]">
            <span className="font-semibold">{p.mine ? 'You' : p.author.name}</span>
            <span className={t.faint}>{p.author.handle}</span>
            {p.sample && <SampleTag t={t} />}
          </p>
          <p className={`text-[12px] ${t.faint}`}><span className="tabular-nums">{rel(p.at)}</span>{p.edited ? ' · edited' : ''} · {p.author.from} · {p.author.lang}</p>
        </div>
        <Menu t={t} label="Post actions" items={p.mine ? [
          { label: 'Edit', icon: Pencil, run: () => onEdit(p) },
          { label: 'Delete', icon: Trash2, danger: true, run: () => onDelete(p) },
        ] : [
          { label: 'Hide post', icon: EyeOff, run: async () => { await campusRepo.hidePost(p.id); toast('Post hidden.'); } },
        ]} />
      </header>
      <PostBody p={p} t={t} />
      <footer className="flex items-center gap-1">
        <button type="button" aria-pressed={liked} aria-label={liked ? 'Unlike' : 'Like'} onClick={() => campusRepo.toggleLike(p.id)}
          className={`inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium tabular-nums transition-transform duration-150 active:scale-95 ${t.hover} ${FOCUS} ${t.ring}`}>
          <Heart size={18} aria-hidden className={liked ? 'fill-red-500 text-red-500' : ''} />{p.likes + (liked ? 1 : 0)}
        </button>
        {REACTIONS.map(r => {
          const on = mine.includes(r);
          return (
            <button key={r} type="button" aria-pressed={on} aria-label={`React ${r}`} onClick={() => campusRepo.toggleReaction(p.id, r)}
              className={`inline-flex h-10 items-center gap-1 rounded-full border px-2.5 text-[13px] tabular-nums transition-transform duration-150 active:scale-95 ${FOCUS} ${t.ring} ${on ? (t.dark ? 'border-white/40 bg-white/[0.1]' : 'border-black/30 bg-black/[0.06]') : `border-transparent ${t.hover}`}`}>
              <span aria-hidden>{r}</span><span className={t.soft}>{p.reacts[r] + (on ? 1 : 0)}</span>
            </button>
          );
        })}
        <button type="button" aria-pressed={saved} aria-label={saved ? 'Remove from saved' : 'Save'} onClick={async () => toast((await campusRepo.toggleSave(p.id)) ? 'Saved.' : 'Removed from saved.')}
          className={`ml-auto grid h-10 w-10 place-items-center rounded-full transition-transform duration-150 active:scale-95 ${t.hover} ${FOCUS} ${t.ring}`}>
          <Bookmark size={18} aria-hidden className={saved ? 'fill-current' : ''} />
        </button>
      </footer>
    </article>
  );
}

/* ------------------------------------------------------------------ composer */

interface Draft { cat: Cat; title: string; body: string; uni: string; circle: string; when: string; where: string; price: string; area: string }
const EMPTY: Draft = { cat: 'update', title: '', body: '', uni: ME.uni, circle: '', when: '', where: '', price: '', area: '' };
const toLocalInput = (iso?: string) => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

function Composer({ t, open, editing, onClose, toast }: { t: T; open: boolean; editing: Post | null; onClose: () => void; toast: (m: string) => void }) {
  const [d, setD] = useState<Draft>(EMPTY);
  const first = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!open) return;
    setD(editing ? { cat: editing.cat, title: editing.title, body: editing.body, uni: editing.uni, circle: editing.circle ?? '', when: toLocalInput(editing.when), where: editing.where ?? '', price: editing.price ?? '', area: editing.area ?? '' } : EMPTY);
    const id = window.setTimeout(() => first.current?.focus(), 50);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => { window.clearTimeout(id); document.removeEventListener('keydown', esc); };
  }, [open, editing, onClose]);
  const up = (patch: Partial<Draft>) => setD(x => ({ ...x, ...patch }));
  const ok = d.body.trim().length >= 3 || d.title.trim().length >= 3;
  const submit = async () => {
    if (!ok) return;
    const fields = {
      cat: d.cat, title: d.title.trim(), body: d.body.trim(), uni: d.uni, circle: d.circle || undefined,
      when: d.cat === 'event' && d.when ? new Date(d.when).toISOString() : undefined, where: d.cat === 'event' ? d.where.trim() || undefined : undefined,
      price: d.cat === 'housing' ? d.price.trim() || undefined : undefined, area: ['housing', 'eats', 'ride'].includes(d.cat) ? d.area.trim() || undefined : undefined,
    };
    if (editing) { await campusRepo.updatePost(editing.id, fields); toast('Post updated.'); }
    else { await campusRepo.createPost(fields); toast('Posted.'); }
    onClose();
  };
  const field = `w-full rounded-xl border px-3 text-[15px] ${t.field} ${FOCUS} ${t.ring}`;
  const preview: Post = { id: 'preview', author: ME, ...d, circle: d.circle || undefined, when: d.when ? new Date(d.when).toISOString() : undefined, likes: 0, reacts: { '🔥': 0, '🙌': 0, '🫶': 0 }, at: new Date().toISOString(), mine: true };
  return (
    <AnimatePresence>{open && (
    <div className="fixed inset-0 z-50 grid items-end sm:place-items-center sm:p-6">
      <motion.button {...scrimIn} type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <motion.div {...sheetIn} role="dialog" aria-modal="true" aria-label={editing ? 'Edit post' : 'New post'}
        className={`relative grid max-h-[92dvh] w-full gap-4 overflow-y-auto rounded-t-[28px] border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:max-w-[560px] sm:rounded-[28px] ${t.glassStrong} ${t.canvas.split(' ').filter(c => c.startsWith('text-')).join(' ')}`}>
        <div className={`mx-auto h-1 w-10 rounded-full sm:hidden ${t.dark ? 'bg-white/20' : 'bg-black/15'}`} aria-hidden />
        <header className="flex items-center justify-between">
          <h2 className="text-[19px] font-semibold tracking-[-0.02em]">{editing ? 'Edit post' : 'New post'}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className={`grid h-10 w-10 place-items-center rounded-full ${t.hover} ${FOCUS} ${t.ring}`}><X size={18} aria-hidden /></button>
        </header>
        <div role="radiogroup" aria-label="Category" className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(Object.keys(CAT) as Cat[]).map(c => (
            <button key={c} type="button" role="radio" aria-checked={d.cat === c} onClick={() => up({ cat: c })}
              className={`h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-medium ${d.cat === c ? t.chipOn : t.chip} ${FOCUS} ${t.ring}`}>{CAT[c]}</button>
          ))}
        </div>
        <label className="grid gap-1.5 text-[12px] font-medium">Title
          <input value={d.title} onChange={e => up({ title: e.target.value })} maxLength={80} placeholder="Short and clear" className={`${field} h-11`} />
        </label>
        <label className="grid gap-1.5 text-[12px] font-medium">Post
          <textarea ref={first} value={d.body} onChange={e => up({ body: e.target.value })} maxLength={600} rows={3} placeholder="What’s happening?" className={`${field} py-2.5`}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit(); } }} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1.5 text-[12px] font-medium">University
            <select value={d.uni} onChange={e => up({ uni: e.target.value })} className={`${field} h-11`}>{UNIS.map(u => <option key={u}>{u}</option>)}</select>
          </label>
          <label className="grid gap-1.5 text-[12px] font-medium">Circle
            <select value={d.circle} onChange={e => up({ circle: e.target.value })} className={`${field} h-11`}><option value="">None</option>{CIRCLES.map(c => <option key={c.id} value={c.id}>{c.short}</option>)}</select>
          </label>
        </div>
        {d.cat === 'event' && (
          <div className="grid gap-3 sm:grid-cols-2 [&>label]:min-w-0">
            <label className="grid gap-1.5 text-[12px] font-medium">When<input type="datetime-local" value={d.when} onChange={e => up({ when: e.target.value })} className={`${field} h-11`} /></label>
            <label className="grid gap-1.5 text-[12px] font-medium">Where<input value={d.where} onChange={e => up({ where: e.target.value })} placeholder="Room, building" className={`${field} h-11`} /></label>
          </div>
        )}
        {(d.cat === 'housing' || d.cat === 'eats' || d.cat === 'ride') && (
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5 text-[12px] font-medium">Area<input value={d.area} onChange={e => up({ area: e.target.value })} placeholder="Neighborhood" className={`${field} h-11`} /></label>
            {d.cat === 'housing' && <label className="grid gap-1.5 text-[12px] font-medium">Price<input value={d.price} onChange={e => up({ price: e.target.value })} placeholder="$800/mo" className={`${field} h-11`} /></label>}
          </div>
        )}
        <section aria-label="Preview" className="grid gap-2">
          <p className={`text-[12px] font-medium ${t.faint}`}>Preview</p>
          <div className={`rounded-[20px] border p-4 ${t.glass}`}>
            {ok ? <PostBody p={preview} t={t} /> : <p className={`text-[14px] ${t.faint}`}>Your card shows up here.</p>}
          </div>
        </section>
        <button type="button" disabled={!ok} onClick={submit} className={`h-12 rounded-full text-[15px] font-semibold transition-colors disabled:opacity-40 ${t.primary} ${FOCUS} ${t.ring}`}>{editing ? 'Save changes' : 'Post'}</button>
      </motion.div>
    </div>
    )}</AnimatePresence>
  );
}

function Confirm({ t, post, onClose, toast }: { t: T; post: Post | null; onClose: () => void; toast: (m: string) => void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!post) return; cancel.current?.focus(); const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc); }, [post, onClose]);
  return (
    <AnimatePresence>{post && (
    <div className="fixed inset-0 z-50 grid place-items-center p-6">
      <motion.button {...scrimIn} type="button" aria-label="Cancel" onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <motion.div {...modalIn} role="alertdialog" aria-modal="true" aria-labelledby="del-h" className={`relative grid w-full max-w-[360px] gap-4 rounded-[24px] border p-5 ${t.glassStrong}`}>
        <h2 id="del-h" className="text-[17px] font-semibold">Delete this post?</h2>
        <p className={`text-[14px] ${t.soft}`}>“{post.title || post.body.slice(0, 60)}” will be removed. This can’t be undone.</p>
        <div className="grid grid-cols-2 gap-2">
          <button ref={cancel} type="button" onClick={onClose} className={`h-11 rounded-full border text-[14px] font-medium ${t.line} ${t.hover} ${FOCUS} ${t.ring}`}>Cancel</button>
          <button type="button" onClick={async () => { await campusRepo.deletePost(post.id); onClose(); toast('Post deleted.'); }} className={`h-11 rounded-full bg-red-600 text-[14px] font-semibold text-white hover:bg-red-500 ${FOCUS} ${t.ring}`}>Delete</button>
        </div>
      </motion.div>
    </div>
    )}</AnimatePresence>
  );
}

/* ------------------------------------------------------------------ app */

/** showFilterPills: the filter pill row under the search bar (Dec 16, 2026: hidden by default; the filter still works). */
export function CampusSocial({ onHome, showFilterPills = false }: { onHome?: () => void; showFilterPills?: boolean }) {
  const s = useCampus(), t = useTokens(s.theme);
  const [view, setView] = useState<View>('feed'), [filter, setFilter] = useState<Filter>('foryou'), [circle, setCircle] = useState(''), [q, setQ] = useState('');
  const [savedCat, setSavedCat] = useState<'all' | Filter>('all');
  const [compose, setCompose] = useState(false), [editing, setEditing] = useState<Post | null>(null), [deleting, setDeleting] = useState<Post | null>(null);
  const [msg, setMsg] = useState('');
  const toast = useCallback((m: string) => { setMsg(m); window.setTimeout(() => setMsg(x => x === m ? '' : x), 2200); }, []);
  const closeCompose = useCallback(() => { setCompose(false); setEditing(null); }, []);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const match = useCallback((p: Post) => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hay = `${p.title} ${p.body} ${p.author.name} ${p.author.handle} ${p.uni} ${p.author.from} ${p.author.lang} ${CAT[p.cat]} ${circleOf(p.circle)?.name ?? ''} ${p.area ?? ''} ${p.where ?? ''}`.toLowerCase();
    return words.every(w => hay.includes(w));
  }, [q]);
  const visible = useMemo(() => s.posts.filter(p => !s.hidden.includes(p.id)), [s.posts, s.hidden]);
  const feed = useMemo(() => {
    const cats = FILTERS.find(f => f.k === filter)!.cats;
    const list = visible.filter(p => (!cats.length || cats.includes(p.cat)) && (!circle || p.circle === circle) && match(p));
    if (filter !== 'foryou') return list.sort((a, b) => +new Date(b.at) - +new Date(a.at));
    // For You: your posts and joined circles first, then by engagement with a freshness decay.
    const score = (p: Post) => (p.mine ? 1e6 : 0) + (p.circle && s.joined.includes(p.circle) ? 5e3 : 0) + (p.likes + Object.values(p.reacts).reduce((a, b) => a + b, 0)) / Math.pow(1 + (Date.now() - +new Date(p.at)) / 3.6e6, 0.8);
    return list.sort((a, b) => score(b) - score(a));
  }, [visible, filter, circle, match, s.joined]);
  const saved = useMemo(() => visible.filter(p => s.saved.includes(p.id) && (savedCat === 'all' || FILTERS.find(f => f.k === savedCat)!.cats.includes(p.cat)) && match(p)), [visible, s.saved, savedCat, match]);
  const upcoming = useMemo(() => visible.filter(p => p.cat === 'event' && p.when && +new Date(p.when) > Date.now()).sort((a, b) => +new Date(a.when!) - +new Date(b.when!)).slice(0, 3), [visible]);
  const counts = useMemo(() => Object.fromEntries(CIRCLES.map(c => [c.id, visible.filter(p => p.circle === c.id).length])), [visible]);

  const pick = (id: string) => { void campusRepo.markSeen(id); setCircle(c => c === id ? '' : id); setView('feed'); };
  const openCompose = () => { setEditing(null); setCompose(true); };
  const go = (v: View) => { setView(v); if (typeof window !== 'undefined') window.scrollTo({ top: 0 }); };
  const activeCircle = circleOf(circle);

  const navItem = (v: View, label: string, Icon: typeof Home) => (
    <button key={v} type="button" onClick={() => go(v)} aria-current={view === v ? 'page' : undefined}
      className={`flex h-12 items-center gap-3 rounded-2xl px-4 text-[15px] ${view === v ? `font-semibold ${t.dark ? 'bg-white/[0.08]' : 'bg-black/[0.05]'}` : `${t.soft} ${t.hover}`} ${FOCUS} ${t.ring}`}>
      <Icon size={20} aria-hidden />{label}
    </button>
  );

  const postList = (list: Post[], empty: React.ReactNode) => list.length ? (
    <ul className="grid gap-4" aria-label="Posts">
      {list.map(p => <li key={p.id}><PostCard p={p} t={t} toast={toast} onEdit={x => { setEditing(x); setCompose(true); }} onDelete={setDeleting} /></li>)}
    </ul>
  ) : <div className={`grid justify-items-center gap-3 rounded-[22px] border border-dashed p-10 text-center ${t.line}`}>{empty}</div>;

  return (
    <div data-theme={s.theme} className={`relative min-h-dvh ${t.canvas}`} style={{ colorScheme: s.theme }}>
      {/* Architectural grid: fine crossed lines with a heavier line every 4 cells. */}
      <div aria-hidden className="pointer-events-none fixed inset-0" style={{
        backgroundImage: `linear-gradient(${t.grid} 1px, transparent 1px), linear-gradient(90deg, ${t.grid} 1px, transparent 1px), linear-gradient(${t.grid} 1px, transparent 1px), linear-gradient(90deg, ${t.grid} 1px, transparent 1px)`,
        backgroundSize: '128px 128px, 128px 128px, 32px 32px, 32px 32px', opacity: 1,
        maskImage: 'radial-gradient(ellipse at 50% 0%, black 40%, transparent 85%)', WebkitMaskImage: 'radial-gradient(ellipse at 50% 0%, black 40%, transparent 85%)',
      }} />

      <header className={`sticky top-0 z-30 border-b ${t.line} ${t.dark ? 'bg-[#0B0B0D]/70' : 'bg-white/85'} backdrop-blur-xl`}>
        <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-3 px-4">
          {onHome && <button type="button" onClick={onHome} aria-label="Back to Caravan" className={`grid h-10 w-10 place-items-center rounded-full ${t.hover} ${FOCUS} ${t.ring}`}><ArrowLeft size={18} aria-hidden /></button>}
          <span className="text-[19px] font-bold tracking-[-0.03em]">campus</span>
          <span className={`hidden text-[13px] sm:inline ${t.faint}`}>by Caravan</span>
          <div className="ml-auto flex items-center gap-1">
            <button type="button" onClick={() => campusRepo.setTheme(t.dark ? 'light' : 'dark')} aria-label={t.dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className={`grid h-10 w-10 place-items-center rounded-full border ${t.line} ${t.hover} ${FOCUS} ${t.ring}`}>{t.dark ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}</button>
            <button type="button" onClick={openCompose} className={`ml-1 hidden h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold sm:inline-flex ${t.primary} ${FOCUS} ${t.ring}`}><Plus size={17} aria-hidden />Create</button>
          </div>
        </div>
      </header>

      <div className="relative mx-auto grid max-w-[1240px] gap-6 px-4 pb-32 pt-4 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,640px)_300px] lg:pb-12">
        <nav aria-label="Campus sections" className="sticky top-20 hidden h-fit gap-1 lg:grid">
          {navItem('feed', 'Feed', Home)}{navItem('groups', 'Groups', Users)}{navItem('saved', 'Saved', Bookmark)}
          <button type="button" onClick={openCompose} className={`mt-3 flex h-12 items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold ${t.primary} ${FOCUS} ${t.ring}`}><Plus size={18} aria-hidden />Create</button>
        </nav>

        <main className="grid min-w-0 content-start gap-4">
          <label className="relative block">
            <span className="sr-only">Search</span>
            <Search size={17} aria-hidden className={`pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 ${t.faint}`} />
            <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={view === 'saved' ? 'Search saved' : 'Search posts, people, schools'}
              onKeyDown={e => { if (e.key === 'Escape' && q) { e.preventDefault(); setQ(''); } }}
              className={`h-12 w-full rounded-full border pl-11 pr-12 text-[16px] [&::-webkit-search-cancel-button]:appearance-none ${t.field} ${t.glass} ${FOCUS} ${t.ring}`} />
            {q && <button type="button" aria-label="Clear search" onClick={() => setQ('')} className={`absolute right-0 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full ${t.faint} ${FOCUS}`}><span aria-hidden className="grid h-5 w-5 place-items-center rounded-full bg-zinc-500/25"><X size={13} strokeWidth={2.5} /></span></button>}
          </label>

          {view === 'feed' && <>
            <PulseStrip t={t} active={circle} onPick={pick} />
            {showFilterPills && <div role="group" aria-label="Filter" className={`sticky top-[60px] z-20 -mx-4 flex gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:rounded-full lg:border lg:px-2 ${t.line} ${t.dark ? 'bg-[#0B0B0D]/70 lg:bg-zinc-900/55' : 'bg-[#F7F7F8]/80 lg:bg-white/75'} backdrop-blur-xl`}>
              {FILTERS.map(f => (
                <button key={f.k} type="button" aria-pressed={filter === f.k} onClick={() => setFilter(f.k)}
                  className={`h-9 shrink-0 rounded-full border px-4 text-[14px] font-medium transition-colors ${filter === f.k ? t.chipOn : t.chip} ${FOCUS} ${t.ring}`}>{f.label}</button>
              ))}
            </div>}
            {activeCircle && (
              <div className={`flex items-center gap-3 rounded-[22px] border p-4 ${t.glass}`}>
                <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: activeCircle.hue }} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{activeCircle.name}</p>
                  <p className={`text-[13px] ${t.faint}`}>{activeCircle.uni} · <span className="tabular-nums">{activeCircle.members.toLocaleString()}</span> members (sample)</p>
                </div>
                <button type="button" aria-pressed={s.joined.includes(activeCircle.id)} onClick={async () => toast((await campusRepo.toggleJoin(activeCircle.id)) ? `Joined ${activeCircle.short}.` : `Left ${activeCircle.short}.`)}
                  className={`h-10 rounded-full px-4 text-[14px] font-semibold ${s.joined.includes(activeCircle.id) ? `border ${t.line}` : t.primary} ${FOCUS} ${t.ring}`}>{s.joined.includes(activeCircle.id) ? 'Joined' : 'Join'}</button>
                <button type="button" onClick={() => setCircle('')} aria-label="Clear circle" className={`grid h-10 w-10 place-items-center rounded-full ${t.hover} ${FOCUS} ${t.ring}`}><X size={16} aria-hidden /></button>
              </div>
            )}
            {ready && postList(feed, <>
              <p className="font-semibold">Nothing here yet</p>
              <button type="button" onClick={() => { setFilter('foryou'); setCircle(''); setQ(''); }} className={`h-10 rounded-full border px-4 text-[14px] font-medium ${t.line} ${t.hover} ${FOCUS} ${t.ring}`}>Show everything</button>
            </>)}
            {ready && s.hidden.length > 0 && (
              <button type="button" onClick={() => campusRepo.unhideAll()} className={`justify-self-center text-[13px] underline underline-offset-4 ${t.faint} ${FOCUS} ${t.ring}`}>Show {s.hidden.length} hidden</button>
            )}
          </>}

          {view === 'groups' && (
            <section aria-labelledby="groups-h" className="grid gap-3">
              <h1 id="groups-h" className="text-[24px] font-bold tracking-[-0.03em]">Groups</h1>
              <ul className="grid gap-3 sm:grid-cols-2">
                {CIRCLES.map(c => {
                  const joined = s.joined.includes(c.id);
                  return (
                    <li key={c.id} className={`flex items-center gap-3 rounded-[22px] border p-4 ${t.glass}`}>
                      <button type="button" onClick={() => pick(c.id)} className={`flex min-w-0 flex-1 items-center gap-3 text-left ${FOCUS} ${t.ring} rounded-xl`}>
                        <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full p-[2px]" style={{ background: c.hue }}>
                          <span className={`grid h-full w-full place-items-center rounded-full text-[12px] font-bold ${t.dark ? 'bg-[#0B0B0D]' : 'bg-[#F7F7F8]'}`}>{c.short.slice(0, 3).toUpperCase()}</span>
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{c.name}</span>
                          <span className={`block text-[13px] ${t.faint}`}>{c.uni} · <span className="tabular-nums">{counts[c.id]}</span> posts</span>
                        </span>
                      </button>
                      <button type="button" aria-pressed={joined} aria-label={`${joined ? 'Leave' : 'Join'} ${c.name}`} onClick={async () => toast((await campusRepo.toggleJoin(c.id)) ? `Joined ${c.short}.` : `Left ${c.short}.`)}
                        className={`inline-flex h-10 shrink-0 items-center gap-1 rounded-full px-4 text-[14px] font-semibold ${joined ? `border ${t.line}` : t.primary} ${FOCUS} ${t.ring}`}>
                        {joined ? <><Check size={15} aria-hidden />Joined</> : 'Join'}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className={`text-[12px] ${t.faint}`}>Sample groups. Joining is saved on this device.</p>
            </section>
          )}

          {view === 'saved' && (
            <section aria-labelledby="saved-h" className="grid gap-3">
              <h1 id="saved-h" className="text-[24px] font-bold tracking-[-0.03em]">Saved</h1>
              <div role="group" aria-label="Saved filter" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {([['all', 'All'], ['housing', 'Housing'], ['events', 'Events'], ['groups', 'Groups'], ['local', 'Local']] as const).map(([k, l]) => (
                  <button key={k} type="button" aria-pressed={savedCat === k} onClick={() => setSavedCat(k)}
                    className={`h-9 shrink-0 rounded-full border px-4 text-[14px] font-medium ${savedCat === k ? t.chipOn : t.chip} ${FOCUS} ${t.ring}`}>{l}</button>
                ))}
              </div>
              {ready && postList(saved, <>
                <Bookmark size={22} aria-hidden className={t.faint} />
                <p className="font-semibold">{s.saved.length ? 'No saved posts match' : 'Nothing saved yet'}</p>
                <p className={`text-[14px] ${t.soft}`}>Tap the bookmark on any post.</p>
              </>)}
            </section>
          )}
        </main>

        <aside aria-label="Coming up" className="sticky top-20 hidden h-fit gap-4 xl:grid">
          <section className={`grid gap-3 rounded-[22px] border p-4 ${t.glass}`}>
            <h2 className="text-[15px] font-semibold">Coming up</h2>
            {upcoming.length ? upcoming.map(p => (
              <div key={p.id} className="grid gap-0.5">
                <p className="text-[14px] font-medium leading-snug">{p.title}</p>
                <p className={`text-[12px] tabular-nums ${t.faint}`}>{fmtWhen(p.when)} · {p.uni}</p>
              </div>
            )) : <p className={`text-[13px] ${t.faint}`}>No events yet.</p>}
          </section>
          <section className={`grid gap-2 rounded-[22px] border p-4 ${t.glass}`}>
            <h2 className="text-[15px] font-semibold">Your circles</h2>
            {s.joined.length ? s.joined.map(id => { const c = circleOf(id)!; return (
              <button key={id} type="button" onClick={() => pick(id)} className={`flex h-10 items-center gap-2 rounded-xl px-2 text-left text-[14px] ${t.hover} ${FOCUS} ${t.ring}`}>
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: c.hue }} />{c.name}
              </button>); })
              : <button type="button" onClick={() => go('groups')} className={`h-10 rounded-full border text-[14px] font-medium ${t.line} ${t.hover} ${FOCUS} ${t.ring}`}>Find groups</button>}
          </section>
        </aside>
      </div>

      {/* Phone bottom navigation: Feed, Groups, Create +, Saved. */}
      <nav aria-label="Campus sections" className={`fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-4 rounded-[26px] border p-1.5 shadow-2xl lg:hidden ${t.glassStrong}`}>
        {([['feed', 'Feed', Home], ['groups', 'Groups', Users], ['create', 'Create', Plus], ['saved', 'Saved', Bookmark]] as const).map(([k, label, Icon]) => k === 'create' ? (
          <button key={k} type="button" onClick={openCompose} aria-label="Create post" className={`mx-auto grid h-12 w-12 place-items-center self-center rounded-full ${t.primary} ${FOCUS} ${t.ring}`}><Plus size={22} aria-hidden /></button>
        ) : (
          <button key={k} type="button" onClick={() => go(k)} aria-current={view === k ? 'page' : undefined}
            className={`grid h-14 place-items-center content-center gap-0.5 rounded-[20px] text-[11px] font-medium ${view === k ? (t.dark ? 'bg-white/[0.1]' : 'bg-black/[0.06]') : t.soft} ${FOCUS} ${t.ring}`}>
            <Icon size={20} aria-hidden />{label}
          </button>
        ))}
      </nav>

      <Composer t={t} open={compose} editing={editing} onClose={closeCompose} toast={toast} />
      <Confirm t={t} post={deleting} onClose={() => setDeleting(null)} toast={toast} />
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-[60] flex justify-center lg:bottom-8">
        {msg && <p className={`rounded-full border px-4 py-2.5 text-[14px] shadow-xl ${t.glassStrong}`}>{msg}</p>}
      </div>
    </div>
  );
}

export default CampusSocial;
