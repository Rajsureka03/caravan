'use client';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, MapPin, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { apple } from '@/components/motion/primitives';
import { ChatComposer, type ChatComposerHandle } from '@/components/chat/kit/ChatComposer';
import { ChatEmptyState } from '@/components/chat/kit/ChatEmptyState';
import { JumpToLatest } from '@/components/chat/kit/JumpToLatest';
import { Markdown } from '@/components/chat/kit/Markdown';

const splitSentences = (t: string) => t.split(/(?<=[.!?])(?<!\b(?:U\.S|e\.g|i\.e|Dr|St|No|vs)\.)\s+/).map(x => x.trim()).filter(Boolean);
import { useStickToBottom } from '@/components/chat/kit/useStickToBottom';
import { getSession } from '@/lib/auth';
import { isFollowUpOrFeedbackPrompt } from '@/lib/followUp';
import { SECTION_LABEL, SECTION_PATH, applyParams, broadcastFilter, parseAsk, sectionOf, type AskSection, type ClarifyOption } from '@/lib/askFilter';
import { type Anchor, campusOptions, clearSavedCampus, distanceOf, fallbackAnchor, fmtDistance, PRECISION_NOTE, getAnchor, resetAnchor, saveCampus } from '@/lib/anchor';
import { waitForResults, type ResultItem } from '@/lib/askResults';
import { listEvents, universalSearchStream, type EventHit, type Source } from '@/lib/search';

/* ------------------------------------------------------------------ types */

export interface ResultCard { id: string; title: string; sub: string; distance: string | null; href?: string; external?: boolean }
type Status = 'working' | 'streaming' | 'done' | 'stopped' | 'error';
interface UserTurn { id: string; role: 'user'; text: string }
interface AssistantTurn {
  id: string; role: 'assistant'; q: string; section: AskSection; status: Status; progress: string; text: string;
  chips: string[]; cards: ResultCard[]; followups: ClarifyOption[]; sources: Source[]; anchor: Anchor | null; clarify: boolean;
}
type Turn = UserTurn | AssistantTurn;

const STARTERS: Record<AskSection, string[]> = {
  events: ['Free events this weekend', 'Career events near me', 'Social mixers', 'What’s on closest to me?'],
  jobs: ['Internships that sponsor H-1B', 'Remote software roles', 'OPT-friendly data jobs', 'My saved jobs'],
  market: ['Cheap furniture', 'Free stuff', 'A room for spring', 'Newest listings'],
  people: ['People from my country', 'Alumni', 'Class of 2027', 'Current students'],
  questions: ['OPT questions', 'H-1B questions', 'Questions about SEVIS', 'Admissions questions'],
  other: ['Free events this weekend near me', 'Internships that sponsor H-1B', 'How do I apply for OPT?', 'Cheap furniture near campus'],
};
const NOUN: Record<AskSection, [string, string]> = {
  events: ['event', 'events'], jobs: ['role', 'roles'], market: ['listing', 'listings'], people: ['member', 'members'], questions: ['question', 'questions'], other: ['result', 'results'],
};
const uid = () => Math.random().toString(36).slice(2, 10);
const when = (iso?: string | null) => iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

function eventCard(e: EventHit, a: Anchor | null): ResultCard {
  const d = a ? distanceOf(a, e.ll) : null;
  return { id: e.id, title: e.title, sub: [when(e.start), e.venue].filter(Boolean).join(' · '), distance: d === null ? null : fmtDistance(d, e.llp), href: `/events/?q=${encodeURIComponent(e.title)}` };
}
function itemCard(it: ResultItem, a: Anchor | null): ResultCard {
  const d = a ? distanceOf(a, it.ll) : null;
  return { id: it.id, title: it.title, sub: it.sub, distance: d === null ? null : fmtDistance(d, it.llp), href: it.href };
}

/* ------------------------------------------------------------------ conversation store */

