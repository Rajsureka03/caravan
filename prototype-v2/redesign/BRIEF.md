# Par Avion redesign brief (Nov 22, 2026)

The founders asked for a comprehensive redesign of every Caravan screen **inside** the Par Avion design system
(`prototype-v2/DESIGN.md`, read it first). The look stays: royal blue, airmail red, gold focus, pale-blue sheet, paper cards,
Big Shoulders Display + Schibsted Grotesk, chevron stripes, stamps, postmarks. What changes is each screen's layout,
hierarchy and component consistency. Mode: Operate (members are doing tasks), so clarity and one consistent component
vocabulary beat decoration.

## Thesis
Caravan is an airmail letter you open every day: each screen is a sheet of paper on the pale-blue desk, every item is a
stamped card, and each card asks for one thing in red.

## Rules for every screen
1. **One red primary per card or row**, at most. Secondary = `.btn.ghost` (2px blue inset). Tertiary = `.rd-link` (underlined
   blue text) or a 40px icon button. Status toggles (I'm going, Considering, I applied, Saved, Connected) = `.rd-toggle`
   pill with `aria-pressed`, blue tint when on, never a second filled button. Two filled buttons side by side is wrong.
2. **Repeated items are cards**: paper `#F7F9FC`, 1px `--rule` border, radius `--r-card` (12px), padding ~20px, inner gap 14px.
   Page sections are plain (no box) unless they are a real panel (`--r-panel` 14px). Never nest cards.
3. **Page head**: display title at DESIGN.md sizes + one lede sentence (max ~2 lines, `--mute`). Method notes, sourcing
   explanations and fine print move below the list (`.rd-note`) or into `<details class="rd-how"><summary>How this list
   works</summary><p>…</p></details>`. Keep the words; move them. No eyebrow/kicker labels above headings.
4. **Type**: body 15–16px, meta 13px, tags 12.5px/600. Display face only for headings, big numbers and the wordmark,
   never for buttons or labels. No long italic quotes in lists: clamp to one or two lines.
5. **Phones (≤760px)**: actions never wrap into a second messy row. Use primary + secondary in one row, or primary full width
   with the rest as icon buttons / an overflow. 44px tap targets, 16px inputs, no sideways page scroll at 390px.
6. **Airmail signatures, sparingly**: the existing stamp art (`countryStamp()`, culture stamps) anchors items; date discs are
   postmarks; the chevron stripe stays on the top bar and at most one panel per page. Don't invent new decorative motifs.
7. **Depth**: flat. Borders separate things. The only shadow is the red button's pressed edge (and the tilted postcard on Home).
8. **Motion**: none added. The switchable "New look" effects (FX block, `?fx=0` turns them off) already exist; don't touch them.
9. **Accessibility**: real buttons/links, labels on inputs, visible gold focus outlines (no glows), contrast ≥4.5:1 for text,
   state shown in form (check icon, aria-pressed), not colour alone. Escape still closes drawers.
10. **Honesty**: keep every "Sample" label and all factual copy. You may shorten or move UI microcopy; never invent claims,
    numbers or features.

## Hard constraints
- Edit only `prototype-v2/src.html` (your area's render functions and their CSS) and your own file
  `prototype-v2/redesign/<NN-area>.css`. Put new CSS in your file, not in src.html. Override old rules there (your file loads
  after the app CSS); delete old rules in src.html only when they are clearly dead for your area.
- **Keep every `data-*` attribute, `id`, function name and handler hook** your markup has today: `bindApp()` and other binders
  find elements by them. If you restructure markup, carry the same attributes onto the new elements. Click every control you
  touched in the test browser to prove it still works.
- Do not touch: the onboarding/landing hero (`#welcome`, `#start`, `.hero`, globe), Supabase code (`SITE()`, `sb*`),
  Worker/server code, map initialisation, WebRTC/calling code, the FX block, the CopilotKit code (`ck*`, `cbRunCopilot*`).
- Don't add outside scripts or fonts.
- Never edit `index.html` or `artifact.html` by hand and **don't commit them** (they're build outputs; the lead rebuilds).

## How to build and look
- Build: `cd prototype-v2 && python3 build.py countries-110m.json` (writes index.html; ~2 s).
- Serve your worktree on your assigned port:
  `cd prototype-v2 && python3 -c "import http.server as h;exec(\"class H(h.SimpleHTTPRequestHandler):\n extensions_map={**h.SimpleHTTPRequestHandler.extensions_map,'.html':'text/html; charset=utf-8'}\");h.ThreadingHTTPServer(('127.0.0.1',PORT),H).serve_forever()" &`
- Screenshot (signed in as a sample member in Atlanta, full page, computer 1280 and phone 390, also reports JS errors and
  sideways scroll):
  `node /private/tmp/claude-501/-Users-ashomefolder/3e768b53-c3eb-49fd-b04e-d0102834efa1/scratchpad/rd/shoot.mjs http://127.0.0.1:PORT/index.html <out dir> <tag> <route,route> [desk|phone|both] ['optional JS to run after load']`
  Routes: home, feed, explore (phones), events, passport, people, messages, jobs, market, food, services, profile.
  Full-page shots are tall: crop/scale with Python PIL (installed) before viewing.
- Use `?fx=0` is already set by the tool (FX off) so you see the static design.
- "Before" screenshots of every screen (computer + phone) are in
  `/private/tmp/claude-501/-Users-ashomefolder/3e768b53-c3eb-49fd-b04e-d0102834efa1/scratchpad/rd/before-*.png`.

## Shared vocabulary already available (redesign/00-system.css)
`--tint-blue #EEF2FB`, `--tint-red #FBE3E4`, `--tint-red-line`, `--tint-gold`, `--tint-gold-line`, radii `--r-tag 6px`,
`--r-btn 6px`, `--r-btn-sm 8px`, `--r-input 10px`, `--r-card 12px`, `--r-panel 14px`, `--pad-card`, `--gap-card`;
classes `.rd-toggle` (pill toggle with aria-pressed), `.rd-link` (tertiary text action), `.rd-note` (fine print),
`details.rd-how` (disclosure for method notes). `.btn`, `.btn.small`, `.btn.ghost`, `.chip`, `.tag`, `.seg` exist in src.html.

## Apple HIG rules
Every change also follows DESIGN.md §10 (Apple HIG inside Par Avion): 44px phone tap targets, 24px minimum everywhere, no real text under 11px, rem for new font sizes, names on all controls, no Liquid Glass or SF fonts.
