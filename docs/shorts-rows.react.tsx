/**
 * Feed → "Shorts and Reels" as four category rows tailored to one college: React 18 + Tailwind 3 reference (Nov 10, 2026).
 * The live prototype implements the same in caravan-feed.js (categorizedShorts, shortRecord, queryShorts, refreshRow).
 *
 * Data: the feed server function takes { collegeId, categories, day } on the daily load and { collegeId, category, refresh: true }
 * for one row's Refresh; it returns ShortVideo records. `lastUpdated` is when the server last re-pulled YouTube Shorts,
 * Instagram Reels and TikToks tagged for that college (once a day); `publishedAt` is the clip's own date.
 *
 * Overlay contrast holds over any thumbnail (worst case: pure white image): category pill slate-50 on slate-900/86 11.3:1,
 * date and views on black/72 8.4–9.2:1, "Updated today" emerald-50 on emerald-800 7.3:1, college pill amber-950 on amber-200 11.7:1,
 * handle (white over the bottom shade) 5.7:1. Row header on the dark page: title white 17.7:1, subtitle gray-400 7.0:1.
 */
import { useMemo, useState } from 'react';

export type ShortCategory = 'visa' | 'admissions' | 'aid' | 'life';
export interface ShortVideo {
  id: string; url: string; platform: 'youtube' | 'instagram' | 'tiktok';
  title: string; handle: string; thumb: string; views: number; likes?: number;
  collegeId: string | null;          // e.g. 'georgia-institute-of-technology'; null = general (any international student)
  category: ShortCategory;
  publishedAt: string;               // ISO
  lastUpdated: string;               // ISO, server refresh time
}
export interface College { id: string; name: string; short: string }

export const CATEGORIES: { id: ShortCategory; icon: string; title: string; pill: string }[] = [
  { id: 'visa', icon: '🌐', title: 'Immigration & Visa Guidance', pill: 'Visa' },
  { id: 'admissions', icon: '🎓', title: 'Admissions & Application Insights', pill: 'Admissions' },
  { id: 'aid', icon: '💰', title: 'Scholarships & Financial Aid', pill: 'Aid' },
  { id: 'life', icon: '🐝', title: 'Student Life & Campus Culture', pill: 'Campus life' },
];

/** Same filter the server applies for these parameters: the college's own clips first, then general ones; other colleges never. */
export function queryShorts(all: ShortVideo[], q: { collegeId: string; category: ShortCategory }) {
  const inCat = all.filter((v) => v.category === q.category);
  return [...inCat.filter((v) => v.collegeId === q.collegeId), ...inCat.filter((v) => v.collegeId === null)];
}

/** Fetch for the daily load or a single row's refresh. Replace with your client (e.g. supabase.functions.invoke('feed', ...)). */
export async function fetchShorts(params: { collegeId: string; category?: ShortCategory; refresh?: boolean }): Promise<ShortVideo[]> {
  const body = params.category
    ? { collegeId: params.collegeId, category: params.category, refresh: !!params.refresh, shortsOnly: true }
    : { collegeId: params.collegeId, categories: CATEGORIES.map((c) => c.id), day: new Date().toISOString().slice(0, 10) };
  const res = await fetch('/functions/v1/feed', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error('feed ' + res.status);
  const data = (await res.json()) as { videos?: ShortVideo[] };
  return data.videos ?? [];
}

const num = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n));
export function dayLabel(iso: string) {
  const d = new Date(iso); if (!(d.getTime() > 0)) return '';
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return days <= 0 ? 'Updated today' : days === 1 ? 'Yesterday' : days < 7 ? `${days}d ago` : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function ShortCard({ v, college, pill, onOpen }: { v: ShortVideo; college: College; pill: string; onOpen: (v: ShortVideo) => void }) {
  const when = dayLabel(v.publishedAt);
  const mine = v.collegeId === college.id;
  return (
    <article role="listitem" className="flex min-w-0 snap-start flex-col gap-1.5">
      <button type="button" onClick={() => onOpen(v)}
        aria-label={`Play ${v.title}${v.handle ? `, from ${v.handle}` : ''}${mine ? `, about ${college.short}` : ''}${when ? `, ${when}` : ''}`}
        className="group relative block aspect-[9/16] w-full overflow-hidden rounded-2xl bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200">
        <img src={v.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.55)_0,transparent_30%,transparent_55%,rgba(0,0,0,.78)_100%)]" />
        <span aria-hidden="true" className="absolute inset-x-2 top-2 flex flex-wrap gap-1">
          {mine && <span className="rounded-full bg-amber-200 px-1.5 text-[11px] font-bold leading-[1.5] text-amber-950">★ {college.short}</span>}
          <span className="rounded-full border border-white/20 bg-slate-900/[.86] px-1.5 text-[11px] font-bold leading-[1.5] text-slate-50">★ {pill}</span>
        </span>
        {when && <span aria-hidden="true" className={`absolute right-2 top-[52px] rounded-full px-1.5 text-[11px] font-semibold ${when === 'Updated today' ? 'bg-emerald-800 text-emerald-50' : 'bg-black/70 text-gray-100'}`}>{when}</span>}
        <span aria-hidden="true" className="absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-amber-200/90 text-gray-950 transition-transform group-hover:scale-105">▶</span>
        <span aria-hidden="true" className="absolute inset-x-2 bottom-2 flex flex-col items-start gap-0.5">
          {v.handle && <span className="max-w-full truncate text-xs font-bold text-white [text-shadow:0_1px_2px_rgba(0,0,0,.6)]">{v.handle}</span>}
          {!!v.views && <span className="rounded-full bg-black/70 px-2 text-[11.5px] font-semibold text-white">{num(v.views)} views</span>}
        </span>
      </button>
      <span className="line-clamp-2 text-[13.5px] leading-snug text-gray-200">{v.title}</span>
    </article>
  );
}

