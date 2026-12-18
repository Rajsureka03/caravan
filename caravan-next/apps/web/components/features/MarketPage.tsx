'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, BookmarkCheck, ImagePlus, MessageCircle, Plus, X } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useShell } from '@/components/shell/Shell';
import { useToast } from '@/components/shell/Toast';
import { useAsync } from '@/lib/hooks';
import { useSession } from '@/lib/auth';
import { useSaved } from '@/lib/saved';
import { ago, rpc, sayError, select, shrinkPhoto, upload } from '@/lib/sb';
import { Empty, LinkBtn, MessageSheet, PageHeader, SearchField } from './common';
import { MessagesSwitch } from '@/components/nav/MessagesSwitch';
import { CampusScopePill } from './CampusScopePill';
import { atCampus, showAllCampuses, useCampusScope } from '@/lib/campusScope';
import { campusLabel } from '@/lib/campuses';
import { ASK_FILTER_EVENT, readAskParams, type AskFilterDetail } from '@/lib/askFilter';
import { publishResults } from '@/lib/askResults';

/** The main app's listing categories and conditions (src.html LCATS / LCOND), so listings read the same in both. */
export const CATS: [string, string][] = [['furniture', 'Furniture'], ['kitchen', 'Kitchen'], ['bedding', 'Bed & bedding'], ['clothes', 'Clothes & winter gear'],
  ['bikes', 'Bikes & getting around'], ['electronics', 'Computers & tech'], ['books', 'Textbooks & study'], ['food', 'Food'], ['housing', 'Apartments & housing'], ['other', 'Something else']];
export const CONDS = ['New', 'Like new', 'Good', 'Fair'];
export const catLabel = (k?: string) => CATS.find(c => c[0] === k)?.[1] ?? 'Something else';

