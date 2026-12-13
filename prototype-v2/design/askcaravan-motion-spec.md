# Ask Caravan AI: startup UX pattern map, glass + motion system, audit (Pass 385, Dec 12, 2026)

Scope: the single Ask Caravan AI page (#ask), the only section of Caravan. Built in Caravan's own stack (vanilla JS + CSS in `src.html` and `redesign/99z…z-ask-motion.css`), not React, because the whole app is one vanilla file; every behavior below is live.

## 1. Startup UX pattern map

| Startup | Real pattern we reference | Where it is in Ask Caravan AI (adaptation) |
|---|---|---|
| **Ro** (telehealth; step-by-step intake questionnaires) | One calm question at a time, visible progress, low-anxiety wording | Follow-up questions show a **route rail** with stops and "Question 2 of 4". The filled line grows from the last stop to the current one; the current stop pops once. Caravan adaptation: the progress bar is a travel route (Caravan = travelling together). |
| **Greptile** (AI code review; comments grounded in codebase context, checks with clear status) | Make the system's reasoning inspectable, with status per step | Every result answer has **How I found these**: a step log with ✓ / ! badges ("Checked 88 events; kept 1", "Left out 5 that don't state a detail you asked for"). Collapsed by default; rows stagger in when opened. Adaptation: a search trace, not a code graph. |
| **Ramp** (spend management; fast, numeric, scannable UI; clear approvals) | Big, aligned numbers; jump straight to what matters; explicit approve step | Result count lands as one large tabular number that **counts up**; **jump chips** per section with counts ("Events 1 · Jobs 27") scroll to that section; anything that writes (RSVP, checklist import, message draft) still goes through the confirm card, now with a solid teal Confirm and quiet Cancel. |
| **Cluely** (ambient desktop assistant that stays out of the way until needed) | Context-aware help that appears only when you're engaged, never blocking | The composer's **hint line** appears only while you're in the box, inside the glass composer, and changes with context ("press 1–4", "Ask about a result…", "Press / anytime"). "Ask about this" on result cards shows on hover/focus on desktop, always on touch. |
| **Raycast** (keyboard-first command bar, floating glass surfaces) | Instant keyboard access, numbered actions | **/** or **⌘K / Ctrl+K** focuses the ask box; **1–9** picks an answer chip (number keycaps show only on keyboard + mouse devices); **Esc** clears the box. The floating composer and dock use frosted glass. |
| **Duolingo** (tactile, celebratory feedback) | Physical press + a small celebration on success | Answer chips press down (scale .95, spring back); the result count arrives as a **passport stamp** (the one celebratory moment). |
| **Apple Liquid Glass** (material, not a startup) | Translucent, blurred, specular floating controls; content stays legible | Glass only on floating controls: composer, dock, quick actions. Chat answers and result cards are solid white. |

Creative adaptations, not claims about those products: the route rail, passport stamp, search trace and bubbles are Caravan's own; the table names the product pattern each was adapted from.

## 2. Tokens

Color (light; inherits Caravan's light theme)
- Ink `#212529` (text, user bubble) · Paper `#FFFFFF` (reading surfaces) · Fog `#F1F3F5` · Line `#DEE2E6`
- Route `#0B7A75` (progress, stamp, ✓ badges, Confirm, focus ring; 5.3:1 on white)
- Amber `#A35407` (! "left out" badges; 5.0:1 on white)
- Ambient base `#F7FAFA` with three light fields: teal `rgba(11,122,117,.30)`, sky `rgba(124,196,232,.38)`, mint `rgba(152,222,190,.34)`, blurred 60px

Glass (floating controls only)
- Composer: `rgba(255,255,255,.80)`, `backdrop-filter: blur(24px) saturate(1.6)`, 1px `rgba(255,255,255,.75)` rim, inset top specular `0 1px 0 rgba(255,255,255,.95)`, shadow `0 10px 30px rgba(16,60,58,.14)`, radius 20px
- Dock: same recipe at `.60`, blur 18px; quick-action pills at `.55`, blur 12px

Type: Caravan's sans; numbers `font-variant-numeric: tabular-nums`; stamp 800 / 28px; step labels 12px; body unchanged.

Motion
- `--ak-spring: cubic-bezier(.34,1.56,.64,1)`, 280–420ms: stamp, current stop, chip press
- `--ak-out: cubic-bezier(.2,.8,.2,1)`, 200–260ms: answer entrance, chips, result cards, trace rows (translateY 6px → 0, opacity)
- Stagger 40ms, capped at 8 items (280ms)
- Count-up: ease-out cubic, 280ms + 4ms per item, max 700ms
- Ambient: light fields drift 26–38s alternate; 12 bubbles fall 16–31s linear with a sway of ±14px (inner element), far bubbles blurred at 55% opacity
- Everything animates `transform`/`opacity` only; motion plays **once per answer** (answers have ids; later redraws stay still)

## 3. Falling bubbles and ambient background

- One fixed layer (`#ak-amb`), mounted once on the body, `z-index:-1`, `pointer-events:none`, so redraws never restart it and it can never block a tap.
- Bubbles: outer span falls (translateY), inner span sways (translateX); radial highlight at top-left + white rim = glassy. They pass behind the frosted composer and dock, so the blur is visible.
- Shown only on the Ask page.

## 4. Audit: why this helps, and what we avoided

- Focus: one question at a time with a visible route lowers the "how long is this?" anxiety (Ro); the stamp gives a single clear moment when results arrive, then everything is still.
- Trust: the trace shows how many items were checked, kept and left out, so "only 1 event" reads as precise, not broken (Greptile).
- Speed: counts and jump chips let people go straight to a section; keyboard users never need the mouse (Ramp, Raycast).
- No layout shift: the hint grows inside the fixed composer (never pushes content); the stamp reserves its height; the trace is collapsed; the thinking state is a fixed-height row.
- Legibility: glass only on floating controls; reading surfaces are solid white; the composer is 80% opaque so content scrolling under it doesn't compete.
- Accessibility: `prefers-reduced-motion` → no animations, bubbles hidden, numbers shown final; `prefers-reduced-transparency` → solid white controls, no light fields or bubbles; `prefers-contrast: more` → no ambient, solid composer with dark border; teal focus ring on every control; progress rail is a real `progressbar` with `aria-valuenow`.
- Clichés avoided: no purple/blue gradient, no sparkle icons, no bento grid, no cream + terracotta, no all-caps eyebrows, no "AI is thinking" spinner (three dots + "Checking Caravan's records…").

## 5. Pass 386–387 additions

- Chat layout (chatbot brief): collapsible Chats sidebar (past chats on this device; glass panel on desktop, drawer on phones), source pills under each result answer, quick-prompt chips docked in the composer, Enter to send.
- Layout fix: Ask has its own scroll container (`.sp-view.ak-view > .sp-scroll.ak-sc`). Before, `.sp-main` (overflow:hidden) was being scrolled by `scrollIntoView`, which hid the title with no way to scroll back.
- One surface system: base `#F8F9FA`; glass (`rgba(255,255,255,.78)`, blur 20px, 1px `rgba(33,37,41,.10)` edge, light lift shadow) only on header, dock, composer, sidebar; content solid white with the same edge; controls share hover (teal edge + `#F3FAF9`), pressed (scale .97, `#E6F3F2`), selected (`#E6F3F2`, teal edge, `#085E5A` text), focus (2px teal ring), disabled (45%).

Verification checklist: title fully below the header at load and after scrolling back up (phone + desktop); safe-area padding on the phone drawer; one background color behind everything; Send/Chats/chips show hover, pressed, focus, selected and disabled consistently; reduced motion/transparency fallbacks still apply.
