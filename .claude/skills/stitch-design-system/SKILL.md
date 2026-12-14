---
name: stitch-design-system
description: Caravan's white spatial glass design system for caravan-next. Use for any UI change in caravan-next/apps/web (new screen, card, sheet, control, restyle) to keep the #FFFFFF canvas, glass cards, concentric radii, 1px directional rims, the floating dock and DESIGN.md consistency.
---

# Caravan white spatial glass (caravan-next)

The spec is `caravan-next/apps/web/components/glass/SpatialGlassCard.md`; the 3D material and depth rules are in the `spatial-glass-3d` skill. Read it before changing any surface. This skill is the short checklist.

## Canvas and surfaces
- The canvas is `#FFFFFF` (`bg-paper`). No navy, dark or cyan backgrounds. `AmbientMesh` adds faint blue light only; keep its orbs at alpha ≤ 0.30.
- Content cards use `<SpatialGlassCard>`. Floating layers use the CSS classes: `.glass-bar` (sticky bars), `.glass-float` (dock, sheets, toasts, popovers), `.glass` (small panels and rows).
- Glass = `bg-glass` (white at 65%) + `blur(24px) saturate(180%)` + a static `0.03` fractal-noise grain. Cards and modals (`.sg-surface`, `.glass-float`) use the `--spatial-*` rim and bevel tokens (soft slate rim `.06` top/left, `.14` bottom/right, `0 12px 28px -14px` slate shadow: the white-canvas override of the skill's values); small rows and sticky bars (`.glass`, `.glass-bar`) keep a lighter slate rim. Never invent a new fill or rim. Change it in `app/globals.css` only.
- Never put `backdrop-filter`, `overflow`, `filter` or `opacity` on `.sg-card` or on a wrapper around a `<GlassLift>`. They flatten the 3D lift.

## Radii (concentric)
- Cards: `--sg-r` 20px (`rounded-xl2`). Sheets: 28px. Dock, chips, buttons, pills: `rounded-full`.
- Anything inside a card uses `rounded-nested` (= outer radius − padding, 12px minimum) with `--sg-pad` set to the padding at every breakpoint: `p-4 sm:p-5 [--sg-pad:1rem] sm:[--sg-pad:1.25rem]`.

## Colour and type
- One accent: `brand` `#1D4ED8` for links, focus rings, selected states and the primary fill (white text). Tints: `brand-soft` `#EEF3FF` with `brand-ink` text. `warm` is only for warnings and "on hold".
- Text: `ink` `#0B1220`, `ink-soft` `#3B475A`, `ink-faint` `#566175`. All pass AA on glass; never go lighter.
- SF system stack. Sizes from the scale 11/12/13/14/15/16/17/18/20/22/24/28/34. Headings ≥ 24px use `tracking-display`. Prices, dates, counts and times use `tabular-nums`.

## Navigation
- `components/glass/GlassFloatingDock.tsx` is the only main navigation: a centred floating glass pill with Discover, Feed, Events, Marketplace ("Market" on phones), People and Ask AI. The active pill moves with `layoutId="dock-pill"`.
- Search and Saved sit in the header (`HeaderActions`). Only one floating layer is open at a time (`ShellProvider`).
- Every page keeps `pb-[calc(7.5rem+env(safe-area-inset-bottom))]` so the dock never covers content.

## Components to reuse, not re-create
`SpatialGlassCard`, `GlassLift`, `GlassSheet` (modal drawer, dialog or bottom sheet), `GlassFloatingDock`, `Segmented` (single choice with a sliding pill), `Chip` (toggle), `BookmarkButton`, `useToast`, `useSaved`, `.btn-primary`, `.btn-secondary`, `.btn-icon`, `.field`, `.check`.

## Every new interactive element
- A visible `focus-visible` ring (brand), a 44px target on phones (24px on desktop), a reduced-motion path, and loading, empty and error states.
- Sample data says "Sample" on screen.

## Before you ship
Run `npm run typecheck && npm test && npm run build -w @caravan/web` from `caravan-next`, then the audit.js detectors at 320, 375, 390, 412 and 1440px. Contrast, target, fsize, clip, overlap, hscroll and square must be 0. `light` counts white surfaces and is expected now; `pinned` doesn't apply until the pinned Ask bar exists.
