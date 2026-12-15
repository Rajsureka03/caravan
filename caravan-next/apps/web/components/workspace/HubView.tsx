'use client';
import { useMemo, useState } from 'react';
import { MessageCircle, Plus } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { ErrorBox, Skeleton } from '@/components/States';
import { useShell } from '@/components/shell/Shell';
import { useSession } from '@/lib/auth';
import { useAsync } from '@/lib/hooks';
import { ago } from '@/lib/sb';
import { priceFilter, searchWords } from '@/lib/router';
import { workspace } from '@/lib/workspace';
import { loadListings, photo, price, type Listing } from '@/components/features/MarketPage';
import { Empty, LinkBtn, MessageSheet } from '@/components/features/common';

/** The Hub's categories. Listings keep the main app's categories; these are how the Hub groups them. */
export type HubCat = 'clothes' | 'shoes' | 'furniture' | 'electronics' | 'household' | 'bikes' | 'books' | 'other';
export const HUB_CATS: [HubCat, string][] = [['clothes', 'Clothes'], ['shoes', 'Shoes'], ['furniture', 'Furniture'], ['electronics', 'Electronics'],
  ['household', 'Household'], ['bikes', 'Bikes'], ['books', 'Books & study'], ['other', 'Other']];
const SHOES = /\b(shoes?|sneakers?|boots?|sandals?|heels|trainers|cleats|loafers|slippers)\b/i;
/** Words that mark something you can't hand over: codes, accounts, tickets, lessons and other services. */
const NOT_PHYSICAL = /\b(digital|download|code|gift ?card|subscription|account|licen[cs]e key|e-?book|pdf|ticket|tickets|tutoring|lessons?|service|services|consult|resume review)\b/i;

/** True for goods you can pick up: item listings (not subleases or rooms), not food, not digital goods or services. */
export function isPhysicalItem(l: Listing): boolean {
  const cat = l.details?.cat ?? 'other';
  if (l.kind !== 'item' || cat === 'housing' || cat === 'food') return false;
  return !NOT_PHYSICAL.test(`${l.title} ${l.description ?? ''}`);
}
export function hubCat(l: Listing): HubCat {
  if (SHOES.test(l.title)) return 'shoes';
  switch (l.details?.cat) {
    case 'clothes': return 'clothes';
    case 'furniture': case 'bedding': return 'furniture';
    case 'electronics': return 'electronics';
    case 'kitchen': return 'household';
    case 'bikes': return 'bikes';
    case 'books': return 'books';
    default: return 'other';
  }
}
const isFree = (l: Listing) => l.price_cents <= 0 || !!l.details?.free;
const catName = (c: HubCat) => HUB_CATS.find(x => x[0] === c)![1];
const stem = (w: string) => w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '');

/**
 * The Primary Hub for International Students (Dec 15, 2026): the landing view. Only physical items, free or paid, from
 * Caravan's Marketplace (market_listings, live ones only). A prompt narrows it: "free winter jacket" → Free + "winter jacket".
 */
