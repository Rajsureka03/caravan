/**
 * Caravan Marketplace v2: React 18 + Tailwind 3 reference (Nov 10, 2026). The live prototype implements the same in
 * caravan-market.js (cards, filters, gate, payments, contact) and preview-site/src/routes/marketCheckout.ts (Stripe).
 *
 * - Selling: verified current students only (confirmed .edu email). Everyone else who taps "List an Item" gets <SellGate/>.
 *   Buying (browse, save, message, pay): incoming and current students.
 * - Payments per listing: Stripe (in-app checkout with buyer protection; POST /api/market/checkout, price read on the server),
 *   Venmo and Zelle (handles shown to signed-in students after a tap, with a copy button and a no-buyer-protection note).
 * - "Contact seller" opens the Messages chat with a pre-filled (unsent) draft: item, price, payment handles, pickup.
 *   (Ask Caravan is the AI assistant, so seller chats live in Messages.)
 * - Sublets open the Subleases tab, which requires a video tour and the fair-housing check.
 * Contrast (dark): body text gray-100 on gray-900 16:1; price pill white on slate-900/88 >= 15:1 over any photo;
 * badges: white on Stripe #635BFF 4.7:1, Venmo #0B6DBA 5.4:1, Zelle #6D1ED4 7.5:1; clearance ribbon white on red-700 6.5:1.
 */
import { useMemo, useRef, useState } from 'react';

export type Category = 'furniture' | 'tech' | 'textbooks' | 'sublets' | 'transport' | 'free' | 'other';
export type PayMethod = 'stripe' | 'venmo' | 'zelle';
export type Tag = 'airport' | 'takeover' | 'visa' | 'flight' | 'urgent';
export type Pickup = 'campus' | 'porch' | 'deliver' | 'ship';
export interface Listing {
  id: string; title: string; description: string; price: number; school: string; sellerId: string; sellerFirst: string;
  category: Category; condition: 'New with tags' | 'Like new' | 'Good' | 'Fair'; photos: string[];
  pays: PayMethod[]; venmo?: string; zelle?: string; tags: Tag[]; flightDate?: string; pickup: Pickup[]; createdAt: string;
}
export interface Viewer { id: string; school: string; verifiedCurrent: boolean; signedIn: boolean }

export const CATEGORIES: { id: Category; icon: string; label: string; link?: 'sublease' }[] = [
  { id: 'furniture', icon: '🛋️', label: 'Furniture & Dorm Setup' }, { id: 'tech', icon: '💻', label: 'Tech & Electronics' },
  { id: 'textbooks', icon: '📚', label: 'Textbooks & Course Materials' }, { id: 'sublets', icon: '🏠', label: 'Sublets & Housing Takeovers', link: 'sublease' },
  { id: 'transport', icon: '🚗', label: 'Transportation & Storage' }, { id: 'free', icon: '🎁', label: 'Free / Donation' }, { id: 'other', icon: '✨', label: 'Other (clothing & more)' }];
export const TAGS: Record<Tag, string> = { airport: '✈️ Airport Pickup Available', takeover: '🔑 Sublet / Room Takeover', visa: '🛂 I-20 / Visa Move-In Ready', flight: '🛫 Must Sell Before Flight Date', urgent: '⚡ Urgent Clearance' };
const PAY: Record<PayMethod, { label: string; cls: string }> = { stripe: { label: 'Stripe', cls: 'bg-[#635BFF]' }, venmo: { label: 'Venmo', cls: 'bg-[#0B6DBA]' }, zelle: { label: 'Zelle', cls: 'bg-[#6D1ED4]' } };
const PICKUP: Record<Pickup, string> = { campus: 'Meet on campus', porch: 'Porch / doorstep pickup', deliver: 'I can deliver nearby', ship: 'I can ship' };
const money = (n: number) => (n ? `$${n % 1 ? n.toFixed(2) : n.toLocaleString('en-US')}` : 'Free');
const fmt = (d?: string) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');

