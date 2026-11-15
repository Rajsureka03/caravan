/**
 * Caravan Marketplace: the unified listing window (Step 1 of the flow). React + Tailwind CSS, Nov 11, 2026.
 *
 * ONE window holds the photo, the details, messaging and payment; there is no separate photo pop-up.
 *   Desktop (>=768px, Tailwind md): centred dialog, max-w-3xl, two columns. Left: the photo inset in the window
 *     (rounded-xl, square), price + condition on it, previous/next and thumbnails. Right: title, condition, campus,
 *     description, tags, seller card, Message seller (brand red), Pay with Stripe / Venmo / Zelle.
 *   Phone (<768px): one full-height bottom sheet with a drag handle; photo at the top, everything else below in a
 *     single scroll. Drag the handle down (or press Esc / Close / tap outside) to close.
 * Every action goes through `guard` (the safety notice, Step 2) before it runs. Venmo/Zelle then reveal the seller's
 * handle with a Copy button. Stripe stays disabled until cardPaymentsEnabled (not live in Caravan yet).
 * Photos use the browser's own error event: a broken image is swapped for a "Photo unavailable" placeholder.
 * Tab stays inside; page scroll is locked; reduced motion turns the slide off.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { PAY_META, PRICE_PILL, formatPrice } from "./listingData";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),textarea,[tabindex]:not([tabindex="-1"])';

const Icon = ({ d, className = "h-5 w-5" }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
    {d.map((p) => <path key={p} d={p} />)}
  </svg>
);
export const HeartIcon = ({ filled }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" strokeWidth={1.8} strokeLinejoin="round" fill={filled ? "#C2002F" : "none"} stroke={filled ? "#FFFFFF" : "currentColor"}>
    <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" />
  </svg>
);
const X = ["M6 6l12 12", "M18 6 6 18"];

export function PaymentTags({ listing, max }) {
  const all = [
    ...listing.payments.map((p) => ({ key: p, text: PAY_META[p].label, pay: p })),
    ...listing.logistics.map((l) => ({ key: l, text: l, pay: null })),
  ];
  const shown = max ? all.slice(0, max) : all;
  const more = all.length - shown.length;
  if (!shown.length) return null;
  return (
    <ul aria-label="Payment and pickup" className="flex flex-wrap gap-1.5">
      {shown.map((t) => (
        <li key={t.key} className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5 text-[#F8FAFC] sm:text-xs ${t.pay ? PAY_META[t.pay].pill : "border-white/10 bg-[#17233D]"}`}>
          {t.pay && <span className={`h-1.5 w-1.5 rounded-full ${PAY_META[t.pay].dot}`} aria-hidden="true" />}
          {t.text}
        </li>
      ))}
      {more > 0 && (
        <li className="inline-flex items-center rounded-full border border-white/10 bg-[#17233D] px-2 py-0.5 text-[11px] font-medium leading-5 text-[#94A3B8] sm:text-xs">
          +{more}<span className="sr-only"> more</span>
        </li>
      )}
    </ul>
  );
}

// ---------- gallery ----------
function Gallery({ listing }) {
  const [i, setI] = useState(0);
  const [broken, setBroken] = useState({});   // photo index -> failed to load
  const imgs = listing.images || [];
  const n = imgs.length;
  useEffect(() => { setI(0); setBroken({}); }, [listing.id]);
  const go = (d) => setI((x) => (x + d + n) % n);
  return (
    <div className="flex flex-none flex-col gap-2 px-4 md:w-[46%] md:overflow-y-auto md:py-5 md:pl-5 md:pr-0">
      <div
        className="relative aspect-square w-full overflow-hidden rounded-xl border border-slate-800 bg-[#17233D] outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC]"
        role="group"
        aria-roledescription="gallery"
        aria-label={n > 1 ? `Photo ${i + 1} of ${n}` : "Photo"}
        tabIndex={n > 1 ? 0 : -1}
        onKeyDown={(e) => { if (n < 2) return; if (e.key === "ArrowRight") { e.preventDefault(); go(1); } if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); } }}
      >
        {n && !broken[i] ? (
          <img src={imgs[i]} alt={i === 0 ? listing.title : `${listing.title}, photo ${i + 1}`} onError={() => setBroken((b) => ({ ...b, [i]: true }))}
            className="absolute inset-0 h-full w-full object-cover object-center" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-[#94A3B8]">{n ? "Photo unavailable" : "No photo yet"}</div>
        )}
        <span className="absolute left-3 top-3 rounded-full border border-white/10 bg-black/50 px-2 py-0.5 text-xs font-medium text-slate-100 backdrop-blur-md">{listing.condition}</span>
        <span className={`absolute bottom-3 left-3 ${PRICE_PILL}`}><span className="sr-only">Price: </span>{formatPrice(listing.price)}</span>
        {n > 1 && (
          <>
            {[["Previous photo", -1, "left-2", "M15 6l-6 6 6 6"], ["Next photo", 1, "right-2", "M9 6l6 6-6 6"]].map(([label, d, side, path]) => (
              <button key={label} type="button" onClick={() => go(d)} aria-label={label}
                className={`absolute top-1/2 ${side} -mt-[22px] flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-black/45 text-white backdrop-blur-md hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC]`}>
                <Icon d={[path]} />
              </button>
            ))}
            <span className="absolute bottom-3 right-3 rounded-full bg-black/50 px-2 py-0.5 text-xs font-medium tabular-nums text-white">{i + 1} / {n}</span>
          </>
        )}
      </div>
      {n > 1 && (
        <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Photos">
          {imgs.map((src, k) => (
            <button key={src + k} type="button" onClick={() => setI(k)} aria-label={`Show photo ${k + 1}`} aria-pressed={k === i}
              className={`h-14 w-14 flex-none overflow-hidden rounded-lg border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC] ${k === i ? "border-[#F8FAFC]" : "border-transparent opacity-70 hover:opacity-100"}`}>
              <img src={src} alt="" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- the modal ----------
export default function UnifiedListingModal({ listing, onClose, guard, saved, onToggleSave, onMessage, onStripeCheckout, cardPaymentsEnabled = false }) {
  const panelRef = useRef(null);
  const [shown, setShown] = useState(false);
  const [reveal, setReveal] = useState(null);   // "venmo" | "zelle" | null
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const [dragY, setDragY] = useState(0);
  const drag = useRef(null);
  const titleId = useId();
  const onHandleDown = (e) => { drag.current = e.clientY; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const onHandleMove = (e) => { if (drag.current !== null) setDragY(Math.max(0, e.clientY - drag.current)); };
  const onHandleUp = () => { if (drag.current === null) return; drag.current = null; if (dragY > 100) onClose(); setDragY(0); };

  useEffect(() => {
    if (!listing) return undefined;
    setReveal(null); setStatus(""); setCopied(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => { setShown(true); panelRef.current?.focus(); });
    return () => { cancelAnimationFrame(raf); setShown(false); document.body.style.overflow = prev; };
  }, [listing]);

  const onKeyDown = useCallback((e) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (e.key !== "Tab" || !panelRef.current) return;
    const items = [...panelRef.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }, [onClose]);

  if (!listing) return null;
  const free = listing.price <= 0;
  const handle = reveal === "venmo" ? listing.venmo : reveal === "zelle" ? listing.zelle : undefined;
  const copy = async () => {
    if (!handle) return;
    try { await navigator.clipboard.writeText(handle); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* the handle stays selectable */ }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center md:items-center md:p-6" onKeyDown={onKeyDown}>
      <div className={`absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity duration-200 motion-reduce:transition-none ${shown ? "opacity-100" : "opacity-0"}`} onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={dragY ? { transform: `translateY(${dragY}px)`, transition: "none" } : undefined}
        className={[
          "relative flex h-[calc(100%-12px)] w-full flex-col overflow-y-auto overscroll-contain rounded-t-2xl border border-b-0 border-slate-800 bg-[#131B2E] text-[#F8FAFC] outline-none",
          "md:h-auto md:max-h-[90vh] md:max-w-3xl md:flex-row md:overflow-hidden md:rounded-2xl md:border-b",
          "transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none",
          shown ? "translate-y-0 opacity-100" : "translate-y-full md:translate-y-3 md:opacity-0",
        ].join(" ")}
      >
        {/* phones: drag handle (drag down to close) */}
        <div className="flex h-12 flex-none cursor-grab touch-none items-center justify-center md:hidden" aria-hidden="true"
          onPointerDown={onHandleDown} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={onHandleUp}>
          <span className="h-1.5 w-10 rounded-full bg-slate-600" />
        </div>
        <button type="button" onClick={onClose} aria-label="Close listing"
          className="absolute right-2 top-0.5 z-10 flex h-11 w-11 items-center justify-center rounded-full text-[#94A3B8] hover:bg-white/5 hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC] md:right-3 md:top-3">
          <Icon d={X} />
        </button>
        <Gallery listing={listing} />

        <div className="flex min-w-0 flex-none flex-col gap-5 px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-4 md:flex-1 md:overflow-y-auto md:p-6">
          <div className="flex items-start gap-3 md:pr-9">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-xl font-bold leading-snug text-[#F8FAFC] [text-wrap:balance]">{listing.title}</h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#94A3B8]">
                <span className="text-lg font-bold tabular-nums text-[#F8FAFC]">{formatPrice(listing.price)}</span>
                <span aria-hidden="true">·</span>
                <span className="rounded-full border border-white/10 bg-[#17233D] px-2 py-0.5 text-xs font-medium text-[#F8FAFC]">{listing.condition}</span>
                <span aria-hidden="true">·</span>
                <span>{listing.category} · {listing.campus}</span>
              </p>
            </div>
          </div>

          <p className="text-[15px] leading-relaxed text-[#CBD5E1]">{listing.description}</p>
          <PaymentTags listing={listing} />

          <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-[#17233D] p-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#0B0F19] text-sm font-bold text-[#F8FAFC]" aria-hidden="true">{listing.seller.firstName.slice(0, 1)}</span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#F8FAFC]">{listing.seller.firstName}</p>
              <p className="truncate text-xs text-[#94A3B8]">{listing.seller.school}{listing.seller.verified ? " · school email verified" : ""}</p>
            </div>
          </div>

          {/* action row: every action passes through the safety notice first */}
          <div className="flex flex-col gap-2">
            <button type="button"
              onClick={() => guard(() => { onMessage?.(listing); setStatus(`Opened a chat with ${listing.seller.firstName}.`); })}
              className="min-h-12 w-full rounded-xl bg-[rgb(194,0,47)] px-4 font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC] focus-visible:ring-offset-2 focus-visible:ring-offset-[#131B2E]">
              Message seller
            </button>
            {!free && listing.payments.length > 0 && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Pay">
                {listing.payments.includes("card") && (
                  <button type="button" disabled={!cardPaymentsEnabled}
                    onClick={() => guard(() => { onStripeCheckout?.(listing); setStatus("Opening secure card checkout…"); })}
                    className="min-h-11 flex-1 basis-36 whitespace-nowrap rounded-xl border border-[#635BFF]/50 bg-[#635BFF]/15 px-3 text-sm font-semibold text-[#F8FAFC] hover:bg-[#635BFF]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50">
                    Pay with Stripe
                  </button>
                )}
                {["venmo", "zelle"].filter((p) => listing.payments.includes(p)).map((p) => (
                  <button key={p} type="button" aria-expanded={reveal === p}
                    onClick={() => (reveal === p ? setReveal(null) : guard(() => setReveal(p)))}
                    className={`min-h-11 flex-1 basis-36 whitespace-nowrap rounded-xl border px-3 text-sm font-semibold text-[#F8FAFC] hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC] ${PAY_META[p].pill}`}>
                    Pay via {PAY_META[p].label}
                  </button>
                ))}
              </div>
            )}
            {listing.payments.includes("card") && !cardPaymentsEnabled && !free && (
              <p className="text-xs text-[#94A3B8]">Card payments aren’t switched on yet. Use Venmo or Zelle in person, after you’ve checked the item.</p>
            )}
            {free && <p className="text-xs text-[#94A3B8]">Free: message the seller to arrange pickup.</p>}
            {handle && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B0F19] px-3 py-2">
                <div className="min-w-0">
                  <p className="text-xs text-[#94A3B8]">{PAY_META[reveal].label} · pay in person, after you have the item</p>
                  <p className="select-all truncate font-mono text-sm text-[#F8FAFC]">{handle}</p>
                </div>
                <button type="button" onClick={copy} className="min-h-10 flex-none rounded-lg border border-white/10 px-3 text-sm font-medium text-[#F8FAFC] hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC]">
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            )}
            <p role="status" className="min-h-5 text-sm text-[#94A3B8]">{status}</p>
          </div>

          <button type="button" onClick={() => onToggleSave(listing.id)} aria-pressed={saved}
            className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border border-white/10 px-4 text-sm font-medium text-[#F8FAFC] hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC]">
            <HeartIcon filled={saved} />{saved ? "Saved" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
