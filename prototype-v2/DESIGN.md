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

Rules (Navy = the Midnight / High Contrast looks): no white or light backgrounds anywhere (checked by `caudit.py` → `light=0`, `palette=0`);
text is white or a white alpha; no purple, no gradients on surfaces; switch knobs are gray `#94A3B8`.

## 1b. Light glass (Dec 14, 2026 — added as a real theme; later the same day Raj made Crisp Light the DEFAULT, Navy = Midnight)

Profile › App & security › Appearance: Crisp Light and Warm Daylight = Light glass; Midnight and High Contrast = Navy;
Match device follows the device and its changes. Everything lives in `redesign/~~d-light-glass.css` (cv-system layer, only
under `html[data-theme="light"]`). The "no light surfaces" rule above applies to Navy only.

| Role | Value |
|---|---|
| Canvas | `#EEF2F7` + two fixed, very soft fields (navy 7% top-left, sky 8% bottom-right) so the glass has something to frost |
| Glass (cards, bars, composer, side menu) | `rgba(255,255,255,.72)`, `blur(20px) saturate(160%)`; rim `inset 0 1px 0 #fff` + `0 10px 24px -14px rgba(15,23,42,.18)` |
| Strong glass (overlays, quick actions) | `rgba(255,255,255,.88)` |
| Nested (pills, secondary buttons) | `#E4EAF3`; hover `#DCE4EF`; tint `rgba(15,23,42,.05)` |
| Input | `#FFFFFF`, edge `rgba(15,23,42,.16)`, focus edge `#1D4ED8` + 2px ring at 25–35% |
| Edges | `rgba(15,23,42,.10)` / `.16` / `.24` (slate, never white) |
| Ink | `#0F172A`; secondary `#475569` (7.5:1 on white); placeholder `#64748B` |
| Link / focus | `#1D4ED8`; focus outline 2px `#1D4ED8`, offset 2px |
| Navy (carries over) | selected rows, primary/send buttons, your own messages, switch "on": `#1B325E` (hover `#23407A`) with white text |
| Switch "off" track | `#74839A` (3.9:1 against white, non-text contrast) |
| Status | ok `#047857`, warn `#A16207`, error `#B91C1C` |

Printed things keep their own ink in both themes: the passport cover (white type, tier metal `--tm2`), stamps, flags.
The one bold move is navy: whatever you chose or sent is the same Caravan navy in both themes; everything else is quiet glass.

## 2. Type

Plus Jakarta Sans everywhere (one family). Scale (px): 11 · 12 · 13 · 14 · 15 · 16 · 17 · 18 · 20 · 22 · 24 · 28 · 34.
Headings `#F4F4F5`, tracking -0.015em. Numbers tabular. Contrast ≥ 4.5:1 (3:1 for ≥24px) on the surface actually behind
the text.

## 3. Shape and space

- No rectangular containers: cards and sections 16–24px radius; rows 12–16px; inputs 12px; pills and buttons 999px.
- Messages has no outer box: the empty-state card, search pill, tabs and each conversation are separate rounded cards.
- Spacing on a 4/8 scale. Touch targets ≥ 44px on phones (≥ 24px anywhere).

## 4. Layout

- The Ask bar is pinned to the bottom of the screen on every signed-in page, phone and desktop (Pass 428). Two bars,
  never both: `#ak-form` on Ask, `#ak-gbar` everywhere else (it hands the message to Ask). Solid `#0F1B33`, 1px edge
  `rgba(255,255,255,.12)`, 24px radius (22px phones), no fade band behind it. Styles: `redesign/~zpinned-ask.css`.
- Phones (≤ 900px): 8px from the sides, 8px + safe-area inset from the bottom; with the on-screen keyboard up it rides
  on top of it (`--akkb` from visualViewport) and the suggestion chips step aside.
- Desktop (≥ 901px): max 760px wide, centred under the content column (`--akcol-l/-w`; follows the side menu and stops
  beside an open details drawer), 16px from the bottom. The dock's lone "Ask" button is gone: the box itself is there.
- The box is a textarea: one line, grows upward to 6 lines (168px), then scrolls. Enter sends, Shift+Enter adds a line
  (said to screen readers via `aria-describedby`). 16px text on phones (no iOS zoom).
- Room at the end of every page: scrollers get `--akdock` + 32px bottom padding (`--akdock` = the bar's live height), so
  the last card always stops above the bar. Parents of a scroller add no clearance of their own.
- One composer at a time: the bar steps aside in an open Messages conversation and while the Messages drawer is open.
- Desktop side menu and details drawer float with rounded corners. Nothing overlaps after scrolling to the end
  (checked by `tests/ui/audit.py` → `overlap=0`, `occluded` absent).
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
In the repo (Pass 428): `tests/ui/audit.py` (16 surfaces, same detectors plus cut descenders, text left under the
pinned bar and a missing bar) and `tests/ui/t428.py` (the pinned bar's behaviour). See `tests/ui/README.md`.
Light glass (Dec 14, 2026): the same `audit.py` with the seed's theme set to `light` (the `light` detector doesn't apply;
the passport cover's type shows as a contrast hit because the audit can't read its gradient — it's white on blue), plus a
light/dark contrast scan of 16 screens and open conversations, and a theme round-trip (Appearance → Light at once,
survives navigation and reload, Ask and Messages work, Midnight brings Navy back).
