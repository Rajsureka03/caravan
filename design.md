# Caravan — design.md

## Aesthetic
**Warm, high-utility "Forest" light mode: Ramp/Brex density with Rho contrast.**
- A crisp grid of tactile, data-dense cards on a warm alabaster canvas.
- A deep forest-green top bar and primary actions; amber reserved for highlights and progress.
- Calm and human, never generic SaaS or "AI": no mesh gradients, glows, neon or emoji-as-decoration, and no walls of text.
- Single light theme by design. Classic and Dusk stay available as alternate skins, but Forest is the reference.

## Color
**One neutral ramp and one sharp accent. Nothing else.**
- The ramp runs from warm stone at the light end to deep forest green at the dark end. The brand green *is* the ramp's darkest step: it does structure, text and primary buttons.
- Amber is the only accent, used just for "look here" moments.
- No Tailwind slate/blue/purple/pink/teal anywhere (`bg-slate-900`, `text-blue-500` etc. are banned).

### Neutral ramp ("sage-stone")
| Step | Hex | Use |
|---|---|---|
| `n-50` | `#FAF8F5` | Page canvas, drawer background, selected-option fill |
| `n-100` | `#F4EFE6` | Wells, tags/chips, verification strip, segmented control track |
| `n-150` | `#EFE8DB` | Avatars, meter tracks, pressed wells |
| `n-200` | `#EAE6DF` | 1px borders and dividers |
| `n-300` | `#DDD6CA` | Input borders, hover borders |
| `n-400` | `#B7B0A4` | Disabled icons, placeholder strokes |
| `n-500` | `#8E897F` | Meta text, placeholders, mono labels |
| `n-600` | `#5F5C55` | Secondary text |
| `n-700` | `#3F443E` | Tag text, body on tinted surfaces |
| `n-800` | `#1E2A24` | Primary text |
| `n-900` | `#0F2E23` | Header bar, primary buttons, selected pills, headings, links |
| `n-950` | `#0A1F18` | Pressed primary, deepest surfaces |
| card | `#FFFDF9` | Card and input surface (one step above `n-50`) |

### Accent (amber), the only color with saturation
| Token | Hex | Use |
|---|---|---|
| `accent` | `#D97706` | Active-tab underline, progress bars, saved bookmark, focus ring, the selected-option edge, the latest answer's dot |
| `accent` on dark | `#F59E0B` | The same roles on `n-900` surfaces (header underline, readiness ring, badge counts) |
| `accent-strong` | `#B45309` | Accent text on light surfaces (e.g. the "Q" mark) |
| `accent-soft` | `#FDF3E1` | Small accent backgrounds only (the "Q" mark) |

**Accent budget:** at most one accent element per component and a few per screen. Never use the accent as a large fill, never as a tag color, never as decoration.

### Semantic
- **Error:** `#B42318` on `#FBEAE6`, and only for errors.
- **Success and verified:** use `n-900` plus a check icon. There's no separate green.
- **Warnings and deadlines:** `n-800` text with the accent edge or dot, not an amber box.

### Rules
- All tags, chips, avatars and badges use neutral steps (`n-100` background, `n-700` text).
- Body text keeps at least 4.5:1 contrast.
- Never use pure `#FFFFFF` or `#000000`.

## Dark tone, high contrast (default since Nov 8, 2026)

Forest has two tones. **Dark** is the default; **Light** is everything above. Same layout, spacing, type, motion,
drawers and components in both; only colour changes, plus the story bubbles and avatar rings that exist only in Dark.
Code: `caravan-theme-forest-dusk.css` on `html[data-theme="forest"][data-tone="dusk"]` (internal name kept).
Switch per browser with `?tone=light` / `?tone=dusk`, the account menu ("Look: Dark · switch to Light"), or the page-foot line.