export interface Media { id: string; type: string; url: string }
export interface Listing {
  id: string; seller_id: string; seller_first: string | null; kind: string; school: string | null; title: string; description: string | null;
  price_cents: number; details: { cat?: string; cond?: string; area?: string; free?: boolean } | null; media: Media[] | null; status: string; created_at: string;
}
const COLS = 'id,seller_id,seller_first,kind,school,title,description,price_cents,details,media,status,created_at';
export const price = (l: Listing) => l.price_cents <= 0 || l.details?.free ? 'Free' : `$${(l.price_cents / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
export const photo = (l: Listing) => (l.media ?? []).find(m => m.type === 'image')?.url;
const STATUS: Record<string, string> = { pending: 'In review', live: 'Live', rejected: 'Not approved', sold: 'Sold', reserved: 'Reserved', paused: 'Paused' };

/** Live listings (anyone may read them), newest first; signed in, the member's own listings of any status are added. */
export async function loadListings(uid: string | null) {
  const live = await select<Listing[]>(`market_listings?status=eq.live&select=${COLS}&order=created_at.desc&limit=200`);
  const mine = uid ? await select<Listing[]>(`market_listings?seller_id=eq.${uid}&select=${COLS}&order=created_at.desc`, true).catch(() => []) : [];
  return { live, mine };
}

type Sort = 'new' | 'low' | 'high';

/**
 * Marketplace (Dec 14, 2026 migration): the same listings as the main Caravan app (public.market_listings). Selling goes
 * through submit_listing, so every listing waits for the Caravan team's review before anyone else sees it.
 * Messaging a seller uses send_message, which the database allows for sellers of live listings.
 */
export function MarketPage({ compact = false, initialQuery = '', bare = false }: { compact?: boolean; /** words from a workspace prompt (Dec 15, 2026) */ initialQuery?: string; /** no header, search field or category chips: the workspace's search box asks */ bare?: boolean }) {
  const session = useSession(), shell = useShell(), toast = useToast(), saved = useSaved();
  const res = useAsync(() => loadListings(session?.user.id ?? null), [session?.user.id]);
  const [q, setQ] = useState(initialQuery), [cat, setCat] = useState(''), [sort, setSort] = useState<Sort>('new');
  const [open, setOpen] = useState<Listing | null>(null), [msg, setMsg] = useState<Listing | null>(null), [sell, setSell] = useState(false);
  // Dec 15, 2026: the full Marketplace shows one campus (profile, or location after a tap); the small copies in chat answers don't.
  const cscope = useCampusScope(), campus = compact ? null : cscope.campus;
  const all = res.data?.live ?? [], mine = res.data?.mine ?? [];
  const live = useMemo(() => campus ? all.filter(l => atCampus(campus, { school: l.school })) : all, [all, campus]);
  const words = q.toLowerCase().split(/\s+/).filter(w => w.length > 1);
  const shown = useMemo(() => live
    .filter(l => (!cat || (l.details?.cat ?? 'other') === cat) && words.every(w => `${l.title} ${l.description ?? ''} ${l.details?.area ?? ''} ${catLabel(l.details?.cat)}`.toLowerCase().includes(w)))
    .sort((a, b) => sort === 'low' ? a.price_cents - b.price_cents : sort === 'high' ? b.price_cents - a.price_cents : Date.parse(b.created_at) - Date.parse(a.created_at)),
  [live, cat, sort, words.join(' ')]); // eslint-disable-line react-hooks/exhaustive-deps
  const cats = CATS.filter(c => live.some(l => (l.details?.cat ?? 'other') === c[0]));
  // Full page (Dec 16, 2026): no category row or sort menu; Ask Caravan sets them (?q, ?cat, ?sort). Chat's copy keeps its controls.
  const page = !compact && !bare;
  useEffect(() => {
    if (!page) return;
    const apply = (p: Record<string, string>) => { setQ(p.q ?? ''); setCat(p.cat ?? ''); setSort(p.sort === 'low' || p.sort === 'high' ? p.sort : 'new'); };
    const init = readAskParams('market'); if (Object.keys(init).length) apply(init);
    const on = (e: Event) => { const d = (e as CustomEvent<AskFilterDetail>).detail; if (d?.section === 'market') apply(d.params); };
    window.addEventListener(ASK_FILTER_EVENT, on);
    return () => window.removeEventListener(ASK_FILTER_EVENT, on);
  }, [page]);
  useEffect(() => {
    if (!page) return;
    publishResults({ section: 'market', loading: res.loading, count: shown.length, total: live.length,
      items: shown.slice(0, 5).map(l => ({ id: l.id, title: `${l.title} · ${price(l)}`, sub: [l.details?.cond, l.details?.area, l.seller_first].filter(Boolean).join(' · ') })) });
  }, [page, shown, live.length, res.loading]);
  const startSell = () => session ? setSell(true) : shell.openSignIn();
  const message = (l: Listing) => { if (!session) { shell.openSignIn(); return; } setOpen(null); setMsg(l); };

  return (
    <div className={compact ? 'grid min-w-0 gap-3' : 'mx-auto grid w-full max-w-5xl gap-4'}>
      {!compact && !bare && (
        <PageHeader title="Marketplace" intro="Furniture, kitchen basics, bikes and rooms from Caravan members. New listings appear once the Caravan team has reviewed them." switcher={<MessagesSwitch current="market" />}>
          <button type="button" onClick={startSell} className="btn-primary h-11 px-5"><Plus size={18} aria-hidden />Sell something</button>
        </PageHeader>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!bare && <SearchField value={q} onChange={setQ} label="Search listings" placeholder="Search listings, like “desk” or “bike”" />}
        {!page && <>
          <label className="sr-only" htmlFor="mk-sort">Sort</label>
          <select id="mk-sort" value={sort} onChange={e => setSort(e.target.value as Sort)} className="field h-11 rounded-full px-4 text-sm">
            <option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option>
          </select>
        </>}
      </div>
      {!compact && <CampusScopePill scope={cscope} />}
      {page && (cat || sort !== 'new') && (
        <p className="text-sm text-ink-soft" aria-live="polite">
          {cat ? catLabel(cat) : 'All categories'} · {sort === 'low' ? 'Price: low to high' : sort === 'high' ? 'Price: high to low' : 'Newest'} ·{' '}
          <button type="button" onClick={() => { setCat(''); setSort('new'); }} className="min-h-11 font-medium text-ink underline decoration-white/30 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Clear filters</button>
        </p>
      )}
      {cats.length > 1 && compact && !bare && (
        <div role="group" aria-label="Category" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Chip on={!cat} onClick={() => setCat('')}>All <span className="tabular-nums">{live.length}</span></Chip>
          {cats.map(([k, l]) => <Chip key={k} on={cat === k} onClick={() => setCat(cat === k ? '' : k)}>{l}</Chip>)}
        </div>
      )}
      {res.loading && !res.data ? <Skeleton rows={3} /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
        <>
          {shown.length ? (
            <ul aria-label="Listings" className={`grid gap-3 ${compact ? '' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
              {shown.slice(0, compact ? 3 : 60).map(l => (
                <li key={l.id}>
                  <button type="button" onClick={() => setOpen(l)} className="glass-card glass-card-lift grid w-full grid-cols-[88px_1fr] gap-3 rounded-xl2 p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                    <span className="aspect-square overflow-hidden rounded-xl bg-white/[0.04]">{photo(l) ? <img src={photo(l)} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}</span>
                    <span className="grid min-w-0 content-start gap-0.5">
                      <span className="text-[17px] font-semibold tabular-nums text-ink">{price(l)}</span>
                      <span className="line-clamp-2 text-[15px] text-ink">{l.title}</span>
                      <span className="text-[13px] text-ink-faint">{[l.details?.cond, l.details?.area].filter(Boolean).join(' · ') || catLabel(l.details?.cat)}</span>
                      <span className="text-[13px] text-ink-faint">{l.seller_first || 'A member'} · {ago(l.created_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : campus && !live.length && all.length ? <Empty action={<LinkBtn onClick={showAllCampuses}>Show all campuses</LinkBtn>}>No listings at {campusLabel(campus)} yet.</Empty>
          : <Empty action={!compact ? <LinkBtn onClick={startSell}>Sell something</LinkBtn> : undefined}>{live.length ? 'No listings match these filters.' : 'No listings yet. Be the first to sell something.'}</Empty>}
          {!compact && session && mine.length > 0 && (
            <section aria-labelledby="mk-mine" className="grid gap-2 pt-2">
              <h2 id="mk-mine" className="text-[17px] font-semibold text-ink">Your listings</h2>
              <ul className="grid gap-2">
                {mine.map(l => (
                  <li key={l.id} className="glass-card flex items-center gap-3 rounded-xl2 px-4 py-3">
                    <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{l.title}</span>
                    <span className="text-sm tabular-nums text-ink-soft">{price(l)}</span>
                    <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-[13px] text-ink-soft">{STATUS[l.status] ?? l.status}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[13px] text-ink-faint">Edit, reserve or mark items sold in the main Caravan app.</p>
            </section>
          )}
        </>
      )}

      <GlassSheet open={!!open} onClose={() => setOpen(null)} title={open?.title ?? ''} description={open ? `${price(open)} · ${catLabel(open.details?.cat)}` : undefined}
        footer={open && (open.seller_id === session?.user.id
          ? <p className="text-sm text-ink-soft">This is your listing ({STATUS[open.status] ?? open.status}).</p>
          : <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-secondary h-11 px-4" onClick={() => { const on = saved.toggle({ kind: 'listing', id: open.id, title: open.title, meta: price(open), href: '/market/' }); toast(on ? 'Saved.' : 'Removed from Saved.'); }}>
                {saved.has('listing', open.id) ? <BookmarkCheck size={18} aria-hidden /> : <Bookmark size={18} aria-hidden />}{saved.has('listing', open.id) ? 'Saved' : 'Save'}
              </button>
              <button type="button" className="btn-primary h-11 px-5" onClick={() => message(open)}><MessageCircle size={18} aria-hidden />Message {open.seller_first || 'seller'}</button>
            </div>)}>
        {open && (
          <div className="grid gap-3">
            {(open.media ?? []).filter(m => m.type === 'image').length > 0 && (
              <div className="flex snap-x gap-2 overflow-x-auto pb-1">
                {(open.media ?? []).filter(m => m.type === 'image').map((m, i) => <img key={m.id} src={m.url} alt={`${open.title}, photo ${i + 1}`} className="h-56 w-auto max-w-full snap-start rounded-xl object-cover" />)}
              </div>
            )}
            <dl className="grid grid-cols-[6rem_1fr] gap-x-3 gap-y-1 text-[15px]">
              <dt className="text-ink-faint">Condition</dt><dd className="text-ink">{open.details?.cond || 'Not specified'}</dd>
              <dt className="text-ink-faint">Pickup</dt><dd className="text-ink">{open.details?.area || 'Not specified'}</dd>
              <dt className="text-ink-faint">Seller</dt><dd className="text-ink">{open.seller_first || 'A Caravan member'}{open.school ? ` · ${open.school}` : ''}</dd>
              <dt className="text-ink-faint">Listed</dt><dd className="text-ink">{ago(open.created_at)}</dd>
            </dl>
            {open.description && <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink-soft">{open.description}</p>}
            <p className="text-[13px] text-ink-faint">Meet in a public place and check the item before paying.</p>
          </div>
        )}
      </GlassSheet>
      <MessageSheet open={!!msg} onClose={() => setMsg(null)} to={msg ? { id: msg.seller_id, name: msg.seller_first || 'the seller' } : null}
        draft={msg ? `Hi! Is your “${msg.title}” (${price(msg)}) still available?` : ''} />
      <SellSheet open={sell} onClose={() => setSell(false)} onDone={() => { setSell(false); res.reload(); }} />
    </div>
  );
}

export interface SellFields { title: string; price: string; free: boolean; cat: string; cond: string; desc: string; area: string }
/** What's missing before a listing can go to review (the same rules as the database). */
export const sellProblem = (files: File[], f: SellFields) => !files.length ? 'Add at least one photo.' : f.title.trim().length < 3 ? 'Give it a title (3 or more letters).'
  : !f.free && !(Number(f.price) > 0) ? 'Add a price, or mark it free.' : !f.cat ? 'Choose a category.' : f.desc.trim().length < 15 ? 'Describe it in a sentence or two (15 or more letters).' : '';
/** Uploads the photos and sends the listing to the review queue through submit_listing. */
export async function submitListing(session: NonNullable<ReturnType<typeof useSession>>, files: File[], f: SellFields, progress: (s: string) => void) {
  const stamp = Date.now().toString(36), media: Media[] = [];
  for (let i = 0; i < files.length; i++) {
    progress(files.length > 1 ? `Uploading photo ${i + 1} of ${files.length}…` : 'Uploading photo…');
    const path = `${session.user.id}/${stamp}${i ? '-' + i : ''}.jpg`;
    media.push({ id: path, type: 'image', url: await upload('market-media', path, await shrinkPhoto(files[i]!)) });
  }
  progress('Submitting…');
  await rpc('submit_listing', { p: { kind: 'item', title: f.title.trim(), description: f.desc.trim(), price_cents: f.free ? 0 : Math.round(Number(f.price) * 100),
    seller_first: session.profile?.first_name ?? '', media, details: { cat: f.cat, cond: f.cond, area: f.area.trim(), free: f.free, source_mode: 'member' } } });
}

/** Sell: photos (required), title, price or Free, category, condition, description, pickup area → submit_listing (review queue). */
function SellSheet({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const session = useSession(), toast = useToast();
  const [files, setFiles] = useState<File[]>([]), [f, setF] = useState({ title: '', price: '', free: false, cat: '', cond: 'Good', desc: '', area: '' });
  const [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const pick = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f, v: string | boolean) => setF(x => ({ ...x, [k]: v }));
  const problem = sellProblem(files, f);
  const submit = async () => {
    if (problem) { setErr(problem); return; }
    if (!session) return;
    setErr('');
    try {
      await submitListing(session, files, f, setBusy);
      toast('Submitted. Everyone sees it once the Caravan team approves it.');
      setFiles([]); setF({ title: '', price: '', free: false, cat: '', cond: 'Good', desc: '', area: '' }); onDone();
    } catch (e) { setErr(sayError(e, 'Couldn’t submit that. Try again.')); }
    finally { setBusy(''); }
  };
  const lbl = 'text-sm font-medium text-ink', fld = 'field mt-1.5 h-11 w-full rounded-2xl px-4 text-base';
  return (
    <GlassSheet open={open} onClose={onClose} title="Sell something" description="The Caravan team reviews each listing before others can see it." initialFocus="#sell-photo"
      footer={<div className="grid gap-2">
        {err && <p role="alert" className="text-sm text-warm">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="btn-secondary h-11 px-4">Cancel</button>
          <button type="button" onClick={submit} disabled={!!busy} className="btn-primary h-11 px-5">{busy || 'Submit for review'}</button></div>
      </div>}>
      <div className="grid gap-4">
        <div>
          <p className={lbl}>Photos <span className="font-normal text-ink-faint">(up to 8)</span></p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {files.map((file, i) => (
              <span key={i} className="relative h-20 w-20 overflow-hidden rounded-xl">
                <img src={URL.createObjectURL(file)} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setFiles(x => x.filter((_, j) => j !== i))} className="absolute right-0.5 top-0.5 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white"><X size={14} aria-hidden /></button>
              </span>
            ))}
            {files.length < 8 && <button id="sell-photo" type="button" onClick={() => pick.current?.click()} className="btn-secondary h-20 w-20 flex-col justify-center gap-1 text-[13px]"><ImagePlus size={20} aria-hidden />Add</button>}
          </div>
          <input ref={pick} type="file" accept="image/*" multiple hidden onChange={e => { setFiles(x => [...x, ...Array.from(e.target.files ?? [])].slice(0, 8)); e.target.value = ''; }} />
        </div>
        <label className="block"><span className={lbl}>Title</span><input value={f.title} onChange={e => set('title', e.target.value)} maxLength={80} className={fld} placeholder="IKEA desk, white" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className={lbl}>Price ($)</span><input inputMode="decimal" value={f.free ? '' : f.price} disabled={f.free} onChange={e => set('price', e.target.value.replace(/[^\d.]/g, ''))} className={fld} placeholder="40" /></label>
          <label className="mt-7 flex min-h-11 items-center gap-2 text-[15px] text-ink"><input type="checkbox" checked={f.free} onChange={e => set('free', e.target.checked)} className="h-5 w-5 accent-white" />It’s free</label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className={lbl}>Category</span><select value={f.cat} onChange={e => set('cat', e.target.value)} className={fld}><option value="" disabled>Choose…</option>{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="block"><span className={lbl}>Condition</span><select value={f.cond} onChange={e => set('cond', e.target.value)} className={fld}>{CONDS.map(c => <option key={c}>{c}</option>)}</select></label>
        </div>
        <label className="block"><span className={lbl}>Description</span><textarea value={f.desc} onChange={e => set('desc', e.target.value)} maxLength={1000} rows={3} className="field mt-1.5 w-full rounded-2xl px-4 py-3 text-base" placeholder="Size, age, anything a buyer should know." /></label>
        <label className="block"><span className={lbl}>Pickup area</span><input value={f.area} onChange={e => set('area', e.target.value)} maxLength={60} className={fld} placeholder="Midtown, near North Ave station" /></label>
      </div>
    </GlassSheet>
  );
}
