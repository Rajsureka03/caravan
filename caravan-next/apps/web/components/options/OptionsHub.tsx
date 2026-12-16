'use client';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Scale, Search } from 'lucide-react';
import { SampleTag } from '@/components/social/SampleTag';
import { Pill } from '@/components/profile/EditProfileSheet';
import { ThemeToggle } from '@/components/profile/ProfileControls';
import { detent, ProfileSheet } from '@/components/profile/ProfileSheet';
import { createLocalStore } from '@/lib/localStore';
import { useProfileTheme } from '@/lib/profile/store';
import { activeFilterCount, filterOptions, firstYearCost, searchOptions, sortOptions, supabaseOptions, type OptionsSource } from '@/lib/options/repo';

/** Live catalog from Supabase (options_catalog), Sample catalog until the SQL is run. */
const liveOptions = supabaseOptions();
import { DOC_LABEL, NO_FILTERS, RELATIONSHIP_LABEL, TAG_LABEL, type CategoryId, type MarketplaceOption, type OptionFilters, type QuickTag } from '@/lib/options/types';
import { GUARANTOR_LABEL, money, OptionCard, SSN_LABEL } from './OptionCard';
import '@/components/profile/profile.css';

const catStore = createLocalStore<CategoryId>('caravan_options_cat_v1', 'housing');
const filterStore = createLocalStore<Partial<Record<CategoryId, OptionFilters>>>('caravan_options_filters_v1', {});
const guideStore = createLocalStore<boolean>('caravan_options_guide_v1', false);

/** Budget steps that make sense per category (monthly, USD). */
const BUDGETS: Record<CategoryId, number[]> = {
  housing: [900, 1200, 1500, 2000], banking: [0, 10], phone: [25, 40, 60], insurance: [50, 150, 250],
  transit: [20, 50], taxes: [0, 50], essentials: [50, 100],
};
const TAGS: QuickTag[] = ['student-friendly', 'no-deposit'];
const MAX_COMPARE = 3;

