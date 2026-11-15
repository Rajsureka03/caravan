/**
 * Caravan job card: sponsored-visa badges. React 18 + Tailwind 3 reference (Nov 10, 2026).
 * The live app implements the same rules in caravan-jobs.js (visaPills, paletteFor, tuneVisa).
 *
 * 1. Hide what the role doesn't support: only visas with status 'yes' render ('typ' = generally allowed but unstated,
 *    'no' = not indicated; both stay off the card).
 * 2. Contrast from the real background: measure the card's computed background, pick the badge fill with the most
 *    contrast against it (>= 3:1 for the shape) and the text with >= 4.5:1 on that fill (WCAG AA). If no fill reaches
 *    3:1, outline the badge in black or white, whichever stands out. Re-measure when the theme changes.
 * 3. Order: sponsored visas first, farthest left, before location / work type / salary.
 * 4. Emphasis: solid pill, bold label, check mark; "10+" when the employer filed 10+ entry-level H-1Bs.
 * Plus a sponsorship filter: show only jobs that support every selected visa.
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';

// ---------- data ----------
export type VisaKey = 'f1' | 'opt' | 'cpt' | 'h1b';
export type VisaState = 'yes' | 'typ' | 'no';
export interface Job {
  id: string; title: string; company: string; location?: string; workType?: string; salary?: string; postedAgo?: string;
  visa: Record<VisaKey, VisaState>;            // from the posting text + DOL H-1B records
  h1bEntryFilings?: number;                     // entry-level H-1B filings in the last 2 years
  evidence?: string;                            // e.g. "514 entry-level H-1B filings in 2 yrs"
}
export const VISAS: { key: VisaKey; label: string; why: string }[] = [
  { key: 'f1', label: 'F-1', why: 'the posting says it sponsors or accepts OPT/CPT' },
  { key: 'opt', label: 'OPT', why: 'the posting mentions OPT' },
  { key: 'cpt', label: 'CPT', why: 'the posting mentions CPT' },
  { key: 'h1b', label: 'H-1B', why: 'DOL-certified H-1B filings on record' },
];
/** Only the visas this role actively supports, in a fixed order. */
export const sponsoredVisas = (job: Job) => VISAS.filter((v) => job.visa[v.key] === 'yes');
/** Sponsorship filter: a job passes if it supports every selected visa. */
export const passesVisaFilter = (job: Job, selected: Set<VisaKey>) => [...selected].every((k) => job.visa[k] === 'yes');

// ---------- contrast (WCAG 2.x relative luminance) ----------
type RGB = { r: number; g: number; b: number; a: number };
const hex = (h: string): RGB => ({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16), a: 1 });
const parse = (c: string): RGB | null => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
const lum = ({ r, g, b }: RGB) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
export const contrast = (a: RGB, b: RGB) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const over = (top: RGB, under: RGB): RGB => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });

/** The colour actually behind `node`: composite translucent backgrounds up to the first opaque one. */
export function effectiveBackground(node: Element): RGB {
  const layers: RGB[] = [];
  for (let n: Element | null = node; n; n = n.parentElement) {
    const c = parse(getComputedStyle(n).backgroundColor);
    if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
  }
  let base = layers.at(-1)?.a === 1 ? layers.pop()! : hex('#FFFFFF');
  for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base);
  return base;
}
const FILLS = ['#A7F3D0', '#6EE7B7', '#34D399', '#059669', '#047857', '#065F46'];   // green = "yes" across Caravan
const INKS = ['#000000', '#052E1C', '#FFFFFF'];
const NOTES = ['#F9FAFB', '#D1D5DB', '#9CA3AF', '#57534E', '#3F3F46', '#1F2937'];
export interface BadgePalette { fill: string; ink: string; ring: string; note: string; ratios: { text: number; shape: number; note: number } }
export function paletteFor(bg: RGB): BadgePalette {
  const fill = FILLS.map((h) => ({ h, r: contrast(hex(h), bg) })).sort((a, b) => b.r - a.r)[0];
  const ink = INKS.map((h) => ({ h, r: contrast(hex(h), hex(fill.h)) })).sort((a, b) => b.r - a.r)[0];
  const notes = NOTES.map((h) => ({ h, r: contrast(hex(h), bg) }));
  const note = notes.filter((n) => n.r >= 4.5).sort((a, b) => a.r - b.r)[0] ?? notes.sort((a, b) => b.r - a.r)[0];   // softest grey that still passes
  const ring = fill.r >= 3 ? 'transparent' : contrast(hex('#000000'), bg) >= contrast(hex('#FFFFFF'), bg) ? '#000000' : '#FFFFFF';
  return { fill: fill.h, ink: ink.h, ring, note: note.h, ratios: { text: ink.r, shape: fill.r, note: note.r } };
}
/** Measures the element's background after layout and again whenever the theme / colours on <html> change. */
export function useContrastPalette<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [pal, setPal] = useState<BadgePalette | null>(null);
  const measure = useCallback(() => { if (ref.current) setPal(paletteFor(effectiveBackground(ref.current))); }, []);
  useLayoutEffect(() => {
    measure();
    const mo = new MutationObserver(() => setTimeout(measure, 60));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-tone'] });
    const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener('change', measure);
    return () => { mo.disconnect(); mq.removeEventListener('change', measure); };
  }, [measure]);
  return { ref, pal };
}