export function HubView({ query }: { query: string }) {
  const session = useSession(), shell = useShell();
  const res = useAsync(() => loadListings(null), []);
  const words = useMemo(() => searchWords(query).map(stem), [query]);
  const p0 = useMemo(() => priceFilter(query), [query]);
  const [cost, setCost] = useState<'any' | 'free' | 'paid'>(p0.free ? 'free' : p0.paid ? 'paid' : 'any');
  const [cat, setCat] = useState<HubCat | ''>(() => {
    const t = ` ${query.toLowerCase()} `;
    return HUB_CATS.find(([k, l]) => t.includes(` ${k} `) || t.includes(` ${l.toLowerCase()} `))?.[0] ?? (SHOES.test(query) ? 'shoes' : '');
  });
  const [msg, setMsg] = useState<Listing | null>(null);
  const items = useMemo(() => (res.data?.live ?? []).filter(isPhysicalItem), [res.data]);
  const textHits = useMemo(() => !words.length ? items : items.filter(l => {
    const hay = `${l.title} ${l.description ?? ''} ${catName(hubCat(l))} ${l.details?.cond ?? ''} ${l.details?.area ?? ''}`.toLowerCase();
    return words.every(w => hay.includes(w));
  }), [items, words]);
  const shown = textHits.filter(l => (cost === 'any' || (cost === 'free') === isFree(l)) && (!cat || hubCat(l) === cat) && (p0.max == null || isFree(l) || l.price_cents <= p0.max * 100));
  const cats = HUB_CATS.filter(([k]) => textHits.some(l => hubCat(l) === k));
  const clear = () => { setCost('any'); setCat(''); };
  const message = (l: Listing) => { if (!session) { shell.openSignIn(); return; } setMsg(l); };

  return (
    <section aria-labelledby="hub-h" className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 id="hub-h" className="text-[28px] font-semibold leading-tight tracking-display text-ink sm:text-[34px]">Primary Hub for International Students</h1>
          <p className="text-[15px] text-ink-soft">Clothes, shoes, furniture, kitchen basics and more from members, free or paid.</p>
        </div>
        <button type="button" onClick={() => workspace.submit('I want to sell')} className="btn-secondary h-11 gap-1.5 px-4"><Plus size={18} aria-hidden />Sell an item</button>
      </div>

      <div className="grid gap-2">
        <div role="group" aria-label="Price" className="flex flex-wrap gap-2">
          {([['any', 'Any price'], ['free', 'Free'], ['paid', 'Paid']] as const).map(([k, l]) => <Chip key={k} on={cost === k} onClick={() => setCost(k)}>{l}</Chip>)}
          {p0.max != null && <span className="inline-flex min-h-11 items-center px-2 text-sm text-ink-soft">Up to <span className="ml-1 tabular-nums">${p0.max}</span></span>}
        </div>
        {cats.length > 0 && (
          <div role="group" aria-label="Category" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <Chip on={!cat} onClick={() => setCat('')}>All <span className="tabular-nums">{textHits.length}</span></Chip>
            {cats.map(([k, l]) => <Chip key={k} on={cat === k} onClick={() => setCat(cat === k ? '' : k)}>{l}</Chip>)}
          </div>
        )}
      </div>

      {res.loading && !res.data ? <Skeleton rows={3} /> : res.error ? <ErrorBox error={res.error} retry={res.reload} /> : (
        <>
          <p className="text-sm text-ink-soft" aria-live="polite"><span className="tabular-nums">{shown.length}</span> item{shown.length === 1 ? '' : 's'}{words.length ? ` matching “${words.join(' ')}”` : ''}</p>
          {shown.length ? (
            <ul aria-label="Items" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map(l => (
                <li key={l.id} className="glass-card grid grid-cols-[96px_1fr] gap-3 rounded-xl2 p-3">
                  <span className="aspect-square overflow-hidden rounded-xl bg-white/[0.04]">{photo(l) ? <img src={photo(l)} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}</span>
                  <div className="grid min-w-0 content-start gap-1">
                    <span className="flex items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-semibold tabular-nums ${isFree(l) ? 'border border-white/25 text-ink' : 'text-ink'}`}>{price(l)}</span>
                      <span className="text-[13px] text-ink-faint">{catName(hubCat(l))}</span>
                    </span>
                    <span className="line-clamp-2 text-[15px] text-ink [overflow-wrap:anywhere]">{l.title}</span>
                    <span className="text-[13px] text-ink-soft">{l.details?.cond ? `Condition: ${l.details.cond}` : 'Condition not given'}</span>
                    <span className="text-[13px] text-ink-soft">{l.details?.area ? `Pickup: ${l.details.area}` : 'Pickup: ask the seller'}</span>
                    <span className="text-[13px] text-ink-faint">{l.seller_first || 'A member'} · {ago(l.created_at)}</span>
                    {l.seller_id !== session?.user.id && (
                      <button type="button" onClick={() => message(l)} className="btn-tonal mt-1 h-11 justify-self-start gap-1.5 px-4"><MessageCircle size={16} aria-hidden />Message {l.seller_first || 'seller'}</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty action={(cost !== 'any' || cat) ? <LinkBtn onClick={clear}>Clear filters</LinkBtn> : words.length ? <LinkBtn onClick={() => workspace.submit('all items')}>Show every item</LinkBtn> : <LinkBtn onClick={() => workspace.submit('I want to sell')}>Sell an item</LinkBtn>}>
              {items.length ? words.length && !textHits.length ? `No items match “${words.join(' ')}” yet.` : 'No items match these filters.' : 'No items listed yet. Be the first to pass something on.'}
            </Empty>
          )}
        </>
      )}
      <MessageSheet to={msg ? { id: msg.seller_id, name: msg.seller_first || 'the seller' } : null} open={!!msg} onClose={() => setMsg(null)}
        draft={msg ? `Hi${msg.seller_first ? ` ${msg.seller_first}` : ''}! Is your ${msg.title} still available?` : ''} />
    </section>
  );
}
