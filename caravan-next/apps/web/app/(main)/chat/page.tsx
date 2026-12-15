'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowUp, ChevronDown, Globe2, Info, MessagesSquare, Mic, ShieldAlert, Sparkles } from 'lucide-react';
import { Segmented } from '@/components/ui/Segmented';
import { apple, tap } from '@/components/motion/primitives';
import { useToast } from '@/components/shell/Toast';
import { findSensitive } from '@/lib/sensitive';
import { GUIDE_DISCLAIMER } from '@/lib/samples/guides';
import { CIRCLES, HUBS, THREAD, hubById, type Hub, type Student } from '@/lib/samples/hubs';
import { ACTIVE_TOTAL, PROMPTS, answer, circlesFor, studentsFor, type AgentReply } from '@/components/chat/agents';
import { ThinkingOrb, type OrbState } from '@/components/chat/ThinkingOrb';
import { SpatialOrb } from '@/components/liquid/SpatialOrb';
import { GlobeCanvas } from '@/components/chat/GlobeCanvas';
import { ContextPanel, PulseButton } from '@/components/chat/ContextPanel';
import { CircleCard, CommunityCard, GuideCard, HousingCard, Magnetic, SampleTag, TranslatedMessage, VisaCard } from '@/components/chat/GenCards';

type Mode = 'ask' | 'hubs' | 'circles';
type Turn =
  | { id: number; kind: 'user'; text: string }
  | { id: number; kind: 'ai'; reply: AgentReply; shown: number }
  | { id: number; kind: 'hub'; hub: Hub };

const MODES = [
  { value: 'ask' as const, label: 'Ask & Explore', icon: Sparkles },
  { value: 'hubs' as const, label: 'Live Hubs', icon: Globe2 },
  { value: 'circles' as const, label: 'My Circles', icon: MessagesSquare },
];

function subscribeLg(cb: () => void) { const m = matchMedia('(min-width: 1024px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }
const useLg = () => useSyncExternalStore(subscribeLg, () => matchMedia('(min-width: 1024px)').matches, () => false);

/**
 * Keeps the side panel ending above the floating dock wherever it sits: before it sticks (below the header, or below a
 * preview bar) as well as once stuck. Its own content scrolls inside it. Reads layout once per frame; writes only on change.
 */
function useFitAboveDock(ref: React.RefObject<HTMLElement>, on: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    let raf = 0, last = -1;
    const fit = () => {
      raf = 0;
      const dock = document.querySelector('nav[aria-label="Main"]')?.getBoundingClientRect();
      const floor = (dock && dock.top > 0 ? dock.top : window.innerHeight) - 12;
      const h = Math.max(240, Math.round(floor - Math.max(el.getBoundingClientRect().top, 16)));
      if (h !== last) { last = h; el.style.maxHeight = `${h}px`; }
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(fit); };
    fit();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', queue); window.removeEventListener('resize', queue); el.style.maxHeight = ''; };
  }, [ref, on]);
}

type Rec = { start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; lang: string; interimResults: boolean };
const speechCtor = (): (new () => Rec) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/**
 * Liquid Glass chat (Dec 14, 2026 brief). Ask & Explore: a calm conversation whose answers arrive as generative cards from
 * local agents (visa navigator, community connector, housing guide, peer guides). Live Hubs: a spatial globe of student
 * hubs; picking one moves the chat into that hub. My Circles: peer groups and a thread with translation pills.
 * Everything runs on labelled sample data. Nothing is sent anywhere; text that looks like an ID or card number is stopped.
 */