| Role | Colour | Contrast |
|---|---|---|
| Page canvas | `#080D1A` (calm layer; was `#07090E`), with a static 7% school-colour wash at the top | |
| Card surface | `#0F172A`, 1px `rgba(255,255,255,.08)` hairline | |
| Overlays (modals, drawers), hover surface | `#1E293B`; wells inside an overlay drop back to `#0F172A` | |
| Borders, dividers, inputs | `#374151` (cards use `#1F2937`, darkening to `#374151` on hover) | |
| Headings | `#FFFFFF` | 17.7:1 on cards |
| Body text | `#F3F4F6` | 16.1:1 |
| Secondary text | `#9CA3AF` | 6.9:1 |
| Primary action (buttons, active tab, focus, story ring, avatar ring) | `#F97316`, text on it `#07090E` | 7.0:1 |
| Orange text and links | `#FB923C` | 7.6:1 |
| Meaningful tags | `#A5B4FC` text on `rgba(129,140,248,.14)` with a `rgba(129,140,248,.4)` border | >8:1 |
| Positive / live (match meters and labels, checklist progress, online dot) | `#34D399` | 9.3:1 |
| Errors | `#F87171` / `#FCA5A5` | |

Rules
- **No gradients.** Solid colours only.
- **Every text element passes WCAG AA** against its own container (4.5:1, or 3:1 for large text). Checked automatically across
  Community, Events, Job board, Marketplace, Academics, My profile and the profile drawer (about 5,000 text elements, 0 failures).
- **Buttons:** primary = solid `#F97316` with near-black bold text; secondary = card slate with a `#374151` border and white text.
- **Indigo tags only where the tag means something:** student status, match reasons, visa evidence (F-1, OPT, CPT, H-1B),
  event types and "for you" reasons, profile-drawer badges. Interests, filters and plain descriptors stay neutral slate.
- **Selected pills and sub-tabs:** coral border + `rgba(249,115,22,.14)` wash + white text.
- **Story bubbles:** 62px circles under the header, line icons. Grey ring at rest, solid coral when current; the "you" bubble's ring fills mint with checklist progress.
- **Avatar rings:** 2px solid coral; online students also get a mint dot and a soft coral halo.
- Radii stay 16px for cards.

## School identity (Nov 8, 2026; caravan-school.js)

- **School colours (dark look, accents only).** The student's school replaces coral in the accent roles: active tab, story
  and avatar rings, focus ring, selected pills, primary buttons, and a 3px header stripe. The accent is the school's primary
  colour (or a vivid secondary when the primary is too dark), lightened until it reaches 5.3:1 on `#07090E`. That keeps
  near-black button text at 4.5:1 or better and lets the accent double as text on cards. Canvas, cards and text never change.
  Students can turn it off on My profile ("Use my school's colours"). Schools without data keep coral.
- **Connection celebration.** 2.0s (same school) or 2.4s (two schools), full screen, ends early on Close, a tap anywhere,
  or Esc. The backdrop is the school colour darkened to 7:1 or better against white text. Mascots sit on a light sticker disc
  with ink outlines, plus 22 to 34 confetti pieces in the schools' colours. CSS transforms and opacity only.
- **Quiet notice instead** when the OS asks for reduced motion, celebrations are off, or the other school is on the
  student's quiet list: a static bottom notice (role=status), dismissible, gone after 6s.
- **Mascots** are original drawings (bee, dog, bear, tiger, bird, wolf, lion, horse, devil, tree, cat, gator) or an
  initials medallion. They are not official marks. Licensed art can be dropped into each school's `asset` slot, and if it
  fails to load, the drawing shows instead.

## Typography
Rules taken from Greptile, Brex, Ramp and Rho:
- **Contrast in size:** a big, heavy, tightly tracked display set against small, quiet text.
- **Monospace uppercase micro-labels:** nav items, eyebrows, counts and status lines.

Fonts:
- **Display:** Bricolage Grotesque, 600–700, tracking −0.035em (h1) / −0.022em (h2), line height 1.04, `text-wrap: balance`.
- **Body / UI:** Figtree, 400–700.
- **Mono:** JetBrains Mono, 500, UPPERCASE, tracking +0.08–0.10em. Used for top-nav labels, eyebrows, result counts ("9 STUDENTS, BEST MATCHES FIRST"), ring percentages and badge counts.
- Tabular numbers (`font-variant-numeric: tabular-nums`) for counts, prices, dates and percentages.

**Strict scale: five sizes plus a mono label. No other sizes.**

