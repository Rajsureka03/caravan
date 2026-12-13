# UI learnings (Ask Caravan AI)

A running log for UI improvement loops. Each entry: what changed and why, what verification found, and a "Never repeat" rule.
Read this and `CLAUDE.md` › `## UI Standards` before changing the UI. Audit script used: Playwright at iPhone 13 and 1280×820, states start → results → details drawer; checks horizontal overflow, fixed-chrome positions, tap targets < 32px, unnamed controls, text < 12px, page errors.

## 2026-12-12 — iteration 1: fixed chrome fits the screen
- Scores before: polish 7, reliability 8, UX 7. Top flaw: on phones the breadcrumb wrapped to three lines ("Ask / Caravan / AI") and the composer floated 92px above the bottom edge with result cards visible underneath it.
- Change: the composer docks to the bottom edge (12px + safe area) because the dock no longer shows on Ask; the breadcrumb is one line that truncates, and drops the "Caravan /" crumb under 600px.
- Found: the composer's `bottom` still assumed the old dock height after Pass 383 removed the section tabs.
- Never repeat: when a fixed element is removed or hidden, re-check every fixed/sticky element that was positioned relative to it.

## 2026-12-12 — iteration 2: tap targets
- Top flaw: filter-chip ×, "+ Add condition", "How I found these" and "Ask about this" were 24–28px tall.
- Change: 32px minimum with a mouse, 44px on touch (`pointer: coarse`); the Motion switch got a larger invisible hit area.
- Never repeat: every new control gets a min-height of 32px (44px on touch) in the same CSS rule that styles it.

## 2026-12-12 — iteration 3: minimum text size
- Top flaw: status badges, live-card labels, kbd hints and counts used 11px.
- Change: 12px floor across the Ask page.
- Never repeat: no text below 12px; use weight or color for hierarchy instead of shrinking.

## 2026-12-12 — iteration 4: no repeated information in answers
- Top flaw: each results answer said the filters twice (a "Boston, MA · This weekend · Free" line and the filter chips right under it), and the Messages link in the sidebar sat on a grey fill from a global link style while its siblings were clear.
- Change: when filter chips are shown, the filter line is dropped from the answer; sidebar links reset to the sidebar color at rest.
- Never repeat: show each fact once per answer; when a structured control (chips, strip) carries the information, remove the prose version. Reset inherited link backgrounds on any `<a>` styled like a button.

## 2026-12-12 — iteration 5 (Pass 392): in-flight state
- Top flaw: while Ask Caravan AI waited on the AI agent, the only signal was a small grey line under the chat; no way to stop a slow request, no retry after a failure, and a late answer could land after the member moved on.
- Change: a 44px in-flight row in the answer slot (rotating ring, label, staggered dots); after 8s "Still working on it" + Cancel; failures and cancels show "Try again"; each request carries a token so a cancelled or replaced request's late answer is dropped. People/posts loading use the same row.
- Never repeat: every async wait in the UI gets a visible in-flight state in the place the result will appear, a cancel path when it can be slow, and a retry path when it can fail; never let a stale response overwrite a newer state.

## 2026-12-12 — Pass 393: dark theme over a light base
- Change: obsidian glass theme on Ask.
- Found: older light-theme rules with `!important` kept dark text (#1A1A1A / #212529) on headings, the breadcrumb, card titles, link buttons and the logo circle, so they vanished on the dark canvas.
- Never repeat: when switching a surface's theme, screenshot every text role (headings, crumbs, card titles, buttons, summary toggles, logos) and fix contrast before deploying; check SVG fills, not just CSS color.

## 2026-12-12 — Pass 396–397: specificity wars and hidden layout anchors
- Found: hiding the top bar on Messages collapsed the inbox pane to 0px (its height is computed below the bar); and a light-theme rule with five `:not(#id)` guards beat a four-guard override.
- Never repeat: before hiding a shell element, measure the main content's height with and without it; when an override doesn't apply, list the matching rules in CSSOM (Playwright) instead of guessing specificity.

## 2026-12-12 — Pass 400: containing blocks
- Found: a backdrop-filter on the top bar re-anchored the fixed dock (its child) to the bar, so the dock appeared at the top of Messages.
- Never repeat: before adding backdrop-filter/filter/transform to any element, check it has no position:fixed descendants.
