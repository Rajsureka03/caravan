# UI loop ledger

Severity: P0 broken/blocking · P1 degraded UX, layout, contrast, overflow · P2 polish.
Viewports: 1440×900, 1280×800, 390×844, 375×812. All checks run against the built app (prototype-v2/index.html) in headless Chromium with Supabase mocked.

## Iteration 1–2 (Dec 10, 2026) — earlier this session
Tested: all 11 tabs at 390/375/1280/1440 (crit.js contrast/size audit), every drawer (tcritd), every clickable control incl. double-clicks (tclick), forms (tforms).
Findings fixed (redesign/…120z-feel.css): P0 cards covered the location dialog (z-index 9000 leak); P1 ink CTAs, light Easy Apply / employer drawers, dark-on-dark sl-tool text, light fields in Sell / Event / Sublease forms, sell select text invisible (-webkit-text-fill-color), duplicate event CTA, 16px phone inputs, 32px phone chips, press feedback + focus rings.

## Iteration 3 (Dec 10, 2026)
Tested: sell / event forms and the application box (screenshots, 390 + 1280); swipe tray.
Findings: P1 event-form inputs 26–28px tall (min-height lost to an !important rule); P1 Close (X) icon white on white in the application box; P1 drawer Cancel styled as a second black primary; P1 phone Messages tabs 28px, small connect / market pills 36px; P2 tray offered Review & send for roles no longer listed.
Changes: min-height 44 !important + height auto on form fields; X icon ink; Cancel white with hairline; phone tabs 36px, pills 40px; new tray status "No longer listed" with no send button.

## Iteration 4 (Dec 10, 2026)
Re-ran crit at 4 viewports, tcritd, screenshots: all iteration-3 items verified fixed in screenshots; crit clean except button.sp-link 24px (text link, meets WCAG 2.2 24px target — accepted).

## Iteration 5 (Dec 10, 2026)
tclick on all 11 tabs (390) + jobs/market/events (1280): 0 page errors. tqa 11 tabs × 360/768/1280: no page errors; the only console entries are local-test 404s (no Supabase URL / no /api/notify on the static test server), not app defects.

## Iteration 6 (Dec 10, 2026)
Regressions: t268 (hiring system), t269 (form inside the application box), t270x (Greenhouse autofill, 10 fields + banner), t271 (swipe tailoring retry / persistence / PDF attached): all pass. No new findings.

## Converged
Zero P0 / P1 open. Iterations 5 and 6 were two consecutive passes with no material change. Remaining P2 (left as is): long placeholders truncate on 390px ("e.g. Diwali mixer at the student cente…"); drawer intro line ellipsizes.
Assumptions: the "Caravan Universal Discovery Feed" artifact open beside the chat is the visual reference; light theme is primary; text links may be 24px.
