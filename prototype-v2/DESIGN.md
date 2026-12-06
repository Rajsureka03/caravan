# Caravan "Par Avion" design system (Prototype v2)

Provided by the founders on Nov 22, 2026 as the design brief for the Prototype v2 redesign. This is the design reference
for everything in `prototype-v2/` (the root `DESIGN.md` describes the older Forest theme of the old live site).

The look of Caravan Prototype v2 and the Caravan Studio: an airmail envelope. Royal blue and red, a gold highlight, a pale-blue "sheet" background, airmail chevron stripes, postage stamps and postmarks.

## 1. Color
| Token | Hex | Use |
|---|---|---|
| `--blue` | `#1F3D8C` | Top bar, headlines, links, outlined buttons and chips, selected states |
| `--blue-deep` | `#142A66` | Darker blue surfaces, hover on blue |
| `--blue-ink` | `#0E1F4D` | Deepest blue: strong text on light, toasts in the Studio |
| `--red` | `#D7262E` | Primary action buttons, airmail stripes, hearts / likes |
| `--red-deep` | `#A8161D` | The pressed "bottom edge" under red buttons, red hover |
| `--gold` | `#F6C342` | Focus outline, text selection, badges and counts |
| `--gold-deep` | `#8A6200` | Gold text on light surfaces |
| `--sheet` | `#E9EEF5` | Page background (pale blue-grey) |
| `--paper` | `#F7F9FC` | Cards, panels, drawers, inputs |
| `--rule` | `#C9D3E3` | 1px borders and dividers |
| `--ink` | `#16181D` | Body text, toasts |
| `--mute` | `#4B5568` | Secondary text, meta, placeholders |

Tints: liked `#FBE3E4` bg / `#F3B9BC` border; saved or selected (blue) `#EEF2FB`.
Rules: red is for the main action and for "love" (hearts). Blue does structure, links and secondary actions. Gold is only for focus, selection and small highlights. Text selection is gold on ink. Sample data is always labelled "Sample".

## 2. Typography
Display: Big Shoulders Display 600/800/900 (headlines, page titles, big numbers, wordmark; often uppercase; line height 0.86–1.08).
Body / UI: Schibsted Grotesk 400/500/600/700. Studio posts only: Fraunces, Caveat.
Sizes: landing headline clamp(64px, 8.6vw, 132px) lh .86 tracking -0.015em; page headline clamp(44px, 5.4vw, 80px) lh 1.08;
section titles 20–30px display; big numbers ~52px display 900; body 14–16px (16 base, 14 most common UI); meta 12–13.5px; fine print 11–12px. Phones: inputs 16px.

## 3. Layout and spacing
Content max 1240px, 24px side padding. Sticky blue top bar 66px with the airmail stripe underneath. Gaps 8/10/12/14/18/22px.
Cards: paper, 1px rule border, ~22px padding, 14px inner gap. Breakpoints 1000 / 760 / 640 / 600px. Safe-area insets; viewport-fit=cover.

## 4. Shape and depth
Radius: chips/pills/toggles/small icon buttons 999px; avatars 50%; primary buttons, tags, toasts 6px; smaller buttons 8px; inputs 10px; panels/sheets 12–14px; tiny marks 2–4px.
Depth: mostly flat; borders separate things. The one real shadow is the red button's pressed edge.

## 5. Signature airmail elements
Chevron stripe: `repeating-linear-gradient(-45deg, var(--red) 0 14px, var(--paper) 14px 21px, var(--blue) 21px 35px, var(--paper) 35px 42px)`; background layers, never side borders.
Postage stamps (`countryStamp()`: monument over flag); Passport stamps only after confirmed registration.
Postmark: round, dashed, tilted about -12°, "PAR AVION" with a route. Connect animation: globe, flight arc, flag postmark. Wordmark "Caravan." with a red full stop.

## 6. Components
Primary `.btn`: red, white bold 16px, 48px tall, 22px padding, 6px radius, `box-shadow: 0 2px 0 var(--red-deep), 0 10px 22px -12px rgba(168,22,29,.7)`; hover lifts 1px (edge 3px), press sinks 1px (edge 1px), 150ms.
Ghost: transparent, 2px blue inset outline, blue text. Disabled: reduced opacity, not-allowed.
Chip: 38px, 14px padding, 2px blue border, pill, blue 13–14px semibold; selected = blue fill, white text.
Reactions `.rv-ic`: 36px pill, 1.5px rule border, white; heart pressed red tint; like/save blue tint; icon 1.25x on press.
Top bar (computers): blue 66px, wordmark, tabs, red Ask pill, bell with gold count, envelope, initials avatar; current tab = paper pill with blue text.
Phones (≤760px): one-row top bar + bottom tab bar (Home, Explore, +, Inbox, You).
Cards and panels: paper, rule border, generous padding; repeated items are cards, page sections are plain.
Drawers: one host `#evd`, focus trap, Escape closes; phones: bottom sheets with a grab handle.
Messages rail: blue rail on the right with online avatars; opens into a panel.
Toasts: ink, white semibold, 6px radius, 12×18 padding, bottom center, slide up 350ms.
Stories row: circular avatars with a gold → red → blue ring; "Today" first.

