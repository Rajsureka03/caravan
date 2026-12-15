'use client';
import { CommandDock } from '../liquid/CommandDock';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUp, Calendar, ListChecks, Globe2, GraduationCap, MapPin, Plus, RotateCcw, Search, Sparkles, Wallet, X } from 'lucide-react';
import { apple, hudIn } from '@/components/motion/primitives';
import { findSensitive } from '@/lib/sensitive';
import { activityStore, ctxStore } from './activity';
import { ChipRow, DraftListingCard, DraftPostCard, EventCard, FeedRow, ListingRow, PersonCard, SpotRow } from './Cards';
import { COUNTRIES, DOMAIN_LABEL, EVENTS, PEOPLE } from './data';
import { answer, EMPTY_CTX, extract, WHEN_LABEL, type Answer, type Block, type Chip, type Ctx, type CtxKey } from './engine';

interface Turn { id: number; q: string; a?: Answer; ctx: Ctx }

const STARTERS: Chip[] = [
  { label: 'Find events this week', query: 'Find events this week' },
  { label: 'Meet people nearby', query: 'Meet people nearby' },
  { label: 'Browse market & housing', query: 'Browse market & housing' },
  { label: 'What’s new in the feed', query: 'What’s new in the feed' },
];
const PROMPTS: { title: string; query: string }[] = [
  { title: 'I just moved to Midtown and want to meet people, find a sublease under $1000 and join weekend events', query: 'I just moved to Midtown and want to meet people, find a sublease under $1000, and join weekend events' },
  { title: 'Register me for something social this weekend', query: 'Register me for something social this weekend' },
  { title: 'Find people at Georgia Tech who play cricket', query: 'Find people at Georgia Tech who play cricket' },
  { title: 'Sell my desk for $40', query: 'Sell my desk for $40' },
];

