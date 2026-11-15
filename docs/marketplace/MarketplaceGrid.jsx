/**
 * Caravan Marketplace: card grid + the two-step flow. React + Tailwind CSS, Nov 11, 2026.
 *
 *   MarketplaceGrid  - the page: grid of cards, which card is selected, the listing modal and the safety notice.
 *   MarketplaceCard  - one card.
 *   useFavorites     - saved listings (a Set of ids; swap in your store).
 *
 * Flow
 *   Card click  -> Step 1: UnifiedListingModal (one window: photo + details + actions) (the card stays "selected" while it is open).
 *   Message seller / Pay with Stripe / Pay via Venmo or Zelle -> Step 2: SafetyWarningModal over the listing
 *   (skipped while localStorage "caravan_hide_safety_popup" says "today" or "never"), then the action runs.
 *
 * Card rules
 *   - Real photos (no 3D renders), and nothing about clearance anywhere.
 *   - The price pill uses PRICE_PILL only; no state is ever combined with it, so it can't change on click or select.
 *   - Hover, keyboard focus and "selected" change only the card's OUTER edge (border + ring in rgb(194,0,47)).
 *     Nothing inside the card changes colour. Mouse users don't keep a red edge after closing the listing.
 *
 * Grid: 2 columns <640px (gap 12) · 3 columns 640–1024px (gap 16) · 4 columns >=1024px (gap 20).
 * Palette: canvas #0B0F19, cards #131B2E, borders slate-800, text #F8FAFC / #94A3B8, accent rgb(194,0,47) for fills
 * and edges only (as small text on these navies it would be under 4.5:1).
 */
import { useCallback, useRef, useState } from "react";
import UnifiedListingModal, { HeartIcon, PaymentTags } from "./UnifiedListingModal";
import { useSafetyGate } from "./SafetyWarningModal";
import { PRICE_PILL, SAMPLE_LISTINGS, formatPrice } from "./listingData";

// ---------- saved listings ----------
export function useFavorites(initial = []) {
  const [saved, setSaved] = useState(() => new Set(initial));
  const toggle = useCallback((id) => {
    setSaved((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }, []);
  const isSaved = useCallback((id) => saved.has(id), [saved]);
  return { isSaved, toggle };
}

// ---------- card ----------
export function MarketplaceCard({ listing, saved, selected, onToggleSave, onOpen }) {
  const [broken, setBroken] = useState(false);
  const cover = listing.images?.[0];
  return (
    <article
      className={[
        "group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-[#131B2E] transition-all duration-200 ease-out",
        "hover:border-[rgb(194,0,47)] hover:shadow-lg hover:shadow-black/40",
        // keyboard focus only, so the edge doesn't stay red after a mouse click
        "has-[:focus-visible]:border-[rgb(194,0,47)] has-[:focus-visible]:ring-1 has-[:focus-visible]:ring-[rgb(194,0,47)]",
        selected ? "border-[rgb(194,0,47)] ring-1 ring-[rgb(194,0,47)]" : "border-slate-800",
      ].join(" ")}
    >
      <div className="relative aspect-square w-full overflow-hidden bg-[#17233D]">
        {cover && !broken
          ? <img src={cover} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} className="h-full w-full object-cover object-center" />
          : <div className="flex h-full w-full items-center justify-center text-xs font-medium text-[#94A3B8]">No photo yet</div>}
        <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/10" aria-hidden="true" />
        <span className="absolute left-2.5 top-2.5 rounded-full border border-white/10 bg-black/50 px-2 py-0.5 text-xs font-medium text-slate-100 backdrop-blur-md">{listing.condition}</span>
        <span className={`absolute bottom-2.5 left-2.5 ${PRICE_PILL}`}><span className="sr-only">Price: </span>{formatPrice(listing.price)}</span>
        {listing.images?.length > 1 && (
          <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/50 px-2 py-0.5 text-[11px] font-medium text-white">{listing.images.length} photos</span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
        <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-[#F8FAFC] sm:text-base">
          {/* stretched button: the whole card opens the listing */}
          <button type="button" onClick={(e) => onOpen(listing, e.currentTarget)} aria-haspopup="dialog"
            className="text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {listing.title}
          </button>
        </h3>
        <p className="truncate text-xs text-[#94A3B8]">{listing.category} <span aria-hidden="true">·</span> {listing.campus}</p>
        <div className="mt-auto pt-1"><PaymentTags listing={listing} max={4} /></div>
      </div>

      {/* save: above the stretched button; 44x44 target, 36px disc */}
      <button type="button" onClick={() => onToggleSave(listing.id)} aria-pressed={saved}
        aria-label={saved ? `Remove ${listing.title} from saved` : `Save ${listing.title}`}
        className="group/heart absolute right-1 top-1 z-10 flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC]">
        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-black/40 text-white backdrop-blur-md transition-colors duration-150 group-hover/heart:bg-black/60">
          <HeartIcon filled={saved} />
        </span>
      </button>
    </article>
  );
}

// ---------- page ----------
export default function MarketplaceGrid({ listings = SAMPLE_LISTINGS, initialSaved = [], cardPaymentsEnabled = false, onMessage, onStripeCheckout }) {
  const { isSaved, toggle } = useFavorites(initialSaved);
  const { guard, modal: safetyModal } = useSafetyGate({ cardPaymentsEnabled });
  const [selectedId, setSelectedId] = useState(null);           // the card whose listing is open
  const opener = useRef(null);
  const selected = listings.find((l) => l.id === selectedId) || null;

  const open = useCallback((listing, el) => { opener.current = el; setSelectedId(listing.id); }, []);
  const close = useCallback(() => { setSelectedId(null); requestAnimationFrame(() => opener.current?.focus()); }, []);

  return (
    <main className="min-h-screen bg-[#0B0F19] px-3 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <h1 className="mb-4 text-xl font-bold text-[#F8FAFC]">Marketplace</h1>
        {listings.length ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
            {listings.map((l) => (
              <li key={l.id}>
                <MarketplaceCard listing={l} saved={isSaved(l.id)} selected={selectedId === l.id} onToggleSave={toggle} onOpen={open} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-700 bg-[#131B2E] px-6 py-12 text-center">
            <p className="text-base font-semibold text-[#F8FAFC]">No listings here yet</p>
            <p className="mt-1 text-sm text-[#94A3B8]">Try another category, or post the first one.</p>
          </div>
        )}
      </div>

      {/* Step 1 */}
      <UnifiedListingModal listing={selected} onClose={close} guard={guard} saved={selected ? isSaved(selected.id) : false} onToggleSave={toggle}
        onMessage={onMessage} onStripeCheckout={onStripeCheckout} cardPaymentsEnabled={cardPaymentsEnabled} />
      {/* Step 2: rendered after the listing so it stacks on top; Esc closes only the notice */}
      {safetyModal}
    </main>
  );
}