## 7. Motion
One easing `--ease: cubic-bezier(.16,1,.3,1)`. 150ms buttons/hovers, 350ms toasts, 500ms progress. Scale pops on likes (1.25x), button lift/press.
Never pulsing, looping or attention-seeking animation; entrances play once. prefers-reduced-motion turns movement off.

## 8. Accessibility
Focus: outlines, never glows (3px solid gold, 3px offset; 3px blue on light-gold areas). Tap targets 36px computers, 40–44px phones.
Keyboard reaches everything; Escape closes drawers. State shown in form, not colour alone. ~100 languages for writing.

## 9. Voice
Short, warm, practical. Airmail words where they fit (passport, stamps, postmarks). Deal tiers are Bronze / Silver / Gold / Platinum (founder decision, Nov 27, 2026). Honest; samples labelled.

## 10. Apple HIG rules (added Nov 22, 2026, founders' decision)
Par Avion stays the look. On top of it, every UI change follows Apple's Human Interface Guidelines where they are
universal (the installed `apple-hig` skill in `.agents/skills/apple-hig/`, web guidance in its `references/beyond-apple/web.md`):
- **Tap targets:** at least 44 × 44px on phones (≤760px); at least 24 × 24px everywhere (WCAG 2.5.8). Small text links get an
  invisible 44px hit area (see `redesign/70-hig.css`) instead of looking bigger.
- **Text size:** nothing below 11px for real text (decorative captions inside stamp art are exempt). Text grows with the
  reader's text-size setting: all font sizes are rem (checked at 200%); only fixed chrome and drawings (top bar, phone tab
  bar, date postmarks, avatars, badges, stamp captions) keep px, as Apple's own bars cap Dynamic Type.
- **Hierarchy and labels:** one clear purpose per screen; every control has a name screen readers announce; meaning never
  depends on colour alone; specific button labels, plain language, no blame in errors.
- **Motion:** respect prefers-reduced-motion. **Feedback:** every action shows its result.
- **Liquid Glass hybrid (Nov 22, 2026, founders' decision; branch `design/liquid-glass-hybrid`, `redesign/80-glass.css`):**
  content stays Par Avion flat paper (cards, stamps, postmarks, Big Shoulders headings). The floating chrome is glass:
  tinted-blue top bar, floating glass tab bar on phones, menus/pop-overs/bell panel (86% paper), Ask Caravan sheet (thick),
  toasts and the New look switch (dark), controls over video (ultra-thin dark). Never glass on content cards or reading text.
  Solid fallbacks for prefers-reduced-transparency, prefers-contrast: more, and browsers without backdrop-filter.
  Concentric chrome radii: sheet 22, menu 16, control 12, pills fully round. Spring motion (CSS linear()) for state
  changes only. Body text and controls use the system font (`system-ui, -apple-system, …`: San Francisco on Apple
  devices); SF Pro/Compact/Mono and SF Symbols are never bundled (licence). One icon weight: 24-unit icons at stroke 2,
  round caps. Even-width numerals for counts, badges, dates and prices.
- **Dark mode, "night airmail" (Nov 22, 2026, `redesign/90-dark.css`):** follows the device by default; Profile ›
  Appearance offers System / Light / Dark (saved per device as `caravan2.theme`; a boot script at the top of src.html sets
  `html[data-theme]` before styles load, so there's no flash). Palette: sheet #0B1220, paper #141D30, card #1A2440,
  rule #2E3E63, ink #E8EDF6, mute #A9B5CB, blue text #9DB8FF / blue fill #27449E, red fill #D7262E / red text #FF8A90,
  gold #F6C342 (dark text on gold). Fills and text use separate tokens (`--blue-fill`, `--red-fill`, `--ink-fill`,
  `--card`) so a colour never has to be both. Physical objects (passport book, coupons, gold avatars and labels) stay
  light paper with their light-mode colours inside. The airmail stripe keeps its real colours. Checked: no text below
  4.5:1 (3:1 large) on any screen, computer and phone.

## 11. Ambient glass (Nov 23, 2026, founders' decision, `redesign/97-ambient.css` + `<script id="amb-js">`)
- **Glass cards everywhere:** content cards and panels on every page are frosted glass (light: white 62% + 18px blur;
  dark: white 7.5%; 1px light hairline, top-edge highlight). Only the outermost container blurs; nested cards get a light
  tint. **Paper objects stay paper:** passport book, coupons, the phrase postcard, stamps, postmarks, the food passport.
  Text keeps ≥4.5:1 (checked in both themes); reduced transparency / more contrast / no blur support → solid paper.
- **Ambient exception to "no looping motion":** the background only may move continuously: three very slow drifting
  light orbs (70–96 s cycles, colours shift per page), which pause when the tab is hidden or after 60 s without input.
  Plus scroll and cursor parallax of faint airmail dots, a cursor glow under glass cards, a one-time shimmer on hover and
  a ripple from red buttons. UI elements themselves still never loop. All of it is off with reduced motion; switch:
  New look › "Ambient background and glass cards".