export default function ChatPage() {
  const reduce = useReducedMotion() ?? false, lg = useLg(), toast = useToast();
  const [mode, setMode] = useState<Mode>('ask');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [orb, setOrb] = useState<OrbState>('idle');
  const [hubId, setHubId] = useState<string | null>(null);
  const [draft, setDraft] = useState(''), [warn, setWarn] = useState<string | null>(null);
  const [ctxOpen, setCtxOpen] = useState(false), [chipsEnd, setChipsEnd] = useState(true), chipsRef = useRef<HTMLUListElement>(null);
  const [voice, setVoice] = useState(false);
  const n = useRef(0), timers = useRef<number[]>([]), rec = useRef<Rec | null>(null), box = useRef<HTMLTextAreaElement>(null), side = useRef<HTMLElement>(null);
  useFitAboveDock(side, lg);

  const hub = hubById(hubId);
  const lastAi = [...turns].reverse().find((t): t is Extract<Turn, { kind: 'ai' }> => t.kind === 'ai');
  const topic = lastAi?.reply.topic ?? hub?.topic ?? null;

  useEffect(() => { setVoice(!!speechCtor()); return () => { timers.current.forEach(clearTimeout); rec.current?.stop(); }; }, []);
  // A new question scrolls to the top of the view so its answer reads downward and never lands under the prompt bar.
  const lastUser = [...turns].reverse().find(t => t.kind !== 'ai')?.id;
  useEffect(() => {
    if (mode !== 'ask' || lastUser == null) return;
    document.getElementById(`turn-${lastUser}`)?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  }, [lastUser, mode, reduce]);
  // When the answer card lands, bring the question back to the top so the card reads from its start.
  const cardIn = lastAi ? lastAi.shown >= lastAi.reply.intro.split(' ').length : false;
  useEffect(() => {
    if (!cardIn || mode !== 'ask' || lastUser == null) return;
    const t = window.setTimeout(() => document.getElementById(`turn-${lastUser}`)?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }), 60);
    return () => clearTimeout(t);
  }, [cardIn, lastAi?.id, lastUser, mode, reduce]);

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
    setWarn(null); setDraft(''); setMode('ask');
    setTurns(t => [...t, { id: ++n.current, kind: 'user', text: q }]);
    run(q, hubId);
  };

  const pickHub = (h: Hub) => {
    setHubId(h.id); setMode('ask'); setCtxOpen(false);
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

  const busy = orb === 'thinking' || orb === 'streaming', showChips = mode === 'ask' && !turns.length;
  // The suggested questions scroll sideways when they don't fit; a soft right-edge fade says so until the end is reached.
  useEffect(() => {
    const el = chipsRef.current; if (!el) return;
    const check = () => setChipsEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
    check(); const ro = new ResizeObserver(check); ro.observe(el); return () => ro.disconnect();
  }, [showChips]);
  const context = <ContextPanel topic={topic} hub={hub} onSelectHub={pickHub} onSay={sayHi} globe={mode !== 'hubs'} />;

  return (
    <div className="grid gap-4 pt-2">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <SpatialOrb state={orb} size={44} />
          <div className="min-w-0">
            <h1 className="text-[28px] font-semibold leading-tight text-ink">Ask & Explore</h1>
            <p className="flex items-center gap-1.5 text-[13px] text-ink-faint">
              <span aria-hidden className="h-2 w-2 rounded-full bg-brand/70" />
              <span><span className="tabular-nums">{ACTIVE_TOTAL}</span> students active across {HUBS.length} hubs · Sample</span>
            </p>
            <p className="mt-0.5 flex items-start gap-1.5 text-[13px] text-ink-faint"><Info size={14} aria-hidden className="mt-px shrink-0" /><span>{GUIDE_DISCLAIMER}</span></p>
          </div>
        </div>
      </header>

      <Segmented label="View" value={mode} options={MODES} onChange={setMode} fill />

      {/* Phones and tablets: the desktop side panel folds into one glass accordion under the views, same content. */}
      {!lg && (
        <section className="glass overflow-hidden rounded-[28px]">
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
        </section>
      )}

      <LayoutGroup>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-h-[calc(100dvh-17rem)] min-w-0 flex-col">
            <div className="flex-1">
            <AnimatePresence mode="popLayout" initial={false}>
              {mode === 'ask' && (
                <motion.section key="ask" aria-label="Conversation" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={apple} className="grid gap-5">
                  {!turns.length && (
                    <div className="grid gap-5 py-4">
                      <div className="grid gap-1">
                        <p className="text-[22px] font-semibold leading-snug text-ink">What do you need help with?</p>
                        <p className="max-w-[38rem] text-[15px] text-ink-soft">Ask about visas, housing or meeting people. Answers come from Caravan’s guides and community, shown as cards you can act on.</p>
                      </div>
                      <div className="grid gap-2">
                        <h2 className="text-[14px] font-semibold text-ink">Happening now <SampleTag /></h2>
                        <ul className="grid gap-1 sm:grid-cols-3">{HUBS.slice(0, 3).map(h => <li key={h.id}><PulseButton hub={h} onSelect={pickHub} /></li>)}</ul>
                      </div>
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
                      </motion.li>
                    ))}
                  </ol>
                </motion.section>
              )}

              {mode === 'hubs' && (
                <motion.section key="hubs" aria-label="Live hubs" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={apple} className="grid gap-4 md:grid-cols-[minmax(0,1fr)_15rem]">
                  <motion.div layoutId="cv-globe" transition={apple} className="glass relative overflow-hidden rounded-[28px]">
                    <GlobeCanvas selected={hubId} onSelect={pickHub} className="aspect-square max-h-[30rem] w-full" />
                    <p className="pointer-events-none absolute bottom-3 left-4 text-[13px] font-medium text-ink-soft">Drag to turn. Tap a dot, or pick a hub from the list.</p>
                  </motion.div>
                  <div className="grid content-start gap-1">
                    <h2 className="px-1 text-[14px] font-semibold text-ink">Hubs <SampleTag /></h2>
                    <ul className="grid gap-0.5">{HUBS.map(h => <li key={h.id}><PulseButton hub={h} on={h.id === hubId} onSelect={pickHub} /></li>)}</ul>
                  </div>
                </motion.section>
              )}

              {mode === 'circles' && (
                <motion.section key="circles" aria-label="My circles" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={apple} className="grid gap-6">
                  <div className="grid gap-3 sm:grid-cols-2">{CIRCLES.map(c => <CircleCard key={c.id} c={c} />)}</div>
                  <section aria-labelledby="thread-h" className="glass grid gap-4 rounded-[28px] p-4 sm:p-5">
                    <header className="grid gap-0.5">
                      <h2 id="thread-h" className="text-[17px] font-semibold text-ink">Diwali night crew <SampleTag /></h2>
                      <p className="text-[13px] text-ink-faint">Messages show in the language they were written in. Tap “Show in English” to switch.</p>
                    </header>
                    {THREAD.map(m => <TranslatedMessage key={m.id} m={m} />)}
                  </section>
                </motion.section>
              )}
            </AnimatePresence>
            </div>
          {/* Floating glass prompt bar, held just above the dock. */}
          <form onSubmit={e => { e.preventDefault(); ask(draft); }}
            className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 mt-6 grid min-w-0 gap-2 md:bottom-[calc(4.75rem+env(safe-area-inset-bottom))]">
            {/* white fade so text scrolling under the bar never collides with it */}
            <span aria-hidden className="pointer-events-none absolute -inset-x-4 -top-8 bottom-[-6rem] -z-10 bg-gradient-to-b from-white/0 via-white/85 to-white" />
            <AnimatePresence initial={false}>
              {warn && (
                <motion.p key="warn" role="alert" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={apple}
                  className="flex items-start gap-2 rounded-2xl border border-warm/25 bg-warm-soft px-3 py-2 text-sm text-warm">
                  <ShieldAlert size={18} aria-hidden className="mt-0.5 shrink-0" />
                  <span>That looks like {warn}. Caravan never needs it. Remove it and ask again.</span>
                </motion.p>
              )}
            </AnimatePresence>
            <div className="lg-overlay flex min-w-0 flex-wrap items-end gap-1.5 rounded-[28px] p-1.5">
              {showChips && (
              <ul onScroll={e => { const el = e.currentTarget; setChipsEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4); }} ref={chipsRef}
                className={`flex w-full min-w-0 basis-full gap-2 overflow-x-auto px-1 pb-1 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${chipsEnd ? '' : '[mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)]'}`} aria-label="Suggested questions">
                {PROMPTS.map(p => (
                  <li key={p} className="shrink-0"><Magnetic>
                    <motion.button type="button" whileTap={tap} disabled={busy} onClick={() => ask(p)} className="btn-secondary h-11 whitespace-nowrap px-4 font-medium disabled:opacity-60">
                      <Sparkles size={15} aria-hidden className="text-brand" />{p}
                    </motion.button>
                  </Magnetic></li>
                ))}
              </ul>
              )}
              <label htmlFor="cv-q" className="sr-only">Ask Caravan</label>
              <textarea id="cv-q" ref={box} value={draft} rows={1} maxLength={400}
                placeholder={hub ? `Ask about ${hub.city}…` : 'Ask about visas, housing, people…'}
                onChange={e => { setDraft(e.target.value); if (warn) setWarn(null); }}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(draft); } }}
                className="max-h-36 min-h-11 flex-1 resize-none rounded-3xl bg-transparent px-4 py-2.5 text-base text-ink placeholder:text-ink-faint focus:outline-none md:text-[15px] [field-sizing:content]" />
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
            </div>
            <p className="px-3 text-[12px] text-ink-faint">Don’t include ID, visa, bank or card numbers.</p>
          </form>
          </div>

          {lg && <aside ref={side} aria-label="Around you" className="sticky top-4 -mx-2 max-h-[calc(100dvh-6.5rem)] self-start overflow-y-auto overscroll-contain px-2 pb-10 [mask-image:linear-gradient(to_bottom,black_calc(100%-2.5rem),transparent)] [scrollbar-width:thin]">{context}</aside>}
        </div>
      </LayoutGroup>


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