function Guidance() {
  const open = guideStore.use();
  return (
    <section aria-labelledby="op-guide" className="rounded-2xl border border-dashed px-4 pb-4 pt-2 pf-hair">
      <button type="button" aria-expanded={open} aria-controls="op-guide-body" onClick={() => guideStore.set(!open)}
        className="pf-focus flex min-h-11 w-full items-center justify-between gap-3 rounded-xl text-left">
        <span className="grid">
          <span className="pf-ink2 text-[12px] font-semibold">Caravan guidance</span>
          <span id="op-guide" className="pf-ink text-[16px] font-semibold">How we compare</span>
        </span>
        <ChevronDown size={18} aria-hidden className={`pf-ink2 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id="op-guide-body" className="grid gap-2 pt-1 text-[14px] leading-snug">
        {open && <>
          <p className="pf-ink">Every listing shows the same four things: cost and fees, whether international students qualify, the documents you’ll need, and reviews from verified students.</p>
          <p className="pf-ink2">Listings are ordered by first-year cost, lowest first. Paid partners and sponsors are labelled on every card and are never ranked higher.</p>
        </>}
        <p className="pf-ink font-semibold">We help students decide; we never decide for them, and we never profit from their confusion.</p>
      </div>
    </section>
  );
}

function CompareTable({ items }: { items: MarketplaceOption[] }) {
  const rows: [string, (o: MarketplaceOption) => string][] = [
    ['Monthly', o => money(o.cost.monthly)], ['Upfront', o => money(o.cost.upfront)], ['Deposit', o => money(o.cost.deposit)],
    ['First year', o => money(firstYearCost(o))], ['SSN', o => SSN_LABEL[o.eligibility.ssn]],
    ['Credit history', o => (o.eligibility.credit_history ? 'Needed' : 'Not needed')], ['Guarantor', o => GUARANTOR_LABEL[o.eligibility.guarantor]],
    ['Documents', o => o.documents.map(d => DOC_LABEL[d]).join(', ') || 'None listed'],
    ['Reviews', o => (o.reviews.rating === null ? 'No rating yet' : `${o.reviews.rating.toFixed(1)} · ${o.reviews.count}`)],
    ['Relationship', o => RELATIONSHIP_LABEL[o.disclosure.relationship]],
  ];
  return (
    <table className="w-full table-fixed border-separate border-spacing-0 text-[13px] leading-snug">
      <caption className="sr-only">Side-by-side comparison</caption>
      <thead>
        <tr><th scope="col" className="w-[26%]" /><>{items.map(o => <th key={o.id} scope="col" className="pf-ink px-1.5 pb-2 text-left align-bottom text-[13px] font-semibold">{o.provider.replace(/^Sample /, '')}</th>)}</></tr>
      </thead>
      <tbody>
        {rows.map(([label, f]) => (
          <tr key={label}>
            <th scope="row" className="pf-ink2 border-t py-2 pr-1.5 text-left align-top font-medium pf-hair">{label}</th>
            {items.map(o => <td key={o.id} className="pf-ink border-t px-1.5 py-2 align-top tabular-nums [overflow-wrap:anywhere] pf-hair">{f(o)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Options (Dec 16, 2026): one place to compare what a newcomer has to set up. Same comparison fields on every listing,
 * guidance kept visibly apart from listings, and every commercial relationship disclosed. All listings are Sample.
 */
/** `embedded` (Dec 16, 2026): shown as "Compare options" inside Account, under the profile. */
export function OptionsHub({ source = liveOptions, embedded = false }: { source?: OptionsSource; embedded?: boolean }) {
  const theme = useProfileTheme(), stored = catStore.use(), filters = filterStore.use();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const cats = source.categories();
  const cat = (mounted && cats.some(c => c.id === stored) ? stored : cats[0]?.id ?? 'housing') as CategoryId;
  const f = (mounted ? filters[cat] : undefined) ?? NO_FILTERS;
  const setF = (patch: Partial<OptionFilters>) => filterStore.set(all => ({ ...all, [cat]: { ...(all[cat] ?? NO_FILTERS), ...patch } }));

  const [load, setLoad] = useState<{ state: 'loading' | 'ready' | 'error'; items: MarketplaceOption[]; error?: Error }>({ state: 'loading', items: [] });
  const [q, setQ] = useState(''), [attempt, setAttempt] = useState(0), [compare, setCompare] = useState<string[]>([]), [sheet, setSheet] = useState(false);
  useEffect(() => {
    let live = true;
    setLoad({ state: 'loading', items: [] }); setCompare([]);
    source.list(cat).then(items => { if (live) setLoad({ state: 'ready', items }); }, (error: Error) => { if (live) setLoad({ state: 'error', items: [], error }); });
    return () => { live = false; };
  }, [cat, attempt, source]);

  const shown = useMemo(() => sortOptions(searchOptions(filterOptions(load.items, f), q)), [load.items, f, q]);
  const n = activeFilterCount(f) + (q.trim() ? 1 : 0), reset = () => { setF(NO_FILTERS); setQ(''); }, dark = !mounted || theme === 'dark';
  const picked = shown.filter(o => compare.includes(o.id));
  const toggleCompare = (id: string) => setCompare(c => (c.includes(id) ? c.filter(x => x !== id) : c.length < MAX_COMPARE ? [...c, id] : c));

  return (
    <div className={`cv-profile mx-auto grid w-full max-w-[720px] gap-4 ${embedded ? '' : 'pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-8'}`} data-theme={dark ? 'dark' : 'light'}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {embedded ? <h2 className="pf-ink text-[20px] font-semibold tracking-[-0.01em]">Compare options</h2> : <h1 className="pf-ink text-[26px] font-semibold tracking-[-0.02em]">Options</h1>}
          {(load.state !== 'ready' || load.items.some(o => o.sample)) && <SampleTag />}
        </div>
        <ThemeToggle dark={dark} />
      </div>

      <Guidance />

      <div role="radiogroup" aria-label="Category" className="pf-noscroll -mx-1 flex gap-1 overflow-x-auto rounded-full p-1" style={{ background: 'var(--pf-seg)' }}>
        {cats.map(c => (
          <motion.button key={c.id} type="button" role="radio" aria-checked={cat === c.id} whileTap={{ scale: 0.97 }} onClick={() => catStore.set(c.id)}
            className={`pf-focus relative min-h-11 shrink-0 rounded-full px-4 text-[14px] font-semibold ${cat === c.id ? 'pf-ink' : 'pf-ink2'}`}>
            {cat === c.id && <motion.span layoutId="op-cat" transition={detent} aria-hidden className="absolute inset-0 rounded-full border pf-hair" style={{ background: 'var(--pf-seg-on)' }} />}
            <span className="relative">{c.label}</span>
          </motion.button>
        ))}
      </div>

      <label className="pf-chip pf-focus-within relative flex min-h-11 items-center gap-2 rounded-full px-4">
        <Search size={16} aria-hidden className="pf-ink2 shrink-0" />
        <span className="sr-only">Search options</span>
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={`Search ${cats.find(c => c.id === cat)?.label.toLowerCase() ?? 'options'}: provider, “no SSN”, I-20…`}
          enterKeyHint="search" className="pf-ink min-h-11 w-full min-w-0 bg-transparent text-[16px] outline-none placeholder:text-[color:var(--pf-ink3,#8e8e93)]" />
      </label>

      <div role="group" aria-label="Filters" className="pf-noscroll -mx-1 flex items-center gap-2 overflow-x-auto px-1 py-0.5 sm:flex-wrap [&>*]:shrink-0">
        <label className="pf-chip relative inline-flex min-h-11 items-center rounded-full pl-4 pr-2 text-[15px] font-medium">
          <span className="sr-only">Budget per month</span>
          <select value={f.budgetMax ?? ''} onChange={e => setF({ budgetMax: e.target.value === '' ? null : Number(e.target.value) })}
            className="pf-ink pf-focus min-h-11 appearance-none bg-transparent pr-6 outline-none">
            <option value="">Any budget</option>
            {BUDGETS[cat].map(b => <option key={b} value={b}>{b === 0 ? 'Free only' : `Up to ${money(b)}/mo`}</option>)}
          </select>
          <ChevronDown size={15} aria-hidden className="pf-ink2 pointer-events-none absolute right-3" />
        </label>
        <Pill on={f.noSsn} onClick={() => setF({ noSsn: !f.noSsn })}>No SSN</Pill>
        <Pill on={f.noGuarantor} onClick={() => setF({ noGuarantor: !f.noGuarantor })}>No guarantor</Pill>
        <Pill on={f.noCredit} onClick={() => setF({ noCredit: !f.noCredit })}>No credit check</Pill>
        {TAGS.map(t => <Pill key={t} on={f.tags.includes(t)} onClick={() => setF({ tags: f.tags.includes(t) ? f.tags.filter(x => x !== t) : [...f.tags, t] })}>{TAG_LABEL[t]}</Pill>)}
      </div>

      {load.state === 'loading' && <div aria-busy="true" aria-label="Loading options" className="grid gap-3">{[0, 1, 2].map(i => <div key={i} className="pf-group h-48 rounded-2xl" />)}</div>}
      {load.state === 'error' && (
        <div role="alert" className="pf-group flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
          <p className="pf-ink text-[15px]">Couldn’t load options. Check your connection and try again.</p>
          <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={() => setAttempt(a => a + 1)} className="pf-primary pf-focus min-h-11 rounded-full px-4 text-[15px] font-semibold">Try again</motion.button>
        </div>
      )}
      {load.state === 'ready' && <>
        <div className="flex min-h-11 items-center justify-between gap-2">
          <p className="pf-ink2 text-[14px]" aria-live="polite"><span className="pf-ink font-semibold tabular-nums">{shown.length}</span> of <span className="tabular-nums">{load.items.length}</span> · lowest cost first</p>
          {n > 0 && <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={reset} className="pf-ink pf-focus min-h-11 rounded-full px-3 text-[14px] font-semibold underline underline-offset-4">Reset filters</motion.button>}
        </div>
        {shown.length ? (
          <ul aria-label="Options" className="grid gap-3">
            {shown.map(o => <li key={o.id}><OptionCard o={o} comparing={compare.includes(o.id)} canCompare={compare.length < MAX_COMPARE} onCompare={() => toggleCompare(o.id)} /></li>)}
          </ul>
        ) : (
          <div className="pf-group grid justify-items-center gap-2 rounded-2xl p-8 text-center">
            <p className="pf-ink text-[16px] font-semibold">No options match</p>
            <p className="pf-ink2 text-[14px]">{load.items.length ? q.trim() ? `Nothing matches “${q.trim()}”. Try another word or fewer filters.` : 'Try fewer filters.' : 'Nothing listed in this category yet.'}</p>
            {n > 0 && <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={reset} className="pf-primary pf-focus mt-1 min-h-11 rounded-full px-4 text-[15px] font-semibold">Reset filters</motion.button>}
          </div>
        )}
      </>}

      {picked.length >= 2 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 lg:bottom-6">
          <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={() => setSheet(true)} initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={detent}
            className="pf-primary pf-focus pointer-events-auto inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-[15px] font-semibold shadow-xl">
            <Scale size={17} aria-hidden />Compare <span className="tabular-nums">({picked.length})</span>
          </motion.button>
        </div>
      )}
      <ProfileSheet open={sheet && picked.length >= 2} title="Compare" onCancel={() => setSheet(false)} onDone={() => setSheet(false)}>
        <CompareTable items={picked} />
      </ProfileSheet>
    </div>
  );
}
