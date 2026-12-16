---
name: Caravan (prototype-v2)
description: Quiet navy and frosted glass for newcomers to the US; the one bold colour is whatever you chose.
colors:
  navy-canvas: "#080E1E"
  navy-card: "#0F1B33"
  navy-nested: "#132342"
  navy-input: "#0D162B"
  navy-hover: "#1A2E56"
  navy-selected: "#1E3A6E"
  caravan-navy: "#1B325E"
  caravan-navy-hover: "#23407A"
  moon-ink: "#F4F4F5"
  moon-ink-soft: "#A1A1AA"
  navy-placeholder: "#8B95A8"
  sky-link: "#93C5FD"
  sky-focus: "#60A5FA"
  navy-edge: "rgba(255,255,255,.08)"
  navy-edge-2: "rgba(255,255,255,.12)"
  navy-edge-3: "rgba(255,255,255,.16)"
  navy-edge-4: "rgba(255,255,255,.22)"
  mint-ok: "#34D399"
  amber-warn: "#F5B544"
  coral-error: "#F87171"
  frost-canvas: "#EEF2F7"
  frost-glass: "rgba(255,255,255,.72)"
  frost-glass-strong: "rgba(255,255,255,.88)"
  frost-nested: "#E4EAF3"
  frost-hover: "#DCE4EF"
  frost-input: "#FFFFFF"
  slate-ink: "#0F172A"
  slate-ink-soft: "#475569"
  slate-placeholder: "#64748B"
  cobalt-link: "#1D4ED8"
  slate-edge: "rgba(15,23,42,.10)"
  slate-edge-2: "rgba(15,23,42,.16)"
  slate-edge-3: "rgba(15,23,42,.24)"
  switch-off: "#74839A"
  switch-knob: "#94A3B8"
  forest-ok: "#047857"
  ochre-warn: "#A16207"
  brick-error: "#B91C1C"
typography:
  display:
    fontFamily: "'Plus Jakarta Sans', ui-sans-serif, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "'Plus Jakarta Sans', ui-sans-serif, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  title:
    fontFamily: "'Plus Jakarta Sans', ui-sans-serif, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "'Plus Jakarta Sans', ui-sans-serif, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  meta:
    fontFamily: "'Plus Jakarta Sans', ui-sans-serif, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "'Plus Jakarta Sans', ui-sans-serif, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.3
  code:
    fontFamily: "'JetBrains Mono', ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  ctl: "12px"
  input: "14px"
  card: "18px"
  sheet: "24px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.caravan-navy}"
    textColor: "#FFFFFF"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.caravan-navy-hover}"
  button-secondary:
    backgroundColor: "{colors.navy-nested}"
    textColor: "{colors.moon-ink}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "44px"
  chip:
    backgroundColor: "{colors.navy-card}"
    textColor: "{colors.moon-ink}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "44px"
  chip-selected:
    backgroundColor: "{colors.caravan-navy}"
    textColor: "#FFFFFF"
  card:
    backgroundColor: "{colors.navy-card}"
    textColor: "{colors.moon-ink}"
    rounded: "{rounded.card}"
    padding: "16px"
  input:
    backgroundColor: "{colors.navy-input}"
    textColor: "{colors.moon-ink}"
    rounded: "{rounded.input}"
    height: "48px"
  ask-bar:
    backgroundColor: "{colors.navy-card}"
    textColor: "{colors.moon-ink}"
    rounded: "{rounded.sheet}"
  card-light:
    backgroundColor: "{colors.frost-glass}"
    textColor: "{colors.slate-ink}"
    rounded: "{rounded.card}"
    padding: "16px"
---
> **Dec 16, 2026 (Raj): navy is retired.** The app now uses the black-and-white look of /next/events: obsidian #08080A with a faint white grid, zinc surfaces (#18181B / #27272A), ink #F4F4F5 / #A1A1AA, a charcoal selected state and a near-white primary action with dark text (Light theme: white and zinc, black ink, black for what you chose). Every navy, slate and blue value was converted to the gray of the same luminance, so contrast is unchanged; `redesign/~~k-black-white.css` pins the exact tokens. Where this file says navy below, read the matching gray. Status colours keep their hue.

# Design System: Caravan (prototype-v2)

