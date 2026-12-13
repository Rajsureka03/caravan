# Caravan design system: "Navy" (Prototype v2, live)

Set by Raj across Passes 404–424 (Dec 2026). This is the source of truth for every screen in `prototype-v2/`.
Older systems are kept for reference only: `DESIGN-night-editorial-2026-12.md` (paused Dec 11) and
`DESIGN-par-avion-2026-11.md`. Styles live in `redesign/*.css` (inlined in name order by `build.py`); the newest
layers are the `99z…` files, which win by load order plus `:not(#_x)` guard chains.

## 1. Colour (dark navy and gray only; no white surfaces)

| Role | Value |
|---|---|
| Canvas | `#080E1E` |
| Card / sheet | `#0F1B33` (a white 3% lift is allowed on cards) |
| Nested section, pill, row | `#132342` |
| Input | `#0D162B` |
| Hover | `#1A2E56` · Active / selected `#1E3A6E` · Primary action `#1B325E` |
| Edges | `rgba(255,255,255,.08–.15)`; hover/active edge `.22` |
| Ink | `#FFFFFF` / `#F4F4F5` headings; secondary `rgba(255,255,255,.68)`; placeholder `.55–.6` |
| Link / focus | focus ring `2px #93C5FD` (or `0 0 0 2px rgba(59,130,246,.5)` on inputs) |
| Status | sponsorship pill `#061A44`; "No sponsorship" `#2A1420` with `#FECACA` text |

Rules: no white or light backgrounds anywhere (checked by `caudit.py` → `light=0`, `palette=0`); text is white or a white
alpha; no purple, no gradients on surfaces; switch knobs are gray `#94A3B8`.

## 2. Type

Plus Jakarta Sans everywhere (one family). Scale (px): 11 · 12 · 13 · 14 · 15 · 16 · 17 · 18 · 20 · 22 · 24 · 28 · 34.
Headings `#F4F4F5`, tracking -0.015em. Numbers tabular. Contrast ≥ 4.5:1 (3:1 for ≥24px) on the surface actually behind
the text.

## 3. Shape and space

- No rectangular containers: cards and sections 16–24px radius; rows 12–16px; inputs 12px; pills and buttons 999px.
- Messages has no outer box: the empty-state card, search pill, tabs and each conversation are separate rounded cards.
- Spacing on a 4/8 scale. Touch targets ≥ 44px on phones (≥ 24px anywhere).

## 4. Layout

- Phones (≤ 900px): the Ask composer and the bottom Ask bar are docked, solid `#0F1B33`, 8px from the edges; their
  suggestion chips live inside the dock. `--akdock` (set in `src.html`) reserves the dock height at the end of the page.
- Desktop (≥ 901px): the composer sits in the page flow under the answer; the side menu and details drawer float with
  rounded corners. Nothing overlaps (checked by `caudit.py` → `overlap=0`).
- Overlays (notifications z 9300, requests 9310, event sheet 9450, toast 9600) always sit above docks.
- Events on phones open a bottom sheet (bullets + pinned Join/Leave, Share, Message host), max 85dvh, never wider than
  the screen.

## 5. Motion and states

200ms ease-out on colour/border; press feedback only; `prefers-reduced-motion` turns transitions and sheet entrances
off. Empty sends focus the box instead of doing nothing. Every filter pill shows only when it can change the results.

## 6. Verification

`~/t/caudit.py <phone|desk> <a|b|c|d>` (24 surfaces) with `SCROLL=1` for the scrolled state: light, palette, contrast,
square, overlap, target, font-size scale, clipped text, horizontal scroll. Plus `disc.py` (signed-out routes),
`tov.py` (overlap), `t422k.py` (dead clicks). Exit gate: every count 0 on phone 390 and desktop 1440.