/** One pill per thing AskCaravan knows. Text pills edit in place; list pills (interests, looking for) remove. */
function ContextBar({ ctx, set }: { ctx: Ctx; set: (c: Ctx) => void }) {
  const [edit, setEdit] = useState<CtxKey | 'add' | null>(null), [val, setVal] = useState('');
  const pills: { key: CtxKey; label: string; icon: React.ReactNode; value?: string; editable: boolean }[] = [];
  if (ctx.area) pills.push({ key: 'area', label: ctx.area, icon: <MapPin className="h-3.5 w-3.5" />, editable: true });
  if (ctx.campus) pills.push({ key: 'campus', label: ctx.campus, icon: <GraduationCap className="h-3.5 w-3.5" />, editable: true });
  if (ctx.from) pills.push({ key: 'from', label: `From ${ctx.from}`, icon: <Globe2 className="h-3.5 w-3.5" />, editable: true });
  if (ctx.budget) pills.push({ key: 'budget', label: `Under $${ctx.budget}`, icon: <Wallet className="h-3.5 w-3.5" />, editable: true });
  if (ctx.when) pills.push({ key: 'when', label: WHEN_LABEL[ctx.when], icon: <Calendar className="h-3.5 w-3.5" />, editable: false });
  const remove = (key: CtxKey, value?: string) => {
    if (key === 'interests' || key === 'looking') set({ ...ctx, [key]: ctx[key].filter(x => x !== value) });
    else { const n = { ...ctx }; delete n[key]; set(n); }
  };
  const commit = () => {
    const v = val.trim(); setEdit(null); setVal(''); if (!v) return;
    if (edit === 'add') { set(extract(/^\$?\d+$/.test(v) ? `under ${v.replace('$', '')}` : COUNTRIES.some(([k]) => k === v.toLowerCase()) ? `from ${v}` : v, ctx).ctx); return; }
    if (edit === 'budget') { const n = +v.replace(/\D/g, ''); if (n) set({ ...ctx, budget: n }); return; }
    if (edit === 'from') { set({ ...ctx, from: v.replace(/^from\s+/i, '') }); return; }
    if (edit) set({ ...ctx, [edit]: v });
  };
  const empty = !pills.length && !ctx.interests.length && !ctx.looking.length;
  const pillCls = 'inline-flex h-11 items-center gap-1.5 rounded-full border border-ink/10 bg-white/85 pl-3 text-[13px] font-medium text-ink';
  const xBtn = (label: string, run: () => void) => (
    <button type="button" onClick={run} aria-label={`Remove ${label}`} className="-ml-2 grid h-11 w-11 place-items-center rounded-full text-ink-faint hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"><X className="h-3.5 w-3.5" aria-hidden /></button>
  );
  return (
    <div className="flex items-center gap-2 overflow-x-auto px-4 py-1.5 [mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] [scrollbar-width:none]" role="group" aria-label="What AskCaravan knows about you">
      <span className="shrink-0 text-xs font-semibold text-ink-soft">Your context</span>
      {empty && edit !== 'add' && <span className="shrink-0 text-xs text-ink-faint">Nothing yet. Tell me where you live, your interests or your budget.</span>}
      {pills.map(p => edit === p.key ? (
        <input key={p.key} autoFocus value={val} onChange={e => setVal(e.target.value)} onBlur={commit} aria-label={`Edit ${p.key}`}
          onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setEdit(null); setVal(''); } }} className="field h-11 w-40 shrink-0 rounded-full px-3 text-[13px]" />
      ) : (
        <span key={p.key} className={`${pillCls} shrink-0`}>
          <span className="text-brand" aria-hidden>{p.icon}</span>
          {p.editable ? <button type="button" className="h-11 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" aria-label={`Edit ${p.label}`}
            onClick={() => { setEdit(p.key); setVal(p.key === 'budget' ? String(ctx.budget) : p.key === 'from' ? ctx.from ?? '' : String(ctx[p.key] ?? '')); }}>{p.label}</button> : <span>{p.label}</span>}
          {xBtn(p.label, () => remove(p.key))}
        </span>
      ))}
      {ctx.interests.map(i => <span key={`i-${i}`} className={`${pillCls} shrink-0`}><Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden />{i}{xBtn(i, () => remove('interests', i))}</span>)}
      {ctx.looking.map(l => <span key={`l-${l}`} className={`${pillCls} shrink-0`}><Search className="h-3.5 w-3.5 text-brand" aria-hidden />Looking for {l}{xBtn(`looking for ${l}`, () => remove('looking', l))}</span>)}
      {edit === 'add' ? (
        <input autoFocus value={val} onChange={e => setVal(e.target.value)} onBlur={commit} aria-label="Add to your context, like Decatur, cricket or under 800"
          placeholder="Decatur, cricket, under 800…" onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setEdit(null); setVal(''); } }} className="field h-11 w-52 shrink-0 rounded-full px-3 text-[13px]" />
      ) : (
        <button type="button" onClick={() => setEdit('add')} className="inline-flex h-11 shrink-0 items-center gap-1 rounded-full border border-dashed border-ink/20 px-3 text-[13px] font-medium text-ink-soft hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"><Plus className="h-3.5 w-3.5" aria-hidden />Add</button>
      )}
    </div>
  );
}