interface Convo { turns: Turn[]; history: string[]; ctrl: AbortController | null }
export interface ConvoStore { get: () => Convo; set: (f: (c: Convo) => Convo) => void; subscribe: (cb: () => void) => () => void }

/**
 * Where a conversation lives (Dec 16, 2026). The drawer's is thrown away when it closes; the Community page's is kept by
 * key for the whole visit (module memory, plus sessionStorage so a reload keeps it), so leaving Community for Events and
 * coming back shows the same thread, and an answer still being written keeps arriving while you're away.
 */
export function makeConvoStore(key: string | null): ConvoStore {
  const read = (): Convo => {
    const empty: Convo = { turns: [], history: [], ctrl: null };
    if (!key || typeof sessionStorage === 'undefined') return empty;
    try {
      const j = JSON.parse(sessionStorage.getItem(key) || 'null') as { turns?: Turn[]; history?: string[] } | null;
      if (!j?.turns) return empty;
      // A reload stops anything that was still being worked on.
      const turns = j.turns.map(t => t.role === 'assistant' && (t.status === 'working' || t.status === 'streaming') ? { ...t, status: 'stopped' as const, text: t.text ? `${t.text}\n\n(Stopped)` : 'Stopped.' } : t);
      return { turns, history: j.history ?? [], ctrl: null };
    } catch { return empty; }
  };
  let cur: Convo | null = null;
  const subs = new Set<() => void>();
  const get = () => (cur ??= read());
  return {
    get,
    set: f => {
      cur = f(get());
      if (key) try { sessionStorage.setItem(key, JSON.stringify({ turns: cur.turns.slice(-40), history: cur.history })); } catch { /* full or blocked */ }
      subs.forEach(cb => cb());
    },
    subscribe: cb => { subs.add(cb); return () => { subs.delete(cb); }; },
  };
}
const kept = new Map<string, ConvoStore>();
// Dec 17, 2026: signing out empties every kept conversation (lib/auth SIGNED_OUT_EVENT), stopping any answer still being
// written, so the next person on this browser starts on the welcome.
if (typeof window !== 'undefined') window.addEventListener('caravan:signed-out', () => {
  kept.forEach(s => { s.get().ctrl?.abort(); s.set(() => ({ turns: [], history: [], ctrl: null })); });
  kept.forEach((_s, k) => { try { sessionStorage.removeItem(k); } catch { /* blocked */ } });
});
/** The kept conversation for a key (one per browser tab). */
export const keptConvo = (key: string) => { let s = kept.get(key); if (!s) { s = makeConvoStore(key); kept.set(key, s); } return s; };

/* ------------------------------------------------------------------ pieces */

function CopyBtn({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" aria-label={ok ? 'Copied' : 'Copy answer'} onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1600); } catch { /* blocked */ } }}
      className="inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 text-[13px] text-ink-faint transition-colors duration-150 hover:bg-white/[0.06] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
      {ok ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}{ok ? 'Copied' : 'Copy'}
    </button>
  );
}

function Working({ text }: { text: string }) {
  return (
    <p role="status" className="flex items-center gap-2 text-[14px] text-ink-soft">
      <span aria-hidden className="relative inline-flex h-2 w-2"><span className="absolute inset-0 rounded-full bg-white/70" /></span>
      {text}
    </p>
  );
}

