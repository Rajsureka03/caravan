# SpatialGlassCard: design spec

Caravan's card surface: white frosted glass on a `#FFFFFF` canvas, with a 1px directional rim, an inner bevel, a soft elevation shadow and a subtle desktop tilt. It follows the `apple-spatial-glass` skill and the project skill `stitch-design-system`.

History: built Dec 14, 2026 on the dark Navy theme; moved to the white canvas the same day at the founder's request (Navy backup: `backups/caravan-next-web-navy-20261214.tgz`).

- Code: `components/glass/SpatialGlassCard.tsx` (exports `SpatialGlassCard` and `GlassLift`)
- Styles: `app/globals.css`, in the `.sg-*` block and the shared `.glass` material
- Backdrop: `components/glass/AmbientMesh.tsx`
- Wider context: `../../../../DESIGN-NOTES.md`
- Skills: `.claude/skills/stitch-design-system`, `kinetic-microinteractions`, `student-privacy-and-clarity`

---

## 1. What it is

The card has three things: a glass surface, a content plane above it, and an optional lifted layer (`GlassLift`) that floats a little higher. On desktop the card leans toward the mouse pointer and a soft highlight follows it. On touch screens and with Reduce motion it stays flat; only the glass, rim and bevel remain.

It changes **presentation only**. Children, event handlers, ARIA and refs pass straight through, so swapping `<article className="glass …">` for `<SpatialGlassCard>` doesn't change any behaviour.

## 2. Anatomy

```
div.sg-stage                 perspective: 1200px. Never transforms, so pointer maths stay stable.
└─ motion.article.sg-card    preserve-3d, rotateX/rotateY (desktop only), radius var(--sg-r)
   ├─ span.sg-surface        the glass: fill, blur, rim, bevel. aria-hidden, pointer-events none
   │  └─ motion.span.sg-sheen  radial highlight, 200% of the card, moved with transform
   └─ div.sg-content         content plane, preserve-3d, gets your className (padding, layout)
      └─ div.sg-lift         (GlassLift) translateZ(var(--sg-z, 24px))
```

**Why the glass is a sibling and not the card itself.** `backdrop-filter`, `overflow`, `filter` and `opacity` all flatten `preserve-3d`. If the tilting element carried them, the lifted layer would be pressed flat. So the tilting `.sg-card` stays clean and the glass lives in a leaf `span` behind the content.

## 3. Material

| Property | Value | Token or class |
|---|---|---|
| Fill | `rgb(255 255 255 / 0.65)` | `bg-glass` |
| Grain | `0.03` SVG fractal noise, 160px tile, static | `--sg-noise` background-image on every glass class |
| Blur | `blur(24px) saturate(180%)` | `.sg-surface` |
| Rim, top and left (lit side) | `1px rgba(15,23,42,0.06)` (`--spatial-rim-top-left`) | `.sg-surface`, `.glass-float` border-color |
| Rim, bottom and right (depth) | `1px rgba(15,23,42,0.14)` (`--spatial-rim-bottom-right`) | same |
| Bevel + elevation | `inset 0 1px 1px rgba(255,255,255,0.7), 0 1px 2px rgba(15,23,42,0.04), 0 12px 28px -14px rgba(15,23,42,0.18)` (`--spatial-bevel-shadow`) | `.sg-surface`, `.glass-float` box-shadow |
| Hover Z-shadow | `0 22px 40px -18px rgba(15,23,42,0.22)`, pre-painted, fades in by opacity | `.sg-elev` |
| Press glow | inner shade layer fades in on `:active` (pressable cards) | `.sg-surface::before` |
| Lift shadow | `drop-shadow(0 4px 6px rgba(15,23,42,0.10))` on lifted parts | `.sg-lift` |
| Small rows and bars | lighter slate rim `rgb(15 23 42 / .06–.13)` | `.glass`, `.glass-bar` |
| Hover illumination | pre-painted `::after` (white 0.45 + firmer inset rim) that fades in by **opacity** over 200ms | `.sg-stage:hover .sg-surface::after` |
| Glare | radial `rgba(255,255,255,0.18)` → transparent at 60% | `.sg-sheen` |
| Radius | `var(--sg-r, 20px)` (= `rounded-xl2`, 1.25rem) | `.sg-card` |