Source of truth for every screen in `prototype-v2/`. caravan-next (`/next`) keeps its own design record and is not bound by this file. Styles live in `redesign/*.css`, inlined in name order by `build.py`. The tokens above come from `redesign/~system.css` (Navy, `--sys-*`), `redesign/~~d-light-glass.css` (Light glass, `--lt-*`, only under `html[data-theme="light"]`) and the type-scale layer (`--fs-*`, `--font-sans`). New CSS goes in `@layer cv-system` and uses the `--sys-*` tokens, so one rule serves both themes. Older systems are kept for reference only: `DESIGN-night-editorial-2026-12.md` (paused Dec 11) and `DESIGN-par-avion-2026-11.md`. The free-form version of this file (Dec 14) is in `backups/DESIGN-navy-pre-standard-20261216.md`.

## Overview

**Creative North Star: "Your Choice in Navy"**

Caravan is for people learning a new country, so the interface stays calm and gets out of the way. Everything a member hasn't acted on is quiet: dark navy surfaces at night, frosted glass by day, gray edges, one family of type. The one bold colour is Caravan navy (#1B325E), and it means one thing in both themes: this is yours. The tab you're on, the filter you picked, the message you sent, the option you're comparing, the switch you turned on.

Two themes share one structure. **Light glass** (Crisp Light and Warm Daylight) is what new visitors get: a pale slate canvas with frosted white cards that blur the soft fields behind them. **Navy** (Midnight and High Contrast) is the dark theme. Profile › App & security › Appearance switches between them, and Match device follows the device. Some pages (Ask, Feed, Jobs, Events, Market, Food, Connect, Profile, Messages, Discover, Options) also carry the older `html.sp-light` class. Printed things keep their own ink in both themes: the passport cover (white type, tier metal), stamps and flags.

What it rejects: gradients and glows on surfaces, bounce easing, emoji as decoration, purple, square containers, and anything that ranks or highlights for reasons the member can't see.

**Key Characteristics:**
- Quiet surfaces; Caravan navy marks the member's own choices and actions.
- Two themes, one structure: Navy at night, frosted glass by day.
- Rounded everywhere: cards 18–24px, pills and buttons fully round.
- One typeface, Plus Jakarta Sans, with tabular numbers.
- The Ask bar is always pinned at the bottom; nothing hides under it.

## Colors

A deep navy family for night, a slate-and-frost family for day, and a single shared navy that crosses between them.

