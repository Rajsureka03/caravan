'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowUp, ChevronDown, Globe2, Info, Mic, ShieldAlert, Sparkles } from 'lucide-react';
import { apple, tap } from '@/components/motion/primitives';
import { useToast } from '@/components/shell/Toast';
import { findSensitive } from '@/lib/sensitive';
import { GUIDE_DISCLAIMER } from '@/lib/samples/guides';
import { HUBS, hubById, type Hub, type Student } from '@/lib/samples/hubs';
import { ACTIVE_TOTAL, PROMPTS, answer, circlesFor, route, studentsFor, type AgentReply } from '@/components/chat/agents';
import { ThinkingOrb, type OrbState } from '@/components/chat/ThinkingOrb';
import { SpatialOrb } from '@/components/liquid/SpatialOrb';
import { HASH_MODULE, MODULES, ModuleBlock, moduleByKind, moduleFor, type ModuleKind } from '@/components/chat/ChatModules';
import { ContextPanel } from '@/components/chat/ContextPanel';

/** Wide screens (1024px+) show "Around you" as a side panel beside the chat; narrower screens fold it into an accordion. */
function subscribeLg(cb: () => void) { const m = matchMedia('(min-width: 1024px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }
const useLg = () => useSyncExternalStore(subscribeLg, () => matchMedia('(min-width: 1024px)').matches, () => false);
import { CommunityCard, GuideCard, HousingCard, Magnetic, SampleTag, VisaCard } from '@/components/chat/GenCards';

type Turn =
  | { id: number; kind: 'user'; text: string }
  | { id: number; kind: 'ai'; reply: AgentReply; shown: number }
  | { id: number; kind: 'hub'; hub: Hub }
  /** A Caravan screen (places, events, market …) answered inside the chat. `seed`: opened from an old link, so it reads that link's filters. */
  | { id: number; kind: 'mod'; mod: ModuleKind; seed: boolean };

type Rec = { start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; lang: string; interimResults: boolean };
const speechCtor = (): (new () => Rec) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/**
 * Ask Caravan (Dec 14, 2026 brief): the only page. A calm conversation whose answers arrive as generative cards from local
 * agents (visa navigator, community connector, housing guide, peer guides). Every other screen (places, feed, events,
 * market, people, checklist, live hubs, circles) is also an answer here, opened from the quick replies above the prompt
 * bar or by asking; no tabs. One phone-width column at every screen size.
 * Everything runs on labelled sample data. Nothing is sent anywhere; text that looks like an ID or card number is stopped.
 */
export function AskSection() {
  const reduce = useReducedMotion() ?? false, toast = useToast(), sp = useSearchParams();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [orb, setOrb] = useState<OrbState>('idle');
  const [hubId, setHubId] = useState<string | null>(null);
  const [draft, setDraft] = useState(''), [warn, setWarn] = useState<string | null>(null);
  const lg = useLg();
  const [ctxOpen, setCtxOpen] = useState(false), [chipsEnd, setChipsEnd] = useState(true), chipsRef = useRef<HTMLUListElement>(null);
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
    const mod = route(q) === 'visa' || route(q) === 'housing' ? null : moduleFor(q);
    if (mod) openModule(mod, false); else run(q, hubId);
  };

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
  // The suggested questions scroll sideways when they don't fit; a soft right-edge fade says so until the end is reached.
  useEffect(() => {
    const el = chipsRef.current; if (!el) return;
    const check = () => setChipsEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
    check(); const ro = new ResizeObserver(check); ro.observe(el); return () => ro.disconnect();
  }, [fresh]);
  const context = <ContextPanel topic={topic} hub={hub} onSelectHub={pickHub} onSay={sayHi} globe />;

  return (
    <div className="grid gap-4 pt-2">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <SpatialOrb state={orb} size={44} />
          <div className="min-w-0">
            <h2 className="text-[22px] font-semibold leading-tight tracking-display text-ink">Ask & Explore</h2>
            <p className="flex items-center gap-1.5 text-[13px] text-ink-faint max-sm:hidden">
              <span aria-hidden className="h-2 w-2 rounded-full bg-brand/70" />
              <span><span className="tabular-nums">{ACTIVE_TOTAL}</span> students active across {HUBS.length} hubs · Sample</span>
            </p>
            <p className="mt-0.5 flex items-start gap-1.5 text-[13px] text-ink-faint"><Info size={14} aria-hidden className="mt-px shrink-0" /><span>{GUIDE_DISCLAIMER}</span></p>
          </div>
        </div>
      </header>

      {/* Around you: a side panel on wide screens (below), one glass accordion on phones and tablets. */}
      {!lg && <section className="glass overflow-hidden rounded-[28px]">
          <h2>
            <button type="button" onClick={() => setCtxOpen(o => !o)} aria-expanded={ctxOpen} aria-controls="ctx-body"
              className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand">
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><Globe2 size={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-ink">Around you</span>
                <span className="block truncate text-[13px] text-ink-soft">{hub ? `${hub.flag} ${hub.city} · ` : ''}Live pulses, students{topic === 'housing' ? ', roommates' : topic === 'visa' ? ', where to check' : ''} · Sample</span>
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

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <LayoutGroup>
        <div className="flex min-h-[calc(100dvh-17rem)] min-w-0 flex-col">
          <section aria-label="Conversation" className="grid flex-1 content-start gap-5">
            {!turns.length && (
              <div className="grid gap-3 py-1">
                <p className="text-[22px] font-semibold leading-snug tracking-display text-ink">What do you need help with?</p>
                <nav aria-label="Ask about" className="grid gap-2">
                  <h2 className="sr-only">Ask about</h2>
                  <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                    {MODULES.map(m => (
                      <li key={m.kind} className="flex">
                        <motion.button type="button" whileTap={tap} disabled={busy} onClick={() => ask(m.label)}
                          className="btn-secondary min-h-11 w-full justify-start px-3 text-left text-[14px] font-medium leading-tight disabled:opacity-60">
                          <m.icon size={16} aria-hidden className="shrink-0 text-brand" />{m.label}
                        </motion.button>
                      </li>
                    ))}
                  </ul>
                </nav>
              </div>
            )}
            <ol className="grid gap-5" aria-live="polite">
              {turns.map(t => (
                <motion.li key={t.id} id={`turn-${t.id}`} layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={apple} className="grid scroll-mt-4 gap-3">
                  {t.kind === 'user' && <p className="ml-auto max-w-[85%] rounded-3xl rounded-br-lg bg-brand px-4 py-2.5 text-[15px] text-white [overflow-wrap:anywhere]">{t.text}</p>}
                  {t.kind === 'hub' && (
                    <p className="mx-auto inline-flex items-start gap-2 rounded-3xl bg-brand-soft px-3 py-1.5 text-[13px] font-medium text-brand-ink">
                      <Globe2 size={14} aria-hidden className="shrink-0" /><span>Now in {t.hub.flag} {t.hub.city}: <span className="tabular-nums">{t.hub.active}</span> students {t.hub.pulse} (sample)</span>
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
                </motion.li>
              ))}
            </ol>
          </section>
          {/* Floating glass prompt bar, held just above the dock. */}
          <form onSubmit={e => { e.preventDefault(); ask(draft); }}
            className="cv-band sticky bottom-0 z-20 -mx-4 mt-6 grid min-w-0 gap-2 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
            {/* the band is see-through; the glass dock below carries the prompt, the chips and the privacy hint */}
            <AnimatePresence initial={false}>
              {warn && (
                <motion.p key="warn" role="alert" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={apple}
                  className="flex items-start gap-2 rounded-2xl border border-warm/25 bg-warm-soft px-3 py-2 text-sm text-warm">
                  <ShieldAlert size={18} aria-hidden className="mt-0.5 shrink-0" />
                  <span>That looks like {warn}. Caravan never needs it. Remove it and ask again.</span>
                </motion.p>
              )}
            </AnimatePresence>
            <div className="lg-overlay flex min-w-0 flex-wrap items-end gap-1.5 rounded-[28px] p-1.5 [--glass-fill-overlay:rgb(255_255_255/0.15)] [--glass-blur-xl:var(--glass-blur-dock)]">
              <ul onScroll={e => { const el = e.currentTarget; setChipsEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4); }} ref={chipsRef}
                className={`flex w-full min-w-0 basis-full gap-2 overflow-x-auto px-1 pb-1 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`} aria-label="Quick replies">
                {(fresh ? PROMPTS : []).map(p => (
                  <li key={p} className="shrink-0"><Magnetic>
                    <motion.button type="button" whileTap={tap} disabled={busy} onClick={() => ask(p)} className="btn-secondary h-11 whitespace-nowrap px-4 font-medium disabled:opacity-60">
                      <Sparkles size={15} aria-hidden className="text-brand" />{p}
                    </motion.button>
                  </Magnetic></li>
                ))}
                {(fresh ? [] : MODULES).map(m => (
                  <li key={m.kind} className="shrink-0">
                    <motion.button type="button" whileTap={tap} disabled={busy} onClick={() => ask(m.label)} className="btn-secondary h-11 whitespace-nowrap px-4 font-medium disabled:opacity-60">
                      <m.icon size={15} aria-hidden className="text-brand" />{m.label}
                    </motion.button>
                  </li>
                ))}
              </ul>
              <label htmlFor="cv-q" className="sr-only">Ask Caravan</label>
              <textarea id="cv-q" ref={box} value={draft} rows={1} maxLength={400}
                placeholder={hub ? `Ask about ${hub.city}…` : 'Ask about visas, housing, people…'}
                onChange={e => { setDraft(e.target.value); if (warn) setWarn(null); }}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(draft); } }}
                className="max-h-36 min-h-11 flex-1 resize-none rounded-3xl bg-transparent px-4 py-2.5 text-base text-ink placeholder:text-ink-faint focus:outline-none [field-sizing:content]" />
              {voice && (
                <motion.button type="button" whileTap={tap} onClick={listen} aria-pressed={orb === 'listening'} aria-label={orb === 'listening' ? 'Stop listening' : 'Speak your question'}
                  className={`btn-icon ${orb === 'listening' ? 'bg-brand-soft text-brand-ink' : ''}`}>
                  {orb === 'listening' ? <ThinkingOrb state="listening" size={28} /> : <Mic size={20} aria-hidden />}
                </motion.button>
              )}
              <motion.button type="submit" whileTap={tap} aria-label="Ask" disabled={!draft.trim() || busy}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.22)] transition-colors duration-150 hover:bg-brand-hover disabled:bg-paper-line disabled:text-ink-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                <ArrowUp size={20} aria-hidden />
              </motion.button>
              <p className="w-full basis-full px-4 pb-1 text-[12px] text-ink-faint">Don’t include ID, visa, bank or card numbers.</p>
            </div>
          </form>
        </div>
      </LayoutGroup>
      {lg && <aside aria-label="Around you" className="sticky top-4 -mx-2 max-h-[calc(100dvh-2rem)] self-start overflow-y-auto overscroll-contain px-2 pb-10 [scrollbar-width:thin]">{context}</aside>}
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
