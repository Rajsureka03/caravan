# Caravan design brief (UI loop, Dec 10, 2026)

Direction: clean, low-cognitive-load, high-craft. White surfaces, near-black ink for primary actions and selected filters, one blue accent for links, generous whitespace, no decorative gradients. Reference: the "Caravan Universal Discovery Feed" mockup (white cards, 16–20px radii, ink pills, hover lift) and the research below. No brand assets copied.

## Tokens (contrast on #FFFFFF / on #F3F4F6, WCAG 2.x)
| Token | Value | Ratio | Use |
|---|---|---|---|
| ink | #0B0B0D | 19.7 | primary buttons, selected pills (white text) |
| text-primary | #111827 | 17.7 / 16.1 | titles, body |
| text-secondary | #374151 | 10.3 / 9.4 | supporting copy |
| text-tertiary | #4B5563 | 7.6 / 6.9 | meta rows, anything on gray surfaces |
| text-muted | #6B7280 | 4.8 / 4.4 | meta on white only (fails AA on gray-100) |
| disabled | #9CA3AF | 2.5 | disabled/decorative only |
| hairline | #E5E7EB | — | 1px separators, card borders |
| accent | #2563EB | 5.2 | links, unread dots |
| danger / success / warning | #B91C1C / #047857 / #B45309 | 6.5 / 5.5 / 5.0 | status text, always with a label |

Type (Figtree/Inter): display 28/34 700 −0.02em · title 20/26 600 · section 17/22 600 · body 15/22 · label 14/20 500 · caption 12/16 500 · numbers tabular 13/16. Inputs ≥16px on phones (no iOS zoom).
Spacing 4/8/12/16/20/24/32/40 · gutter 16 · card padding 12–16. Radii: pill 9999, input 12, card 16 (media 20), sheet 24.
Elevation: flat; only sheets, toasts, menus get `0 8px 24px rgba(17,24,39,.08)` + hairline.
Motion: ease-out `cubic-bezier(.23,1,.32,1)`, drawers `cubic-bezier(.32,.72,0,1)`; press 120ms `scale(.97)`; popovers 150–200ms; sheets ≤400ms; never ease-in, never `transition: all`; reduced motion → no transforms.

## Components
- Buttons: primary 44 (ink, white text), secondary 44 (white, 1px border), ghost 40; compact 32 only in dense rows. Press feedback scale(.97). Loading keeps the label.
- Chips/filter rows: 32–36 visual, single scroll row, 8px gap, right-edge fade, selected = ink/white.
- Cards: fixed media ratios (feed 4:5, video/event 16:9, market 1:1), titles clamp to 2 lines, meta row tertiary with tabular numbers and "·" separators, the whole card is one target.
- Sheets/drawers: grab handle, max 90dvh, sticky footer actions with safe-area inset, focus trapped and returned.
- Forms: label above, 44px inputs, inline error under the field, focus moves to the first error; :focus-visible ring 2px ink, offset 2.
- Feedback: skeletons only where the layout is known; empty states = one line + one action; errors = plain cause + "Try again"; toasts polite, ~4s.

## Feel upgrades adopted
Press feedback on pressables · tabular numbers for prices, counts, dates · focus-visible only · touch-action: manipulation · 16px inputs on phones · consistent 1px hairlines · ease-out ≤ 220ms for UI · no animation on repeated toggles · reduced-motion honored.

## Assumptions (made without asking)
- Restyle through one shared layer at the end of the cascade, not by rewriting each screen (the app is one file with ~200 override sheets; a rewrite risks regressions).
- Chips keep a 32–36px visual height with ≥8px spacing (Material 3 pattern) instead of 44px blocks; primary actions and inputs get 44px on phones.
- The dark Home/People/Services surfaces stay dark; tokens apply to the light surfaces (Feed, Events, Jobs, Market, Food, Connect, Profile, Messages).

## Sources
emilkowal.ski (7 practical animation tips, drawer, toast) · github.com/emilkowalski/skills review-animations STANDARDS · rauno.me/craft/interaction-design · vercel.com/design/guidelines · github.com/vercel-labs/web-interface-guidelines · vercel.com/geist/text · linear.app/blog/how-we-redesigned-the-linear-ui · Apple HIG buttons · W3C Understanding 2.5.5/2.5.8 · Material 3 FilterChip defaults · eBay Playbook bottom sheet & skeleton · atlassian.design skeleton · Vaul (drawer).