### Primary
- **Caravan Navy** (#1B325E; hover #23407A): selected rows, tabs and pills, primary and send buttons, your own messages, compare picks, switch "on". Always white text on it, in both themes.

### Neutral (Navy theme)
- **Navy Canvas** (#080E1E): the page.
- **Navy Card** (#0F1B33): cards, sheets, the Ask bar. A 3% white lift is allowed on cards.
- **Navy Nested** (#132342): sections inside cards, pills, rows, secondary buttons.
- **Navy Input** (#0D162B): text fields.
- **Navy Hover / Selected** (#1A2E56 / #1E3A6E).
- **Moon Ink** (#F4F4F5) for headings and body; **Moon Ink Soft** (#A1A1AA) for secondary text; **Navy Placeholder** (#8B95A8).
- **Navy Edges** (white at 8%, 12%, 16%, 22%): hairlines from quiet to emphasised; 22% for hover and active edges.
- **Sky Link** (#93C5FD) for links; **Sky Focus** (#60A5FA) for focus rings.

### Neutral (Light glass theme)
- **Frost Canvas** (#EEF2F7) with two fixed, very soft fields behind it (navy 7% top-left, sky 8% bottom-right) so the glass has something to frost.
- **Frost Glass** (white at 72%, `blur(20px) saturate(160%)`): cards, bars, composer, side menu. **Strong Frost** (white at 88%) for overlays and quick actions.
- **Frost Nested** (#E4EAF3; hover #DCE4EF): pills and secondary buttons. **Frost Input** (#FFFFFF).
- **Slate Ink** (#0F172A); **Slate Ink Soft** (#475569, 7.5:1 on white); **Slate Placeholder** (#64748B).
- **Slate Edges** (slate at 10%, 16%, 24%); edges are slate in this theme, never white.
- **Cobalt Link** (#1D4ED8), also the focus colour.
- **Switch Off** (#74839A, 3:1 non-text contrast); knob #94A3B8.

### Status
- Navy: **Mint** ok (#34D399), **Amber** warn (#F5B544), **Coral** error (#F87171).
- Light: **Forest** ok (#047857), **Ochre** warn (#A16207), **Brick** error (#B91C1C).
- Sponsorship pill #061A44; "No sponsorship" #2A1420 with #FECACA text (Navy).
- "Sample" tags use the warn colour as text and outline, never a fill.

### Named Rules
**The Your Choice in Navy Rule.** Caravan navy (#1B325E) appears only on things the member chose, sent or is acting on. If nothing was chosen, nothing is navy.

**The No White Night Rule.** In Navy there are no white or light backgrounds anywhere; text is white or a white alpha. (Audit: `light=0`, `palette=0`.)

## Typography

**Font:** Plus Jakarta Sans everywhere (`--font-sans`, falling back to `ui-sans-serif`); JetBrains Mono only for code, pre, kbd and samp. One family keeps the interface quiet; weight and size do the work.

### Hierarchy
- **Display** (700, 24px, 1.25, -0.02em): page titles such as "Options" or "Discover".
- **Headline** (600, 18px, 1.35, -0.01em): section and module headings.
- **Title** (600, 16px, 1.4): card titles and list-row names.
- **Body** (400, 14px, 1.5): descriptions, notes and paragraphs.
- **Meta** (400, 13px, 1.45): secondary lines, counts and dates.
- **Label** (500, 12px, 1.3): small labels, captions and tags.

Numbers are tabular. Text inputs are 16px on phones so iOS doesn't zoom. Contrast is at least 4.5:1, or 3:1 at 24px and up, measured against the surface actually behind the text.

## Layout

- **Spacing:** a 4/8 rhythm (4, 8, 12, 16, 24, 32). Touch targets are at least 44px on phones and 24px anywhere.
- **Content column:** single-column pages centre at about 720px. Desktop shows a side menu and floating details drawer; phones (≤ 767px) show the bottom tab bar Home · Discover · Chat · Options · Yours.
- **The Ask bar** is pinned to the bottom on every signed-in page.
  - Two bars, never both: `#ak-form` on Ask, `#ak-gbar` everywhere else (it hands the message to Ask).
  - Phones (≤ 900px): it sits 8px from the sides and 8px plus the safe area from the bottom, and rides on top of the keyboard (`--akkb`).
  - Desktop: up to 760px wide, centred under the content column, 16px from the bottom.
  - The box is a textarea: one line that grows to 6 lines (168px). Enter sends, Shift+Enter adds a line.
- **Room at the end of every page:**
  - Scrollers get `--akdock` + 32px of bottom padding, so the last card stops above the bar. Parents of a scroller add no clearance of their own.
  - Anything else fixed to the bottom must clear the bar. Example: the Options compare button sits 140px up on phones and 100px on desktop.
- **One composer at a time:** the Ask bar steps aside in an open Messages conversation and while the Messages drawer is open.
- **Overlays sit above docks:** notifications z 9300, requests 9310, event sheet 9450, toast 9600.
- **Events on phones** open a bottom sheet: max 85dvh, never wider than the screen.

## Elevation & Depth

Navy is flat and tonal: depth comes from stepping canvas → card → nested, plus hairline edges. Light glass is lightly lifted: frosted cards with a crisp top rim and one soft ambient shadow.

### Shadow Vocabulary
- **Navy rim** (`inset 0 1px 0 rgba(255,255,255,.06), 0 0 0 1px var(--sys-line-2)`): raised controls in Navy.
- **Light rim** (`inset 0 1px 0 rgba(255,255,255,.9), 0 1px 2px rgba(15,23,42,.05), 0 10px 24px -14px rgba(15,23,42,.18)`): glass cards and bars in Light.
- **Input focus** (`0 0 0 2px rgba(59,130,246,.5)` in Navy; 2px #1D4ED8 at 25–35% in Light).
- **Floating action** (`0 10px 30px -10px rgba(0,0,0,.6)`): only the floating compare button.

### Named Rules
**The Frost Needs a Field Rule.** Glass only goes on surfaces floating over the canvas fields. Never put glass on glass, and never use blur in Navy.

## Shapes

- No rectangular containers.
- Cards and sections use 18px (`--sys-r-card`), sheets and the Ask bar 24px (22px on phones), and rows 12–16px.
- Controls use 12px and inputs 14px. Pills, chips, buttons and tab indicators are fully round (9999px).
- Icons are line icons from the inlined Lucide set (`spSvg`), with no filled glyphs and no emoji.
- Messages has no outer box: the empty-state card, search pill, tabs and each conversation are separate rounded cards.

## Components

### Buttons
Calm pills; navy only when it's the member's action.
- **Primary:** Caravan navy, white text, 44px tall, fully round; hover #23407A.
- **Secondary:** Navy Nested (#132342) or Frost Nested (#E4EAF3), ink text, edge `--sys-line-2`, 44px.
- **Text link:** link colour, underlined with a 4px offset.
- **States:**
  - Focus: 2px outline in the focus colour, 2px offset.
  - Disabled: 45% opacity and a not-allowed cursor.
  - Press: colour change only, no scale or bounce.

### Chips and Filters
- 44px pills on Navy Card / glass, with ink text and edge `--sys-line-2`.
- Selected (`aria-pressed` / `aria-checked`) turns Caravan navy with white text in both themes. It needs explicit `!important`, because the light theme's ink reset would otherwise flatten it.
- A filter pill only shows when it can change the results.
- On phones, filter rows scroll sideways in one line.

### Cards
- Navy Card or Frost Glass, 18px radius, 16px padding, hairline edge.
- Sections inside a card are divided by a top hairline, not nested boxes.

### Inputs
- 48px tall, Navy Input or white, with a pill or 14px radius and 16px text on phones.
- Search fields put the icon inside the pill, and the whole pill shows the focus ring (`:focus-within`).

### Navigation
- **Phone tab bar (≤ 767px):** Home · Discover · Chat · Options · Yours.
  - Icons over labels, and the current tab is marked with `aria-current`.
  - The unread badge sits on Chat ("Chat, N unread messages").
- **Desktop top dock:** Ask, then Discover, Options, Yours.

### Ask Bar (signature)
- Solid Navy Card (frosted glass in Light), 1px edge (white at 12% in Navy), 24px radius, no fade band behind it.
- The send button is Caravan navy.
- Always present, never covering content.

### Option Card (signature, Options tab)
- Same four sections in the same order on every card: Cost & fees, Eligibility, Documents, Student reviews.
- Missing values read "Not listed".
- A disclosure line is always visible ("No commercial relationship" / "Caravan partner · paid" / "Sponsored"), with paid relationships in the warn colour.
- Compare picks turn Caravan navy; the compare table scrolls sideways inside its card.
- Guidance panels use a dashed edge so they never read as a listing.

## Do's and Don'ts

### Do:
- **Do** use the `--sys-*` tokens in `@layer cv-system` with `!important`, so one rule serves Navy and Light.
- **Do** keep Caravan navy (#1B325E) for chosen, sent and selected things, with white text.
- **Do** keep text inputs at 16px on phones and tap targets at 44px.
- **Do** label sample data "Sample", in the warn colour as an outline tag.
- **Do** use 200ms ease-out (`cubic-bezier(.22,1,.36,1)`) on colour and border; 120ms for fast feedback.
- **Do** turn transitions and sheet entrances off under `prefers-reduced-motion`.
- **Do** make empty sends focus the box instead of doing nothing.

### Don't:
- **Don't** use white or light backgrounds in Navy.
- **Don't** use gradients, glows, purple, bounce easing or emoji decoration.
- **Don't** use square containers; every card, row and control is rounded.
- **Don't** put anything fixed at the bottom that the Ask bar can cover, or leave content under it.
- **Don't** use pulsing or looping attention animations.
- **Don't** rank, highlight or colour a listing because of a commercial relationship.

## Verification

- **In the repo (Pass 428):**
  - `tests/ui/audit.py` checks 16 surfaces with detectors for: light, palette, contrast, square, overlap, target, font-size scale, clipped text, horizontal scroll, cut descenders, text left under the pinned bar, and a missing bar.
  - `tests/ui/t428.py` checks the pinned bar's behaviour. See `tests/ui/README.md`.
- **Exit gate:** every count is 0 at phone 390 and desktop 1440.
- **Light glass:**
  - Run the same `audit.py` with the seed's theme set to `light`. The `light` detector doesn't apply there.
  - The passport cover's type shows as a contrast hit because the audit can't read its gradient; it's white on blue.
  - Also run a light/dark contrast scan and a theme round-trip.