| Style | Font | Size / line height | Weight / color |
|---|---|---|---|
| Page title | Bricolage | 28 / 1.1 | 700, `n-900`, −0.035em |
| Section | Bricolage | 18 / 1.3 | 600, `n-900` |
| Card title | Bricolage | 15.5 / 1.3 | 600, `n-900`, −0.01em |
| Body | Figtree | 14 / 1.5 | 400, `n-800` |
| Secondary | Figtree | 13 / 1.45 | **400**, `n-600` |
| Meta, tags, chips | Figtree | 12 / 1.4 | 500, `n-700` |
| Mono label (nav, eyebrow, count) | JetBrains Mono | 11–12.5, uppercase, +0.08–0.10em | 500, `n-500` |

**Weight rule:**
- Only titles, buttons and key values are bold (600–700).
- Secondary and meta text is never bold. It is lighter in both weight and color.
- Inline labels such as "Outside class:" are 500 `n-800`, not 600.

Running text is capped at about 65 characters. Page intros are one line.

## Spacing and layout (tight and strict)
- **Base unit 4px.** Allowed steps: 4, 6, 8, 10, 12, 14, 16, 20, 24, 32. Nothing in between.
- **Page:** max width 1200px; side gutter 24px desktop, 16px phone; 20px top and 48px bottom padding; 16px between page blocks.
- **Header:** 64px tall.
- **Page band:** 22px top padding; title-to-subtitle gap 4px.
- **Grids:** card grid `repeat(auto-fill, minmax(270px, 1fr))` with a 14px gap. A section stack uses 16–22px gaps.
- **Two-column pages:** main column plus a 300px right rail, with a 22px gap. Stacks below 1000px.

### Component padding
| Component | Padding |
|---|---|
| Card | 16px; 10px inner gap |
| Panel | 16px |
| Drawer | 18px sides |
| Button | 36px tall on pointer devices, 44px on touch; 14px x-padding |
| Chip / pill | 6px × 12px |
| Tag | 3px × 9px |
| Input | 40–48px tall, 12–14px x-padding |
| List row | 12–14px × 16px |

### Rules
- Use flex/grid `gap` for siblings, never per-element margins.
- No default loose gaps (24px+) inside a card.
- Card edges, baselines and padding are identical across a grid.
- Text that's too long wraps or ellipsizes; it's never clipped.

## Shape and depth
**Radius:** big soft containers, crisp controls.

| Element | Radius |
|---|---|
| Panels and sections (Ask answer, Readiness, drawer header, Ask box) | 20px |
| Cards in grids | 16px |
| Answer step rows | 12px |
| Inputs and selects | 10px |
| Buttons and icon buttons | 8px |
| Tags and reason chips (rectangles, Ramp-style) | 6px |
| Filter toggles and sub-tab pills | 999px |

- **Nested radius:** a control inside a padded group uses the group's radius minus the padding. For example, the Ask box is 14px and its button 8px.

**Elevation:** mostly flat. Hairline borders do the separating work, and depth comes from white surfaces on a tinted (sand) panel. Shadows are wide, faint and low-alpha; only overlays get a real shadow.
- `s1` rest (cards, panels): `0 1px 2px rgba(15,46,35,.04), 0 2px 8px rgba(15,46,35,.035)`
- `s2` hover: `0 1px 2px rgba(15,46,35,.05), 0 14px 32px -14px rgba(15,46,35,.16)`
- `s3` overlay (drawers, menus): `0 1px 3px rgba(15,46,35,.06), 0 28px 64px -18px rgba(15,46,35,.30)`
- Primary buttons: inner top highlight plus `0 1px 2px rgba(15,46,35,.22)`, deepening on hover.
- Header: a 1px dashed hairline underneath (Greptile frame lines) instead of a shadow.

## Motion: calm and responsive, never busy (Nov 12, 2026; caravan-calm.css + caravan-calm.js)
**Nothing moves unless the student touches it.** No loops, pulses, shimmer, floating bits or pointer-following light on
content pages (Map, Marketplace, Academics, Community, Feed, Events). Expressive motion is reserved for real milestones:
the mascot connection screen and checklist milestones (25 / 50 / 75 / 100 %, a finished section).