/* ---------- filters ---------- */
export interface Filters { q: string; cat: Category | ''; campusOnly: boolean; maxPrice: 0 | 20 | 50; urgent: boolean; savedOnly: boolean }
export function applyFilters(all: Listing[], f: Filters, viewer: Viewer, saved: Set<string>) {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter((l) => (!f.campusOnly || l.school === viewer.school) && (!f.cat || l.category === f.cat) && (!f.maxPrice || l.price < f.maxPrice)
      && (!f.urgent || l.tags.includes('urgent')) && (!f.savedOnly || saved.has(l.id))
      && words.every((w) => `${l.title} ${l.description}`.toLowerCase().includes(w)))
    .sort((a, b) => Number(b.tags.includes('urgent')) - Number(a.tags.includes('urgent')) || b.createdAt.localeCompare(a.createdAt));
}

export function FilterBar({ f, set, onSublets }: { f: Filters; set: (p: Partial<Filters>) => void; onSublets: () => void }) {
  const pill = (on: boolean) => `min-h-[38px] rounded-full border px-3.5 text-sm font-semibold ${on ? 'border-amber-200 bg-amber-200 text-gray-950' : 'border-gray-700 text-gray-100 hover:bg-gray-800'}`;
  return (
    <div className="flex flex-col gap-3">
      <input type="search" aria-label="Search listings" placeholder="Search desk, laptop, textbook, bike…" value={f.q} onChange={(e) => set({ q: e.target.value })}
        className="max-w-sm rounded-full border border-gray-700 bg-gray-900 px-4 py-2.5 text-gray-100 placeholder:text-gray-400" />
      <div role="group" aria-label="Quick filters" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={f.campusOnly} onClick={() => set({ campusOnly: !f.campusOnly })} className={pill(f.campusOnly)}>📍 Current campus only</button>
        <span role="group" aria-label="Price" className="inline-flex overflow-hidden rounded-full border border-gray-700">
          {([0, 20, 50] as const).map((p) => <button key={p} type="button" aria-pressed={f.maxPrice === p} onClick={() => set({ maxPrice: p })}
            className={`min-h-[38px] px-3.5 text-sm font-semibold ${f.maxPrice === p ? 'bg-amber-200 text-gray-950' : 'text-gray-100'}`}>{p ? `Under $${p}` : 'All prices'}</button>)}
        </span>
        <button type="button" aria-pressed={f.urgent} onClick={() => set({ urgent: !f.urgent })} className={pill(f.urgent)}>⚡ Urgent Clearance</button>
        <button type="button" aria-pressed={f.savedOnly} onClick={() => set({ savedOnly: !f.savedOnly })} className={pill(f.savedOnly)}>♥ Saved</button>
      </div>
      <div role="group" aria-label="Categories" className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap">
        <button type="button" aria-pressed={!f.cat} onClick={() => set({ cat: '' })} className={pill(!f.cat)}>All</button>
        {CATEGORIES.map((c) => <button key={c.id} type="button" aria-pressed={f.cat === c.id} className={`${pill(f.cat === c.id)} flex-none whitespace-nowrap`}
          onClick={() => (c.link ? onSublets() : set({ cat: f.cat === c.id ? '' : c.id }))}>{c.icon} {c.label}{c.link ? ' ›' : ''}</button>)}
      </div>
    </div>
  );
}