Light comes from the top-left: the slate rim is faintest on the top and left edges and darker on the bottom and right, with a white bevel along the top. The spatial-glass-3d skill's own values (white .25 / black .35 rim, `0 20px 40px -15px rgba(0,0,0,.5)` shadow) suit a dark canvas; on white they read heavy, so on Dec 14, 2026 the founder chose this softer slate rim and lighter shadow, in the same directions. On white, the rim and the soft shadow are what separate the glass from the canvas, so never drop both. Keep that direction on any new glass surface.

The canvas is `#FFFFFF`. `AmbientMesh` adds three very pale, slow-drifting blue orbs (alpha 0.22–0.30) so the glass has a luminance shift to blur; the page still reads as white.

Related surfaces: `.glass-bar` (sticky filter bars, white at 82%), `.glass-float` (the dock, sheets and toasts: white at 82% with a deeper `0 24px 48px -16px` shadow) and `.glass` (small panels and rows).

## 4. Depth and motion

| Behaviour | Value |
|---|---|
| Perspective | `1200px` on `.sg-stage` |
| Max tilt | ±6° on both axes (`MAX_TILT`) |
| Hover scale | 1.015, driven from the stage (which never moves) so a tilted corner can't drop hover; press 0.98 (`pressable`) |
| Tilt input | mouse pointer only (`pointerType === 'mouse'`), relative to the untransformed stage |
| Spring | Tilt and glare: `useMotionValue` → `useSpring({ stiffness: 260, damping: 24 })`. Hover scale, press and sheets: `apple` (`stiffness 320, damping 28, mass 0.9`) in `components/motion/primitives.tsx` |
| Return | pointer leave springs back to 0° |
| Glare | opposite the tilt (centre 80% → 20% of the card, from `useSpatialTilt`); moved by `transform` on a 200% layer (`glareShiftX/Y`), never by repainting the gradient. Fades in over 200ms on hover |
| Depth planes | Ambient orbs `translateZ(-40px)` (`.sg-mesh-plane`), glass card `0`, `GlassLift` `translateZ(24px)` by default (`zDepth` prop) |
| Press | `pressable` adds `whileTap` scale 0.98. Off by default, because cards contain buttons that already press |

Only `transform` and `opacity` animate. Fill and rim colour changes use a 200ms CSS transition with `cubic-bezier(.22,1,.36,1)` (the shared snap curve).

## 5. Where it turns off

| Condition | Tilt | Sheen | Lift | Glass, rim and bevel |
|---|---|---|---|---|
| Desktop with a mouse | on | on | 20px | on |
| Touch screen (`hover: none`) | off | removed | flush | on |
| Reduce motion | off | removed | flush | on |
| `tilt={false}` | off | removed | still lifted on desktop | on |
| Server render, before hydration | off (the server assumes touch, so nothing flashes) | none | per CSS | on |

Touch detection uses `useSyncExternalStore` on `matchMedia('(hover: none)')`, so it updates if the input mode changes. The CSS `@media (hover: none), (prefers-reduced-motion: reduce)` block backs this up even before JavaScript runs.

## 6. API

```tsx
<SpatialGlassCard
  as="article"            // 'article' | 'section' | 'div' | 'li'. Default 'article'
  className="…"           // content plane: padding and layout. Set --sg-pad with it
  wrapperClassName="…"    // outer stage: grid placement, height
  tilt                    // default true. Always off on touch and with Reduce motion
  pressable={false}       // default false
  {...htmlAttributes}     // id, aria-*, onClick, style… go on the card element
>
  …
  <GlassLift zDepth={24} className="…">…</GlassLift>
</SpatialGlassCard>
```

Both the stage and the card are `h-full`, so cards in a grid row stretch to the same height.

### CSS variables

| Variable | Default | Use |
|---|---|---|
| `--sg-r` | `20px` | Card corner radius |
| `--sg-pad` | `16px` | Card padding. Feeds the nested radius |
| `--sg-z` | `24px` | Lift depth (set by `GlassLift zDepth`) |

## 7. Concentric radii

Corners inside a card follow `inner radius = outer radius − padding`, with a **12px minimum** (rows and tiles are 12–16px). Use the Tailwind class:

```
rounded-nested  →  max(12px, calc(var(--sg-r, 20px) - var(--sg-pad, 16px)))
```

Always set `--sg-pad` to the same value as the padding, at every breakpoint:

```tsx
<SpatialGlassCard className="p-4 sm:p-5 [--sg-pad:1rem] sm:[--sg-pad:1.25rem]">
```

Pills (buttons, reason tags, badges) stay `rounded-full`.

## 8. Typography and contrast

