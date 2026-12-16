---
name: kinetic-microinteractions
description: Motion rules for caravan-next (Framer Motion). Use when adding or changing any animation, transition, hover, press, sliding indicator, list reveal, sheet or toast in caravan-next/apps/web, so motion stays on the shared springs, GPU-composited and reduced-motion safe.
---

# Motion in caravan-next

## Springs and timings (components/motion/primitives.tsx)
- `apple` = `{ type: 'spring', stiffness: 400, damping: 34, mass: 0.9 }` (Dec 16, 2026). Use it for sheets, sliding pills, layout moves, toasts and the card hover scale. No visible overshoot.
- Card tilt and glare only: `useSpring({ stiffness: 260, damping: 24 })` on pointer motion values.
- `snap` = 180ms `cubic-bezier(.2,.8,.2,1)` for small state swaps (label changes, counters). CSS colour transitions use 150–200ms `ease-snap`.
- `tap` = `{ scale: 0.98 }` for presses. Bookmarks may pop with stiffness 520, damping 22.
- Don't add new spring values. If something feels wrong, change the shared constant and check every use.

## Only composited properties
- Animate `transform` (x, y, scale, rotate) and `opacity` only. Progress bars use `scaleX` with `origin-left`, never `width`. The sheen moves by transform, never `background-position`.
- Colour changes are CSS transitions on `background-color`, `border-color` or `color`, never Framer keyframes.
- Never animate `opacity` on `.sg-card`, its content plane or a wrapper around a `GlassLift`: it flattens the 3D lift. Fade the leaf element instead.

## Patterns already built (reuse them)
- **Sliding active indicator:** a `motion.span` with a shared `layoutId` behind the label (`Dock`, `Segmented`, `CategoryPills`). The label sits in a `relative` span above it.
- **Card hover:** `SpatialGlassCard` tilts ±6° toward the mouse and scales to 1.015, driven from the stage so a tilted corner can't drop hover; a pre-painted illumination layer fades in by opacity over 200ms. Mouse only (`pointerType === 'mouse'`).
- **Press:** `whileTap={tap}` on buttons and cards marked `pressable`.
- **Staggered reveal:** `<Stagger>` and `<StaggerItem>` (40ms stagger, 6px lift). Lists that filter use `AnimatePresence mode="popLayout"` with `layout` on the items.
- **Sheets:** `GlassSheet` slides up on phones, in from the right (drawer) or up and in from 0.97 scale (dialog) on desktop, with a 200ms scrim fade.
- **Toasts:** spring up from 12px. One at a time, 3.5s, or 6s when there's an Undo.

## Reduced motion and touch (required)
- `MotionProvider` sets `<MotionConfig reducedMotion="user">`: Framer skips transform animations and keeps opacity. Check that every new animation still reads correctly as a plain fade.
- CSS: the global `prefers-reduced-motion` rule shortens transitions; `.sg-sheen` is hidden and `.sg-lift` sits flush.
- Tilt, sheen and hover scale are always off on `(hover: none)` devices and with Reduce motion. Don't add hover-only information.
- No looping or attention-seeking animations in content. The ambient mesh drift is the only loop, and it stops under Reduce motion.
- Scrolling into view uses `behavior: 'auto'` when the user prefers reduced motion.

## Check before shipping
Emulate `prefers-reduced-motion: reduce` and a touch device in Chrome. Cards must not rotate, lifts must be flush, there must be no sheen, and every sheet must still open, close and return focus.
