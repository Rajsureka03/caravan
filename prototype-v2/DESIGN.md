# Caravan design system: "Night editorial" (Prototype v2)

Chosen by Raj on Dec 11, 2026 (direction A, with a floating glass dock). This file is the source of truth for every
screen in `prototype-v2/`. Tokens live in `redesign/99…151-night-tokens.css` as CSS variables; screens only use the
variables, never raw hex. The previous Par Avion system is kept in `DESIGN-par-avion-2026-11.md` for reference.

**Status (Pass 331, Dec 11, 2026, Raj): paused.** Every view, Feed and Events included, is back on the app's light surface
system (`html.sp-light`). `html.cv-night` is never set, so the night styles in `redesign/99…151-night-tokens.css` and
`99…152-night-events.css` are inert. Still in force app-wide from this system: Plus Jakarta Sans for UI, JetBrains Mono
for metadata, -0.02em on page titles.

## 1. Colour

| Token | Value | Use |
|---|---|---|
| `--cv-canvas` | `#0A0A0C` | Page background (deep obsidian) |
| `--cv-s1` | `#121216` | Raised surface: cards, list rows |
| `--cv-s2` | `#18181E` | Higher surface: menus, sheets, inputs, pressed rows |
| `--cv-line` | `rgba(255,255,255,.06)` | 1px hairline that separates surfaces (instead of shadows) |
| `--cv-line-2` | `rgba(255,255,255,.10)` | Hairline on hover / focus |
| `--cv-ink` | `#ECECEF` | Primary text (never pure #FFFFFF) |
| `--cv-ink-2` | `#A3A3AD` | Secondary text |
| `--cv-ink-3` | `#6E6E78` | Tertiary text, timestamps, placeholders |
| `--cv-accent` | `#FF6B00` | Saffron. ONLY primary CTAs, the active indicator, one key highlight per view |
| `--cv-accent-ink` | `#1A0B00` | Text on saffron |
| `--cv-accent-soft` | `rgba(255,107,0,.14)` | Active pill fill |
| `--cv-ok` | `#3DD68C` · `--cv-warn` `#F5B544` | Status only, always with a word and an icon |
| `--cv-glass` | `rgba(255,255,255,.03)` + `blur(14px) saturate(1.4)` | ONLY floating nav, sticky headers, modals, overlays |

Rules: no pure black or pure white; no purple/indigo, no neon teal; no gradients on surfaces; depth comes from the
three surface steps + hairlines, not drop shadows. Glass is never used on in-feed cards.

## 2. Type

- UI and headings: **Plus Jakarta Sans** 400/500/600/700. Display headings 600–700, tracking `-0.02em`, line-height 1.1.
- Metadata, timestamps, counts, prices, distances: **JetBrains Mono** 400/500, 11–12px, tracking 0.
- Scale (px): 11 · 12 · 13 · 15 (body) · 17 (card title) · 22 (section) · 28 (page title, mobile) · 34 (page title, desktop).
- Labels: sentence case, 1–3 words. No "Welcome back", no "Unlock…", no multi-line card blurbs.

## 3. Space, shape

- Spacing scale: 4 · 8 · 12 · 16 · 20 · 24 · 32 · 48 (`--cv-1` … `--cv-8`).
- Radius: 10 (controls) · 14 (pills/inputs: 999) · 18 (cards) · 24 (sheets).
- Cards vary by content: media posts go edge-to-edge in the column; text posts are compact; creator videos are full-width
  media with a single caption line. Never a grid of identical boxes.

## 4. Icons

- Inactive: 1.5px line weight. Active/selected: filled or duotone (saffron for the active dock item).
- Migration to Phosphor shapes (regular / fill / duotone) happens view by view; until then line icons render at 1.5px.

## 5. Motion

| Preset | Value |
|---|---|
| `--cv-spring` | `linear()` curve ≈ spring stiffness 400 / damping 30 (press, toggles, hover lift) |
| `--cv-press` | scale .97 on press |
| `--cv-enter` | opacity 0→1, translateY 8px→0, 250ms, 30ms stagger, first 10 items only |
| Reduced motion | all of the above become a 120ms opacity fade or nothing |

Only `transform`, `opacity` and `clip-path` animate.

## 6. Disclosure

Secondary card actions (tune, share) stay hidden on hover-capable screens until the card is hovered or focused; on touch
screens they stay visible. Details open in drawers, never full-page reloads.
