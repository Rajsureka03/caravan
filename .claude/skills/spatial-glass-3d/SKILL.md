---
name: spatial-glass-3d
description: Builds tactile, 3D spatial glassmorphism interfaces over a crisp white canvas with cursor-reactive specular lighting, depth parallax, and GPU-accelerated Framer Motion physics.
---

# Spatial 3D Glassmorphism Design System

## Core Visual Architecture

**White Canvas & Adaptive Glass Surfaces:** Use `#FFFFFF` as the default root canvas unless a dark surface is explicitly requested. Never use flat solid backgrounds for cards or modals. Use multi-layered translucent surfaces:
- Backdrop blur: `backdrop-filter: blur(24px) saturate(180%)`
- Light mode fill: `rgba(255, 255, 255, 0.65)` | Dark mode fill: `rgba(18, 20, 28, 0.65)`

**3D Specular Rim Lighting:** Simulate physical glass thickness using directional borders and inner shadows instead of uniform 1px borders:
- Top/Left edge highlight: `1px solid rgba(255, 255, 255, 0.25)`
- Bottom/Right edge shadow: `1px solid rgba(0, 0, 0, 0.35)`
- Inner bevel glow: `box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.3), 0 20px 40px -15px rgba(0, 0, 0, 0.5)`

**Subtle Noise Texture:** Overlay a 0.03 opacity SVG fractal noise pattern on primary glass containers to prevent gradient banding and mimic frosted acrylic.

## CSS Custom Properties

```css
:root {
  --spatial-canvas: #ffffff;
  --spatial-glass-blur: blur(24px) saturate(180%);
  --spatial-glass-fill-light: rgba(255, 255, 255, 0.65);
  --spatial-glass-fill-dark: rgba(18, 20, 28, 0.65);
  --spatial-rim-top-left: rgba(255, 255, 255, 0.25);
  --spatial-rim-bottom-right: rgba(0, 0, 0, 0.35);
  --spatial-bevel-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.3),
    0 20px 40px -15px rgba(0, 0, 0, 0.5);
  --spatial-noise-opacity: 0.03;
  --spatial-perspective: 1200px;
}
```

## Subtle Noise Texture Snippet (0.03 Opacity)

```tsx
function GlassNoiseOverlay() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.03]"
      xmlns="http://www.w3.org/2000/svg"
    >
      <filter id="spatial-fractal-noise">
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.8"
          numOctaves="3"
          stitchTiles="stitch"
        />
      </filter>
      <rect width="100%" height="100%" filter="url(#spatial-fractal-noise)" />
    </svg>
  );
}
```

## 3D Depth & Motion Physics (Framer Motion)

**Z-Axis Hierarchy:** Establish 3 distinct depth planes using `transform-style: preserve-3d` and `perspective: 1200px`:
- **Ambient Mesh Layer** (`translateZ(-40px)`): Slow-drifting blurred radial orbs.
- **Primary Glass Card** (`translateZ(0px)`): Interactive tilt container.
- **Elevated Content/Badges** (`translateZ(24px)`): Floating icons, primary CTAs, and active indicators that cast subtle drop shadows onto the glass below.

**Cursor-Reactive Tilt & Glare Hook Rules:**
- Track normalized pointer coordinates (-0.5 to 0.5) using `useMotionValue` and smooth them with `useSpring({ stiffness: 260, damping: 24 })`.
- Map smoothed coordinates to `rotateX` (-6deg to 6deg) and `rotateY` (-6deg to 6deg), and position a radial specular sheen (`radial-gradient(circle at X% Y%, rgba(255,255,255,0.18), transparent 60%)`) opposite the tilt direction.
- Respect `useReducedMotion()` and disable pointer tilt when `prefers-reduced-motion` is active or on touch viewports (`@media (hover: none)`).

```tsx
import { useMotionValue, useSpring, useTransform, useReducedMotion } from "framer-motion";

export function useSpatialTilt() {
  const prefersReducedMotion = useReducedMotion();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const smoothX = useSpring(pointerX, { stiffness: 260, damping: 24 });
  const smoothY = useSpring(pointerY, { stiffness: 260, damping: 24 });

  // Invert Y for natural pitch (rotateX) and map X to yaw (rotateY) within [-6deg, 6deg]
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [6, -6]);
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-6, 6]);

  // Glare shifts opposite the tilt angle across [-0.5, 0.5] -> [0%, 100%]
  const glareX = useTransform(smoothX, [-0.5, 0.5], ["80%", "20%"]);
  const glareY = useTransform(smoothY, [-0.5, 0.5], ["80%", "20%"]);

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    if (prefersReducedMotion || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const normX = (e.clientX - rect.left) / rect.width - 0.5;
    const normY = (e.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(Math.max(-0.5, Math.min(0.5, normX)));
    pointerY.set(Math.max(-0.5, Math.min(0.5, normY)));
  }

  function handlePointerLeave() {
    pointerX.set(0);
    pointerY.set(0);
  }

  return {
    rotateX: prefersReducedMotion ? 0 : rotateX,
    rotateY: prefersReducedMotion ? 0 : rotateY,
    glareX,
    glareY,
    handlePointerMove,
    handlePointerLeave,
  };
}
```

**Tactile Micro-Interactions:**
- Hover state: `scale: 1.015`, elevate Z-shadow.
- Tap/Active state: `scale: 0.98`, compress inner glow.

## Strict Guardrails

- **Performance:** Only animate `transform` and `opacity`. Never animate `backdrop-filter` or `box-shadow` directly on scroll/hover frames.
- **Legibility:** Maintain WCAG AA contrast (>= 4.5:1) on all text over translucent layers by placing a subtle dark/light scrim behind dense text blocks.
- **Mobile Fallback:** Automatically disable 3D cursor tilt on touch viewports (`@media (hover: none)`) while preserving specular borders and spring transitions.

## Where this lives in caravan-next

| Rule | Implementation |
|---|---|
| Tokens | `--spatial-*` in `apps/web/app/globals.css` `:root` |
| Glass, rim, bevel | `.sg-surface` (cards) and `.glass-float` (dock, sheets, toasts) use the rim and bevel tokens. **White-canvas override (founder, Dec 14, 2026):** the tokens hold a soft slate rim (`rgba(15,23,42,.06)` top/left, `.14` bottom/right) and a lighter shadow (`0 12px 28px -14px rgba(15,23,42,.18)`), same light direction, because the values above read heavy on white. Small rows and sticky bars (`.glass`, `.glass-bar`) keep their own light slate rim |
| Noise | `--sg-noise`: the same feTurbulence at 0.03, as a static background layer on every glass class (no extra DOM) |
| Tilt and glare | `components/glass/useSpatialTilt.ts` (the hook above, plus `glareShiftX/Y` so the glare moves by transform, not by repainting the gradient) |
| Depth planes | `.sg-mesh-plane` −40px, `.sg-card` 0, `GlassLift` +24px with a drop shadow |
| Hover / press | Scale from the stage (1.015) and `pressable` (0.98); `.sg-elev` and `.sg-surface::before` are pre-painted layers that fade by opacity |
| Scrim | `.sg-scrim` on dense text (place blurbs, listing descriptions) and `bg-white/85` on small badges |
| Primitives | `SpatialGlassCard`, `GlassLift`, `GlassFloatingDock`, `GlassSheet` in `components/glass/` |
| Spec | `components/glass/SpatialGlassCard.md` |
