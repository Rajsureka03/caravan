'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowUp, Mic, ShieldAlert } from 'lucide-react';
import { apple, tap } from '@/components/motion/primitives';
import { findSensitive } from '@/lib/sensitive';
import { GUIDE_DISCLAIMER } from '@/lib/samples/guides';
import { answer, route, type AgentReply } from '@/components/chat/agents';
import { ThinkingOrb, type OrbState } from '@/components/chat/ThinkingOrb';
import { HASH_MODULE, ModuleBlock, moduleByKind, type ModuleKind } from '@/components/chat/ChatModules';
import { intentFor, type Intent } from '@/components/chat/intents';
import { handleNewPrompt, handleResults } from '@/lib/maps/drawer';
import { useMap } from '@/lib/maps/store';
import { IntentBlock, intentLine } from '@/components/chat/IntentFlows';
import { archive, type ArchivedChat } from '@/lib/archive';
import { useWorkspace, whenLeavingAsk, workspace } from '@/lib/workspace';
import { decideTopic, topicOf } from '@/lib/topic';
import { Welcome } from '@/components/workspace/Welcome';

/** Phones (under 640px) get the short placeholder so the search bar stays one line. */
function subscribeSm(cb: () => void) { const m = matchMedia('(min-width: 640px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }
const useSm = () => useSyncExternalStore(subscribeSm, () => matchMedia('(min-width: 640px)').matches, () => true);
import { GuideCard, HousingCard, VisaCard } from '@/components/chat/GenCards';
import { UniversalResults } from '@/components/search/UniversalResults';
import { useShell } from '@/components/shell/Shell';
import { matchGuide } from '@/lib/samples/guides';
import { SearchError, universalSearch, type SearchResponse } from '@/lib/search';

type Turn =
  | { id: number; kind: 'user'; text: string }
  | { id: number; kind: 'ai'; reply: AgentReply; shown: number }
  /** A Caravan screen (places, events, market …) answered inside the chat. `seed`: opened from an old link, so it reads that link's filters. */
  | { id: number; kind: 'mod'; mod: ModuleKind; seed: boolean }
  /** Ask Caravan's intent answers (Dec 15, 2026): discover, buy / sell, feed and people, inside the chat. */
  | { id: number; kind: 'intent'; intent: Intent }
  /** Universal search (Dec 14, 2026): people, events, immigration and general answers from /api/search. */
  | { id: number; kind: 'search'; res: SearchResponse }
  /** A one-line status from Caravan (search unavailable, filters cleared). */
  | { id: number; kind: 'note'; text: string };

type Rec = { start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; lang: string; interimResults: boolean };
const speechCtor = (): (new () => Rec) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/* ---- One conversation for the whole app (Dec 14, 2026 migration): the Ask page and the right-side Ask panel on every
   other page show the same turns, so a question asked on Events is still there on /chat. Kept in memory for this visit. ---- */
function store<T>(init: T) {
  let v = init; const subs = new Set<() => void>();
  return {
    get: () => v,
    set: (f: T | ((p: T) => T)) => { v = typeof f === 'function' ? (f as (p: T) => T)(v) : f; subs.forEach(s => s()); },
    sub: (l: () => void) => { subs.add(l); return () => { subs.delete(l); }; },
  };
}
const TURNS = store<Turn[]>([]), ORB = store<OrbState>('idle');
const MEM = { n: 0, last: null as SearchResponse | null, asked: [] as string[], handled: '', cid: null as string | null, topic: null as string | null, check: 0 };
/** Starts a fresh conversation: tests, and leaving Ask for another tab (the chat stays in the Archive). */
export function resetAsk() { flushSave(); TURNS.set([]); ORB.set('idle'); MEM.n = 0; MEM.last = null; MEM.asked = []; MEM.handled = ''; MEM.cid = null; MEM.topic = null; MEM.check++; }
whenLeavingAsk(resetAsk);

/* ---- Archive (Dec 15, 2026): the chat is saved on this device as it grows (lib/archive.ts) and can be reopened. ---- */
let saveT: ReturnType<typeof setTimeout> | null = null, saveNow: (() => void) | null = null;
/** Saves the open chat right away (before the view is cleared for a new topic). */
function flushSave() { if (saveT) clearTimeout(saveT); saveT = null; const f = saveNow; saveNow = null; f?.(); }
TURNS.sub(() => {
  const t = TURNS.get(); if (!t.length || typeof window === 'undefined') return;
  MEM.cid ??= `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const id = MEM.cid, topic = MEM.topic ?? undefined;
  if (saveT) clearTimeout(saveT);
  saveNow = () => {
    const qs = t.filter((x): x is Extract<Turn, { kind: 'user' }> => x.kind === 'user');
    try { archive.saveChat(id, qs[0]?.text ?? 'Chat', qs.length, JSON.parse(JSON.stringify(t)), topic ?? topicOf(qs[0]?.text ?? '') ?? undefined); } catch { /* not saved */ }
  };
  saveT = setTimeout(() => { saveT = null; const f = saveNow; saveNow = null; f?.(); }, 400);
});

/** Opens an archived chat in Ask, as it was (answers shown in full, the last search's filters kept for follow-ups). */
export function restoreChat(c: ArchivedChat) {
  const t = (c.turns as Turn[]).map(x => (x.kind === 'ai' ? { ...x, shown: x.reply.intro.split(' ').length } : x));
  flushSave(); MEM.check++;
  MEM.cid = c.id; MEM.topic = c.topic ?? null; MEM.n = t.reduce((m, x) => Math.max(m, x.id), 0); MEM.handled = location.search + location.hash;
  const lastSearch = [...t].reverse().find((x): x is Extract<Turn, { kind: 'search' }> => x.kind === 'search');
  MEM.last = lastSearch?.res ?? null; MEM.asked = t.filter((x): x is Extract<Turn, { kind: 'user' }> => x.kind === 'user').map(x => x.text).slice(-3);
  ORB.set('idle'); TURNS.set(t);
  workspace.setIntent('ask', { keepChat: true });
}
const useStore = <T,>(s: ReturnType<typeof store<T>>) => useSyncExternalStore(s.sub, s.get, s.get);

/**
 * Ask Caravan (Dec 14, 2026 brief): the only page. A calm conversation whose answers arrive as generative cards from local
 * agents (visa navigator, housing guide, peer guides) or as search results from the Caravan API. Every other screen
 * (places, feed, events, market, people, checklist) is also an answer here, opened by asking; no tabs, no suggestion pills.
 * The landing view is the search bar alone, centred on the grid; results unfold above it after the first question.
 * Nothing typed is sent anywhere; text that looks like an ID or card number is stopped.
 */
export function AskSection({ variant = 'page', withMap = false, bar = true }: { variant?: 'page' | 'panel'; withMap?: boolean; /** false: the workspace's one prompt bar asks (Dec 15, 2026) */ bar?: boolean }) {
  const panel = variant === 'panel';
  const reduce = useReducedMotion() ?? false, sp = useSearchParams();
  const turns = useStore(TURNS), setTurns = TURNS.set;
  // The phone map strip takes the top of the screen only while the drawer is open.
  const dr = useMap().drawer, drawerOpen = dr.open && !dr.collapsed, mapOpen = withMap && drawerOpen;
  const orb = useStore(ORB), setOrb = ORB.set;
  const [draft, setDraft] = useState(''), [warn, setWarn] = useState<string | null>(null);
  const sm = useSm();
  const [voice, setVoice] = useState(false);
  const timers = useRef<number[]>([]), rec = useRef<Rec | null>(null), box = useRef<HTMLTextAreaElement>(null);
  /** Turn ids, the last search's criteria (sent back so follow-ups keep their filters) and the last few questions: shared. */
  const n = { get current() { return MEM.n; }, set current(v: number) { MEM.n = v; } };
  const last = { get current() { return MEM.last; }, set current(v: SearchResponse | null) { MEM.last = v; } };
  const asked = { get current() { return MEM.asked; }, set current(v: string[]) { MEM.asked = v; } };
  const shell = useShell();

  const idp = panel ? 'p-' : '';
  const lastAi = [...turns].reverse().find((t): t is Extract<Turn, { kind: 'ai' }> => t.kind === 'ai');

  useEffect(() => { setVoice(!!speechCtor()); return () => { rec.current?.stop(); }; }, []);
  // A new question scrolls to the top of the view so its answer reads downward and never lands under the prompt bar.
  const lastUser = [...turns].reverse().find(t => t.kind !== 'ai')?.id;
  useEffect(() => {
    if (lastUser == null) return;
    document.getElementById(`${idp}turn-${lastUser}`)?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  }, [lastUser, reduce]);
  // When the answer card lands, bring the question back to the top so the card reads from its start.
  const cardIn = lastAi ? lastAi.shown >= lastAi.reply.intro.split(' ').length : false;
  useEffect(() => {
    if (!cardIn || lastUser == null) return;
    const t = window.setTimeout(() => document.getElementById(`${idp}turn-${lastUser}`)?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }), 60);
    return () => clearTimeout(t);
  }, [cardIn, lastAi?.id, lastUser, reduce]);

  const run = useCallback((text: string) => {
    const reply = answer(text), id = ++n.current, total = reply.intro.split(' ').length;
    setOrb('thinking');
    const later = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)); };
    later(reduce ? 0 : 650, () => {
      setTurns(t => [...t, { id, kind: 'ai', reply, shown: reduce ? total : 0 }]);
      if (reduce) { setOrb('idle'); return; }
      setOrb('streaming');
      for (let i = 1; i <= total; i++) later(i * 40, () => setTurns(t => t.map(x => (x.id === id && x.kind === 'ai' ? { ...x, shown: i } : x))));
      later(total * 40 + 120, () => setOrb('idle'));
    });
  }, [reduce]);

  const ask = (raw: string) => {
    const q = raw.trim(); if (!q || orb === 'thinking' || orb === 'streaming') return;
    const bad = findSensitive(q);
    if (bad) { setWarn(bad); return; }
    setWarn(null); setDraft('');
    // Topic check (lib/topic.ts): a follow-up continues this chat; a new topic saves it to History and starts a clean view.
    const prev = TURNS.get().filter((x): x is Extract<Turn, { kind: 'user' }> => x.kind === 'user').map(x => x.text);
    if (!prev.length) { MEM.topic = topicOf(q); go(q); return; }
    const ticket = ++MEM.check; setOrb('thinking');
    void decideTopic(prev, q).then(v => {
      if (ticket !== MEM.check) return;   // the chat changed meanwhile (reopened from History, or left)
      ORB.set('idle');
      if (!v.related) {
        const was = prev[0]!;
        resetAsk();
        setTurns([{ id: ++n.current, kind: 'note', text: `New topic. Your conversation about “${was.length > 60 ? was.slice(0, 57) + '…' : was}” is saved in History.` }]);
      }
      MEM.topic = v.related ? (MEM.topic ?? v.topic) : v.topic;
      go(q);
    });
  };

  /** Asks the question in the current (or fresh) conversation. */
  const go = (q: string) => {
    setTurns(t => [...t, { id: ++n.current, kind: 'user', text: q }]);
    // Routing (Dec 15, 2026, intents.ts): discover, buy / sell, feed and people answer in the chat; events and everything
    // else go to universal search (Eventbrite, Luma, Meetup and campus calendars, plus people, immigration, general answers).
    const it = intentFor(q);
    // The map drawer (Dec 15, 2026): opens for place questions, hides (and clears) for everything else.
    if (withMap) handleNewPrompt(q, { intent: it });
    if (!it || it.kind === 'events') { search(q); return; }
    if (it.kind === 'checklist') { openModule('checklist', false); return; }
    openIntent(it);
  };

  /** Universal search. The previous criteria ride along so "only free ones" keeps the last search's filters. */
  const search = useCallback((q: string, more = false) => {
    setOrb('thinking');
    const push = (t: Turn) => { setTurns(x => [...x, t]); setOrb('idle'); };
    universalSearch(q, more ? null : last.current, asked.current, { more }).then(res => {
      last.current = res; asked.current = [...asked.current, q].slice(-3);
      if (!panel && !more) archive.addSearch(q, res.categories.map(String));
      push({ id: ++n.current, kind: 'search', res });
      if (withMap) handleResults(q, { search: res });
      // Web answers off and the question matches one of Caravan's own guides: show that guide too.
      if (res.categories.length === 1 && res.general?.status === 'off' && (matchGuide(q) || route(q))) run(q);
    }).catch(e => push({ id: ++n.current, kind: 'note', text: e instanceof SearchError && e.status === 429 ? 'That’s a lot of searches at once. Wait a minute and try again.' : 'Search isn’t reachable right now. Try again in a moment.' }));
  }, [run, withMap, panel]);

  const clearFilters = () => { last.current = null; setTurns(t => [...t, { id: ++n.current, kind: 'note', text: 'Filters cleared. Your next search starts fresh.' }]); };


  /** A screen as an answer: a short thinking beat, then the block (straight away with Reduce motion). */
  const openModule = useCallback((mod: ModuleKind, seed: boolean) => {
    setOrb('thinking');
    timers.current.push(window.setTimeout(() => { setTurns(t => [...t, { id: ++n.current, kind: 'mod', mod, seed }]); setOrb('idle'); }, reduce ? 0 : 450));
  }, [reduce]);

  const openIntent = useCallback((intent: Intent) => {
    setOrb('thinking');
    timers.current.push(window.setTimeout(() => { setTurns(t => [...t, { id: ++n.current, kind: 'intent', intent }]); setOrb('idle'); }, reduce ? 0 : 450));
  }, [reduce]);

  // Old addresses (/events, /market?item=…, saved items, search results) arrive as /chat/?…#section: answer with that screen.
  useEffect(() => {
    if (panel) return;   // only the Ask page answers old #section links
    const open = () => {
      const mod = HASH_MODULE[decodeURIComponent(location.hash.slice(1))]; if (!mod) return;
      const key = location.search + location.hash; if (MEM.handled === key) return; MEM.handled = key;
      setTurns(t => [...t, { id: ++n.current, kind: 'user', text: moduleByKind(mod).label }]);
      if (mod === 'events') search('upcoming events');
      else if (mod === 'places' && !location.search) openIntent({ kind: 'discover', tags: [] });
      else if (mod === 'market') openIntent({ kind: 'market' });
      else if (mod === 'feed') openIntent({ kind: 'feed', mode: 'everyone' });
      else if (mod === 'people') openIntent({ kind: 'people', want: {} });
      else openModule(mod, true);
    };
    open(); window.addEventListener('hashchange', open); return () => window.removeEventListener('hashchange', open);
  }, [sp, openModule, openIntent, search, panel]);

  const listen = () => {
    if (orb === 'listening') { rec.current?.stop(); return; }
    const Ctor = speechCtor(); if (!Ctor) return;
    const r = new Ctor(); rec.current = r; r.lang = navigator.language || 'en-US'; r.interimResults = true;
    r.onresult = e => { const res = e.results; let s = ''; for (let i = 0; i < res.length; i++) s += res[i]![0]!.transcript; setDraft(s); };
    r.onend = () => { setOrb(o => (o === 'listening' ? 'idle' : o)); rec.current = null; box.current?.focus(); };
    setOrb('listening'); r.start();
  };

  // Search again from the Archive: ask it once the chat is showing.
  const { pending } = useWorkspace();
  useEffect(() => { if (!panel && pending) { const q = workspace.takePending(); if (q) ask(q); } }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps

  const busy = orb === 'thinking' || orb === 'streaming', fresh = !turns.length;
  // The search bar glides from the centre of the landing view to the bottom of the results (no motion with Reduce motion).
  const glide = reduce ? undefined : 'position' as const;

  return (
    <div className={panel ? 'flex h-full min-h-0 flex-col' : 'grid gap-4 pt-2'}>
      {!panel && <h1 className="sr-only">Ask Caravan</h1>}


      <div className={panel ? 'flex min-h-0 flex-1 flex-col' : 'mx-auto grid w-full max-w-3xl'}>
      <LayoutGroup>
        <div className={panel ? 'flex min-h-0 flex-1 flex-col' : `flex min-w-0 flex-col ${!bar ? '' : fresh ? (mapOpen ? 'min-h-[calc(70dvh-11rem)] justify-center lg:min-h-[calc(100dvh-11rem)]' : 'min-h-[calc(100dvh-11rem)] justify-center') : mapOpen ? 'min-h-[calc(70dvh-17rem)] lg:min-h-[calc(100dvh-17rem)]' : 'min-h-[calc(100dvh-17rem)]'}`}>
          {panel && fresh && <div className="flex-1" />}
          {/* ---- Dynamic results ----
              Every question appends turns here. A question about a screen (events, places, people & groups, marketplace,
              feed, checklist: see moduleFor in ChatModules) answers with that screen's actionable cards via <ModuleBlock>;
              everything else is universal search (<UniversalResults>, POST /api/search): people, events, immigration
              (official sources only) and general answers. */}
          {!fresh && (
          <section aria-label="Conversation" className={`grid flex-1 content-start gap-5 ${panel ? 'min-h-0 overflow-y-auto overscroll-contain px-1 pb-2' : ''}`}>
            <ol className="grid gap-5" aria-live="polite">
              {turns.map(t => (
                <motion.li key={t.id} id={`${idp}turn-${t.id}`} layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={apple} className={`grid gap-3 ${mapOpen ? 'scroll-mt-[calc(26dvh+8rem)] lg:scroll-mt-4' : 'scroll-mt-4'}`}>
                  {t.kind === 'user' && <p className="ml-auto max-w-[85%] rounded-3xl rounded-br-lg glass-pill px-4 py-2.5 text-[15px] !text-zinc-100 [background-color:var(--gp-fill-on)] [border-color:var(--gp-edge-on)] [overflow-wrap:anywhere]">{t.text}</p>}
                  {t.kind === 'ai' && <AiTurn t={t} busy={busy && t.id === lastAi?.id} />}
                  {t.kind === 'mod' && (
                    <div className="grid min-w-0 gap-3">
                      <ModuleBlock kind={t.mod} uid={`${idp}t${t.id}`} seed={t.seed && !panel} />
                    </div>
                  )}
                  {t.kind === 'intent' && (
                    <div className="grid min-w-0 gap-3">
                      {intentLine(t.intent) && (
                        <div className="flex items-start gap-2.5">
                          <ThinkingOrb state="idle" size={28} />
                          <p className="pt-0.5 text-[16px] leading-relaxed text-ink">{intentLine(t.intent)}</p>
                        </div>
                      )}
                      <IntentBlock intent={t.intent} uid={`${idp}t${t.id}`} />
                    </div>
                  )}
                  {t.kind === 'search' && <UniversalResults r={t.res} uid={`${idp}t${t.id}`} onClear={clearFilters} onSignIn={shell.openSignIn} onMoreWeb={() => search(t.res.query, true)} />}
                  {t.kind === 'note' && <p className="text-[15px] text-ink-soft">{t.text}</p>}
                </motion.li>
              ))}
            </ol>
          </section>
          )}
          {!panel && fresh && bar && <Welcome />}
          {/* The search bar: centred alone on the landing view; after the first question it docks at the bottom as clear glass. */}
          {bar && <motion.form layout={glide} transition={apple} onSubmit={e => { e.preventDefault(); ask(draft); }}
            className={panel ? 'grid shrink-0 gap-2 pt-2' : `cv-band grid min-w-0 gap-2 ${fresh ? 'mx-auto w-full max-w-2xl' : 'sticky bottom-0 z-20 -mx-4 mt-6 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3'}`}>
            <AnimatePresence initial={false}>
              {warn && (
                <motion.p key="warn" role="alert" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={apple}
                  className="flex items-start gap-2 rounded-2xl border border-warm/25 bg-warm-soft px-3 py-2 text-sm text-warm">
                  <ShieldAlert size={18} aria-hidden className="mt-0.5 shrink-0" />
                  <span>That looks like {warn}. Caravan never needs it. Remove it and ask again.</span>
                </motion.p>
              )}
            </AnimatePresence>
            <div className="glass-input flex min-w-0 items-end gap-1.5 rounded-[28px] p-1.5">
              <label htmlFor={`${idp}cv-q`} className="sr-only">Ask Caravan</label>
              <textarea id={`${idp}cv-q`} ref={box} value={draft} rows={1} maxLength={400}
                placeholder={sm && !panel ? 'Find people, events, communities, or get answers...' : 'Find people, events, or answers...'}
                onChange={e => { setDraft(e.target.value); if (warn) setWarn(null); }}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(draft); } }}
                className="max-h-36 min-h-11 flex-1 resize-none rounded-3xl bg-transparent px-4 py-2.5 text-base text-ink placeholder:text-zinc-500 focus:outline-none [field-sizing:content]" />
              {voice && (
                <motion.button type="button" whileTap={tap} onClick={listen} aria-pressed={orb === 'listening'} aria-label={orb === 'listening' ? 'Stop listening' : 'Speak your question'}
                  className={`press-own btn-icon ${orb === 'listening' ? 'bg-brand-soft text-brand-ink' : ''}`}>
                  {orb === 'listening' ? <ThinkingOrb state="listening" size={28} /> : <Mic size={20} aria-hidden />}
                </motion.button>
              )}
              <motion.button type="submit" whileTap={tap} aria-label="Ask" disabled={!draft.trim() || busy}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-zinc-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.22)] transition-colors duration-150 hover:bg-brand-hover disabled:bg-paper-line disabled:text-ink-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                <ArrowUp size={20} aria-hidden />
              </motion.button>
            </div>
          </motion.form>}
        </div>
      </LayoutGroup>
      </div>
    </div>
  );
}

/** One assistant turn: the streamed intro, then the agent's card once the intro has finished. */
function AiTurn({ t, busy }: { t: Extract<Turn, { kind: 'ai' }>; busy: boolean }) {
  const words = t.reply.intro.split(' '), done = t.shown >= words.length, r = t.reply;
  return (
    <div className="grid gap-3">
      <div className="flex items-start gap-2.5">
        <ThinkingOrb state={busy && !done ? 'streaming' : 'idle'} size={28} />
        <p className="max-w-[40rem] pt-0.5 text-[16px] leading-relaxed text-ink">
          {words.slice(0, t.shown).join(' ')}
          {!done && <span aria-hidden className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-brand/60" />}
        </p>
      </div>
      <AnimatePresence>
        {done && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={apple}>
            {r.agent === 'visa' && <VisaCard />}
            {r.agent === 'housing' && <HousingCard />}
            {r.agent === 'guide' && r.guide && <GuideCard g={r.guide} />}
            <p className="mt-2 text-[12px] text-ink-faint">{GUIDE_DISCLAIMER}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