function CategoryRow({ cat, items, college, lastUpdated, onOpen, onRefresh }: {
  cat: (typeof CATEGORIES)[number]; items: ShortVideo[]; college: College; lastUpdated: string;
  onOpen: (v: ShortVideo) => void; onRefresh: () => Promise<number>;   // resolves to how many new clips came in
}) {
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const mineN = items.filter((v) => v.collegeId === college.id).length;
  const icon = cat.id === 'life' && college.id !== 'georgia-institute-of-technology' ? '🏫' : cat.icon;
  const hid = `row-${cat.id}`;
  const refresh = async () => {
    setBusy(true); setNote('');
    try { const n = await onRefresh(); setNote(n ? `${n} new` : 'Up to date'); } catch { setNote('Couldn’t refresh right now. Try again in a minute.'); }
    setBusy(false);
  };
  return (
    <section aria-labelledby={hid} className="mt-5 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-full border border-gray-700 bg-gray-800 text-lg">{icon}</span>
        <div className="min-w-[220px] flex-1">
          <h3 id={hid} className="m-0 text-[17px] font-bold leading-tight text-white">{cat.title}</h3>
          <span className="text-[12.5px] text-gray-400">
            {mineN ? `${mineN} about ${college.short} · ` : ''}{items.length} videos{lastUpdated ? ` · updated ${dayLabel(lastUpdated).replace('Updated today', 'today')}` : ''}
          </span>
        </div>
        <div className="flex flex-none gap-1.5">
          <button type="button" aria-pressed={all} onClick={() => setAll((a) => !a)} className="min-h-8 rounded-full border border-gray-600 px-3 text-[13px] font-semibold text-gray-100 hover:bg-gray-800">{all ? 'Show less' : 'View all'}</button>
          <button type="button" disabled={busy} onClick={refresh} aria-label={`Refresh ${cat.title}`} className="min-h-8 rounded-full border border-gray-600 px-3 text-[13px] font-semibold text-gray-100 hover:bg-gray-800 disabled:opacity-60">
            <span aria-hidden="true">↻ </span>{busy ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>
      {note && <p role="status" className="m-0 text-[13px] text-gray-400">{note}</p>}
      <div role="list" aria-label={cat.title} tabIndex={all ? undefined : 0}
        className={all ? 'grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]'
          : 'grid snap-x snap-proximity auto-cols-[min(42vw,180px)] grid-flow-col gap-3 overflow-x-auto overscroll-x-contain pb-2.5 [scrollbar-color:#4B5563_transparent] [scrollbar-width:thin] sm:auto-cols-[clamp(150px,17vw,196px)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200 [&::-webkit-scrollbar-thumb]:rounded-lg [&::-webkit-scrollbar-thumb]:bg-gray-600 [&::-webkit-scrollbar]:h-2'}>
        {(all ? items.slice(0, 60) : items.slice(0, 20)).map((v) => <ShortCard key={v.id} v={v} college={college} pill={cat.pill} onOpen={onOpen} />)}
      </div>
    </section>
  );
}

export function ShortsRows({ videos, college, lastUpdated, onOpen, onRefresh }: {
  videos: ShortVideo[]; college: College; lastUpdated: string;
  onOpen: (v: ShortVideo) => void;                         // modal player, or the video's own page
  onRefresh: (category: ShortCategory) => Promise<number>;
}) {
  const rows = useMemo(() => CATEGORIES.map((cat) => ({ cat, items: queryShorts(videos, { collegeId: college.id, category: cat.id }) }))
    .filter((r) => r.items.length), [videos, college.id]);
  return (
    <section aria-label="Shorts and Reels" className="flex flex-col gap-1.5">
      <h2 className="m-0 text-2xl font-bold text-white">Shorts and Reels</h2>
      <span className="text-sm text-gray-400">For {college.short}: its own videos first (★ {college.short}), then ones for every international student.</span>
      {rows.map(({ cat, items }) => <CategoryRow key={cat.id} cat={cat} items={items} college={college} lastUpdated={lastUpdated} onOpen={onOpen} onRefresh={() => onRefresh(cat.id)} />)}
    </section>
  );
}