/* ---------- card with photo carousel ---------- */
export function PayBadges({ pays, big }: { pays: PayMethod[]; big?: boolean }) {
  if (!pays.length) return null;
  return <span className="inline-flex flex-wrap gap-1" aria-label={`Accepts ${pays.map((p) => PAY[p].label).join(', ')}`}>
    {pays.map((p) => <span key={p} aria-hidden="true" className={`rounded-md font-extrabold text-white ${PAY[p].cls} ${big ? 'px-2.5 py-1 text-[13px]' : 'px-1.5 py-0.5 text-[11.5px]'}`}>{PAY[p].label}</span>)}
  </span>;
}
export function ListingCard({ l, saved, onSave, onOpen }: { l: Listing; saved: boolean; onSave: () => void; onOpen: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const go = (d: number) => track.current?.scrollBy({ left: d * track.current.clientWidth, behavior: 'smooth' });
  const urgent = l.tags.includes('urgent');
  const tags = l.tags.filter((t) => t !== 'urgent');
  return (
    <article className="group flex flex-col overflow-hidden rounded-[20px] border border-gray-800 bg-gray-900 text-gray-100">
      <div className="relative aspect-[4/3] bg-gray-800">
        <div ref={track} onClick={onOpen} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
          className="absolute inset-0 flex cursor-pointer snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]" tabIndex={l.photos.length > 1 ? 0 : undefined}
          aria-label={l.photos.length > 1 ? `Photos of ${l.title}, ${l.photos.length} photos` : undefined}>
          {l.photos.map((src, k) => <img key={k} src={src} alt={k ? '' : l.title} loading="lazy" className="h-full w-full flex-none snap-start object-cover" />)}
        </div>
        {urgent && <span className="absolute inset-x-0 top-0 bg-red-700 py-1 text-center text-[12.5px] font-extrabold text-white">⚡ Urgent Clearance</span>}
        <span className={`absolute left-2.5 ${urgent ? 'top-9' : 'top-2.5'} rounded-full bg-white px-2 py-0.5 text-xs font-bold text-slate-800 shadow`}>{l.condition}</span>
        <span className="absolute bottom-2.5 left-2.5 rounded-full bg-slate-900/[.88] px-2.5 py-1 text-[15px] font-extrabold text-white">{money(l.price)}</span>
        <button type="button" aria-pressed={saved} aria-label={`${saved ? 'Saved: remove' : 'Save'} ${l.title}`} onClick={onSave}
          className={`absolute right-2.5 ${urgent ? 'top-9' : 'top-2.5'} h-9 w-9 rounded-full text-lg shadow ${saved ? 'bg-red-700 text-white' : 'bg-white/95 text-red-700'}`}>{saved ? '♥' : '♡'}</button>
        {l.photos.length > 1 && <>
          <button type="button" aria-label="Previous photo" onClick={() => go(-1)} className="absolute left-2 top-1/2 h-8 w-8 -translate-y-1/2 rounded-full bg-slate-900/70 text-xl text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100">‹</button>
          <button type="button" aria-label="Next photo" onClick={() => go(1)} className="absolute right-2 top-1/2 h-8 w-8 -translate-y-1/2 rounded-full bg-slate-900/70 text-xl text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100">›</button>
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1">{l.photos.map((_, k) => <i key={k} className={`h-1.5 rounded-full ${k === i ? 'w-3.5 bg-white' : 'w-1.5 bg-white/60'}`} />)}</span>
        </>}
      </div>
      <div className="flex flex-col gap-1 p-3.5">
        <button type="button" onClick={onOpen} className="text-left text-[15.5px] font-bold leading-snug hover:underline">{l.title}</button>
        <span className="text-[13px] text-gray-400">{CATEGORIES.find((c) => c.id === l.category)?.label} · {l.school}</span>
        {!!tags.length && <span className="mt-1 flex flex-wrap gap-1">{tags.slice(0, 2).map((t) => <span key={t} className="rounded-full bg-gray-800 px-2 py-0.5 text-xs font-semibold text-gray-200">{TAGS[t]}{t === 'flight' && l.flightDate ? ` (${fmt(l.flightDate)})` : ''}</span>)}</span>}
        <span className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-[12.5px] font-semibold text-emerald-400">✓ Verified student</span><PayBadges pays={l.pays} />
        </span>
      </div>
    </article>
  );
}

/* ---------- gate for students who can't sell ---------- */
export function SellGate({ onVerify, onClose }: { onVerify: () => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-start justify-center bg-black/55 px-3 pt-[12vh]" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="gate-t" aria-describedby="gate-d" className="w-full max-w-[460px] rounded-[22px] border border-gray-700 bg-gray-900 p-5 text-gray-100">
        <span aria-hidden="true" className="text-3xl">🔒</span>
        <h2 id="gate-t" className="mt-2 text-xl font-semibold">Only verified current students can list items.</h2>
        <p id="gate-d" className="mt-1.5 text-gray-300">Verify your .edu email to unlock listing privileges. You can still browse, save items, message sellers and buy, including before you arrive.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" autoFocus onClick={onVerify} className="min-h-[42px] rounded-full bg-amber-200 px-5 font-bold text-gray-950">Verify my .edu email</button>
          <button type="button" onClick={onClose} className="min-h-[42px] rounded-full border border-gray-600 px-4 font-semibold">Keep browsing</button>
        </div>
      </div>
    </div>
  );
}

/* ---------- buying ---------- */
export function contactDraft(l: Listing) {
  const pay = l.pays.map((p) => (p === 'venmo' && l.venmo ? `Venmo ${l.venmo}` : p === 'zelle' && l.zelle ? `Zelle ${l.zelle}` : p === 'stripe' ? 'card via Stripe in the app' : '')).filter(Boolean);
  return [`Hi ${l.sellerFirst.split(' ')[0]}! I’m interested in “${l.title}” (${money(l.price)}) on Caravan Marketplace. Is it still available?`,
    pay.length ? `Payment: ${pay.join(' / ')}.` : '', l.pickup.length ? `Pickup: ${l.pickup.map((p) => PICKUP[p]).join(' · ')}${l.tags.includes('flight') && l.flightDate ? ` (before ${fmt(l.flightDate)})` : ''}.` : '']
    .filter(Boolean).join('\n');
}
export async function startStripeCheckout(listingId: string, accessToken: string): Promise<{ url?: string; error?: string }> {
  const r = await fetch('/api/market/checkout', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ listingId }) });
  const j = (await r.json()) as { url?: string; error?: string };
  if (!r.ok) console.error('Marketplace checkout error:', r.status, j);
  return j;
}
export function PayPanel({ l, viewer, accessToken, onContact }: { l: Listing; viewer: Viewer; accessToken: string; onContact: (draft: string) => void }) {
  const [show, setShow] = useState(false);
  const [note, setNote] = useState('');
  const p2p = l.pays.filter((p): p is 'venmo' | 'zelle' => p !== 'stripe');
  const pay = async () => {
    setNote('Opening secure checkout…');
    const r = await startStripeCheckout(l.id, accessToken);
    if (r.url) { location.href = r.url; return; }
    setNote(r.error === 'payments_not_configured' ? 'Card payments aren’t switched on yet. Message the seller and use another method.'
      : r.error === 'seller_not_onboarded' ? 'This seller hasn’t set up card payouts yet.' : 'Checkout didn’t open. Try again.');
  };
  const handles = useMemo(() => p2p.map((p) => ({ p, v: p === 'venmo' ? l.venmo : l.zelle })).filter((x): x is { p: 'venmo' | 'zelle'; v: string } => !!x.v), [l, p2p]);
  return (
    <section aria-labelledby="pay-h" className="flex flex-col gap-2.5 rounded-2xl border border-gray-700 bg-gray-900 p-3.5 text-gray-100">
      <h3 id="pay-h" className="m-0 text-[17px] font-semibold">{l.price ? `Pay ${money(l.price)}` : 'Free'}</h3>
      <PayBadges pays={l.pays} big />
      {l.pays.includes('stripe') && <div className="flex flex-wrap items-center justify-between gap-2">
        <span><b className="block">Card via Stripe</b><small className="text-gray-400">Secure checkout with buyer protection.</small></span>
        <button type="button" onClick={pay} disabled={!viewer.signedIn} className="min-h-[42px] rounded-full bg-amber-200 px-5 font-bold text-gray-950 disabled:opacity-60">Pay with Stripe</button>
      </div>}
      {!!handles.length && <div className="flex flex-wrap items-center justify-between gap-2">
        <span><b className="block">{handles.map((h) => PAY[h.p].label).join(' or ')}</b><small className="text-gray-400">Pay the seller directly. No buyer protection: pay in person after you’ve checked the item.</small></span>
        <button type="button" aria-expanded={show} disabled={!viewer.signedIn} onClick={() => setShow((s) => !s)} className="min-h-[42px] rounded-full border border-gray-600 px-4 font-semibold disabled:opacity-60">{show ? 'Hide' : 'Show'} payment details</button>
      </div>}
      {show && <div className="flex flex-col gap-2 rounded-xl bg-[#0B1220] p-3">{handles.map((h) => (
        <div key={h.p} className="flex items-center justify-between gap-2"><span><b className="block">{PAY[h.p].label}</b><code className="font-mono">{h.v}</code></span>
          <button type="button" aria-label={`Copy ${PAY[h.p].label} details`} onClick={() => navigator.clipboard.writeText(h.v)} className="min-h-[34px] rounded-full border border-gray-600 px-3 text-[13px] font-semibold">Copy</button></div>))}</div>}
      {note && <p role="status" className="m-0 rounded-xl bg-amber-950/60 px-3 py-2 text-sm text-amber-100">{note}</p>}
      <button type="button" onClick={() => onContact(contactDraft(l))} className="min-h-[42px] self-start rounded-full bg-amber-200 px-5 font-bold text-gray-950">Contact seller</button>
    </section>
  );
}
