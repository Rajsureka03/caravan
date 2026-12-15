'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowUp, ChevronDown, Globe2, Mic, ShieldAlert } from 'lucide-react';
import { apple, tap } from '@/components/motion/primitives';
import { useToast } from '@/components/shell/Toast';
import { findSensitive } from '@/lib/sensitive';
import { GUIDE_DISCLAIMER } from '@/lib/samples/guides';
import { HUBS, hubById, type Hub, type Student } from '@/lib/samples/hubs';
import { answer, circlesFor, route, studentsFor, type AgentReply } from '@/components/chat/agents';
import { ThinkingOrb, type OrbState } from '@/components/chat/ThinkingOrb';
import { HASH_MODULE, ModuleBlock, moduleByKind, moduleFor, type ModuleKind } from '@/components/chat/ChatModules';
import { ContextPanel } from '@/components/chat/ContextPanel';

/** Wide screens (1024px+) show "Around you" as a side panel beside the chat; narrower screens fold it into an accordion. */
function subscribeLg(cb: () => void) { const m = matchMedia('(min-width: 1024px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }
const useLg = () => useSyncExternalStore(subscribeLg, () => matchMedia('(min-width: 1024px)').matches, () => false);
/** Phones (under 640px) get the short placeholder so the search bar stays one line. */
function subscribeSm(cb: () => void) { const m = matchMedia('(min-width: 640px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }
const useSm = () => useSyncExternalStore(subscribeSm, () => matchMedia('(min-width: 640px)').matches, () => true);
import { CommunityCard, GuideCard, HousingCard, VisaCard } from '@/components/chat/GenCards';
import { IntentResults } from '@/components/chat/IntentResults';
import { classify, type Intent } from '@/lib/intent';
import { classifyRemote, hasRemoteIntent } from '@/lib/intent-llm';
import { queryWords } from '@/lib/match';
import { matchGuide } from '@/lib/samples/guides';

type Turn =
  | { id: number; kind: 'user'; text: string }
  | { id: number; kind: 'ai'; reply: AgentReply; shown: number }
  | { id: number; kind: 'hub'; hub: Hub }
  /** A Caravan screen (places, events, market …) answered inside the chat. `seed`: opened from an old link, so it reads that link's filters. */
  | { id: number; kind: 'mod'; mod: ModuleKind; seed: boolean }
  /** A classified search: the intent engine's payload, rendered as the matching category cards. */
  | { id: number; kind: 'intent'; intent: Intent };

type Rec = { start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; lang: string; interimResults: boolean };
const speechCtor = (): (new () => Rec) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/**
 * Ask Caravan (Dec 14, 2026 brief): the only page. A calm conversation whose answers arrive as generative cards from local
 * agents (visa navigator, community connector, housing guide, peer guides). Every other screen (places, feed, events,
 * market, people, checklist, live hubs, circles) is also an answer here, opened by asking; no tabs, no suggestion pills.
 * The landing view is the search bar alone, centred on the grid; results unfold above it after the first question.
 * Everything runs on labelled sample data. Nothing is sent anywhere; text that looks like an ID or card number is stopped.
 */
export function AskSection() {
  const reduce = useReducedMotion() ?? false, toast = useToast(), sp = useSearchParams();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [orb, setOrb] = useState<OrbState>('idle');
  const [hubId, setHubId] = useState<string | null>(null);
  const [draft, setDraft] = useState(''), [warn, setWarn] = useState<string | null>(null);
  const lg = useLg(), sm = useSm();
  const [ctxOpen, setCtxOpen] = useState(false);
  const [voice, setVoice] = useState(false);
  const n = useRef(0), timers = useRef<number[]>([]), rec = useRef<Rec | null>(null), box = useRef<HTMLTextAreaElement>(null);

  const hub = hubById(hubId);
  const lastAi = [...turns].reverse().find((t): t is Extract<Turn, { kind: 'ai' }> => t.kind === 'ai');
  const topic = lastAi?.reply.topic ?? hub?.topic ?? null;

  useEffect(() => { setVoice(!!speechCtor()); return () => { timers.current.forEach(clearTimeout); rec.current?.stop(); }; }, []);
  // A new question scrolls to the top of the view so its answer reads downward and never lands under the prompt bar.
  const lastUser = [...turns].reverse().find(t => t.kind !== 'ai')?.id;
  useEffect(() => {
    if (lastUser == null) return;
    document.getElementById(`turn-${lastUser}`)?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  }, [lastUser, reduce]);
  // When the answer card lands, bring the question back to the top so the card reads from its start.
  const cardIn = lastAi ? lastAi.shown >= lastAi.reply.intro.split(' ').length : false;
  useEffect(() => {
    if (!cardIn || lastUser == null) return;
    const t = window.setTimeout(() => document.getElementById(`turn-${lastUser}`)?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }), 60);
    return () => clearTimeout(t);
  }, [cardIn, lastAi?.id, lastUser, reduce]);

  const run = useCallback((text: string, forHub: string | null) => {
    const reply = answer(text, forHub), id = ++n.current, total = reply.intro.split(' ').length;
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
    setTurns(t => [...t, { id: ++n.current, kind: 'user', text: q }]);
    // Routing (Dec 14, 2026 intent engine):
    // 1. Visa questions, and housing questions that aren't a marketplace search, go to the local guide agents.
    // 2. A bare screen name ("Marketplace", "my circles", "places near campus") opens that whole screen.
    // 3. Peer-guide questions ("how do I open a bank account") go to the guide agent.
    // 4. Everything else is classified into events / feed / marketplace / people / groups and answered with those cards;
    //    a query with no clear category gets blended results, never an empty state.
    const agent = route(q), local = classify(q), mod = moduleFor(q);
    const market = local.primary_category === 'marketplace' && (local.extracted_entities.price_max !== undefined || !!local.extracted_entities.item || /\b(buy|sell|sublet|sublease|for rent|listing)/i.test(q));
    if (agent === 'visa' || (agent === 'housing' && !market)) { run(q, hubId); return; }
    if (mod && (['places', 'checklist', 'hubs'].includes(mod) || (queryWords(q).length <= 2 && !Object.keys(local.extracted_entities).length))) { openModule(mod, false); return; }
    if (agent === 'guide' || (matchGuide(q) && local.confidence < 0.5)) { run(q, hubId); return; }
    search(q);
  };

  /** A classified search: on-device at once, or the LLM route when NEXT_PUBLIC_INTENT_URL is set (falls back on-device). */
  const search = useCallback((q: string) => {
    setOrb('thinking');
    const show = (intent: Intent, wait: number) => timers.current.push(window.setTimeout(() => { setTurns(t => [...t, { id: ++n.current, kind: 'intent', intent }]); setOrb('idle'); }, reduce ? 0 : wait));
    if (!hasRemoteIntent) { show(classify(q), 450); return; }
    const started = Date.now();
    void classifyRemote(q).then(intent => show(intent, Math.max(0, 450 - (Date.now() - started))));
  }, [reduce]);

  /** Follow-up search from an answer: shows as the member's own question, then runs. */
  const followUp = (q: string) => { if (orb === 'thinking' || orb === 'streaming') return; setTurns(t => [...t, { id: ++n.current, kind: 'user', text: q }]); search(q); };
  const openFromResults = (m: ModuleKind) => { setTurns(t => [...t, { id: ++n.current, kind: 'user', text: moduleByKind(m).label }]); openModule(m, false); };

  /** A screen as an answer: a short thinking beat, then the block (straight away with Reduce motion). */
  const openModule = useCallback((mod: ModuleKind, seed: boolean) => {
    setOrb('thinking');
    timers.current.push(window.setTimeout(() => { setTurns(t => [...t, { id: ++n.current, kind: 'mod', mod, seed }]); setOrb('idle'); }, reduce ? 0 : 450));
  }, [reduce]);

  // Old addresses (/events, /market?item=…, saved items, search results) arrive as /chat/?…#section: answer with that screen.
  const handled = useRef('');
  useEffect(() => {
    const open = () => {
      const mod = HASH_MODULE[decodeURIComponent(location.hash.slice(1))]; if (!mod) return;
      const key = location.search + location.hash; if (handled.current === key) return; handled.current = key;
      setTurns(t => [...t, { id: ++n.current, kind: 'user', text: moduleByKind(mod).label }]);
      openModule(mod, true);
    };
    open(); window.addEventListener('hashchange', open); return () => window.removeEventListener('hashchange', open);
  }, [sp, openModule]);

  const pickHub = (h: Hub) => {
    setHubId(h.id); setCtxOpen(false);
    setTurns(t => [...t, { id: ++n.current, kind: 'hub', hub: h }]);
    run(`What’s happening in ${h.city}?`, h.id);
  };

  const sayHi = (s: Student | string) => toast(`${typeof s === 'string' ? s : s.name} is a sample profile, so nothing is sent. In the full app this opens a chat.`);

  const listen = () => {
    if (orb === 'listening') { rec.current?.stop(); return; }
    const Ctor = speechCtor(); if (!Ctor) return;
    const r = new Ctor(); rec.current = r; r.lang = navigator.language || 'en-US'; r.interimResults = true;
    r.onresult = e => { const res = e.results; let s = ''; for (let i = 0; i < res.length; i++) s += res[i]![0]!.transcript; setDraft(s); };
    r.onend = () => { setOrb(o => (o === 'listening' ? 'idle' : o)); rec.current = null; box.current?.focus(); };
    setOrb('listening'); r.start();
  };

  const busy = orb === 'thinking' || orb === 'streaming', fresh = !turns.length;
  const context = <ContextPanel topic={topic} hub={hub} onSelectHub={pickHub} onSay={sayHi} globe />;
  // The search bar glides from the centre of the landing view to the bottom of the results (no motion with Reduce motion).
  const glide = reduce ? undefined : 'position' as const;

  return (
    <div className="grid gap-4 pt-2">
      <h1 className="sr-only">Ask Caravan</h1>

      {/* Around you (live pulses, students): context for an answer, so it appears once there is one.
          Phones and tablets fold it into one accordion; wide screens show it as the side panel below. */}
      {!fresh && !lg && <section className="glass overflow-hidden rounded-[28px]">
          <h2>
            <button type="button" onClick={() => setCtxOpen(o => !o)} aria-expanded={ctxOpen} aria-controls="ctx-body"
              className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand">
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><Globe2 size={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-ink">Around you</span>
                <span className="block truncate text-[13px] text-ink-soft">{hub ? `${hub.flag} ${hub.city} · ` : ''}Live pulses, students{topic === 'housing' ? ', roommates' : topic === 'visa' ? ', where to check' : ''}</span>
              </span>
              <motion.span aria-hidden animate={{ rotate: ctxOpen ? 180 : 0 }} transition={apple} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-soft"><ChevronDown size={20} /></motion.span>
            </button>
          </h2>
          <AnimatePresence initial={false}>
            {ctxOpen && (
              <motion.div id="ctx-body" key="ctx" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={apple}>
                <div className="px-3 pb-4 pt-1">{context}</div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>}

      <div className={`grid gap-8 ${fresh ? '' : 'lg:grid-cols-[minmax(0,1fr)_20rem]'}`}>
      <LayoutGroup>
        <div className={`flex min-w-0 flex-col ${fresh ? 'min-h-[calc(100dvh-11rem)] justify-center' : 'min-h-[calc(100dvh-17rem)]'}`}>
          {/* ---- Dynamic results ----
              Every question appends turns here. A question about a screen (events, places, people & groups, marketplace,
              feed, checklist, hubs, circles: see moduleFor in ChatModules) answers with that screen's actionable cards via
              <ModuleBlock>; visa, housing, community and guide questions answer through the local agents (<AiTurn>). To hook in
              a real search backend, return its results from ModuleBlock's loaders (api.feed / api.events / api.matches). */}
          {!fresh && (
          <section aria-label="Conversation" className="grid flex-1 content-start gap-5">
            <ol className="grid gap-5" aria-live="polite">
              {turns.map(t => (
                <motion.li key={t.id} id={`turn-${t.id}`} layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={apple} className="grid scroll-mt-4 gap-3">
                  {t.kind === 'user' && <p className="ml-auto max-w-[85%] rounded-3xl rounded-br-lg glass-pill px-4 py-2.5 text-[15px] !text-zinc-100 [background-color:var(--gp-fill-on)] [border-color:var(--gp-edge-on)] [overflow-wrap:anywhere]">{t.text}</p>}
                  {t.kind === 'hub' && (
                    <p className="mx-auto inline-flex items-start gap-2 rounded-3xl bg-brand-soft px-3 py-1.5 text-[13px] font-medium text-brand-ink">
                      <Globe2 size={14} aria-hidden className="shrink-0" /><span>Now in {t.hub.flag} {t.hub.city}: <span className="tabular-nums">{t.hub.active}</span> students {t.hub.pulse}</span>
                    </p>
                  )}
                  {t.kind === 'ai' && <AiTurn t={t} busy={busy && t.id === lastAi?.id} hub={hub} onSay={sayHi} />}
                  {t.kind === 'mod' && (
                    <div className="grid min-w-0 gap-3">
                      <div className="flex items-start gap-2.5">
                        <ThinkingOrb state="idle" size={28} />
                        <p className="pt-0.5 text-[16px] leading-relaxed text-ink">{moduleByKind(t.mod).intro}</p>
                      </div>
                      <ModuleBlock kind={t.mod} uid={`t${t.id}`} seed={t.seed} hubId={hubId} onPickHub={pickHub} />
                    </div>
                  )}
                  {t.kind === 'intent' && <IntentResults intent={t.intent} uid={`t${t.id}`} onOpen={openFromResults} onAsk={followUp} />}
                </motion.li>
              ))}
            </ol>
          </section>
          )}
          {/* The search bar: centred alone on the landing view; after the first question it docks at the bottom as clear glass. */}
          <motion.form layout={glide} transition={apple} onSubmit={e => { e.preventDefault(); ask(draft); }}
            className={`cv-band grid min-w-0 gap-2 ${fresh ? 'mx-auto w-full max-w-2xl' : 'sticky bottom-0 z-20 -mx-4 mt-6 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3'}`}>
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
              <label htmlFor="cv-q" className="sr-only">Ask Caravan</label>
              <textarea id="cv-q" ref={box} value={draft} rows={1} maxLength={400}
                placeholder={hub ? `Ask about ${hub.city}…` : sm ? 'Search events, people, groups, marketplace, or ask anything…' : 'Search or ask anything…'}
                onChange={e => { setDraft(e.target.value); if (warn) setWarn(null); }}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(draft); } }}
                className="max-h-36 min-h-11 flex-1 resize-none rounded-3xl bg-transparent px-4 py-2.5 text-base text-ink placeholder:text-zinc-500 focus:outline-none [field-sizing:content]" />
              {voice && (
                <motion.button type="button" whileTap={tap} onClick={listen} aria-pressed={orb === 'listening'} aria-label={orb === 'listening' ? 'Stop listening' : 'Speak your question'}
                  className={`btn-icon ${orb === 'listening' ? 'bg-brand-soft text-brand-ink' : ''}`}>
                  {orb === 'listening' ? <ThinkingOrb state="listening" size={28} /> : <Mic size={20} aria-hidden />}
                </motion.button>
              )}
              <motion.button type="submit" whileTap={tap} aria-label="Ask" disabled={!draft.trim() || busy}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-zinc-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.22)] transition-colors duration-150 hover:bg-brand-hover disabled:bg-paper-line disabled:text-ink-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                <ArrowUp size={20} aria-hidden />
              </motion.button>
            </div>
          </motion.form>
        </div>
      </LayoutGroup>
      {!fresh && lg && <aside aria-label="Around you" className="sticky top-4 -mx-2 max-h-[calc(100dvh-2rem)] self-start overflow-y-auto overscroll-contain px-2 pb-10 [scrollbar-width:thin]">{context}</aside>}
      </div>
    </div>
  );
}

/** One assistant turn: the streamed intro, then the agent's card once the intro has finished. */
function AiTurn({ t, busy, hub, onSay }: { t: Extract<Turn, { kind: 'ai' }>; busy: boolean; hub: Hub | null; onSay: (s: Student | string) => void }) {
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
            {r.agent === 'community' && <CommunityCard circles={circlesFor(r.hub ?? hub)} students={studentsFor('community')} onSay={onSay} />}
            {r.agent === 'housing' && <HousingCard onSay={onSay} />}
            {r.agent === 'guide' && r.guide && <GuideCard g={r.guide} />}
            <p className="mt-2 text-[12px] text-ink-faint">{GUIDE_DISCLAIMER}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