function ActivityPill() {
  const a = activityStore.use(), [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  const reqs = Object.keys(a.requests), n = a.registered.length + reqs.length;
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', off); document.addEventListener('keydown', off);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', off); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-ink-soft hover:bg-ink/[0.05] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
        <ListChecks className="h-4 w-4 min-[400px]:hidden" aria-hidden /><span className="hidden min-[400px]:inline sm:hidden">Activity</span><span className="hidden sm:inline">My activity</span><span className="sr-only min-[400px]:hidden">My activity</span>
        <span className="rounded-full bg-brand-fill px-2 py-0.5 text-xs tabular-nums text-white" aria-label={`${a.registered.length} events, ${reqs.length} requests`}>{n}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div {...hudIn} className="glass-float absolute right-0 top-12 z-30 w-72 rounded-2xl p-4 text-sm">
            <p className="font-semibold text-ink">Registered events</p>
            {a.registered.length ? <ul className="mt-1 space-y-1">{a.registered.map(id => { const e = EVENTS.find(x => x.id === id); return e ? <li key={id} className="text-ink-soft">{e.title}</li> : null; })}</ul>
              : <p className="mt-1 text-ink-faint">None yet.</p>}
            <p className="mt-3 font-semibold text-ink">Connection requests</p>
            {reqs.length ? <ul className="mt-1 space-y-1">{reqs.map(id => <li key={id} className="text-ink-soft">{PEOPLE.find(p => p.id === id)?.name} · waiting</li>)}</ul>
              : <p className="mt-1 text-ink-faint">None yet.</p>}
            <p className="mt-3 text-xs text-ink-faint">Saved {a.saved.length} · Liked {a.liked.length} · Listed {a.myListings.length} · Posted {a.myPosts.length}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function BlockView({ b, ctx, onChip }: { b: Block; ctx: Ctx; onChip: (c: Chip) => void }) {
  switch (b.kind) {
    case 'section': return (
      <div className="pt-2">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink"><span className="rounded-full bg-ink/[0.05] px-2 py-0.5 text-[11px] font-semibold text-ink-soft">{DOMAIN_LABEL[b.domain]}</span>{b.title}</h3>
        {b.text && <p className="mt-0.5 text-sm text-ink-soft">{b.text}</p>}
      </div>
    );
    case 'discover': return <div className="space-y-2">{b.items.map(x => <SpotRow key={x.place.id} place={x.place} why={x.why} />)}</div>;
    case 'events': return <div className="space-y-2">{b.items.map(e => <EventCard key={e.id} e={e} />)}</div>;
    case 'people': return <div className="space-y-2">{b.items.map(x => <PersonCard key={x.person.id} p={x.person} why={x.why} area={ctx.area} />)}</div>;
    case 'market': return <div className="space-y-2">{b.items.map(l => <ListingRow key={l.id} l={l} />)}</div>;
    case 'feed': return <div className="space-y-2">{b.items.map(p => <FeedRow key={p.id} p={p} />)}</div>;
    case 'zero': return (
      <div className="rounded-2xl border border-dashed border-ink/15 bg-white/60 p-4">
        <p className="text-sm text-ink">{b.text}</p>
        <div className="mt-2"><ChipRow chips={b.relax} onChip={onChip} label="Widen the search" /></div>
      </div>
    );
    case 'draft-listing': return <DraftListingCard draft={b.draft} />;
    case 'draft-post': return <DraftPostCard draft={b.draft} />;
  }
}

export function Workspace() {
  const ctx = ctxStore.use();
  const [turns, setTurns] = useState<Turn[]>([]), [text, setText] = useState(''), [err, setErr] = useState('');
  const seq = useRef(0), box = useRef<HTMLTextAreaElement>(null), lastQ = useRef<HTMLDivElement>(null);
  const busy = turns.some(t => !t.a);

  const ask = (q: string, patch?: Partial<Ctx>, drop?: CtxKey[]) => {
    const t = q.trim(); if (!t || busy) return;
    const bad = findSensitive(t); if (bad) { setErr(`That looks like ${bad}. AskCaravan never needs it, so it wasn’t sent.`); return; }
    setErr(''); setText('');
    let base: Ctx = { ...ctxStore.get(), ...patch };
    for (const k of drop ?? []) { if (k === 'interests' || k === 'looking') base = { ...base, [k]: [] }; else { base = { ...base }; delete base[k]; } }
    const id = ++seq.current, res = answer(t, base);
    ctxStore.set(res.ctx);
    setTurns(ts => [...ts, { id, q: t, ctx: res.ctx }]);
    const delay = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 420;
    setTimeout(() => setTurns(ts => ts.map(x => (x.id === id ? { ...x, a: res.answer } : x))), delay);
  };
  const onChip = (c: Chip) => ask(c.query, c.patch, c.drop);
  const reset = () => { setTurns([]); ctxStore.set(EMPTY_CTX); setText(''); setErr(''); box.current?.focus(); };

  const answered = turns.filter(t => t.a).length;
  useLayoutEffect(() => { lastQ.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }); }, [turns.length, answered]);
  useEffect(() => { const el = box.current; if (!el) return; el.style.height = 'auto'; if (el.value) el.style.height = `${Math.min(el.scrollHeight, 160)}px`; }, [text]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col">
      <header className="glass-bar sticky top-0 z-20 rounded-b-3xl border-x border-b pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 pl-4 pr-2 pt-2">
          <h1 className="text-lg font-semibold tracking-display text-ink">AskCaravan</h1>
          <span className="rounded-full border border-dashed border-ink/25 px-2 py-0.5 text-[11px] font-semibold text-ink-soft">Sample<span className="hidden min-[400px]:inline"> data</span></span>
          <div className="ml-auto flex items-center">
            <ActivityPill />
            <button type="button" onClick={reset} className="inline-flex min-h-11 min-w-11 justify-center items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-soft hover:bg-ink/[0.05] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
              <RotateCcw className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">New thread</span><span className="sr-only sm:hidden">New thread</span>
            </button>
          </div>
        </div>
        <ContextBar ctx={ctx} set={c => ctxStore.set(c)} />
      </header>

      <main className="flex-1 px-4 pb-6 pt-4" aria-live="polite" aria-busy={busy}>
        {!turns.length ? (
          <section className="pt-[8vh]" aria-labelledby="ac-hello">
            <h2 id="ac-hello" className="text-[28px] font-semibold leading-tight tracking-display text-ink sm:text-[34px]">What do you need this week?</h2>
            <p className="mt-2 max-w-xl text-[15px] text-ink-soft">Tell AskCaravan what you’re after and it brings events, people, housing, the market and the feed into one answer you can act on.</p>
            <ul className="mt-6 grid gap-2 sm:grid-cols-2">
              {PROMPTS.map(p => (
                <li key={p.title}><button type="button" onClick={() => ask(p.query)}
                  className="glass glass-hover min-h-11 w-full rounded-2xl px-4 py-3 text-left text-[15px] text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">{p.title}</button></li>
              ))}
            </ul>
          </section>
        ) : (
          <ol className="space-y-8">
            {turns.map((t, i) => (
              <li key={t.id} className="scroll-mt-40">
                <div ref={i === turns.length - 1 ? lastQ : undefined} className="flex justify-end scroll-mt-40">
                  <p className="max-w-[85%] rounded-3xl rounded-br-lg bg-brand-fill px-4 py-2.5 text-[15px] text-white">{t.q}</p>
                </div>
                {!t.a ? (
                  <p className="mt-3 text-sm text-ink-faint" role="status">Looking across events, people, the market and the feed…</p>
                ) : (
                  <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={apple} className="mt-3 space-y-3">
                    {t.a.learned.length > 0 && <p className="text-xs text-ink-faint">Added to your context: {t.a.learned.join(', ')}</p>}
                    <p className="text-[15px] text-ink">{t.a.lead}</p>
                    {t.a.blocks.map((b, j) => <BlockView key={j} b={b} ctx={t.ctx} onChip={onChip} />)}
                    {t.a.followups.length > 0 && <div className="pt-1"><ChipRow chips={t.a.followups} onChip={onChip} label="Suggested next" /></div>}
                  </motion.div>
                )}
              </li>
            ))}
          </ol>
        )}
      </main>

      <form className="sticky bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2" onSubmit={e => { e.preventDefault(); ask(text); }}>
        <CommandDock orb={busy ? 'thinking' : 'idle'}
          top={<ul className="flex gap-1.5 overflow-x-auto px-1 pb-2 [scrollbar-width:none]" aria-label="Quick starts">
            {STARTERS.map(c => <li key={c.label} className="shrink-0"><button type="button" disabled={busy} onClick={() => onChip(c)}
              className="inline-flex min-h-11 items-center rounded-full bg-ink/[0.05] px-3.5 text-[13px] font-medium text-ink-soft hover:bg-ink/[0.08] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{c.label}</button></li>)}
          </ul>}
          bottom={err && <p role="alert" className="px-3 pb-1 text-xs font-semibold text-warm">{err}</p>}>
            <label htmlFor="ac-box" className="sr-only">Ask, tell AskCaravan about you, or post something</label>
            <textarea id="ac-box" ref={box} rows={1} value={text} onChange={e => setText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(text); } }}
              placeholder="Ask, share plans, or sell something"
              className="min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 text-base text-ink placeholder:overflow-hidden placeholder:text-ellipsis placeholder:whitespace-nowrap placeholder:text-ink-faint focus:outline-none" />
            <button type="submit" disabled={!text.trim() || busy} aria-label="Send" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-fill text-white transition-opacity disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><ArrowUp className="h-5 w-5" aria-hidden /></button>
        </CommandDock>
      </form>
    </div>
  );
}