- Font: the SF system stack (`-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", system-ui, …`). No webfont download.
- Card title 17px, weight 600. Body 15px. Meta 13px in `ink-faint`. No all-caps labels.
- Headings of 24px and up use `tracking-display` (-0.02em). Times, dates and counts use `tabular-nums`.
- Text colours: `ink` `#0B1220`, `ink-soft` `#3B475A`, `ink-faint` `#566175`. The only accent is `brand` `#1D4ED8` (white text on it for the primary fill); tints use `brand-soft` `#EEF3FF` with `brand-ink` `#1E3A8A`.
- On the white theme, the audit's contrast check reports **0 failures** on every page at 320, 375, 390, 412 and 1440px (Dec 14, 2026). `ink-faint` on white is about 6.2:1. Recheck if you change the fill, mesh or text colours.

## 9. Usage

**Use it for** content cards in a list or grid: Discover places, Market listings, Feed posts, Events, People matches, Pods, Privacy sections, the arrival checklist.

**Don't use it for:**
- Bars, the dock, sheets and popovers. Use `.glass-bar` (sticky bars) or `.glass-float` (`GlassFloatingDock`, `GlassSheet`, toasts, the More filters panel).
- The Ask composer, which stays solid.
- Anything that must clip a child to the card edge with `overflow: hidden` on the card. Clip inside the content instead, or the 3D lift flattens.

**What to lift.** Lift one or two things per card: the main action, an avatar, or a date tile. Lifting everything removes the sense of depth.

```tsx
<SpatialGlassCard className="flex gap-4 p-4 sm:p-5 [--sg-pad:1rem] sm:[--sg-pad:1.25rem]">
  <GlassLift className="w-14 shrink-0 rounded-nested border border-white/10 bg-brand-soft py-2" aria-hidden>
    {/* date tile */}
  </GlassLift>
  <div className="min-w-0 flex-1">
    <h3 className="text-[17px] font-semibold">…</h3>
    <GlassLift><button className="btn-primary">I'm going</button></GlassLift>
  </div>
</SpatialGlassCard>
```

If a layout class such as `mt-auto` or `shrink-0` was on the element you're lifting, move it to the `GlassLift`, because the lift is now the flex child.

## 10. Accessibility checklist

Every new card or control inside one needs:

- [ ] A visible `:focus-visible` ring (accent `#1D4ED8`)
- [ ] Tap targets of at least 44px on phone and 24px on desktop. Checkboxes use `.check`, which looks 24px with a 44px tap area
- [ ] A Reduce motion path: no tilt or lift (built in) and no new looping motion
- [ ] Loading, empty and error states
- [ ] The decorative layers stay `aria-hidden` (the surface already is), and lifted decorative tiles get `aria-hidden` too

## 11. Pitfalls

| Don't | Why | Do instead |
|---|---|---|
| Put `backdrop-filter`, `overflow`, `filter` or `opacity` on `.sg-card` or a wrapper around a `GlassLift` | Flattens `preserve-3d`, so lifts sit flush | Keep those on `.sg-surface` or on leaf elements |
| Animate `background-position` for the sheen | Repaints every frame | Move the 200% sheen layer with `transform` |
| Add a heavier or coloured shadow to one card | Breaks the even elevation of the canvas | Keep the shared `.sg-surface` shadow; use `.glass-float` only for floating layers |
| Read the pointer position from the tilting card's rect | The rect changes as the card rotates, which makes it jitter | Use the stage's rect (already done) |
| Tilt beyond ±6° or add a bouncier spring | Reads as a toy and hurts legibility | Keep `MAX_TILT = 6` and the 260/24 tilt spring |
| Animate `box-shadow`, `backdrop-filter`, `background` or `border` on hover | Repaints the blur every frame | Fade a pre-painted layer's `opacity` |
| Use a dark or navy fill, or a second accent hue | The canvas is white with one accent | Use the tokens in §3 and §8 |
| Hard-code an inner radius such as `rounded-lg` | Breaks concentric corners | Use `rounded-nested` with `--sg-pad` set |

## 12. Verifying changes

From `caravan-next`:

```sh
npm run typecheck && npm test && npm run build -w @caravan/web
```

Then run the UI audit detectors (`audit.js`: hscroll, contrast, target, fsize, clip, overlap, square) against the inline preview build at 320, 375, 390, 412 and 1440px. Every count should be 0. Two counts are expected to be non-zero: `light` flags white surfaces (it encodes the old Navy rule; white is now intended), and `pinned` looks for the live app's pinned Ask bar, which caravan-next doesn't have.