function Cards({ cards, onOpen }: { cards: ResultCard[]; onOpen: (c: ResultCard) => void }) {
  if (!cards.length) return null;
  return (
    <ul className="grid gap-2" aria-label="Matches">
      {cards.map(c => (
        <li key={c.id}>
          <button type="button" onClick={() => onOpen(c)}
            className="grid w-full grid-cols-[1fr_auto] items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-left transition-[background-color,border-color] duration-150 hover:border-white/[0.18] hover:bg-white/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
            <span className="grid min-w-0 gap-0.5">
              <span className="line-clamp-2 text-[15px] font-medium text-ink [overflow-wrap:anywhere]">{c.title}</span>
              {c.sub && <span className="truncate text-[13px] text-ink-faint">{c.sub}</span>}
            </span>
            {c.distance && <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-white/[0.08] px-2 text-[12px] font-medium tabular-nums text-ink-soft"><MapPin size={12} aria-hidden />{c.distance}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Where distances are measured from, and a way to switch / save a campus. */
export function AnchorControl({ anchor, onChange }: { anchor: Anchor; onChange: (a: Anchor) => void }) {
  const [open, setOpen] = useState(false);
  const label = anchor.source === 'geolocation' ? 'Your location' : anchor.label;
  return (
    <div className="grid gap-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-full px-2.5 text-[13px] text-ink-soft hover:bg-white/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
        <MapPin size={14} aria-hidden className="shrink-0" /><span className="min-w-0 text-left">Near <span className="font-medium text-ink">{label}</span>{anchor.source === 'default' ? ' (default)' : ''}<span className="text-ink-faint"> · Change</span></span>
      </button>
      {open && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-2">
          <button type="button" className="btn-secondary h-10 px-3 text-[14px]" onClick={async () => { resetAnchor(); const a = await getAnchor(); onChange(a); setOpen(false); }}>Use my location</button>
          <label className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-ink-faint">
            <span className="shrink-0">or campus</span>
            <select className="field h-10 min-w-0 flex-1 rounded-full px-3 text-[14px]" defaultValue=""
              onChange={e => {
                const v = e.target.value;
                if (v === '__default') { clearSavedCampus(); resetAnchor(); onChange(fallbackAnchor()); setOpen(false); return; }
                const c = campusOptions().find(x => x.id === v); if (!c) return;
                const s = saveCampus(c); resetAnchor(); onChange({ lat: s.lat, lon: s.lon, label: s.label, source: 'campus' }); setOpen(false);
              }}>
              <option value="" disabled>Choose and save…</option>
              <option value="__default">Georgia Tech · Midtown Atlanta (default)</option>
              {campusOptions().map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ the conversation */

export interface AskConversationHandle { send: (q: string) => void; focus: () => void }
export interface Starter { label: string; q: string; icon: ReactNode }

/**
 * Ask Caravan in the bottom drawer (Dec 16, 2026). It knows which page is open and filters it from plain words; asks one
 * short question when a request is too vague to filter on; with no constraints shows what's closest (events: browser
 * location → saved campus → Georgia Tech) or newest; real questions go to Caravan's answer search. Stop cancels the
 * request; Regenerate runs it again; Copy copies the answer. /chat keeps its own conversation.
 */
const NO_TURNS: Turn[] = [];
export const AskConversation = forwardRef<AskConversationHandle, {
  onNavigate?: () => void;
  /** Keep the conversation under this key across pages (the Community page). Without it, it lasts as long as the drawer. */
  storeKey?: string;
  /** 'page': a centred welcome (hero, input, starter pills) until the first message, then a thread with the input pinned below. */
  variant?: 'drawer' | 'page'; hero?: ReactNode; starters?: Starter[];
  /** 'page' only: shown under the starters on the welcome, gone once the conversation starts (Dec 17, 2026). */
  after?: ReactNode;
  /** Return true to take the question elsewhere instead of answering it here (the Feed rail hands it to Welcome Back). */
  intercept?: (q: string) => boolean;
}>(function AskConversation({ onNavigate, storeKey, variant = 'drawer', hero, starters, after, intercept }, ref) {
  const path = usePathname() || '/', router = useRouter();
  const section = sectionOf(path);
  const store = useMemo(() => storeKey ? keptConvo(storeKey) : makeConvoStore(null), [storeKey]);
  // The page is built without the kept conversation (it lives in this tab's sessionStorage), so hydration starts from
  // none and the saved turns appear right after: no server/client mismatch on a reload (React #418).
  const turns = useSyncExternalStore(store.subscribe, () => store.get().turns, () => NO_TURNS);
  const setTurns = useCallback((f: (ts: Turn[]) => Turn[]) => store.set(c => ({ ...c, turns: f(c.turns) })), [store]);
  const [draft, setDraft] = useState('');
  const [anchor, setAnchor] = useState<Anchor>(() => fallbackAnchor());
  const composer = useRef<ChatComposerHandle>(null);
  const ctrl = useMemo(() => ({ get current() { return store.get().ctrl; }, set current(v: AbortController | null) { store.set(c => ({ ...c, ctrl: v })); } }), [store]);
  const history = useMemo(() => ({ get current() { return store.get().history; }, set current(v: string[]) { store.set(c => ({ ...c, history: v })); } }), [store]);
  const busy = turns.some(t => t.role === 'assistant' && (t.status === 'working' || t.status === 'streaming'));
  /** Community topic pills between turns (Dec 16, 2026, Raj): hidden from the moment a question is sent, through thinking
   *  and streaming, and while the reply asks the member something (a choice, a confirmation, feedback). They come back
   *  only once the latest reply is finished and stands on its own. */
  const lastReply = [...turns].reverse().find((t): t is AssistantTurn => t.role === 'assistant');
  const settled = !busy && lastReply?.status === 'done' && !lastReply.clarify && !isFollowUpOrFeedbackPrompt(lastReply.text);
  const scroll = useStickToBottom<HTMLDivElement>(turns.length);

  const patch = useCallback((id: string, p: Partial<AssistantTurn>) => setTurns(ts => ts.map(t => t.id === id && t.role === 'assistant' ? { ...t, ...p } : t)), [setTurns]);

  const run = useCallback(async (q: string, replaceId?: string) => {
    ctrl.current?.abort();
    const c = new AbortController(); ctrl.current = c;
    const id = replaceId ?? uid();
    const base: AssistantTurn = { id, role: 'assistant', q, section, status: 'working', progress: 'Reading your request…', text: '', chips: [], cards: [], followups: [], sources: [], anchor: null, clarify: false };
    setTurns(ts => replaceId ? ts.map(t => t.id === replaceId ? base : t) : [...ts, { id: uid(), role: 'user', text: q }, base]);
    history.current = [...history.current, q].slice(-4);
    const intent = parseAsk(section, q, { country: getSession()?.profile?.country ?? null });
    const [one, many] = NOUN[section];
    try {
      if (intent.kind === 'clarify') {
        patch(id, { status: 'done', text: intent.question, followups: intent.options, clarify: true });
        return;
      }
      if (intent.kind === 'filter' || (intent.kind === 'nearest' && section !== 'events' && section !== 'other')) {
        const params = intent.kind === 'filter' ? intent.params : {};
        const near = intent.kind === 'filter' && intent.near;
        patch(id, { progress: near ? 'Finding the closest matches near you…' : `Filtering ${SECTION_LABEL[section]}…` });
        let a: Anchor | null = null;
        if (near) { a = await getAnchor(); setAnchor(a); }
        if (c.signal.aborted) throw new DOMException('stopped', 'AbortError');
        const since = Date.now();
        router.replace(`${path}${Object.keys(params).length || window.location.search ? '?' + applyParams(section, window.location.search, params) : ''}`, { scroll: false });
        broadcastFilter({ section, params });
        const r = await waitForResults(section, since);
        if (c.signal.aborted) throw new DOMException('stopped', 'AbortError');
        const chips = intent.kind === 'filter' ? intent.chips : [];
        const n = r?.count ?? 0;
        const text = intent.kind === 'nearest'
          ? `Here’s what’s newest on ${SECTION_LABEL[section]}${r ? `: **${n}** ${n === 1 ? one : many}` : ''}. Tell me what to narrow it to.`
          : !chips.length ? `Cleared the filters. ${r ? `Showing all **${n}** ${n === 1 ? one : many}.` : ''}`
          : r && n === 0 ? `Nothing on ${SECTION_LABEL[section]} matches that yet. Try fewer words, or clear the filters.`
          : `Showing ${r ? `**${n}** ${n === 1 ? one : many}` : 'the matches'} on ${SECTION_LABEL[section]}.`;
        const vague = parseAsk(section, 'something good');
        const follow: ClarifyOption[] = intent.kind === 'nearest' ? (vague.kind === 'clarify' ? vague.options : []) : chips.length ? [{ label: 'Clear filters', q: 'clear filters' }] : [];
        patch(id, { status: 'done', text, chips, cards: (r?.items ?? []).slice(0, 3).map(it => itemCard(it, a)), anchor: a, followups: follow });
        return;
      }
      if (intent.kind === 'nearest') {
        patch(id, { progress: 'Finding the closest upcoming events near you…' });
        const a = await getAnchor(); setAnchor(a);
        if (c.signal.aborted) throw new DOMException('stopped', 'AbortError');
        const res = await listEvents('', false, c.signal);
        const now = Date.now();
        const up = res.exact.filter(e => !e.cancelled && Date.parse(e.end || e.start) >= now);
        const located = up.map(e => [e, distanceOf(a, e.ll)] as const).filter((x): x is readonly [EventHit, number] => x[1] !== null).sort((x, y) => x[1] - y[1] || Date.parse(x[0].start) - Date.parse(y[0].start));
        const picks = (located.length ? located.slice(0, 5).map(x => x[0]) : up.slice(0, 5));
        if (section === 'events') { router.replace(`${path}?${applyParams('events', window.location.search, { near: '1' })}`, { scroll: false }); broadcastFilter({ section: 'events', params: { near: '1' } }); }
        const from = a.source === 'geolocation' ? 'you' : a.label;
        const text = !up.length ? 'There are no upcoming events listed right now.'
          : located.length ? `The closest upcoming events to ${from}${a.source === 'default' ? ' (no location shared, so I used Georgia Tech in Midtown Atlanta)' : ''}.${section === 'events' ? ' The Events page is now sorted closest first.' : ''}`
          : `These events don’t list a map location, so here are the soonest ones instead.`;
        patch(id, { status: 'done', text, cards: picks.map(e => eventCard(e, a)), anchor: a, followups: [{ label: 'Only free ones', q: 'free events near me' }, { label: 'This weekend', q: 'events this weekend near me' }] });
        return;
      }
      // A real question: Caravan's answer search (official sources; events and people when the question asks for them).
      patch(id, { progress: 'Searching Caravan and official sources…' });
      // The answer appears as it's written; the finished result below replaces it with the checked version.
      const res = await universalSearchStream(q, null, history.current.slice(0, -1), { signal: c.signal, onText: soFar => { if (soFar.trim()) patch(id, { status: 'streaming', text: soFar }); } });
      const g = res.general, im = res.immigration;
      let text = '';
      if (im && (im.status === 'answered' || im.status === 'unverified') && im.shortAnswer) {
        // Home-page answers are bullets only, one short sentence each, at most 10 (Dec 17, 2026).
        text = [...splitSentences(im.shortAnswer), ...im.eligibility].slice(0, 10).map(x => `- ${x}`).join('\n');
      } else if (g && g.status === 'answered' && g.answer) text = g.answer;
      const evs = res.events?.exact ?? [];
      if (!text && evs.length) text = `Here ${evs.length === 1 ? 'is the event' : `are ${Math.min(evs.length, 3)} events`} that match.`;
      if (!text) text = 'I couldn’t find a reliable answer to that. Try asking it another way, or ask your school’s international office.';
      patch(id, { status: 'done', text, cards: evs.slice(0, 3).map(e => eventCard(e, null)), sources: (im?.sources ?? g?.sources ?? []).slice(0, 4) });
    } catch (e) {
      // Stopped part-way through a written answer: keep what was already shown.
      if (isAbort(e)) setTurns(ts => ts.map(t => t.id === id && t.role === 'assistant' ? { ...t, status: 'stopped', text: t.status === 'streaming' && t.text ? `${t.text}\n\n(Stopped)` : 'Stopped.' } : t));
      else patch(id, { status: 'error', text: 'Couldn’t reach Caravan just now. Check your connection and try again.' });
    } finally { if (ctrl.current === c) ctrl.current = null; }
  }, [section, path, router, patch, setTurns, ctrl, history]);

  const send = useCallback((q: string) => { const t = q.trim(); if (!t) return; setDraft(''); if (intercept?.(t)) return; void run(t); }, [run, intercept]);
  useImperativeHandle(ref, () => ({ send, focus: () => composer.current?.focus() }), [send]);
  // The drawer's conversation ends with it; a kept one (Community) carries on while you look at another page.
  useEffect(() => () => { if (!storeKey) ctrl.current?.abort(); }, [storeKey, ctrl]);
  useEffect(() => { scroll.keepPinned(); }, [turns, settled]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (cd: ResultCard) => {
    if (!cd.href) return;
    if (cd.external) { window.open(cd.href, '_blank', 'noopener,noreferrer'); return; }
    const target = cd.href.split('?')[0] ?? '';
    if (section !== 'other' && target.startsWith(SECTION_PATH[section as Exclude<AskSection, 'other'>] ?? '__')) return; // already on that page
    router.push(cd.href); onNavigate?.();
  };

  const page = variant === 'page';
  const PILL = 'glass-pill flex min-h-11 w-full items-center gap-2 rounded-full px-4 text-left text-[14px] font-medium text-ink transition-[background-color,border-color] duration-150 hover:[background-color:var(--gp-fill-hover)] hover:[border-color:var(--gp-edge-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:w-auto';
  const input = (
    <ChatComposer ref={composer} value={draft} onChange={setDraft} onSend={() => send(draft)} onStop={() => ctrl.current?.abort()} busy={busy}
      label="Ask Caravan" placeholder={section === 'other' ? 'Ask Caravan anything…' : `Filter ${SECTION_LABEL[section]}, like “${STARTERS[section][0]?.toLowerCase()}”`} />
  );
  // Community splash (Dec 16, 2026): nothing asked yet, so the hero, the input and the starters sit centred on the page; Dec 17: when they don't fit (phones) the welcome scrolls from the top instead of hiding under the header.
  if (page && turns.length === 0) return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-6 overflow-y-auto px-1 pb-[8vh] pt-2 [&>*:first-child]:mt-auto [&>*:last-child]:mb-auto">
      {hero}
      <motion.div layoutId="community-composer" transition={apple} className="w-full max-w-2xl">{input}</motion.div>
      {starters && starters.length > 0 && (
        <ul className="mt-2 mb-4 grid w-full max-w-2xl grid-cols-2 gap-x-2 gap-y-7 sm:mt-3 sm:mb-6 sm:gap-y-3 sm:flex sm:flex-wrap sm:justify-center" aria-label="Try asking">
          {starters.map(st => (
            <li key={st.label}>
              <button type="button" onClick={() => send(st.q)} className={`${PILL} w-full`}>
                <span aria-hidden className="shrink-0 text-ink-soft">{st.icon}</span><span className="min-w-0">{st.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {after}
    </div>
  );

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${page ? 'mx-auto w-full max-w-3xl' : ''}`}>
      <div className="relative min-h-0 flex-1">
        <div ref={scroll.ref} className="h-full overflow-y-auto overscroll-contain px-1 pb-3" aria-live="polite" aria-relevant="additions">
          {turns.length === 0 ? (
            <ChatEmptyState title={section === 'other' ? 'Ask anything about life in the U.S.' : `Filter ${SECTION_LABEL[section]} in plain words`}
              text={section === 'other' ? 'Events, jobs, listings, visas: I’ll answer from Caravan and official sources.' : 'Say what you want and I’ll filter the page behind this panel. With nothing specific, I’ll show what’s closest.'}
              starters={STARTERS[section]} onStarter={send} />
          ) : (
            <ol className="grid gap-5 py-2">
              {turns.map(t => t.role === 'user' ? (
                <li key={t.id} className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl rounded-br-md bg-white/[0.1] px-3.5 py-2 text-[15px] text-ink [overflow-wrap:anywhere]">{t.text}</p>
                </li>
              ) : (
                <motion.li key={t.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={apple} className="grid gap-3 border-l-2 border-white/[0.14] pl-3">
                  {t.status === 'working' ? <Working text={t.progress} /> : <Markdown text={t.text} />}
                  {t.chips.length > 0 && (
                    <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-ink-faint">
                      <SlidersHorizontal size={14} aria-hidden /><span className="sr-only">Filters applied:</span>
                      {t.chips.map(ch => <span key={ch} className="inline-flex h-7 items-center rounded-full border border-white/[0.14] px-2.5 font-medium text-ink">{ch}</span>)}
                    </p>
                  )}
                  <Cards cards={t.cards} onOpen={open} />
                  {t.anchor && <p className="text-[12px] text-ink-faint">Distance from {t.anchor.source === 'geolocation' ? 'your location (used on this device only)' : t.anchor.label}. Items without a map location show no distance.{t.cards.some(c => c.distance?.startsWith('About')) ? ` ${PRECISION_NOTE}` : ''}</p>}
                  {t.sources.length > 0 && (
                    <ul className="grid gap-1 text-[13px]" aria-label="Sources">
                      {t.sources.map(s => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="text-ink-soft underline decoration-white/25 underline-offset-4 [overflow-wrap:anywhere]">{s.title || s.host}</a> <span className="text-ink-faint">· {s.host}</span></li>)}
                    </ul>
                  )}
                  {t.followups.length > 0 && t.status === 'done' && (
                    <ul className="flex flex-wrap gap-2" aria-label={t.clarify ? 'Choose one' : 'Follow-ups'}>
                      {t.followups.map(f => <li key={f.label}><button type="button" disabled={busy} onClick={() => send(f.q)} className="min-h-11 rounded-full border border-white/[0.14] bg-white/[0.04] px-4 text-[14px] text-ink transition-[background-color,border-color] duration-150 hover:border-white/[0.26] hover:bg-white/[0.08] disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{f.label}</button></li>)}
                    </ul>
                  )}
                  {t.status !== 'working' && t.status !== 'streaming' && (
                    <div className="-ml-2 flex flex-wrap items-center gap-0.5">
                      {t.status === 'done' && !t.clarify && <CopyBtn text={t.text} />}
                      <button type="button" disabled={busy} onClick={() => void run(t.q, t.id)} aria-label="Regenerate response"
                        className="inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 text-[13px] text-ink-faint transition-colors duration-150 hover:bg-white/[0.06] hover:text-ink disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                        <RotateCcw size={14} aria-hidden />{t.status === 'error' ? 'Try again' : 'Regenerate'}
                      </button>
                    </div>
                  )}
                </motion.li>
              ))}
            </ol>
          )}
        </div>
        <JumpToLatest show={scroll.away} unseen={scroll.unseen} onJump={() => scroll.jump()} />
      </div>
      <div className="grid shrink-0 gap-1 pt-1">
        <AnimatePresence initial={false}>
          {page && settled && starters && starters.length > 0 && (
            <motion.ul key="community-pills" aria-label="Community topics"
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] } }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:flex-wrap sm:justify-center sm:overflow-visible">
              {starters.map(st => (
                <li key={st.label} className="shrink-0">
                  <button type="button" onClick={() => send(st.q)} className={`${PILL} whitespace-nowrap`}>
                    <span aria-hidden className="shrink-0 text-ink-soft">{st.icon}</span><span>{st.label}</span>
                  </button>
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
        {(section === 'events' || section === 'other') && <AnchorControl anchor={anchor} onChange={setAnchor} />}
        {page ? <motion.div layoutId="community-composer" transition={apple}>{input}</motion.div> : input}
      </div>
    </div>
  );
});
