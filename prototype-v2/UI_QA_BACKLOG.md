# UI QA backlog

Scope: UI polish, layout, accessibility, states and broken interactions only. No new features, schema or API changes.
How it's checked: Playwright against the built app (index.html) with Supabase mocked (~/t/tqa.py layout/a11y sweep, ~/t/tqs.py sheets and dialogs, ~/t/tclick.py clicks every handler on a page twice, ~/t/tforms.py empty/invalid submits), at 360, 390, 768 and 1280 px.

## Done
- [x] 2026-12-10 Sweep 1: 11 tabs × 360/768/1280 and 18 sheets/dialogs × 360/1280. No uncaught errors, no horizontal overflow, nothing past the right edge, no duplicate ids, no images without alt.
- [x] 2026-12-10 Clicked every button handler on 13 tabs twice in a row (rapid double-click) at 390 and 1280: 0 runtime errors.
- [x] 2026-12-10 Empty and invalid submits (Sell, Post an event, the application box): each shows its message and focuses the field; a double submit doesn't go through.
- [x] 2026-12-10 Phone reminders' status check hit /api/notify/status (404 while texts are off) on every page load → asked once per 6 hours (cached).
- [x] 2026-12-10 Profile activity pills (Journal, Saved, Tagged, Passport) were 23 px tall → 24 px minimum tap target, same look.
- [x] 2026-12-10 Text-link buttons (.sp-link) were as small as 24 × 17 px → 24 px minimum.
- [x] 2026-12-10 Ask Caravan's online study group opened as an in-person event with a made-up venue → opens as Online, asks only for the meeting link.

## Checked, not changed
- Leaflet map attribution links (12 px tall) are inline text links, exempt from target size.
- "undefined/auth/v1/settings" 404 only appears in the local test (mocked Supabase has no URL); the live site uses the real URL.
- The /api/notify route isn't on the live Worker because texts are switched off (Twilio stays off): left as is, now called rarely.

## Open
- (none found in this sweep)