// ---------- components ----------
export function VisaBadges({ job, pal }: { job: Job; pal: BadgePalette | null }) {
  const visas = sponsoredVisas(job);
  if (!visas.length) return null;
  return (
    <ul aria-label="Visas this role supports" className="contents">
      {visas.map((v) => (
        <li key={v.key} title={`${v.label} supported: ${v.why}`}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border-[1.5px] py-[3px] pl-[7px] pr-2.5 text-[12.5px] font-bold leading-snug tracking-[.01em] shadow-sm forced-colors:border-[HighlightText] forced-colors:bg-[Highlight] forced-colors:text-[HighlightText]"
          style={pal ? { background: pal.fill, color: pal.ink, borderColor: pal.ring } : { background: '#047857', color: '#fff', borderColor: 'transparent' }}>
          <svg aria-hidden viewBox="0 0 16 16" className="h-[13px] w-[13px]" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5l3 3 6-7" /></svg>
          {v.label}{v.key === 'h1b' && (job.h1bEntryFilings ?? 0) >= 10 ? ' · 10+' : ''}
          <span className="sr-only"> supported: {v.why}</span>
        </li>
      ))}
    </ul>
  );
}

export function JobCard({ job, onOpen }: { job: Job; onOpen: (id: string) => void }) {
  const { ref, pal } = useContrastPalette<HTMLElement>();
  const meta = 'inline-flex items-center gap-1 rounded-md bg-black/5 px-2 py-[3px] text-xs font-medium dark:bg-white/10';
  return (
    <article ref={ref} className="flex flex-col gap-2 rounded-2xl border border-black/10 bg-white p-3.5 dark:border-white/10 dark:bg-gray-900">
      <div className="text-sm"><b>{job.company}</b>{job.postedAgo && <span className="opacity-70"> · {job.postedAgo}</span>}</div>
      <button type="button" onClick={() => onOpen(job.id)} className="text-left text-[17px] font-semibold leading-snug hover:underline">{job.title}</button>
      {/* Sponsored visas first (farthest left), then location, work type, salary */}
      <div className="flex flex-wrap gap-1.5">
        <VisaBadges job={job} pal={pal} />
        {job.location && <span className={meta}>📍 {job.location}</span>}
        {job.workType && <span className={meta}>{job.workType}</span>}
        {job.salary && <span className={meta}>{job.salary}</span>}
      </div>
      {job.evidence && <p className="mt-auto border-t border-black/10 pt-2 text-xs dark:border-white/10" style={pal ? { color: pal.note } : undefined}>{job.evidence}</p>}
    </article>
  );
}

/** Sponsorship filter + grid. */
export function JobBoard({ jobs, onOpen }: { jobs: Job[]; onOpen: (id: string) => void }) {
  const [sel, setSel] = useState<Set<VisaKey>>(new Set());
  const counts = useMemo(() => Object.fromEntries(VISAS.map((v) => [v.key, jobs.filter((j) => j.visa[v.key] === 'yes').length])), [jobs]);
  const shown = useMemo(() => jobs.filter((j) => passesVisaFilter(j, sel)), [jobs, sel]);
  const toggle = (k: VisaKey) => setSel((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  return (
    <section aria-label="Jobs">
      <div role="group" aria-label="Show jobs that sponsor" className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-wider opacity-70">Sponsors</span>
        {VISAS.map((v) => (
          <button key={v.key} type="button" aria-pressed={sel.has(v.key)} onClick={() => toggle(v.key)}
            className="rounded-full border border-gray-400 px-3 py-1 text-sm font-semibold transition aria-pressed:border-emerald-700 aria-pressed:bg-emerald-700 aria-pressed:text-white">
            {v.label} <span className="tabular-nums opacity-80">{counts[v.key].toLocaleString()}</span>
          </button>
        ))}
        <span aria-live="polite" className="ml-auto text-sm opacity-80">{shown.length.toLocaleString()} jobs</span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">{shown.map((j) => <JobCard key={j.id} job={j} onOpen={onOpen} />)}</div>
    </section>
  );
}
