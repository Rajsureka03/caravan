---
name: spatial-glass-3d
description: The 3D spatial glass material and depth rules for caravan-next on its #FFFFFF canvas. Use when building or changing SpatialGlassCard, GlassFloatingDock, GlassSheet, any glass surface, depth plane, cursor tilt or glare in caravan-next/apps/web.
---

# Spatial glass 3D (caravan-next)

Full spec: `caravan-next/apps/web/components/glass/SpatialGlassCard.md`. Tokens live in `tailwind.config.ts` and `app/globals.css`; change them there, never inline.

## Material
- Canvas `#FFFFFF`. Ambient depth is three very pale blue orbs (alpha ≤ 0.30) in `AmbientMesh`: neutral enough that the page reads white.
- Glass: fill `rgba(255,255,255,0.65)` (`bg-glass`), `backdrop-filter: blur(24px) saturate(180%)`, and a `0.03` SVG fractal-noise grain (`--sg-noise`, a static background layer on `.glass`, `.glass-bar`, `.glass-float`, `.sg-surface`).
- Directional rim, lit from the top-left: 1px border `rgb(15 23 42 / .06)` top, `.11` right, `.13` bottom, `.07` left. Inner bevel `inset 0 1px 0 rgb(255 255 255 / .9)`. Soft elevation shadow below.
- Legibility: text ≥ 4.5:1 (ink tokens only). Small badges that sit straight on glass get a scrim (`bg-white/85` or a tinted fill).

## Depth planes (perspective 1200px, preserve-3d)
| Plane | Z | Where |
|---|---|---|
| Ambient orbs | `translateZ(-40px)` | `.sg-mesh-plane` |
| Glass card | `0` | `.sg-card` / `.sg-surface` |
| Badges, icons, primary CTAs | `translateZ(24px)` | `<GlassLift>` (default `zDepth` 24) |

Never put `opacity`, `filter`, `overflow` or `backdrop-filter` on `.sg-card`, `.sg-content` or a wrapper around a `GlassLift`: each flattens the 3D. The glass is a leaf sibling (`.sg-surface`).

## Motion
- Tilt: `useMotionValue` → `useSpring({ stiffness: 260, damping: 24 })` → `rotateX`/`rotateY` mapped to −6°…6°. Glare is a radial white layer moved by transform under the cursor.
- Hover scale 1.015 and illumination are driven from the stage (`.sg-stage`), which never moves, so a tilted corner can't drop hover. Press 0.98 (`pressable`), also on touch.
- Hover brightening is a pre-painted `::after` layer that fades by opacity. Animate only `transform` and `opacity`; never `backdrop-filter`, `box-shadow`, `background` or `border` on hover or scroll frames.
- `(hover: none)` and `prefers-reduced-motion`: no tilt, no glare, no hover scale, lifts flush. Rims, grain and springs on sheets stay.

## Primitives
- `SpatialGlassCard` and `GlassLift` (`components/glass/SpatialGlassCard.tsx`)
- `GlassFloatingDock` (`components/glass/GlassFloatingDock.tsx`): centred pill, Discover · Feed · Events · Marketplace · People · Ask AI, active pill via `layoutId="dock-pill"`.
- `GlassSheet` (`components/glass/GlassSheet.tsx`): modal drawer, dialog or phone bottom sheet with a focus trap, Escape, scroll lock and focus return.

## Verify
Run the spec checks (canvas, grain, fill, rim, perspective, Z planes, tilt ≤ 6°, scale 1.015, no box-shadow/backdrop-filter/"all" transitions, touch and reduced-motion fallbacks) plus the audit.js detectors at 320–1440px.
