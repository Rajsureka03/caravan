# UI checks (Pass 428)

Playwright (Python) against the built `prototype-v2/index.html`. Build first: `python3 build.py countries-110m.json`.

- `python3 t428.py` — pinned Ask bar: shown and fixed at the bottom on 12 routes (390 and 1440), grows upward to 6 lines then scrolls, Shift+Enter new line, Enter sends (from any page into Ask), empty Enter keeps focus, slash menu keeps Enter, keyboard lift (visualViewport stand-in), steps aside in an open conversation, re-centres with the side menu, no page errors.
- `python3 audit.py 390x844 phone` / `python3 audit.py 1440x900 desk` — 16 surfaces, top and scrolled: hscroll, contrast, light surfaces, tap targets (44 phone / 24 desktop), off-scale font sizes, clipped text and cut descenders, text left under the bar after scrolling, missing/misplaced bar, square containers, page errors. Report in `/tmp/audit_<tag>.json`. Exit gate: every count 0.
- `SURF=events,messages` limits the surfaces; `BASE=file:///…/other.html` audits another build; `CHROME=/path/to/chrome` uses an installed Chrome.
- `h.py` seeds a signed-in sample member in localStorage (no network, no Supabase).