**Timing tokens** (compositor-only: transform and opacity):
| Token | Value | Use |
|---|---|---|
| `--calm-fast` | 150ms `cubic-bezier(.2,0,0,1)` | hover, press, colour and border changes, list fade-ins |
| `--calm-base` | 180ms ease-out | the gliding active-tab indicator, list reorder glides |
| `--calm-overlay` | 200ms `cubic-bezier(.16,1,.3,1)` | modals and drawers in (out: 160ms); backdrop fades with them; no overshoot |

**One interaction vocabulary:**
- **Cards** don't lift or scale: on hover their hairline edge brightens (`rgba(255,255,255,.08)` to `.16`).
- **Buttons:** `scale(0.98)` while pressed; fills change on hover.
- **Tabs and sub-tab pills:** one indicator glides from the old tab to the new (FLIP, 180ms). Header nav: a 2px accent bar.
  Pills (dark look): the indicator draws the 18% school wash and 1.5px edge.
- **Lists:** new items fade in over 150ms with a 15ms stagger, capped at 150ms in total.
- **Save:** one 200ms scale pulse. **Checklist tick:** the check draws and the ring fills over 400ms; confetti only for milestones.
- **Loading:** still, low-contrast skeletons in the shape of the content (no shimmer).
- **Presence:** online dots and rings are still.

Honor `prefers-reduced-motion`: every animation and transition drops to an instant change.

## Components (reference)
- **Top bar:**
  - forest background
  - logo mark in amber
  - nav buttons 38px tall: idle `cream/72%`, hover `white/7%` fill, active `white/11%` fill plus a 2px amber underline
  - right-side tools as translucent outline buttons
  - initials avatar `#E8D9BE` on forest text
- **Page band:** title, one-line subtitle, optional stat tiles, then sub-tabs (segmented pills; selected = forest fill, cream text).
- **Student card:** 44px avatar with online dot; name and "school · program"; status tags; 2-cell fact grid (From / Mutual, or Budget / Move-in); actions Connect (primary) plus Message (outline); bookmark top-right.
- **Profile drawer:** 460–520px wide (100% on phone); forest header band, about, facts grid, "Can help with" chips, recent activity, inline composer; footer with Message and Connect.
- **Ask Caravan:**
  - question box first (raised `s2`), prompt chips under it
  - each answer is a full-width card with an even 1px hairline (no side rule); the latest answer gets an `accent-line` border and a 6px amber dot top-right
  - the question is a "Q" heading
  - steps are numbered cards (forest number badge), with sources at the end
  - no chat bubbles or avatars
- **Readiness:** a forest panel with an 84px amber progress ring, "N of 26 steps done", "Next up" and "Ask how", then the stage accordion with checkboxes.
- **Events:** filter chips ("From your community", "★ Picked for you", Free, My plans); a featured card plus a 4-column matrix of event cards; a date block in forest.
- **Job board:** search bar plus filter chips; cards (or a dense table) with visa evidence tags F-1 · OPT · CPT · H-1B in semantic tints.
- **Toasts:** forest pill, bottom-center, with an Undo action, 3s.

## Voice
- Short, task-oriented, reassuring: "No rush." "Request sent." "Next up: …"
- Name things the way students do (DSO, I-20, OPT), and spell out once if needed.
- Never robotic or corporate; no exclamation spam. Errors say what happened and how to fix it.

## Accessibility
- Visible focus: a 2px amber outline with a 2px offset. Tap targets at least 36px (44px on phone).
- Every interactive element is keyboard-reachable; Esc closes drawers; state is shown in form (chip, fill, check), not color alone.

## Containment (distill rules)
- **One level of boxes.** A page section is plain: a heading plus content on the canvas. Only the repeated item (student, event, book, job) is a card.
- **No borders on borders.** A box never sits directly inside another bordered box. The outer wrapper loses its border, background and shadow, and a hairline (`border-top: 1px --line`) introduces the section instead.
- **Inside a card**, separate content with spacing and hairline dividers, not nested boxes. For example, Ask answer steps are divided rows with a number badge.
- **No hero sections.** Page titles are 26–32px with a one-line subtitle and a 14px stack gap. Decorative banners are removed; the profile drawer has no cover band.
- **Banners are slim strips:** the verification strip is a sand row with a small button, and nudges are plain text with an outline button. There's one dark promise strip on Jobs at most.
- **Form controls carry their own border**, so their containers (filter rail, "Asking about", job search, location picker) have none.
