'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { MESSAGES_TABS, type MessagesSubTab } from './navModel';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
/** One glide: strong ease-out, 240ms. Transform only, so it runs on the compositor. */
const GLIDE: KeyframeAnimationOptions = { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

/**
 * Messages ↔ Marketplace (Dec 17, 2026, Raj): ONE persistent two-segment pill. SocialFrame mounts it once for both pages,
 * so it never unmounts, re-enters or blinks when the page underneath changes.
 *
 * - Geometry is locked: inline-flex, no wrapping, segments `flex: 0 0 auto` and `white-space: nowrap`, same weight active or
 *   not, so nothing reflows when the selection moves.
 * - One thumb behind the labels moves by transform only (FLIP over WAAPI): its width is set once, without animation, to the
 *   new segment's width, then it animates from where it visually is now (getBoundingClientRect, so a second tap mid-glide
 *   continues from the current spot instead of queueing) to its new spot: translate3d(x,0,0) scaleX(oldW/newW) → scaleX(1).
 * - No glide on first paint, on resize/font load, or with reduced motion: it snaps.
 * - Optimistic: the thumb, the colours and aria-current move on pointerdown/click, before the next page arrives.
 * - Links (each page has its own address): Back/Forward move it too. ←/→, Home/End move focus; Enter and Space open.
 */
export function MessagesSwitch({ current }: { current: MessagesSubTab }) {
  const [pending, setPending] = useState<MessagesSubTab | null>(null);
  useEffect(() => setPending(null), [current]);           // the page arrived (or Back/Forward changed it)
  useEffect(() => {                                       // a press that never became a tap (dragged off): put it back
    if (!pending) return;
    const t = setTimeout(() => setPending(null), 2000);
    return () => clearTimeout(t);
  }, [pending]);
  const active = pending ?? current;
  const navRef = useRef<HTMLElement>(null), thumbRef = useRef<HTMLSpanElement>(null);
  const links = () => Array.from(navRef.current?.querySelectorAll<HTMLAnchorElement>(':scope > a') ?? []);
  const placed = useRef(false), anim = useRef<Animation | null>(null);

  const place = (glide: boolean) => {
    const nav = navRef.current, thumb = thumbRef.current, link = links()[MESSAGES_TABS.findIndex(t => t.id === active)];
    if (!nav || !thumb || !link || !link.offsetWidth) return;   // hidden (phones, inside a conversation): wait for a resize
    const x = link.offsetLeft, w = link.offsetWidth;            // layout boxes: unaffected by any running transform
    const navBox = nav.getBoundingClientRect(), was = thumb.getBoundingClientRect();
    const fromX = was.left - navBox.left - nav.clientLeft, fromW = was.width;
    anim.current?.cancel(); anim.current = null;
    thumb.style.width = `${w}px`;
    thumb.style.transform = `translate3d(${x}px,0,0)`;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (glide && placed.current && !reduce && fromW > 0 && (Math.abs(fromX - x) > 0.5 || Math.abs(fromW - w) > 0.5) && thumb.animate)
      anim.current = thumb.animate([
        { transform: `translate3d(${fromX}px,0,0) scaleX(${fromW / w})` },
        { transform: `translate3d(${x}px,0,0) scaleX(1)` },
      ], GLIDE);
    placed.current = true;
  };

  const placeRef = useRef(place); placeRef.current = place;
  useIsoLayoutEffect(() => { place(true); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {                                       // resize, font swap, shown again after hiding: snap, never glide
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === 'undefined') return;
    let size = '';
    const ro = new ResizeObserver(([e]) => {
      const now = `${Math.round(e!.contentRect.width)}x${Math.round(e!.contentRect.height)}`;
      if (now !== size) { const first = !size; size = now; if (!first) placeRef.current(false); }
    });
    ro.observe(nav);
    return () => ro.disconnect();
  }, []);

  const go = (id: MessagesSubTab) => { if (id !== active) setPending(id); };
  const key = (e: React.KeyboardEvent<HTMLAnchorElement>, i: number) => {
    const n = MESSAGES_TABS.length;
    const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to >= 0) { e.preventDefault(); links()[to]?.focus(); return; }
    if (e.key === ' ') { e.preventDefault(); e.currentTarget.click(); }   // links open on Enter natively; Space too here
  };

  return (
    <nav ref={navRef} aria-label="Messages and Marketplace" data-msg-tabs=""
      className="glass relative inline-flex shrink-0 flex-nowrap gap-0.5 rounded-full p-1">
      <span ref={thumbRef} aria-hidden
        className="pointer-events-none absolute bottom-1 left-0 top-1 origin-left rounded-full bg-brand-soft ring-1 ring-inset ring-brand/20 shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(0_0_0/0.12)] will-change-transform"
        style={{ width: 0 }} />
      {MESSAGES_TABS.map((t, i) => {
        const on = t.id === active;
        return (
          <Link key={t.id} href={t.href} aria-current={on ? 'page' : undefined}
            onPointerDown={e => { if (!e.button && !e.metaKey && !e.ctrlKey && !e.shiftKey) go(t.id); }}
            onClick={e => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) go(t.id); }} onKeyDown={e => key(e, i)}
            className={`relative inline-flex min-h-11 flex-none items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors duration-150 ease-snap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand ${on ? 'text-brand-ink' : 'text-ink-soft hover:text-ink'}`}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
