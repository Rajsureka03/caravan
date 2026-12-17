'use client';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { AutoAnimationPlugin } from '@formkit/auto-animate';

/**
 * List choreography (Dec 16, 2026): attach to a filtered or live list (`<ul ref={useListMotion()}>`) so items that
 * arrive, leave or move glide instead of jumping. auto-animate's built-in effect also tweens width/height, so this
 * passes its own keyframes: transform + opacity only, nothing that relayouts. As a custom plugin auto-animate no longer
 * checks reduced motion itself, so it is checked here: then items only fade, and nothing moves.
 * Timings: arrive 220ms / leave 160ms on the strong ease-out; moves 240ms on the strong ease-in-out (on-screen movement).
 */
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)';

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const listMotion: AutoAnimationPlugin = (el, action, a, b) => {
  const still = reduced();
  if (action === 'add') {
    return new KeyframeEffect(el, still
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 0, transform: 'translateY(6px) scale(0.98)' }, { opacity: 1, transform: 'none' }],
    { duration: still ? 120 : 220, easing: EASE_OUT });
  }
  if (action === 'remove') {
    return new KeyframeEffect(el, still
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.98)' }],
    { duration: still ? 120 : 160, easing: EASE_OUT });
  }
  // remain: FLIP from the old spot to the new one. With reduced motion there is no movement at all.
  if (still || !a || !b) return new KeyframeEffect(el, [{ opacity: 1 }, { opacity: 1 }], { duration: 0 });
  const dx = a.left - b.left, dy = a.top - b.top;
  if (!dx && !dy) return new KeyframeEffect(el, [{ opacity: 1 }, { opacity: 1 }], { duration: 0 });
  return new KeyframeEffect(el, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 240, easing: EASE_IN_OUT });
};

/** Ref for a list whose items get added, removed or reordered. */
export function useListMotion<T extends Element = HTMLUListElement>() {
  const [ref] = useAutoAnimate<T>(listMotion);
  return ref;
}
