
## Pass 121 (Dec 4, 2026) — Jobs: spatial stability for the application form
- ≥1024px: `<aside id="jbm" class="jbm docked">` is the 3rd column of `.jb3-split.dock` (480px; 1280+: list 34% | brief | panel; 1024–1279: list | panel, brief hidden). `jbmDockHtml()` renders it, `jbmDock(i)` swaps contents in place (called from `jb3Select` and `jb3ClosePane`). Panel ✕ = "Clear" (clears the selection); footer Reset (draft → profile defaults) + Submit.
- <1024px: `#jbm.modal` fixed `inset:0;margin:auto;width:min(640px,92dvw);height:min(760px,88dvh)`, no animations/transforms. Resize across 1024 closes the modal and re-renders.
- CLS 0: `.jbm-e` always rendered (min-height 20px), `.jbm-rbox` fixed 136px, Submit min-width 196px, `scrollbar-gutter:stable`, footer `padding-bottom:max(16px, env(safe-area-inset-bottom))`. `jbmSetErr()` clears an error line in place.
- jb3 keydown guard and `pswBusy` now check `#jbm.modal` only. CSS: `redesign/99zzzzzzzzzzz-apply-stable.css`. Test: `~/t/t121.py` (panel box identical across selects/errors/clear at 1440 & 1100; modal identical at 900 & 375).
## Pass 122 (Dec 4, 2026) — Jobs: labelled Close bar on an opened listing
- `jb3Pane` header starts with `.jb3-cbar` (48px, hairline divider, part of the sticky header) holding `.jb3-close` (X 16px stroke 1.75 + "Close", aria-label "Close job listing", Esc). Title block `.jb3-tblock` 24px (20px phones) + 4px below; 12/16px rhythm. Sheets (<900): Close on the left. Old `.jb3-x` removed.
- `.jbm-x` (window/panel) restyled to the same light labelled button ("Close" / "Clear"). CSS: `redesign/99zzzzzzzzzzzz-job-close.css`. React reference: JobListingDetail.tsx (chat deliverable).
## Pass 123 (Dec 4, 2026) — Events board (Jobs editorial look, real events only)
- `spEventsView()` → `spEventsView3()` (old list kept as `spEventsViewV2`). `EV3` state; `ev3List/ev3Row/ev3Pane/ev3RegCard/ev3Cta/ev3Select/ev3Close`. Reuses jb3 classes inside `#ev3.jb3.ev3`; phones use `html.ev3-sheet` (+ SWD swipe-down, pswBusy).
- Filters: date, format (in person/virtual/hybrid from `online` + text), category (spEvCat/arts/free), source (Caravan, Eventbrite, Meetup, Luma, campus calendars), International & H-1B, search; tabs Discover / My registered events; Post an event = existing `data-spmpost="newev"`.
- Registration adapter: Caravan-hosted → `rsvDetail` (RSVP pills + calendar); Eventbrite with ID → `ebxOpen` checkout via xrBlock; everything else → "Save my spot" form: opens host, `xrStart` (Unfinished), copies details, steps "Saved in Caravan → Confirm on <site> → Mark registered". Never shown as registered/synced until confirmed. No import-from-link yet (no backend for it).
- `SX_TABS` no longer includes events. CSS `redesign/99zzzzzzzzzzzzz-events-board.css` = generated tab-scoped Jobs rules (backups/patches-20261130/p123/gencss123.py) + ev3-extra.css. Tests: `~/t/t123.py`, `t123b.py`.
## Pass 124 (Dec 4, 2026) — Light mode on Feed, Jobs, Events, Market, Food
- `spPage` toggles `html.sp-light` when SP.tab is feed/jobs/events/market/food (data-theme stays 'dark' so old classic light rules don't kick in). Connect, Messages, Profile stay dark.
- `redesign/99zzzzzzzzzzzzzz-light.css`: overrides both token sets (`--c-*` on `.sp`, `--cv-*` on html) to white/slate-200/slate-900, accent #C84B31; then targeted overrides (header, dock, rows, chips, search inputs, Feed tabs/filters/author text, Jobs/Events black frame → white).
- Checker: `~/t/dark.js` + `~/t/t124b.py <tabs> <width>` lists still-dark boxes and light-on-light text. Remaining dark by design: pills over photos (fx-when/fx-credit/fx-lang), Ask button.
- Reference prototype (React): https://claude.ai/artifact/4n3CqnuJkJgxqVg9xDAE1M (react-prototypes/CaravanLight.tsx in the chat outputs).
## Pass 125 (Dec 4, 2026) — Section navigation at the bottom, logo on top
- CSS only: `redesign/99zzzzzzzzzzzzzzz-bottom-nav.css` makes `.sp-dock` (still inside `.sp-top` in the markup) `position:fixed` at the bottom on every sp page and size (64px + safe area; icons over labels under 900px, icon + label beside on desktop; active = brand color + 2px top line). `.sp-top` keeps logo + actions; its backdrop-filter/transform are removed (they made the fixed bar stick to the header).
- Room for the bar: `.sp-main` padding-bottom; Jobs/Events frame height minus `--bn-h`; Ask bar, answer panel, toasts and Ask button moved above it. Test: `~/t/t125.py` (positions on all 8 tabs at 1440 and 390).
## Pass 126 (Dec 4, 2026) — Connect on white, more spacing, slimmer bottom bar that hides on scroll
- `sp-light` now also covers Connect (search box + people cards overridden in light.css).
- `redesign/99zzzzzzzzzzzzzzzz-spacing.css`: view gap 20, row gap 20, card padding 18/20, feed gap 48, main padding-top 32, Jobs/Events rows 16px; `--bn-h` 56px.
- Bottom bar hides on scroll down (>80px, any scroller except dialogs/drawers) and returns on scroll up / tab change / keyboard focus: `html.bn-hide` toggled by the Pass 126 module after the ev3 SWD push. Test: `~/t/t126.py`.
## Pass 127 (Dec 4, 2026) — Terracotta name, pages run to the bottom
- `redesign/99zzzzzzzzzzzzzzzzz-fill.css`: `.sp-word` #C84B31; `.sp-main` padding-bottom 0 and `.sp-scroll` gets padding-bottom (bar height + 24) so every scroller reaches the screen edge (no blank band above the bar, none when it hides). Jobs/Events frame: 24px from the top bar, ends 12px above the bar. Test: `~/t/t127.py`.
## Pass 128 (Dec 4, 2026) — Bar full-width fix, white Ask chat, black Connect names, tighter top, Close on the title line
- Bug: at ~1024px the header is a grid and `justify-self:center` shrank the fixed bar to a centred pill raised off the edge. Fixed with width:100% + justify-self:stretch (checked 390–1440).
- `redesign/99zzzzzzzzzzzzzzzzzz-fix128.css`: Ask (.sp-ans/.sp-cmd/.sp-askfab) white; Connect `.cwc-id b` black, chips/buttons light; `.sp-main` padding-top 12; Jobs/Events 12px from top bar.
- Jobs + Events panes: `.jb3-cbar` row removed; `.jb3-trow` = title + Close (right) on one line. Tests: `~/t/t128.py`, `t128b.py`.
## Pass 129 (Dec 4, 2026) — Phone bar on the real bottom edge; shorter employer copy
- iPhone (Raj's screenshots): fixed `bottom:0` sat ~60pt above the screen bottom (Safari toolbar tucked / web-app viewport). Pass 129 module (before the Pass 126 module) pins a hidden probe at bottom:0, compares it with visualViewport bottom and sets `--bn-gap`; `redesign/99zzzzzzzzzzzzzzzzzzz-mobile-bar.css` moves the bar, Ask bar/button, employer drawer (.ej-dr) and #ax down by it (≤899px only). Simulated in `~/t/t129.py`; not verifiable on a real iPhone from here.
- Employer flow text shortened (team verify box, signup intro, email hint, pending/verified lines, role description hint, protected-traits note).
## Pass 130 (Dec 4, 2026) — Profile/settings, Messages and Caravan for employers on white
- `sp-light` now also on profile + messages (so the whole signed-in app is light). light.css overrides the Messages variable sets (`--mw-*`, `--chat-*`, `--nv-*` on #mdock/.mdw) plus id-level rules (tabs, search, bubbles, composer), Profile sheets/tabs, and the `.ej-dr` / `#ax` drawers (panel, inputs, buttons). Checker: `~/t/t130.py`.
## Pass 131 (Dec 4, 2026) — Profile › Event accounts on white
- light.css: `#er-sec` (Event accounts sheet), its rows, icons, feed input, status colors, plus `.er-tag` / `.er-line` (Registered tags) in light colors. Checked on a stand-in section (`~/t/t131.py`); the real one needs a signed-in account.
## Pass 132 (Dec 4, 2026) — Home-screen app: bar to the real bottom edge
- Pass 129's probe saw no gap on Raj's iPhone, so it's the home-screen web app case: page drawn from the top of the screen (black-translucent) but innerHeight ~59pt shorter than the screen. In standalone mode `--bn-gap` = screen height − max(innerHeight, probe bottom). Simulated in `~/t/t132.py` (Safari/desktop unchanged, home-screen gap 59px → bar bottom = screen bottom). Needs a real-device check.
## Pass 133 (Dec 4, 2026) — Phone bar lower, Jobs tabs spacing, Campus Labs box
- `redesign/99zzzzzzzzzzzzzzzzzzzz-mobile-bar2.css`: phone bar 52px + 45% of the safe-area inset (was 56 + 100%), icons lower.
- light.css: `.er-feed` (Settings › Event accounts calendar-link form, the Campus Labs box) transparent; `.jb3-seg` buttons 36px tall, 16px side padding (12px phones, scroll if needed); `.jb3-empty` padding. Test `~/t/t133.py`.
## Pass 134 (Dec 4, 2026) — Bar back on phones; screen-check line
- Pass 132's home-screen screen-height correction hid the bar on Raj's iPhone: removed (probe-only gap remains, plus the Pass 133 slimmer bar).
- Temporary `navDiag()` line under Settings › Event accounts ("Screen check: app · screen · inner · client · vv · fixedBottom · safe · bar · gap · ios-doc") so a phone screenshot gives the real numbers. Remove once the bar position is settled.
## Pass 135 (Dec 4, 2026) — Eventbrite sync status on Events
- `ev3SyncChip()` in the Events header (after Post an event): uses the real `event-sync` status (ER.links: OAuth link, last_sync, last_error) — "Eventbrite synced · 5 min ago · N events" + Sync now; "not connected" + Connect (only if ER.ebReady); "needs reconnecting" + Reconnect; "sync failed" + Sync now; hidden when signed out. `erPaintProfile()` also repaints it (`ev3PaintSync`). CSS appended to 99zzzz…-mobile-bar2.css. Test `~/t/t135.py` (fake status: synced / none / expired).
## Pass 136 (Dec 5, 2026) — Floating frosted dock
- `redesign/99zzzzzzzzzzzzzzzzzzzzz-float-dock.css` (loads last): `.sp-dock` = fixed pill, left/right 12px, max-width 448px centered, 60px tall, radius 28, white/85 + blur(20px) saturate, 1px black/5 border, shadow 0 8px 30px black/8; bottom = max(8px, safe-area) − --bn-gap. Items stacked icon 20px + 11px label, ≥44px tall; active = zinc-900 pill with white text/icon. Hides on scroll down (bn-hide). --bn-h 76 (page clearance), --dock-h 60, --dock-off. Ask button, Ask bar, answers, toasts and the Jobs/Events frame sit above it. Test `~/t/t136.py`. React reference: react-prototypes/CaravanDock.tsx (chat).
## Pass 137 (Dec 5, 2026) — Phone dock flush with the bottom edge
- float-dock.css (≤899px): full width, bottom 0 (− --bn-gap), radius 24/24/0/0, inner bottom padding = 50% of the safe-area inset so labels clear the home line; Ask button/bar follow. Desktop keeps the floating pill.
## Pass 138 (Dec 5, 2026) — Phone: zero padding under the dock, content runs to it
- float-dock.css (≤899px): dock 60px, no safe-area padding; `.sp-scroll` / Jobs+Events `#sp-view` padding-bottom = dock + 8px (ios-doc: on `.sp`). Measured with `~/t/t138.py`: last item ends 8px above the dock on every tab (short pages like Connect simply end).
## Pass 139 (Dec 5, 2026) — Feed and Events edge to edge
- `redesign/99zzzzzzzzzzzzzzzzzzzzzz-full-width.css`: Events (all sizes) — no side padding, `.jb3` full width, no side borders/radius, split not capped. Feed — `.fx-card` box removed (hairline divider only); phones: main/scroll side padding 0, `.fx-col` full width, photos/videos square-cornered edge to edge, post text 14px gutters, tabs/stories/composer/filters keep 12px. Desktop Feed keeps its 576px column. Check `~/t/t139.py`.
## Pass 140 (Dec 5, 2026) — Jobs edge to edge
- full-width.css: Jobs gets the Events treatment (no side padding/borders/radius, full width, no bottom margin on phones). In the in-app browser at 375×812 the dock is flush at the bottom; the gap Raj still sees is device-specific (needs the Settings "Screen check" numbers).
## Pass 141 (Dec 5, 2026) — iPhone home-screen app: blank strip under the bar
- Raj's screenshot (393×852 pt): the app is drawn from the top of the screen under the status bar (black-translucent) but its viewport is 852 − 59 = 793 pt, so the bottom 59 pt are outside the page (blank). Moving fixed elements down can't paint there (Pass 132 hid the bar). Fix: `apple-mobile-web-app-status-bar-style` → `default` (src.html + caravan-site/build.sh inject), theme-color #FFFFFF, manifest display fullscreen → standalone, colors #FFFFFF. iOS may need the home-screen icon removed and re-added to pick this up. Backups: backups/build-pre141.sh, manifest-pre141.webmanifest, src-pre141.html.
## Pass 142 (Dec 5, 2026) — Phone dock raised ~half an inch
- float-dock.css (≤899px): bottom = max(26px, safe-area inset) (34pt on Face ID iPhones), 10px side margins, fully rounded, content/Ask clear it. Desktop unchanged.
## Pass 143 (Dec 5, 2026) — Phones: swipe right to go back
- Module before Pass 129: touch gesture (≤899px) — innermost layer wins: Connect profile drawer (#cw-mod → cwCloseModal) → open conversation ([data-threadback]/[data-msgclose]) → requests panel (#cwp) → Messages page (history.back or #feed) → Messages drawer ([data-mdwclose]). Layer follows the finger; completes past 80px or a quick flick, else springs back. Skips fields, media, sideways rails, dock/top bar. pswBusy now also covers #cw-mod, #cwp, #mdock .mdw and the Messages tab so page-swipe doesn't fight it. Test `~/t/t143.py` (thread → list → previous page). Profile drawer needs a live account to test.
## Pass 144 (Dec 5, 2026) — One typeface, one icon weight, calmer cards
- src.html head loads Plus Jakarta Sans 400–700 (Google Fonts, preconnect). `redesign/99zzzzzzzzzzzzzzzzzzzzzzz-type.css`: all text Plus Jakarta Sans except the `.sp-word` wordmark (id-weight `:not(#_a)` selectors beat older !important font rules; audit `~/t/t144.py` shows 0 leaks of Figtree/Bricolage/JetBrains/Newsreader); tokens --f-display/--f-body/--f-mono/--serif/--mono → Jakarta; tabular-nums on numbers; weights 700 titles / 600 card titles+actions / 500 tabs+pills / 400 body; phone h1 26px; phone page gutters 16px (Feed/Events/Jobs stay edge to edge); Lucide stroke 1.65 (1.75 in primary buttons/active tab), round caps; dock icons 24px; no sparkle badge icons/glow/card shadows; max 2 pills per Market card and Connect card; 44px buttons on phones.
## Pass 144 reverted (Dec 5, 2026) — Raj asked to undo
- src.html restored from backups/src-pre144.html (Pass 143 swipe-back kept); type.css moved to backups/patches-20261130/type-pass144-reverted.css; the Pass 144 version of src is backups/src-pass144.html.
## Pass 145 (Dec 5, 2026) — New nav icons + blue nav pills
- After the SPI map: LC gains cv-jobs / cv-events / cv-food (Raj's Material-style SVGs) and cv-feed / cv-market (matching); SPI.feed/events/jobs/market/food point at them (SPI.home unchanged).
- `redesign/99zzzzzzzzzzzzzzzzzzzzzzz-nav-pills.css`: bottom bar tabs = white pills with #E2E8F0 border, text #475569; current page #EFF6FF bg, #1D4ED8 text/icon, inset ring #BFDBFE; icons stroke 1.75. Accent elsewhere stays terracotta (Raj chose "icons + blue nav pills").
## Pass 146 (Dec 5, 2026) — Bottom navigation standard (Jakarta labels, Lucide 1.65, blue active pill)
- src.html head loads Plus Jakarta Sans again (used by the nav only; the rest of the app keeps its fonts after the Pass 144 undo).
- Pass 145 nav-pills.css moved to backups; new `redesign/99zzzzzzzzzzzzzzzzzzzzzzz-nav-v2.css`: tokens --nav-ink #737373, --nav-ink-hover #171717, --nav-on #1D4ED8, --nav-on-icon #2563EB, --nav-pill rgba(37,99,235,.10), --nav-line #E5E5E5; dock 64px (--dock-h), white/96 + hairline, no heavy shadow; items 54px tall, icon 22px stroke 1.65, label 11px 500 (600 active) one line with ellipsis; active = blue label/icon + 48×28 soft pill behind the icon (::before). Keeps 7 tabs and the floating position (Raj's choices). Pass 145 icons kept.
## Pass 147 (Dec 5, 2026) — Icon, mark and type system v3 (from the caravan-v3 package Raj approved)
- src.html: `spZ` + new `spSvg` snap icon sizes to 16/20/24 (bigger callouts untouched) and scale stroke so every icon renders 1.5px (class `ci ci-N`). After the Pass 145 block: `CI3` drawings (same as react-prototypes/CaravanIcons.tsx in the chat package) override common Lucide names in LC (calendar, briefcase, shopping-bag, utensils, users, message-*, search, x, plus, check, heart, bookmark, share, camera, link, arrow-up-right, eye, user, log-out, map-pin, house, tag, pencil…); SPI.reply → cv-reply, SPI.walk → arrow-up-right.
- Removed: package placeholder icons (Market tile, drawer), Food row/heading category icons, AI bubble in empty states + answer header, icons on Message/Connect/Save buttons, pin in drawer meta lines; Directions gets a trailing ↗. New SP_MARK (solid #C2410C disc, white horizon) + SVG favicon link; PWA icons + apple-touch-icon regenerated (old ones in backups/icons-pre147). Bricolage dropped from the font request.
- `redesign/99zzzzzzzzzzzzzzzzzzzzzzzz-icons-v3.css`: stroke widths per size, pre-rendered Lucide at 1.8, Figtree for the whole app (serif/mono display faces retired), dock 24px icons + terracotta current tab (blue retired), Food row grid without the 40px icon column. Test `~/t/t147.py`. Backup: backups/src-pre147.html.
## Pass 148 (Dec 5, 2026) — Gmail-style colour bar icons + circular letter avatars (built, NOT deployed yet)
- Raj's choices: white bar kept (no dark mode), no Profile tab, all 7 bar icons in the Google 4-colour style, avatars on Jobs, Food & Nightlife, Events and the Messages list.
- src.html (after the Pass 147 SPI line): `GC`, `GIC` (ask, feed, events, jobs, market, food, connect, profile — 24px, stroke 2, paths classed g-b/g-r/g-y/g-g), `gIc(k, z)`, `gAv(name)` (40px circle, fill from #7E6B64/#1A73E8/#E8710A/#F9AB00/#24C1E0/#E52592 by name hash, white initial), `jbNew(j)` + capture click listener storing opened jobs in localStorage `cv-jb-seen` (blue dot on roles posted ≤7 days and not opened).
- Dock uses gIc + aria-label per tab; account menu "Profile & settings" gets the profile icon. jb3Row + jbmHead: jb3-mono → gAv; ev3Row: date tile → gAv(host); spcCard: gAv(name) back in the 40px column; Messages panel list (mpanel): gAv instead of pav/stamp, unread count badge → #8AB4F8 dot after the time. Roboto 500/700 loaded for bar labels.
- `redesign/99zzzzzzzzzzzzzzzzzzzzzzzzz-gmail-icons.css`: #C2E7FF active pill, labels Roboto 11.5px #5F6368 / #1F1F1F 700, colour strokes forced per class, avatar + dot styles, Food row grid with the 40px column. Test `~/t/t148.py`. Backup: backups/src-pre148.html.
## Pass 149 (Dec 5, 2026) — Bar colours back to Pass 147 (deployed)
- Appended to gmail-icons.css: dock icons single-colour slate #64748B, current tab icon #C2410C + label #9A3412 on the #FFF7ED pill (replaces the Google 4-colour strokes and #C2E7FF pill). Icon shapes, Roboto labels and the letter avatars stay. Live md5 d4273d7dba46.
## Pass 150 (Dec 5, 2026) — Connection requests panel on white (deployed)
- New `redesign/99zzzzzzzzzzzzzzzzzzzzzzzzzz-cwp-white.css`, scoped to #cwp: white card + arrow, slate text, #E2E8F0 hairlines, light tabs/search/menus/forms, terracotta primary (Accept) and accents, solid avatar tones with white initials, lighter backdrop. Profile modal (#cw-mod) unchanged. Test ~/t/t150.py (injects stand-in request rows since requests need a live account). Live md5 9793d64d3769.
## Pass 151 (Dec 5, 2026) — Google 4-colour icons on Feed, Connect and Connection requests (deployed)
- src.html (after Pass 148 module): gCi + GIC glyphs chat, share, save, heart, spark (4-colour sparkle), camera, pin, check, x, link (two people joined by a yellow/red link); GIC.wave is a getter over LC.hand (defined later in the file); FX_GIC maps feed reactions (wave/miss/relate/welcome → wave/heart/connect/spark).
- Feed: reactions, Say hi, comments, share, save, Share a moment, Check in use gIc. Connect/requests: cwCta Accept (check), Message (chat), Connect (link), Decline (x); spark on Connect tags + match line; top-bar requests icon and 'Browse people on Connect' use the link glyph; incoming requests get a #8AB4F8 dot; cwAv shows one initial.
- `redesign/99zzzzzzzzzzzzzzzzzzzzzzzzzzz-google-feed-connect.css`: pressed = filled colour, feed filter + requests tab active pill #C2E7FF/#004A77, cw-btn chips (tonal #C2E7FF primary, #E0E0E0 outlined secondary), Gmail-palette avatars (40px in #cwp), #E0E0E0 borders, white surfaces. Bottom bar untouched (Pass 149 colours). Test ~/t/t151.py. Backup src-pre151.html. Live md5 d4967dd7a7bf.
## Pass 152 (Dec 5, 2026) — Ask Caravan suggested prompts without boxes (deployed)
- New `redesign/99zzzzzzzzzzzzzzzzzzzzzzzzzzzz-ask-prompts.css`: .sp-qchips container and its .sp-chip prompts, the 'Don't show these suggestions' button (.sp-chips-off) and the Messages bot prompts (.mc-sugg .chip) lose border/fill; prompts are terracotta 600 text (underline on hover). Test ~/t/t152.py. Live md5 9a85cc456a9e.
## Pass 153 (Dec 5, 2026) — Ask Caravan prompts as pills (deployed)
- ask-prompts.css: .sp-qchips .sp-chip and .mc-sugg .chip = fully rounded pills, #FFF7ED fill, #FED7AA border, #9A3412 text, 36px tall, hover #FFEDD5; 8px gaps; 'Don't show these suggestions' stays grey text. Live md5 eefa3bd2b9fc.
## Pass 154 (Dec 5, 2026) — Messaging bridge: WhatsApp (Cloud API) now, Apple Messages for Business planned — HIDDEN, not deployed
- Backend in ../messaging-bridge/ (README, sql/001_messaging_bridge.sql NOT APPLIED, Edge Functions msg-link / msg-wa-webhook / msg-bridge-dispatch / msg-apple-webhook + _shared). Worker alias /api/v1/integrations/whatsapp/webhook → msg-wa-webhook (caravan-site/src/index.ts; backup backups/worker-index-pre154.ts).
- src.html (after FX_GIC): MSGI module — MSGI_ON=false (staff preview: localStorage cv-msgi=1); msgiSec() in Profile after erProfileSec(); chat header badges (.msgi-badges) in messagesPanel. CSS redesign/99zzzzzzzzzzzzzzzzzzzzzzzzzzzzz-msgi.css. Tests ~/t/t154.py (hidden = no section/badges/errors); UI flows tested in a cloud harness with a fake backend. Backup src-pre154.html.
- Pass 154 deployed (hidden): live md5 64439351c2cd. Worker alias live and forwarding (Supabase answers 'function not found' until msg-wa-webhook is deployed). SQL still not applied.
## Pass 155 (Dec 5, 2026) — Caravan gray (Google/Gmail layer removed) + 'no AI slop' pass
- _stage/p155/gray155.py: backup redesign → backups/redesign-pre155; hex swap in redesign/*.css (terracotta/orange accents → #212529/#343A40/#18191B, soft fills → #F1F3F5/#E9ECEF/#DEE2E6, Google 4-colour + Gmail blues → grays, slate scale → Caravan gray, rgba accents → rgba(33,37,41)); Roboto dropped; gmail-icons.css + google-feed-connect.css retired to the backup folder. Then #6C757D text → #5F676E and color:#9CA3AF → #5F676E (AA 4.85+ on every gray).
- src.html: GC = currentColor (single-tone icons), GAV = one monogram fill, SP_MARK + favicon #212529, Inter font link (was Roboto), FX welcome reaction uses a house icon (no sparkle), sparkle removed from Connect tags/match line, Messaging badges without emoji ('Synced with WhatsApp'). PWA/apple-touch icons regenerated in #212529. Backup src-pre155.html.
- New `redesign/99zzzzzzzzzzzzzzzzzzzzzzzzzzzzzz-caravan-gray.css`: tokens, canvas #F8F9FA, Inter, 600 headings -0.01em, single-tone icons 1.75 stroke, dock (#5F676E inactive / #18191B active on #E9ECEF), monogram avatars (#E9ECEF/#343A40, 1px #DEE2E6 ring), graphite primary buttons (radius 10), neutral tags/dots, 150ms colour transitions, AA fixes. AA scan ~/t/t155.py: 0 failures on home/events/jobs/market/food/connect/profile at 393 and 1280. Google 'Sign in with Google' logo left as is (Google brand rules).
- Pass 155 deployed: live md5 f52246d277a4.
## Pass 156 (Dec 5, 2026) — Circular indicator (built, NOT deployed yet)
- New `redesign/99zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz-circle-indicator.css`: bottom bar current tab = 36px #212529 circle behind the icon (inset 2px auto auto 50% — nav-v2's inset:auto had pushed it off-centre), icon paths forced white, scale/fade in 200ms cubic-bezier(.4,0,.2,1), hover #E9ECEF circle; counter badges (.sp-badge etc.) 18px #343A40 + 2px white ring; 6px leading focus dot on Ask prompts, account menu, Connect menu and feed filters (hover/:focus-visible); prompts as #E9ECEF pills; reduced-motion respected. Bound to SP.tab via aria-current. Test ~/t/t156.py (circle centre = icon centre 20px at 393 and 1280; switching to Jobs moves it). React twin: react-prototypes/CircularIndicator.tsx (chat).
## Pass 157 (Dec 6, 2026) — Feed › Discover (Universal Discovery Feed with real data)
- src.html: DISC module (before the fx view section): discData() = Moments (fxAll posts with photos), Events (spEvents upcoming), Marketplace (spItems with photo; Example-photo tag kept), Food (spcList for spcCity), Listings (Market sublease with photo + first DATA.jobs); discGrid() round-robins types into a 1/2/3-column grid; pills All/📸 Moments/📅 Events/🛍️ Marketplace/🍔 Food/📋 Listings + search (#disc-q) repaint #disc-body only; empty state with Show everything. Buttons reuse app actions: Details → evdOpen('event|id'), Message → data-spmsg, cards → data-spopen item:/cs:, Directions → spcDir, jobs → #jobs. fxView: new first tab 'Discover' (FX.tab default 'discover'); For You / Following / Live unchanged.
- CSS redesign/99zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz-disc.css (gray tokens, 16:9 / 4:3 / 1:1 / 3:2 media, date badge, hover lift, reduced motion). Test ~/t/t157.py: 3 cols desktop / 1 phone, filters, empty state, event + market drawers, For You still works, no errors. Backup src-pre157.html.
- Pass 157 deployed: live md5 cb2a01e10569.

## Pass 158 (Dec 5, 2026) — one card shell for Events, Jobs, Food, Market, Connect
- `fcCard(o)` (inserted before `spEvCard`) + `fcDate(start)`: header (avatar | title + context | side value), body (2-line clamp), media (4:3, real photos only), ≤4 pills, footer actions. Same tokens as the Discover card (`.disc-card`).
- Rewritten through it: `ev3Row`, `jb3Row` (still `<button role=option>` with data-ev3sel/data-jb3sel; footer action is a look-alike span), `spcCard`, `spSpotCard`, `spItemCard`, `cwCardC` (header is the `data-cwbio` button; `cwCta` in footer).
- CSS: `redesign/99`+35 z's+`-feedcard.css`. `!important` only on the containers (.sp-rows:has(>.fc), .cwc-grid/.cwc-row, .jb3-ul) because older rules force flex/2-col with !important.
- Elastic-scroll check now also matches `.fc`. Old cursor tilt (sx) no longer applies to these cards (they use the Feed hover lift).
- Backup: backups/src-pre158.html. Test: ~/t/t158.py. Connect cards need sign-in so were not exercised locally.

## Pass 159 (Dec 5, 2026) — stock pictures on every Feed card (temporary)
- `STK` (Unsplash ids by topic: news, events, food, market, home, jobs, any), `stkUrl`, `stkIdx`, `stkImg(cat, key, alt, real)`, `stkTag`, plus capture-phase load/error handlers on `.stk-img` (fallback walk: same topic → `any` → remove img, gray skeleton stays). Inserted right before `discCard`.
- `discCard` rewritten: every Discover card is a 4:5 full-bleed picture (`.dfc`) → scrim → kicker/date + "Stock image" tag on top → title/meta/buttons at the bottom (z 2). Real photos (member moments, listing photos) are used first.
- `fxCard`: posts without photos get a 4:3 stock picture (`.fx-stk`) instead of the place tile; the event banner stays under it for event posts; the place pill now shows for every post.
- CSS: `redesign/99`+36 z's+`-stock.css`. Swap to real media: pass a URL as `real` to `stkImg`, or drop STK entries. Backup: backups/src-pre159.html. Test: ~/t/t159.py.

## Pass 160 (Dec 5, 2026) — opened cards are full screen; Connect is 2 columns
- `FSO` + `fsSync()` (before the Pass 159 block): Events/Jobs `.jb3-split` gets `.fs-open` (role=dialog, aria-modal, focus to Close) only after a card is opened by click/Enter; Close, Escape and hash change drop it (desktop auto-selects the first item, so "has a selection" can't be the trigger). html.fs-lock locks the page behind; html.fs-pane sets #main z-index auto (its z 1 kept the top bar z60 and dock z70 above the pane).
- CSS `redesign/99`+37 z's+`-fullscreen.css` (note: an older unrelated `99zf-fullscreen.css` exists): .sp-drw, .evd, .cw-mod-host.drawer .cw-mod and .jb3-split.fs-open → fixed inset 0, z 1000, content centred at 820px. Jobs keeps the application column at min(460px,40vw) on ≥1024px.
- Connect `.cwc-grid`/`.cwc-row`: 1 column, 2 from 768px (in the feedcard css). Backup: backups/src-pre160.html. Test: ~/t/t160.py (elementFromPoint at 5 points = the view on top).

## Messaging bridge backend — live (Dec 5, 2026)
- Raj ran messaging-bridge/sql/001_messaging_bridge.sql in the Supabase SQL editor (apply_migration approvals kept timing out). Verified: msg_links, msg_outbox (RLS on), trigger messages_bridge, 6 msg_bridge_* functions, vault key, cron caravan-msg-bridge-tick (*/2) + -purge (04:23).
- Edge Functions deployed v1: msg-link (verify_jwt true), msg-bridge-dispatch, msg-wa-webhook, msg-apple-webhook (verify_jwt false; vault key / HMAC auth).
- Smoke test: dispatch wrong key 403; wake() via vault key → 200 {"ok":true}; WA/Apple webhooks 503 not_configured (no Meta/Apple secrets yet); worker alias /api/v1/integrations/whatsapp/webhook → 503 not_configured. MSGI_ON still false.

## Pass 161 (Dec 5, 2026) — Deals & Perks cards on white
- CSS only: `redesign/99`+38 z's+`-deals-white.css`: `.sp-row.fdp-deal` (partner + in-venue) white, 1px #E9ECEF, 20px radius, soft hover shadow.

## Pass 162 (Dec 5, 2026) — AA contrast on Food dark cards
- Cause: 99zzf-flat-surfaces paints .fdp-school/.fdp-call/.sl-tool #111318 !important while the Pass 155 gray swap gave their text light-page ink → 1.06–3.4:1. Inputs also had -webkit-text-fill-color from an older rule (beats color, incl. placeholders).
- `redesign/99`+39 z's+`-dark-cards-aa.css`: headings #FFF, body #E2E8F0, helper #CBD5E1, links white underlined, inputs #1C2027 + #64748B border + #CBD5E1 placeholder + white focus ring, primary buttons light fill/dark label, secondary dark raised + border, distinct disabled, Leaflet controls dark-on-white.
- Also fixed: Food card "Directions" (a.fc-btn.pri) was white-on-white from `.sp-main a[href]{background:#FFF!important}` (feedcard css). Audit ~/t/a162.py: 0 fails; t155 all tabs 0 fails.

## Pass 163 (Dec 6, 2026) — listing submissions: no silent failures + Profile › Your listings
- Audit: Events post = localStorage spEvents first, then community_event_publish RPC (student_events.user_id = auth.uid(), status pending → approved). It was called with quiet=true, so signed-out / server-missing cases saved locally with NO message. Roles = employer drawer → job_posts insert (employer_id + created_by = uid); public Jobs only shows roles of VERIFIED employers (RLS) but the toast always said "live"; Jobs board cache (EJ.live) was cleared but not refetched. No unified "my listings" view existed in the current UI (legacy myListings() reads only the local S.mine). Events and roles are not linked in the schema.
- Fixes: cevPublish(rec,'post') toasts on every outcome; post toasts say "Sending it for review…" / "on this device"; role toast depends on employer verification; ejLoadLive(true)+spRefresh after role save; ULS module (before erProfileSec) = Profile "Your listings" reading community_events(mine) + local unpublished events, job_posts of my employers, market_listings seller_id=me + local S.mine items; ulsInvalidate() from event publish/withdraw, role save, mkLoad(true). toast(msg, ms) optional duration.
- CSS redesign/99+40 z's-your-listings.css. Proposed (not applied) sql/163_link_events_to_employers.sql. Backup backups/src-pre163.html.
- Dec 6: sql/163 APPLIED (migration link_events_to_employers_163; verified 2 columns + student_event_set_employer). Pass 163 site LIVE (md5 adaec04efb9f). No UI uses employer_id / event_id yet.

## Pass 164 (Dec 6, 2026)
- ULS: dirty cleared in finally (a persistent load error re-rendered → refetched in a loop). msg-* functions redeployed with WA_GRAPH_VERSION default v27.0. Verified as Raj via SQL (RLS): community_events/job_posts/market_listings queries work (2 items). WhatsApp: webhook verified + messages subscribed; number is Meta TEST account; Caravan templates not created yet; MSGI_ON still false.
- Pass 164 LIVE (md5 201a9da6bf7d). WhatsApp templates submitted in Test Messaging Account (WABA 2626769631100619): caravan_verify_code (Authentication, copy code, en_US, 10-min expiry) and caravan_new_message (Utility, en_US, {{1}} sender {{2}} preview) — status In review.

## Pass 165 (Dec 6, 2026) — Profile › Passport / Phone & invites / Settings on light mode
- Cause: an older dark theme painted .sheet in these panels #000 !important; Pass 155 gray swap made their text dark → dark on black.
- CSS only: redesign/99+41 z's-profile-light.css, scoped to #pfp-passport/#pfp-reach/#pfp-settings: white cards (#DEE2E6 border, 16px), ink/body/label tokens from the Profile tab, white inputs (#CED4DA, placeholder #5F676E, focus ring), primary graphite / secondary outline / pressed chips, invite link box #F8F9FA, Log out red #C92A2A, passport action buttons light. .pf-tabs scrolls inside itself on phones (page used to shift 37px sideways). Audit ~/t/a165.py: 0 contrast fails; only dark surfaces left are the graphite primary buttons. Backup src-pre165 (src unchanged).
- Pass 166: msgiOn() also true for the owner account (rpc market_is_owner, cached per uid) so Raj sees Settings › WhatsApp on live; members still hidden. Templates still In review at Dec 6.

## Pass 167 (Dec 6, 2026) — unified pills + WhatsApp/iMessage/Arrival alerts light cards + WhatsApp verify wired to profile
- No schema change: the user link already lives in msg_links (user_id, handle, status pending/connected/paused, opted_in_at = verified time) via msg-link start/confirm/unlink. src: msgiSavedPhone() pre-fills from localStorage caravan2.phone (Phone & invites); msgiChangeRow() (Change number / Use a different number); Unlink→Disconnect; row pills Verified/Pending/Paused/Not connected/Not available yet; msgiHeroBadge() "WhatsApp verified" in .pf-badges (all profile tabs incl. Passport), refreshed in msgiPaint.
- CSS redesign/99+42 z's-pills-integrations.css: one pill (24px, 0 10px, 12px/600) + variants ok/pend/bad/off/tag mapped onto .cv-pill .pf-badge .uls-st .msgi-badge, header counts; #msgi-sec #er-sec #al-card light cards, tinted W/i icon badges, graphite/outline buttons. Fixture audit ~/t/t167.py: 74 items 0 fails. Backup src-pre167.html. NOT published yet.

## Pass 168 (Dec 6, 2026)
- Raj: "turn it on". MSGI_ON = true — the WhatsApp/iMessage card in Profile > Settings is now visible to every signed-in member, not just the owner. Backup backups/src-pre168.html.

## Pass 169 (Dec 6, 2026)
- Raj brief: bind WhatsApp links to the signed-in member. Audit: no hardcoded user numbers; wa.me/?text= share links (no number, WhatsApp chat picker) kept; only Send to my phone targets a number (the member own).
- caravan2.phone now carries the member uid (get/put in the #nt-js module, CVX.uid bridge). Another account on the same browser never sees or uses it; a number saved during sign-up is claimed by the account that signs in. Profile phone block and share sheet refresh on account switch.
- msgiSavedPhone only prefills this member number. msgiSync() resets the WhatsApp card state when the uid changes; stale status replies dropped; hero and chat badges hidden unless they belong to the current uid.
- Not-linked WhatsApp button now reads Connect your WhatsApp. Backup backups/src-pre169.html.

## Pass 170 (Dec 6, 2026)
- One search bar style on Feed (#disc-q), Events (#ev3-q), Jobs (#jb3-q), Market (#srch-mq), Food (#srch-fq), Connect (#cw-pq). New redesign/99+43z-search-type.css.
- Type: Inter (inherit), 14px/400/20px, ink #18191B, placeholder #5F676E same font+size; <=640px 16px/22px (iOS zoom). Before: 15/400, 13/500 (16 on phone), 15/400, 14.5/400.
- Box: 40px, white, 1px #DEE2E6, 999px radius, 16px icon #5F676E, focus #212529 + 3px ring. Market/Food min-height 44 override removed.

## Pass 171 (Dec 6, 2026)
- Profile tabs: each section now lives in exactly one tab. Before, Your listings, WhatsApp/iMessage and Arrival alerts sat under the tab panels and showed on all four tabs.
- Profile: details, Universities, Your listings. Passport: unchanged. Phone & invites: Your phone number (was Texts & WhatsApp), Reply from WhatsApp or iMessage (was Messaging integrations), Invite people. Settings: Appearance, Feed preferences, Arrival alerts, Event accounts (moved from Profile), Account.
- Removed the Pass 134 navDiag "Screen check" debug line (call + function).
- Passport: the two photo prompts reworded so they no longer repeat each other.
- Backup backups/src-pre171.html. Test ~/t/t171.py (innerHTML hook injects the live-only sections before pfLayout).

## Pass 172 (Dec 6, 2026)
- Live location pill (Food > Picked for you, .fdk-loc.on, map pin) now uses the Eventbrite synced greens (Events .ev3-sync.ok): text #047857, pin #10B981. Was #86EFAC (1.5:1 on white); now 5.5:1. New redesign/99+44z-live-green.css. Events page has no Live location element; the only one is on Food.

## Pass 173 (Dec 6, 2026)
- Deals & Perks: .fdp-ver ("Student discount · verified") #86EFAC -> #047857, same file as Pass 172. Other Deals & Perks greens checked: notify button and suggestion line are not green any more (overridden by earlier passes).

## Pass 174 (Dec 6, 2026)
- Food > Deals & Perks: Student ID card is now a light wallet pass (.sidp): school-colour top bar, tinted surface + faint diagonal security lines, SVG shield monogram, school name + card label (formatStudentIdLabel), Verified/Picked by you/From your profile pill + inline Change, metadata line, footer with deal status + See deals for all schools / Only my card. Picker (no school) and Student ID deals callout (.sidd) are light cards. Old .fdp-school/.fdp-call/.fdp-notify/.fdp-req classes no longer rendered there (Pass 162 dark rules now unused for these).
- SCH_THEME: monogram + official primary/accent for all 80 schools in SCH.list, keyed by IPEDS unitid; neutral grey fallback; schInk picks white/dark shield text (all 80 >=3:1, card-name text >=4.5:1).
- Card names: unchanged (SCH.list / schools.card_brand_name); schools with no branded card show "<School> Student ID".
- CSS redesign/99+45z-student-id-pass.css. Backup backups/src-pre174.html.

## Pass 175 (Dec 6, 2026)
- Scan your Student ID (Food > Deals & Perks school picker, and Change on the pass): sheet .sidx with Physical card (front + optional back) or Wallet pass (one screenshot) dropzones, drag-and-drop, previews with remove, scanning beam + progress, results.
- OCR on the device with tesseract.js 7 (vendor/tesseract-7: tesseract.min.js, worker.min.js, core/*-lstm.wasm.js, lang/eng best_int; build.sh copies it to site/vendor). Images never uploaded or stored; object URLs revoked on close.
- detectUniversityFromId(text): scores all SCH.list schools by full name (8), name words (5/2), email domain (7), card brand (6; generic names like UCard/Husky Card/i-card 2), short name (4) / initials (1). high = score>=7 and gap>=4 -> applied at once; guess (>=3) -> "Is this X?" with up to 2 alternates; none -> retry or search.
- Raj decisions: on-device (not an AI vision API); a scan counts as "From your Student ID" (via student_id), never Verified. mySchool() reads store schoolPickVia. Profile update tries school_verified_via student_id, falls back without it.
- Synthetic test cards: GT front -> high, UGA back/pass -> high, vague card -> none. ~1.6 s each in headless Chromium. CSS redesign/99+46z-student-id-scan.css. Backup backups/src-pre175.html.

## Pass 176 (Dec 6, 2026)
- Scan sheet: wallet text replaced with icons. Added lucide "wallet" to LC. Picker: two small icon tiles (id-card = card photo, wallet = digital wallet; aria-labels/titles) before "Read on this device". Sheet tabs "Card" / "Digital wallet" with icons; wallet dropzone uses the wallet icon. Apple/Google Wallet logos NOT used (trademarked artwork; their badges are only for adding passes). Fixed: .sidx-drops mode class "card" collided with the global .card rule (dark strip) -> m-card / m-pass. Backup backups/src-pre176.html.

## Pass 177 (Dec 6, 2026)
- Raj: removed the picker paragraph ("Deals here are unlocked with a Student ID…"), the "Read on this device, never uploaded." line next to the icons, and the privacy line in the scan sheet. Kept the generic wallet icon (no Apple/Google logos). Backup backups/src-pre177.html.

## Pass 178 (Dec 6, 2026)
- "Search 80 schools" (#sch-q) and "Suggest a restaurant" (.sidd-req input) fills #F8F9FA -> #FFFFFF in redesign/99+45z-student-id-pass.css; the 1px #DEE2E6 border and dark focus ring keep them defined. Backup backups/student-id-pass-pre178.css.

## Pass 179 (Dec 6, 2026)
- Messages: every conversation header (sp .mh and classic .th) has an Ask Caravan AI button (.mh-ask, data-askfab, gIc ask icon), except the Ask Caravan thread itself. Reachable even when the phone keyboard hides the dock (sp-kbup) or the dock is scrolled away. Opens the same Ask bar with focus in #sp-q. CSS redesign/99+47z-thread-ask.css. Backup backups/src-pre179.html.

## Pass 180 (Dec 6, 2026)
- Feed: "+ Post" (.fx-newpost, data-fxnew=photo -> existing fxCompose sheet, which already saves to the feed) beside the Discover/For You/Following/Live tabs on desktop; on phones a 52px round + above the dock (drops to 20px when the dock hides).
- Jobs: employer CTA moved from the bottom (.jb3-foot) to directly under the header (.jb3-hire compact card, data-empopen unchanged).
- Connect: square-pen "New message" button in the header (.cwc-new) -> .ncm sheet: To: searches CW.rows (directory, with Connected / Requested / Not connected pills) and existing threads; email/phone -> "Invite <addr> to Caravan" (editable invMsg, send opens mailto:/sms:, Copy invite link). Connected member -> cwMessage(id, draft) (cwMessage gained a draft arg -> S.greet); not connected -> Send connection request / Accept. cwPaint repaints the sheet. Lucide square-pen added to LC.
- CSS redesign/99+48z-post-hire-compose.css. Backup backups/src-pre180.html. Not deployed live (Raj asked for GitHub only).

## Pass 181 (Dec 6, 2026)
- Profile > Your listings inverted: white section, near-black text outside; listing rows (.uls-row) solid #0A0A0A cards (#262626 border, #171717 hover), white titles, #D4D4D4 meta, dark-surface status pills (Live green / In review yellow / Not approved red / Sold-Closed dashed), white Open/Manage/View pill buttons. Group counts as light pills. No tabs exist (Events / Roles / Marketplace are grouped lists); no markup change. CSS redesign/99+49z-listings-inverted.css (#uls-sec scoped, no shared card classes touched). 28 text items >= 4.5:1.

## Pass 182 (Dec 6, 2026)
- Messages: conversation rows (not Ask Caravan) swipe left (pointer events: touch, pen, mouse drag) to reveal Report (grey) and Block (red); no Delete. The list had no visible Report/Block/Delete buttons to remove (block/report lived in the thread header ⋯ sheet, still there). Threshold half of 152px tray; one open at a time; tap elsewhere / scroll / Escape / swipe back closes; tap on an open row closes it instead of opening the chat; vertical drags stay native (touch-action pan-y); data-psw-skip stops page swipe.
- safetySheet(n, opener, start): start report (reason form) or block (confirm). Block = local blocked list + thread removed + lvLoad skips blocked names; calls rpc block_user / report_user when sql/182_block_and_report_members.sql is applied (NOT applied: asks Raj). Lucide flag + ban added. CSS redesign/99+50z-msg-swipe.css. Backup backups/src-pre182.html.
- Pass 182 SQL applied Dec 6 (Raj, SQL editor). Verified: user_blocks + user_reports (RLS on), block_user/unblock_user/report_user (authenticated only), send_message raises blocked; test block in a rolled-back transaction worked.

## Pass 183 (Dec 6, 2026)
- Subnav search standardized: search is the first (leftmost) item in every subnav row; >=50% of the row from 768px up; full width under 768px (other controls wrap below / scroll sideways). 40px tall everywhere.
- Markup: Jobs + Events .jb3-f now = <label class="jb3-q"> + <div class="jb3-fx"> (other controls). Messages .mdw-pick-tools / .mtop: label.msearch moved before .seg.mtabs (old row-reverse overridden to row).
- CSS redesign/99+51z-subnav-search.css. Market .cb-row wraps 768–1023 so the 50% search fits. Checked with ~/t/t183.py at 1440/1024/768/375: first, 40px, no overflow, no errors. Backup backups/src-pre183.html.

## Pass 184 (Dec 6, 2026)
- Market + Food & Nightlife use searchWithFilterBar(o) (cbBar with menu:true; the shared SearchWithFilterBar). Row = search (flex 1, min-width 0) + 40px square filter icon (sliders-horizontal, aria-label "Filter results", count badge + tinted state when filters are on) + page action (+ Sell; icon-only on phones). Quick-pill strip removed; categories (Food: All/Food/Nightlife, Deals & Perks, niches) live in the menu with the sub-filters and sort.
- Menu: popover anchored right under the icon from 768px; bottom sheet (fixed, scrim, sticky header Filters + Reset all + close, sticky "Show N results") under 768px. Click outside / Escape / Show results close it; choices re-render and focus returns to the same control. Reset all keeps the search text (data-cbkeepq).
- Active chips under the row only when something is on; "Remove X filter" labels; Clear all from 2 chips. CSS redesign/99+52z-search-filter-bar.css. Tests ~/t/t184.py, t184b.py (1280/768/375/320: row 40px, no page overflow, popover right edge = icon right edge). Backup backups/src-pre184.html. Events/Jobs bars unchanged.

## Pass 185 (Dec 6, 2026)
- Feed (fxCard) shows photo posts and video posts in one stream; a post is one media type: photos (1-4, carousel with dots, counter and prev/next arrows on hover devices) OR one video (media[0] = {type:'video', url, poster, duration, w, h}). fxMediaType(p) = 'image' | 'video' | ''.
- One picture-frame ratio for every card: FX_AR '4 / 3' (CSS --fx-ar on .fx-card; .fx-gal, .fx-vid, .fx-tile, .fx-mapcard, .fx-stk). Shimmer while loading; broken photo / video shows a calm fallback ("Video unavailable"). Event banners (.fx-evb) stay 16/9 as an extra strip.
- Video: poster + preload=metadata + muted + playsinline + loop; one IntersectionObserver (fxVidWatch, the useViewportVideo equivalent) plays at >=60% visible and pauses when it leaves (no autoplay with reduced motion; a tap-pause sticks). Tap video / centre button = play/pause; sound toggle bottom-right (one video with sound at a time); duration pill top-right. Lucide pause + video-off added.
- Feed filter row starts with All / Photos / Videos (FX.media); empty state per type.
- Composer: "Add video" (MP4/WebM/MOV, <=60 s, <=50 MB; poster frame + duration read on device; photos and video replace each other) behind FX_VIDEO_ON = false, signed-in only. Turn it on after sql/185_feed_video_posts.sql is applied (bucket mime + 50 MB; feed_media_ok() + feed_posts_media_one_type check). SQL NOT applied. No mock posts added to the site; tests use ~/t/t185.py with local files.
- CSS redesign/99+53z-feed-media.css. Backup backups/src-pre185.html.
- 185 SQL applied by Raj Dec 6 and verified (bucket video mime + 50 MB, feed_media_ok, feed_posts_media_one_type). FX_VIDEO_ON = true.
- Found: feed_posts_platform_check allows only instagram/youtube, so feed_checkin_create (platform 'caravan') fails for every post. Fix in sql/185b_feed_posts_allow_caravan.sql (NOT applied yet).
- 185b applied Dec 6 (verified: a Caravan post inserts). Pass 185 deployed Dec 6 (live md5 206aff885e55).
- Found: UNIQUE (user_id, url) with url '' for every Caravan post = one post per member ever. Fix sql/185c_feed_posts_many_per_member.sql (NOT applied yet).
- 185c applied Dec 6; verified a video post then a photo post by the same member both insert (rolled back).

## Pass 186 (Dec 6, 2026)
- Feed composer is now only: Add photos (up to 4) or Add video (one clip, signed in) + caption + Post. Thumbnails with × to remove. Event share (fxshareev) still pre-tags the event (removable line). Removed: prompts row, Pin location + place search, selfie reaction, Vibe chips, More options (event select, precision, visibility, local tip), home-country nudge, the Feed's "Check in" button. Dead code removed: FX_PROMPT_ALL / fxPrompts, FX_ACT / fxActName, fxPlacesSearch, fxHoodOf, data-fxhome.
- After Post (media upload runs in parallel): fxEnrich -> place + tags. Place: the file's own GPS (JPEG EXIF / MP4-MOV ISO6709, read on device) snapped to a public venue within 0.25 mi, else city at 0.1° grid; without GPS, an AI-named public place (high confidence) at the member's city-level point; else member's city. Tags: POST /api/feed-tags (Worker, preview-site/src/routes/feedTags.ts, Claude Haiku vision on the photo / video poster + caption, members only, same-site, 12/min 60/day per IP, ANTHROPIC_API_KEY already set) -> 1-3 of FX_TAGS; 9 s timeout / error / signed out -> fxTagGuess(caption). Stored in feed_posts.tags.
- Card: category pills (FX_TAGS + FX_TAG_IC) after place / Attending / Local tip; author's own pills have × (optimistic, rolls back with a toast). Activity pill gone (older posts map activity -> a read-only tag). fxCats (filters) read tags first.
- Removal RPC feed_post_remove_tag in sql/186_feed_remove_tag.sql (NOT applied yet: until then removing a pill on a live post rolls back).
- Tests: preview-site/test/feedTags.test.ts (vitest, 6), ~/t/t186.py (composer, GPS -> Fox Theatre, fallback tags, author-only ×, 0 pills). CSS redesign/99+54z-feed-composer.css. Backups backups/src-pre186.html, backups/index.ts.pre186.
- Pass 186 deployed Dec 6 (live md5 455112c9ff27; /api/feed-tags answers 401 signed out). sql/186 applied and verified: author removes a tag, another member cannot, anon has no execute (rolled back).

## Pass 187 (Dec 6, 2026)
- Food & Nightlife (one page, spFoodView) place line = one button: pin + mode badge (Live green pulse / City / Custom; none = saved profile city) + place + "· N mi" + chevron; aria-haspopup=dialog with a full aria-label. ✕ still returns to the saved city.
- It opens the existing Pass 111 tool (search addresses/schools/cities via slLocalHits + /api/geo, Leaflet map + You pin) now as a dialog: centred from 768px, bottom sheet on phones (role=dialog, aria-modal, Escape anywhere / click outside closes, focus back on the trigger). Added: "Use my current location" at the top (GPS, live mode; denial / timeout messages kept), Caravan cities chips (SPC_RAW cities nearest first, source 'city'), Search radius 1 / 5 / 10 / 25 mi (SL_RADII, default 5).
- Raj chose: remember on this device. SLOC saved in localStorage caravan2.sloc (URL ?lat&lng&loc&src still wins and is still written), radius in caravan2.slr. Back to saved location clears it. Shared with everything that measures "near" (npAnchor, area, Events).
- Radius filters the map-based "near you" spots (spSpots: r.mi <= SLR); the section header shows "within N mi" and the true count (list still shows the nearest 40). Curated picks stay per city (no coordinates).
- CSS redesign/99+55z-location-radius.css. Test ~/t/t187.py, t187b.py (1 mi = 55 spots, 25 mi = 1012 in Atlanta). Backup backups/src-pre187.html.
- Pass 187 deployed Dec 6 (live md5 65d695a8fb1b).

## Pass 188 (Dec 7, 2026)
- Profile (pfLayout) is WhatsApp-style: centred 112px avatar with pencil (photo), name, sub line, badges, activity counts. No tab bar and no Edit details / ⋯ buttons. Profile panel = grouped full-width rows: Name, About, Languages (open #prof-form, now hidden until a row is tapped; Cancel / Esc closes; Save re-renders), Phone (→ Phone & invites); then Phone & invites, Passport, Settings, Where you're from and live. Other sections open with a "‹ Profile" back row (Esc goes back); the header shows on Profile only (data-pfv). Universities still under the rows.
- "Your listings" (ulsSec) removed from Profile; now rendered on the Market page under the search bar (same ids, refresh, CSS). ULS loader untouched.
- Phone & invites copy shortened (msgi head, not-connected lines, saved-number hint, change-number line, Apple line, unavailable note, phone lead, invite line). Consent texts unchanged.
- Listing forms (Sell drawer form.mkf, older .lst sheet): light text #F8F9FA on dark fields in every state incl. :-webkit-autofill (inset box-shadow + text-fill), options dark #1C1C1F with light text, placeholders #ADB5BD, labels on the white drawer #343A40, Cancel light, .lst photo buttons light. Audit ~/t/t188c.py: 0 elements under 4.5:1 (was 7 + 2). ~/t/t188d.py covers profile rows, edit/save, back/Esc, field states.
- CSS redesign/99+56z-profile-rows-listing-contrast.css. Backup backups/src-pre188.html.
- Pass 188 deployed Dec 7 (live md5 28d2aaa2ba2f).

## Pass 189 (Dec 7, 2026)
- WhatsApp linking never pre-fills a number: the field is empty (placeholder "Your number, with country code"), hint "Only if you want Caravan alerts on WhatsApp.", not-connected line "Optional. Add your own number to get alerts there." msgiSavedPhone() now only feeds the Profile "Phone" row.
- Invites are ephemeral: no invited list, no "N invited", no localStorage 'caravan2.invites' (deleted on load), passport tile "People invited" replaced by "Stamps collected". Text / email invites clear the field and don't re-render the page.
- invFlash(form, label): the clicked button shows "Text Sent" / "Invite Sent" (or "Opened in Messages" / "Opened in Mail" when the phone's app opens instead) for 800 ms, disabled (no double send), then resets; polite live region per form; timers in INV_T, cleared on pagehide and when re-flashed.
- Server unchanged: event-mail app_invite still logs sender + SHA-256 contact_hash (no address) for the 10/day and once-a-week limits and opt-outs.
- spProfileView now console.error()s if profile() throws. Tests ~/t/t189.py. Backup backups/src-pre189.html. Deployed Dec 7 (live md5 f899a982a2e0); on GitHub a29ea03.

## Pass 190 (Dec 7, 2026)
- Profile & Settings: header (avatar, name, school · line, badges, counts) + one horizontal tablist PF_TABS = Passport | Profile | Settings | University (pill active state, scrolls sideways, never wraps; arrows/Home/End; ?pt= in the URL, restored on reload; default Profile; old 'reach' → Profile). Pass 188 back rows / no-tab layout replaced.
- Profile tab: Name / About / Languages rows (open #prof-form) + Phone number row (focuses #nt-num) + .pf-reach (phone number block, WhatsApp/iMessage, invites). Settings tab: appearance, feed prefs, alerts, Event accounts (Eventbrite, campus feeds, Meetup & Campus Labs), account. "Where you live": hero route and the "Where you're from and live" row removed.
- University tab (pfUniSec / PFU): current school from sign-up (S.uni[0]) + other schools; Edit → inline combobox over SCHOOLS (same matching as sign-up), listbox + inline completion ghost, ArrowUp/Down, Enter picks then saves, Tab completes, Esc closes list then cancels; Save replaces S.uni[0] (keeps status and other schools) + save().
- Market: "Your listings" (#uls-sec) rows are platform cards (white, #E9ECEF, 20px radius, 16px padding, 16/600 title, 13px meta, 24px grid; dark variant). Pass 181 inverted CSS moved to backups/listings-inverted.css.pass181. Market item cards already used fcCard; added the shared hover/focus ring to clickable .fc cards.
- CSS redesign/99+57z-profile-tabs-uni-cards.css (+ Pass 188 file trimmed). Test ~/t/t190.py, t190d.py. Backup backups/src-pre190.html.
- Pass 190 deployed Dec 7 (live md5 4f9f34b4bcc2).

## Pass 191 (Dec 7, 2026)
- White cards on Profile: Your profile (#pfp-profile .pf-grp, #prof-form), Phone & invites (#nt-pf, #msgi-sec, #invite), Your university (#pfu-sec). White #FFFFFF, border #E5E7EB, text #000 (secondary #374151), inputs white / #D1D5DB / black text / #6B7280 placeholder (autofill too), typeahead list white. Buttons solid #000, white text+icons, hover #1F2937, focus ring black; disabled #4B5563 except the 800 ms "Sent" state (stays black). Toggles (Looking for, Text/WhatsApp) off = white + black outline, on = black. Inner wrappers forced transparent (the phone block's labels had black fills). Status pills keep their colours.
- Was: #nt-pf, #invite and #pfu-sec rendered black with near-black text (1.0–1.8:1). Now 0 elements under 4.5:1 (~/t/t191a.py). CSS redesign/99+58z-profile-white-cards.css.
- Pass 191 deployed Dec 7 (live md5 1c9cd2c28859). Passes 190-191 pushed to GitHub as d899b16.

## Pass 192 (Dec 7, 2026): 6-box code input
- `otp6(id, {label, submit, err, sms})` + `otp6PasteBtn(id)` (src.html, before msgiPaint). One real input
  (type=text, inputmode=numeric, autocomplete=one-time-code, pattern=[0-9]*, maxlength 6) lies transparent over
  6 drawn boxes, so keyboard autofill and paste stay native. Paste of a sentence keeps the 6-digit run.
  Auto-presses the `submit` button at 6 digits (once per value). Enter submits. Error state clears on typing.
- WebOTP only when `sms: true` (no SMS channel today); one request, aborted when the field is replaced.
- Used by the WhatsApp link code (Profile > Phone & invites). Helper copy + "Paste code" button.
- CSS: redesign/...(61 z)-otp6.css. Test: ~/t/t192.py against a standalone page (~/t/otp) built from src.html.
- Deployed Dec 7 (live md5 137d4e140aff).
- msg-link v9: normalizePhone adds "1" to 10-digit numbers typed without "+" (was sending 470… as +47 → 131030).
- SMS template documented in messaging-bridge/supabase/SMS-OTP.md (SMS stays off; Twilio off).

## Pass 193 (Dec 7, 2026): one phone card
- profileBlock(): while /api/notify/status says sms and wa are both off, "Your phone number" is slim (class nt-slim):
  number + Save/Remove only, for "Send to my phone". No Text/WhatsApp toggle, reminder boxes, consent or
  "Texts start as soon as Caravan switches them on". The full card returns automatically when texts go live.
- Profile save no longer requires #nt-consent when it isn't there; keeps the old channel when there's no toggle.
- CSS (62 z)-phone-one-card.css: slim card sits flush on #msgi-sec (one card, divider); the "connect it below" hint
  only shows when the WhatsApp card is present (:has). tests: ~/t/t193.py (off), t193b.py (on). Deployed Dec 7 (live md5 69fbddf0ec7f).

## Pass 194 (Dec 7, 2026): WhatsApp two-step sign-in (2FA) + alerts switch
- sql/194_whatsapp_2fa.sql (Raj runs): account_2fa, mfa_sessions (by JWT session_id), mfa_challenges (hashed codes,
  rate limits), security_events; mfa_ok(); mfa_gate() as PostgREST db_pre_request (blocks every table + RPC for a
  session that owes the code); restrictive "2FA gate" on dm_calls/system_notifications/sync_requests/storage.objects.
  Dry-run in a rolled-back transaction passed. Undo lines at the bottom of the file.
- Edge Function msg-2fa v1 (messaging-bridge/supabase/functions/msg-2fa): status/send/verify/recovery/disable/
  recovery_new. 45 s cooldown; 5/h per member, 8/h per number, 20/h per IP; 10-min single-use codes, 5 tries;
  10 hashed recovery codes; step-up (10 min) for turning off, new codes, changing number. Says available:false until SQL.
- msg-link v10: refuses a session that owes 2FA (mfa_required); change number needs step-up; no unlink while 2FA on;
  45 s resend cooldown; status returns twofa {enabled, stepup}.
- src.html: sign-in gate (tfaGate at the top of sbSignedIn; full-screen card, otp6, resend timer, recovery code,
  sign out; success reloads). WhatsApp card: number + Verified/2FA pills → "Caravan alerts on WhatsApp" switch
  (role=switch; pause/resume; optimistic with rollback) → forward mode → two-step sign-in panel → Change number /
  Disconnect. Country code select + national number (MSGI_CC, E.164). Resend code with timer on the pending row.
- otp6 fix: tapping a box then typing fast no longer overwrites the first digit.
- CSS (63 z)-whatsapp-2fa.css. Tests: ~/t/mock194.js (fake Supabase), t194a (gate), t194c (card), t194d (turn off).
- Deployed Dec 7 (live md5 e105ead92c77). msg-link v10 + msg-2fa v1 live. sql/194 NOT run yet (2FA section hidden until it is).
- sql/194 run by Raj Dec 7 ~14:00 UTC; verified: 4 tables, db_pre_request=public.mfa_gate, 4 '2FA gate' policies, API traffic still 200.

## Pass 195 (Dec 7, 2026): Quick read for job postings
- Worker route GET /api/job-brief?url= (preview-site/src/routes/jobBrief.ts; members only via AI_ROUTES): loads the
  posting (loadJobDetail, exported from jobDetail.ts), Claude Haiku rewrites it per Raj's brief (summary, do, need,
  nice, not_for, details, eligibility, apply steps). Legal/privacy/EEO/visa/sponsorship blocks are picked by code
  (NOTICE_RX + model-flagged indices) and returned VERBATIM. guard() drops any line with a visa term or number the
  posting doesn't contain; a step "note" must be an exact substring of the posting. Cached 7 days; 20/min, 300/day/IP.
  Tests: preview-site/test/jobBrief.test.ts (5).
- src.html: Role brief › About the role gets "Quick read" (default) | "Original posting". Any failure → original.
- CSS (64 z)-job-quick-read.css. Browser test ~/t/t195.py (Makermaker.ai Research Intern, mocked brief).

## Pass 196 (Dec 7, 2026): job pane pills bar
- Root cause: the whole .jb3-ph header (244-282 px: company, title, sponsorship pill, actions, status, tabs) was
  position:sticky, so the role brief scrolled under it and anchors/focus could land beneath it (no scroll-padding).
- Fix: .jb3-conn (sponsorship) + .jb3-st (status, [data-jb3stline]) moved into #jb3-pills, a slim flex row pinned
  (sticky, in flow) at the top of #jb3-pane; .jb3-ph is static now (jobs only; Events keep theirs).
  jb3PillsWatch(): ResizeObserver → --jb3-pills-h on <html>; a MutationObserver re-finds the bar when the pane redraws.
  #jb3-pane scroll-padding-top = bar height + 8 px. Status pill never wraps; the sponsorship pill wraps its own text ≤480 px.
- Also: sign-in gate heading forced dark (was invisible in dark mode).
- CSS (65 z)-job-pills-bar.css. Tests ~/t/t196b.py (light/dark × 1280/820/390/320, scroll, resize).
- Passes 195-196 deployed Dec 7 (live md5 6c19a427bb2c). Not pushed to GitHub yet (GitHub at 50dc74a).

## Pass 197 (Dec 7, 2026): college icon on the University tab pill
- Worker GET /api/school-icon?d=<x.edu> (preview-site/src/routes/schoolIcon.ts, public): fetches the college's own
  homepage, picks apple-touch-icon > largest rel=icon > /favicon.ico, serves the image (nosniff + locked CSP), cached
  30 days (misses 1 day). .edu only, https, 5 s timeouts, 400 KB page / 200 KB icon. Tests: test/schoolIcon.test.ts (4).
- src.html: pfUniTabIcon()/pfUniTabAttrs()/pfUniTabPaint(): fixed 18 px slot; cap icon until the img loads (capture-phase
  load/error listeners; <8 px or error → cap stays). aria-label "University: <school>". Repainted in pfuSave (on Save).
  Derived from S.uni[0] → persisted/synced like the university. Raj chose "school's own site icon via Caravan" + "on Save".
- CSS (66 z)-uni-tab-logo.css. Browser test ~/t/t197.py (load / phone / 404 fallback, tab switch, reload).
- Pass 197 deployed Dec 7 (live md5 be0c57799992). Live check: asu/gatech/uga/mit icons served (distinct), unknown .edu 404, non-.edu 400. Not pushed to GitHub yet (at 80a30d9).

## Pass 198 (Dec 7, 2026): college icon in the "Your university" card
- pfuLogoTile(u) replaces the card's graduation cap (40 px .pfu-ic tile): cap until /api/school-icon loads, then the
  icon at 32 px object-fit:contain on white, alt "<school> logo"; no school / no .edu / 404 / error → cap stays.
  Shares the Pass 197 load/error listeners (class pft-logo). CSS appended to (66 z)-uni-tab-logo.css. Test ~/t/t198.py.
  Built and tested locally; NOT deployed yet.
- Pass 198 deployed Dec 7 (Raj said "deploy").

## Pass 199 (Dec 7, 2026): centered profile pills
- (67 z)-profile-centering.css: .pf-counts centered (each wrapped row centered under the badges); .pf-tabs safe-centered;
  ≤480 px tabs tighten (padding 0 9px, 13.5px, gap 2px) so all four fit at 375-430 px (scroll below ~340 px).
  Needed the `html.sp-on body .sp .prof.pf-on .pf-tabs …` specificity to beat the existing tab rule. Test ~/t/t199.py.
- Pass 199 deployed Dec 7 (Raj ran the deploy; live md5 93d5fb401d69). Passes 198-199 not pushed to GitHub yet (at c496ee0).

## Pass 200 (Dec 7, 2026): University pill logo removed + Curated Discovery Feed (Feed › Discover)
- University tab pill is plain text again (logo stays in the "Your university" card).
- sql/200_discover_schema.sql (Raj runs): PostGIS; feed_items (geo_point geography, normalized_tags GIN, media +
  fallback cols, expires_at, platform/external_post_id unique, college_code); feed_put_* + triggers from events,
  market_listings, feed_posts, food_nightlife_spots, feed_items_cache (YouTube); feed_upsert_social (ON CONFLICT
  (platform, external_post_id), service_role only); team-only discover_sync_static/finish/versions for bundled
  events.json + OSM places. Backfill calls feed_put_* directly (no other triggers fire).
- sql/200b_discover_feed_query.sql: discover_feed(lat,lng,radius,tags,sources,q,as_of,cursor_score,cursor_id,limit,
  prev_venue,scope): 0.45 proximity + 0.35 recency/urgency + 0.20 tag overlap + source base, ×0.97^(n-1) per source;
  keyset paging; shelves (all: tonight/videos/late; food: late/videos/drops); venue never twice in a row.
  Dry-runs (rolled back) passed for schema + scope 'all'; the scope 'food' dry run timed out on a Supabase prompt.
- src.html: discView() → DFD (shelves, grid, IO paging, lazy media, muted autoplay, click-to-play embeds, onerror
  fallbacks, Save in caravan2.discsave). Falls back to discGrid() when the RPC is missing. dfdSyncMaybe(): team
  browser pushes changed cities (events + places with nearest-college code) in ≤1500 batches.
- CSS (68 z)-discover-feed.css. Tests ~/t/t200.py (Discover), t202.py (sync).

## Pass 201 (Dec 7, 2026): Food & Nightlife Discovery Feed (Food page)
- spFoodView body → fnfView() (FNF state; p_scope 'food'); "Picked for you" (fpkRail) removed, also from the classic
  fallback. Own inline SVG sprite FNF_SPRITE (fi()); text monogram college badges fnfBadge()/fnfCode() — never official
  school marks. CTAs: venue View menu+Map+Save, event Details+Map+Save, listing View listing+Save, video View spot+Open post+Save.
- Test ~/t/t201.py (shelves, CTAs, badges, no Lucide icons, fallback).
- Passes 200-201 deployed Dec 7 (live md5 2b799f109548). sql/200 + 200b NOT run yet (site falls back). Not pushed to GitHub.

## Pass 202 (Dec 7) — Feed's curated videos into Discover + Food feeds (NOT deployed)
- dfdSyncMaybe now also sends CURATED yt videos (skip `ne`) per city (CUR_METRO maps suburbs) as source 'video' items: tags = cat, region (+culture), food/cuisine from CUR_PLACE; venue_key = place name for restaurant videos (venue de-dup).
- sql/200 discover_sync_static routes source='video' items through feed_upsert_social (platform+post id unique) and counts them. Version tracked in localStorage `caravan2.dfdvid:<city>` (not discover_sync_versions).
- Member photo posts already flow in via the feed_posts trigger. Tested t202: 27 cities, 110 videos, no errors.
- Still waiting on Raj to run sql/200 then sql/200b.

## Pass 203 (Dec 7) — no stock pictures on Discover (NOT deployed)
- Pass 202 is live (deployed Dec 7 by Raj).
- The Discover fallback grid (discGrid, shown until sql/200+200b run) used Unsplash stock for events/food/jobs and the Pexels sample moments. discCard now uses a real photo only; otherwise a designed tile (.dfc-ni, dark gradient + topic icon; redesign/(…zzz)-discover-nostock.css). Sample moments are left out of Discover.
- Marketplace cards keep Raj's own example photos (RAJ_PHOTOS, labelled "Example photo").
- The Moments feed's fxCard still uses stkImg for posts without photos (not changed). Test: ~/t/t203.py.

## Pass 204 (Dec 7) — Discover curated on the device until the SQL is run (NOT deployed)
- Pass 203 deployed + pushed (0a0f84d).
- dfdLocal()/dfdLocalAll(): when discover_feed is missing, Discover builds the same shelves + cards locally: CURATED YouTube videos for the city (thumbs from CUR_THUMBS/ytimg, click-to-play embed), members' real photo/video posts (no samples), events (with evVid YouTube clip when known), food & nightlife (spcList; restaurant gets its CUR_PLACE video), marketplace items with photos. Source pills, #tags and search filter locally. discGrid no longer shown.
- Shelf order now Trending videos → Tonight → Late-night. MutationObserver re-observes lazy media after re-renders.
- Test ~/t/t203.py: 81 cards, 12 videos shelf, embeds play, no stock, no errors.

## Pass 205 (Dec 7) — external RSVP verification state machine (NOT deployed; Pass 204 also not deployed)
- xrStatus(e): not_registered | pending_external | checking | registered_verified | registered_self_reported. Built on Pass 82 (XR.local + event_registrations; origin 'sync' or Eventbrite checkout = verified, manual = self-reported). No schema change.
- verifyExternalRsvp(eventId, userId): sync cache (erLoad) -> event-sync 'sync' pull for linked Eventbrite / campus feed -> Meetup stub (XRV_MEETUP_READY=false; plug-in steps in comments, server-side OAuth + GraphQL). Never throws; 15 s per-event / 60 s sync rate limits, timeouts, not_found handled.
- Return detection (visibilitychange/focus/pageshow) auto-checks pending events; if unconfirmed, xr-bar offers Check RSVP status / I already registered / Not yet.
- UI: xrBadge, xrCardBtn, xrBlock rewritten; Events board CTA = "Register on <P>" link (target _blank, rel noopener noreferrer) — the old "Save my spot" form for outside events is gone; row pill shows Pending / Verifying… / Verified / Self-reported. CSS redesign/(75 z)-rsvp-verify.css.
- Test ~/t/t205.py (serves ~/site205 copy with a __X test hook): Meetup flow + campus verified flow + rate limit, no errors.

## Pass 206 (Dec 7) — Connect monochrome · live Feed pictures · Events pills spotlight (NOT deployed)
- Connect: redesign/(76 z)-connect-mono.css — .cwc-page + its .cw-mod-host: text #000, muted #4B5563, borders #E5E7EB/#9CA3AF, avatars/pills gray, buttons black/white invert, black focus rings. 3-id specificity (beats html.sp-on body .sp :is(h1…)).
- Feed pictures: new Worker route /api/feed-media?u= (preview-site/src/routes/feedMedia.ts, wired in caravan-site/src/index.ts). YouTube id -> i.ytimg maxres/hq; Instagram post -> og:image (Meta dropped oEmbed thumbnail_url Nov 3 2025); websites -> og:image/twitter:image. Serves the image bytes, edge cache 24 h hit / 6 h miss, https-only, private hosts refused, 6 s timeouts, ≤3 MB images, no SVG. No env vars. Unit test /tmp/fmtest.mjs (esbuild of the route).
- Client: dfdMedia uses fmSrc(it.url) for event/place cards with no picture (Discover + Food & Nightlife); misses fall to the designed tile. Old reel cards (curCard / evFeedCard0, feedPage) also get fmImg/fmRetry for food/meetup.
- Events: row pills carry evp-when/where/host/reg; window-capture click sets EV3.focus; detail blocks have data-ev3k (dl pairs wrapped in .ev3-kv subgrid); ev3Spot() applies .ev3-spot (#1F2937, white/#D1D5DB text) + "Showing: …" bar; filters spotlight too (Date->When, Format->Where+Format, Free->Price, Category->About, Source->Organizer). URL ?ev=&evf= mirrors it (hash untouched). CSS (77 z)-events-spotlight.css. Test ~/t/t206.py, ~/t/tcn.py.

## Pass 207 (Dec 7) — Market: All active listings | My listings pill toggle
- spMarketView: SP.mkView 'all' (default on every entry) | 'mine' (?mk=mine via replaceState; dropped when leaving Market; ev/evf dropped when leaving Events). Pills .mkv (aria-pressed, ←/→ keys). Search/count apply to the active view.
- My listings: "Live on the Market" (spItemCard, spMineItem) + ulsSec({hideEmpty, marketOnlyNotLive, items}) → "Not live yet" (ULS.items not approved/live + local-only) and Events / Roles groups — any group with 0 items is not rendered; 0 overall → one prompt (Sell something / Back to all listings). ulsSec no longer on the All view. ulsPaint repaints the whole Market when .mkv is present.
- CSS (78 z)-market-views.css. Test ~/t/t207.py. Deployed together with Pass 206.

## Pass 208 (Dec 7) — restaurant & event picture fallbacks on the Feed (Discover + Food & Nightlife)
- dfdMedia builds tiers: own poster/image → it.fallback → /api/feed-media (page og:image) → /api/place-media (restaurant / venue photo) → designed tile. data-fbs JSON list, each tier once; 0-px image = error; credit overlay (.dfd-credit) from &meta=1.
- New Worker route preview-site/src/routes/placeMedia.ts (wired in caravan-site/src/index.ts): Google Places (New) only if GOOGLE_PLACES_KEY secret is set (302 to photoUri, no-store, same-site only, photographer credit) else Wikimedia: REST title search → page summary (coords within 600 m exact / 40 km city, Commons image only, no SVG) → Commons extmetadata licence must be free (CC0/PD/CC BY/BY-SA) → bytes served, edge cache 7 d (miss 1 d, 429 → 10 min). caravan-site/.dev.vars.example documents GOOGLE_PLACES_KEY.
- Local items now carry extra.venue / city / cityLL. Tests: /tmp/pmtest.mjs (+pmtest3 with canned Commons), ~/t/t208.py.
- Note: Wikimedia's action API 429s from the VM's shared IP; logic verified with canned Commons replies.

## Pass 209 (Dec 7) — food section: real food photos, no icons / letter badges
- Standards doc (Claude Docs): "Caravan Food Feed — Image Standards" https://claude.ai/artifact/QfXndH1bz5mbxQAUVXgBYq
- placeMedia.ts food=1: Workers AI resnet-50 food check (top-3 label in FOOD_LABELS ≥0.08). Google: first food photo of first 6, photo index cached per place ID 30 d (gfood key), photo never stored; Wikimedia: refuse non-food. Unit test /tmp/pmfood.mjs.
- Client: dfdFoodType() typographic fallback (must-order dish / cuisine) replaces the fork/glass icon for source 'place'; places skip the website og:image tier; place media keeps the 16:9 box. Food & Nightlife list cards (spcCard, spSpotCard) lose the gAv letter badge for fcFoodMedia() (4:3 photo over the type card, onerror removes img, credit overlay). Tests ~/t/t209.py, ~/t/tfood.py.
- Needs Raj: GOOGLE_PLACES_KEY secret in Cloudflare for broad photo coverage.

## Pass 210 (Dec 7) — food photo-first fallback + Market pills equal & centred
- /api/place-media?dish=<dish|cuisine|category> (placeMedia.ts handleDish/fromDish, commonsPhoto factored out): Wikipedia article lead image, Commons free licence, food check, credit "Representative photo · author", cached 7 d.
- foodDishTiers(order, cuisine, kind): must-order dish → category map (FOOD_CAT_DISH) / "<cuisine>" + "<cuisine> cuisine" → Cocktail / Fast food. Used after the place photo in fcFoodMedia (data-fbs + fcFoodNext) and dfdMedia. Load listener sets alt "Representative photo of X, not from <place>". Typographic card only if every photo fails.
- Market .mkv: inline-grid 1fr 1fr, width max-content; pills inline-flex centred, height 36, line-height 1 → both 166 px, labels centred (tpill.py).

## Pass 211 (Dec 7) — auth: white button text, straight-in after sign-up, one clean sign-out
- redesign/(79 z)-auth-buttons.css: .sj-go / #ac-go (Create account, Sign in) text #FFF in all states (was #111 on #212529), white spinner. Text links "Sign in"/"Sign up" (no fill) unchanged.
- siteJoin with a session and new SSO members now STAY signed in and go to #start/#home (reverses Dec 2 "new accounts go to Log in").
- caravanSignOut(msg): memberReset, loggedIn false, await signOut (scope local fallback), remove sb-*-auth-token keys, reload on #login, toast after reload. Used by the account action 'signout', [data-logout], and the header menu.
- caravan-site/build.sh createClient passes auth { persistSession, autoRefreshToken, detectSessionInUrl } explicitly. Test ~/t/t211.py.

## Pass 212 (Dec 7) — interest affinity from 12 s dwell on Event / Job detail (NOT deployed)
- AFF module (before memberReset): affOpen on ev3Select / jb3Select / evdOpen(event) — user-opened details only (desktop auto-select doesn't count). 1 s ticker: counts only while visible + focused + same detail on screen; fires affLearn once at AFF_DWELL_MS=12000.
- Tokens shared across surfaces: t:<title/cat/tag words>, cat:<social|study|night|sports|arts>, jcat:, jtype:, org:<host|company>, mode:<remote|hybrid|onsite>, loc:<city>, free. Profile localStorage caravan2.aff.<uid>, weights ≤8, top 80, half-life 14 d.
- affBlend(list, kind, idOf, {exclude}): top 10 matches (score ≥1.2) alternate with the original order near the top; viewed/last 5 viewed never promoted. Used in ev3List (discover, no search), jb3List (discover, no search), dfdBody (no search).
- affReset() in memberReset (sign-out / account switch). localStorage only (no Supabase table). Test ~/t/t212.py (Playwright clock).

## Pass 213 (Dec 7) — restaurant deals + redeemable QR (restaurant cards only) (NOT deployed; SQL + Edge Function not run/deployed)
- sql/213_restaurant_promos.sql: restaurants (key "<lower name>|<city, st>"), restaurant_sources (website/instagram/tiktok, team-only RLS), restaurant_promos (public read only active + unexpired + seen ≤7 d), restaurant_set_source() team RPC, restaurant_live_promos(keys[]) public RPC, pg_cron 'restaurant-promos-scan' 06:23/18:23 UTC → Edge Function scan_due (no key). Undo at bottom. Dry run was interrupted (server asked Raj; no answer).
- supabase/functions/restaurant-promos/index.ts: website (robots.txt, ≤3 deal pages, rules + optional ANTHROPIC_API_KEY LLM; codes must appear in text), Instagram via Business Discovery (IG_BUSINESS_USER_ID + IG_ACCESS_TOKEN secrets), TikTok team-submitted only. Upsert by fingerprint; missing on rescan → removed; expired → expired; media_only for picture/video deals. Deploy with --no-verify-jwt (cron sends no key; 'scan' checks team JWT itself).
- Client RP module (before fcFoodMedia): data-rpkey on spcCard / spSpotCard / fnfCard (places, not live music); badge "N deals"; rpSlot in cs/spot drawers → Deals & coupon codes (source tag, code + Copy, terms, ends, checked ago, Confirm with the restaurant, Show QR). QR = qrcode-generator 1.4.4 from jsDelivr (lazy), text "CODE: X\nURL: Y", EC M, 240 px, white panel — decoded OK with jsQR. Team tools: sources form, Scan now, Add a deal from a post. RP.off when RPC missing → nothing shows.
- CSS (80 z)-restaurant-deals.css. Tests ~/t/t213.py, /tmp/rptest.mjs.

## Pass 215 (Dec 8, 2026, Raj): restaurant deals in cards + "Deals near you", photo credit "i", remembered sign-in
- rpCouponFor (via rpDecorate) puts the best live deal inside each restaurant card (.rp-cpn: pills from rpDeal — % / $ off, BOGO, free, item, total only when stated or computable from the stated regular price — code, expiry, inline SVG QR, terms). rpTopHtml/rpPaintTop: "Deals near you" rail at the top of Food (restaurant_promos join restaurants, key like '%|<city>'). Nothing shows without real deals.
- .dfd-credit is a 22px "i" badge (full credit on hover/focus/tap); a site-wide a[href] rule had made the old bar white-on-white. Credit kept: Wikimedia / Google terms require it.
- Login: plain email/password fields (autocomplete username / current-password / new-password), the Nov 24 anti-autofill code removed; acRemember stores a PasswordCredential after sign-in/sign-up; #login tries navigator.credentials.get (mediation optional) and submits; caravanSignOut calls preventSilentAccess. Caravan never stores passwords.
- CSS: redesign/99z×83-restaurant-coupons.css.

## Pass 216–217 (Dec 8, 2026, Raj): installed app + stay signed in
- 216: navigator.storage.persist() when running as the installed app; sign-in/sign-up forms method="post", email autocomplete="username".
- 217: caravanSignOut signs out this device only (signOut scope 'local'; the default 'global' ended every device's session) and calls CARAVAN_KEEP.forget(). Boot: a network/5xx error from getSession keeps S.loggedIn and reloads on 'online'; no session -> CARAVAN_KEEP.restore() -> setSession.
- caravan-site/src/sessionKeep.ts: /api/session-keep keeps a copy of the refresh token in an HttpOnly Secure SameSite=Strict cookie (Path=/api/session-keep, 400 days). build.sh saves it on SIGNED_IN / TOKEN_REFRESHED / INITIAL_SESSION. Requires header x-caravan-keep: 1 and same Origin.

## Pass 218 (Dec 8, 2026, Raj): passkeys (WebAuthn)
- sql/218_passkeys.sql (run): public.passkeys (public key, counter, label; members read/delete own), public.passkey_challenges (service role only, 5 min, single use, hourly cron clean-up), mfa_sessions.method += 'passkey'.
- supabase/functions/passkey (verify_jwt false; @simplewebauthn/server 13.1.1): register_options / register_verify (signed in; two-step must be passed if on) and login_options / login_verify (discoverable, no email). Verifies origin, RP ID (caravan.rajsureka03.workers.dev; PASSKEY_ORIGINS / PASSKEY_RP_ID override), challenge, UV, signature, counter; then issues a real Supabase session (admin generateLink magiclink -> verifyOtp token_hash) and marks mfa_sessions passed. 30 challenges / 10 min / IP.
- src.html PK module: login "Sign in with <Face ID or Touch ID | Touch ID | your fingerprint | Windows Hello | a passkey>" (big white on phones, outline on desktop), email field autocomplete "username webauthn" + conditional mediation (started after the PasswordCredential attempt), clear inline messages + focus on email on cancel / unknown passkey. One-time "Use Face ID next time?" bar after password / SSO sign-in (pkOfferDue). Profile › Settings › Passkeys: list, add, remove (tap twice).
- CSS: redesign/99z×84-passkeys.css. Tested with Chromium's virtual authenticator against a local copy of the server logic (register, sign in twice with counter, UV failure, unknown passkey, replayed challenge).

## Pass 219 (Dec 8, 2026, Raj): Face ID is the default way back in
- Once Face ID / Touch ID is on for a device (store pkHere), #login adds .pk-default to the card: the email form, social buttons and divider hide behind "Use email and password instead" (#pk-alt), and pkSignIn(true) opens Face ID by itself. An instant refusal (browser wants a tap) just leaves the big button ready; a real cancel / unknown key shows the message and the form. Unknown key clears pkHere.
- Member-facing words say Face ID / Touch ID / Fingerprint / Windows Hello (pkWord / pkTitle), not "passkey". Settings section: "<pkTitle> sign-in".

## Pass 220 (Dec 8, 2026, Raj): Face ID, not a passkey / passcode sheet
- The Face ID button + automatic prompt only show when this device turned Face ID on for Caravan (store pkCred = the credential ID saved at set-up). pkMine() asks for exactly that credential (allowCredentials, transport internal), so iOS / macOS go straight to Face ID / Touch ID instead of "use a passkey from another device" or the passcode. A missing key (unknown_passkey, or an instant refusal on a tap) clears pkCred / pkHere and shows the email form. Removing this device in Settings clears them too.

## Pass 221 (Dec 8, 2026, Raj): Face ID set-up only in Profile › Settings
- #pk-sec is moved into the Settings tab panel (pfLayout pSet list, before Account). The one-time "Use Face ID next time?" bar after sign-in is off (pkOfferMaybe returns early). Login behaviour unchanged.

## Pass 222 (Dec 8, 2026, Raj): after-sign-in invitation to turn on Face ID
- pkOfferMaybe: after an email / Google / Facebook sign-in (pkOfferDue = timestamp, 12 h), only on Home, not during sign-up steps or the two-step check, only with a platform authenticator, no pkCred / pkHere on this device, not snoozed. Phones: .pk-sheet above the tab bar; computers: .pk-card bottom-right. Non-modal region; Esc = Not now.
- "Not now" snooze (store pkSnooze): 14 days, then 60 days, then never on this device. Account already has Face ID elsewhere -> "Add … on this <device> too".
- States: Waiting for …, "… is on" (closes after 2.8 s), cancel -> "No problem. You can turn it on any time in Settings." + Try again / Close, other errors inline. Enrolment via pkAdd (PK.lastK = error kind). Settings section unchanged.

## Pass 223 (Dec 8, 2026, Raj): confirmations for event registration + job applications
- sql/223_confirmations.sql (Raj runs): event_attendees.confirmation_code (CV-XXXXXX); job_tracked_applications + job_track_apply() (idempotent upsert, JT-XXXXXX) for jobs applied on the employer's site; trigger enforcing required screening questions on job_applications; system_notifications dedupe index; email_outbox + triggers (event going, Caravan application submitted, tracked application) via cv_confirm(); cron 'send-receipts' every 5 min.
- supabase/functions/send-receipts: sends due receipts via Resend (RESEND_API_KEY + RECEIPTS_FROM); without them marks 'skipped' (no_email_provider); retries 5x with back-off.
- src.html CV module: RSVP success shows an in-place confirmation (title, when, where, code, time; "this device only" if the server isn't there) and the event page shows "Confirmation CV-… · registered …"; jb3Mark writes job_track_apply first (busy guard, revert on failure), cvJobsSync merges server records into axapps (server wins), role brief shows the Applied strip with reference; Caravan employer applications show an in-place "Application sent" with JA- reference and delete an uploaded resume if the submit fails; bell has a Confirmations section (system_notifications) counted in the badge and marked read on open.

## Pass 224 (Dec 8, 2026, Raj): scannable QR codes on restaurant cards
- fqrHtml/fqrCurated/fqrSpot/fqrFeed: every restaurant card (curated spcCard, nearby spSpotCard, Food feed fnfCard places) gets an <a class="fqr"> (data-spstop, new tab, aria-label "QR code for <name>…") with a 96px (88px on phones) SVG QR, error correction M, 4-module white quiet zone, label "Scan to visit". No restaurant in Caravan's data has a website/menu URL yet, so all use the Google Maps search fallback (name + area/address + city); an https x.web / r.web / extra.website wins when present.
- QR library: qrcode-generator 1.4.4 (MIT) vendored at prototype-v2/vendor/qrcode-generator-1.4.4.js, copied to site/vendor by build.sh; fqrQrLib loads it same-origin first, jsDelivr only as fallback; rpQrLib (deal QR codes) now uses it too. Drawn lazily (IntersectionObserver), found by a THROTTLED MutationObserver (a debounced one never fires: the page mutates every frame).
- Verified: 50 cards → 50 unique QR URLs; 3 decoded with jsQR at desktop and phone sizes = exact card URLs.

## Pass 225 (Dec 8, 2026, Raj): QR only inside the opened restaurant
- The QR is no longer on list cards (spcCard, spSpotCard, fnfCard). Tapping a restaurant card opens its drawer (cs / spot), which now has a .fqr-sec block above Directions: 112px QR (104px on phones) + "Scan to visit" + a line on what it opens. Food-feed (fnf) places have no in-app detail view, so they show no QR.

## Pass 226 (Dec 8, 2026, Raj): a photo on every restaurant card + real student deals on the card face
- Photos: Wikimedia's API rate-limits Caravan (the /api/place-media?dish= lookups 404), so cards fell back to the beige type card. Now: the restaurant's own photo first (place-media; Google Places when GOOGLE_PLACES_KEY is set), else a representative photo from Caravan's own library: 47 free-licence Commons dish photos at prototype-v2/vendor/food (480px, 1.6 MB, copied to site/vendor/food by build.sh), credits in FOOD_PHOTO_CRED (artist, licence, Commons page) shown on the card's "i". foodPhotoKey: order → name → cuisine → description keyword rules, then generic category rules, then kind default.
- Deals: FDL loads active rows from public.deals (schools' student-discount pages + restaurants' own posts) around the city and fdDecorate puts a green "Student deal · <school>" strip (title, how to redeem, +N more) on matching cards (fdNorm name match; spots also within ~2 km). A restaurant_promos coupon (.rp-cpn) wins if present. Curated Atlanta picks currently match none; several nearby spots do (Dos Caminos, Oishokudo, Queen Tea, Toastique, Aveline…).
- CSS: redesign/99z×87-food-cards.css.


## Pass 248 — Reach out (outreach assistant)
- Jobs: "Reach out" button on swipe cards + Browse pane → roOpen(j) sheet: who to message (name/title saved in store 'roNotes', LinkedIn people-search link), fill-in slots, starter draft w/ [FILL IN] placeholders + Copy; warm leads (Caravan members at that company) with Quick team read / Warm intro note.
- Send: connected → cwMessage DM; else send_connection_request (blocked over 250 chars; non-connected draft is a short ≤250 version; live counter).
- Profile › "Where you work" (woSec): work_company, work_title, referrals_open opt-in (default off).
- No hiring-manager data exists in DATA.jobs; the name field + LinkedIn lookup stand in.
- SQL: sql/248_warm_leads.sql (profiles cols, company_key(), job_warm_leads RPC). CSS: redesign/99 + 106 z's -reach-out.css. Test ~/t/t248.py.

## Pass 249 — Declutter (Reach out, swipe, feed)
- Reach out (roOpen) is now one textarea + one button. Message: "Hi {lead|there}, I’m interested in applying for the {Title} role at {company} and would love to learn a bit more about what the position entails." (roMsg; ALL-CAPS titles title-cased via roTitle). Button: best warm lead → "Message X" (connected, DM) / "Send to X" (connection request, ≤250) / none → "Copy & find them on LinkedIn" (copies + opens people search). Old fill-in helpers (roDraftHM etc.) remain but unused.
- Swipe: drag starts at 6px if mostly horizontal; commits at max(36px, 12% width) or velocity >0.25px/ms past 18px. Tap outer 20% of card: left = skip, right = apply (ignored on buttons/links, text selection, drags). Edge hint chips (.jbs-edge), mouse hover highlights. Apply (any way) queues tailoring and opens the Reach out sheet.
- Feed fxCard: image-first (.fx-img1): avatar/name/id line/1-line caption/time over a bottom scrim (top scrim on video), white "Message" pill (data-fxhi → fxHiSheet), Follow chip top-right; removed header, tag/place pills, story line and long caption. Reactions + comment/share/save in one compact bar.
- CSS redesign/99 + 107 z's -declutter.css. Test ~/t/t249.py, t249b.py. Backup src-pre249.html.

## Pass 250 — Ask Caravan launch panel + trust
- spChips (shown when the Ask bar opens empty) is now a launch panel: topic pills (Popular, Housing, Events, Jobs, Food & deals, Campus life; data-askdom, SP.askDom) → 3 starters each (askStarters) that fill the bar (Pass 104 behaviour kept; Go sends). Bar placeholder follows the topic (ASK_PH). Trust line under the starters and under each AI answer.
- CB_TRUST appended to cbIntro: one clarifying question when ambiguous, mention dates / flag stale items, housing deposit-safety reminder, never share another member's contact/location, warm senior-student tone.
- CSS redesign/99 + 108 z's -ask.css. Test ~/t/t250.py. Backup src-pre250.html.

## Pass 251 — LinkedIn outreach sheet + collapsible "Where you work"
- roOpen (opened by the deck's check/apply, right swipe/tap, and Reach out buttons): recipient radio LinkedIn connection (default) / Hiring manager (RO.to), optional name (saved in roNotes), tailored draft roDraft(j, to, name) using job title/company/category + "Where you work" (woMine). Hiring-manager drafts fit LinkedIn's 200-char free invitation note (counter, Send blocked over). Edits are kept when switching recipient; "Regenerate tailored draft" appears once edited. Send = copy + open LinkedIn search (connection: 1st-degree network filter; HM: name+company or company+"hiring manager"/"founder"). "[Name]" must be filled first. Caravan warm lead (if any) shows as a one-line "Ask X here" link. Missing Where you work → link to Profile that opens the section (store woOpen).
- woSec is a collapsible (button aria-expanded/aria-controls, summary "Title at Company" / "Not set", collapsed by default; opens via woOpen or #profile/work). Adds Location + own LinkedIn URL (device-only, in woMine) and Remove (clears DB fields).
- CSS redesign/99 + 109 z's -li-outreach.css. Test ~/t/t251.py. Backup src-pre251.html.

## Pass 252 — Post-application LinkedIn outreach (built in a parallel session; logged here)
- "Where you work" removed from Profile. Optional "LinkedIn connections" row (liSec): upload LinkedIn's Connections.csv (liParse/liImport; kept on device in store liConns, emails dropped). Remove clears it.
- liScan (every 1.5 s) spots a newly submitted application (any path). First ever → one-time prompt liPrompt (flag liFlags.seen + profiles.has_seen_first_apply_linkedin_prompt set when shown). Later apps: outreach panel liOutreach only if connections are on the device; never the prompt again.
- liOutreach: ranked people at the company (liSameCo normalises Inc/LLC etc.), tones (Shorter/Warmer/Referral), Copy & open LinkedIn (their profile URL), status steps Draft ready → Copied/opened → Sent → Follow-up due (store liOut + job_outreach upsert), follow-up reminder 3/7 days (liDue toast), Next person.
- SQL sql/252_linkedin_outreach.sql (run Dec 9). CSS -li-flow.css (99 + 110 z's). Test ~/t/t252f.py.

## Pass 253 — LinkedIn ranking order
- liRank: a recruiter (if any) is #1, the most senior remaining person (above IC level) is #2 labelled "Most senior", then everyone else by role relevance → seniority → name. Backup src-pre253.html.

## Pass 254 — Events: no Eventbrite sync chip; registrations refresh themselves
- ev3SyncChip returns '' (still kicks off erLoad). erAuto: on opening #events, when the tab becomes visible, and every 10 min while on Events → erLoad(true) then erStatus(true), which runs a quiet erSync when a linked account's last sync is older than 30 min (was 6 h). Profile › Eventbrite connect stays (needed once for Eventbrite orders). Backup src-pre254.html. Test ~/t/t254.py.

## Pass 255 — Honest apply labels + "I sent it" tracking
- Swipe deck: stamp TAILOR (was APPLY); counts "N to send" + "N applied" (applied only when axApps st=submitted) + skipped; aria/keys say tailor; toasts say nothing is sent until the member sends it.
- Your swipes tray: explains the flow; ready rows get "I sent it" (data-jbssent → jb3Mark → job_track_apply, saved to the account) next to Review & send.
- Caravan never submits to employers. ATS mix of the 1,258 listings (Dec 10): Workday 574, Greenhouse 272, other 259, Ashby 106, Lever 38, YC 9. Greenhouse/Lever/Ashby only accept API applications with the employer's own key, so direct submit = per-employer partnership.
- Backup src-pre255.html. Test ~/t/t255.py.

## Pass 256 — Ask disclaimer removed + Events calendar first
- Ask Caravan launch panel: removed "Answers come from Caravan listings and official sources…" (answer footer "Listings change fast…" kept).
- Events: EV3.lay 'cal' (default, store ev3Lay) | 'list' toggle. Calendar (ev3CalHtml) sits at the top of the left column, above the event rows; details pane stays on the right (phones: existing bottom sheet over the page). ev3Base = all filters; ev3List = picked day (EV3.day) or month on screen (EV3.mon). Day counts, today underline, picked day filled, selected event's day outlined. New filters: Culture (EV3.cul via e._r; 'open' = Open to all) and Location (EV3.loc: 5 / 15 miles via e._mi, Online). Empty states + Clear filters (data-ev3reset). ev3Sync: stale selection → first match on desktop / cleared on phones. List layout keeps affBlend order.
- CSS 99 + 111 z's -events-calendar.css. Test ~/t/t256.py. Backup src-pre256.html.

## Pass 257 — Events, people first (calendar no longer the landing view)
- Header: one control For you | Registered | Calendar (data-ev3mode; EV3.lay 'feed' default, 'cal' = Pass 256 calendar) + round "+" (newev form) + chips For you / Invites / Hangouts / Study / Sports / Campus / Nightlife (EV3.chip) + "This week" 7-day strip (EV3.fday) + compact search. Dropdown filters only in Calendar view.
- Feed (ev3FeedHtml): Invites from friends (real event_invites via NETINV; Accept = data-netgo, Decline = respond_event_invite not_going) → For you (top 6 with one true reason: your community, Connect interest match, study, close by, free; ev3Why/ev3Score) → Happening soon nearby (7 days, date then distance) → Later (collapsed). Hangout cards (Caravan-hosted, rsvFree) get Join (rsvGoing); others get Register (opens details beside the feed). Empty states offer Start a hangout + Show everything.
- Deliberately NOT using netGoing (hash-based, not real) for "friends going"/facepiles.
- CSS 99 + 112 z's -events-people-first.css. Test ~/t/t257.py. Backup src-pre257.html.

## Pass 258 — Feed tuning + interleaved streams
- For You streams: student posts, campus updates (campus-calendar events in the next 14 days, fxCampus/fxCuCard), series (Caravan Originals shelf). Mix (default) puts a campus card after every 4 posts (max 6), inside the existing sections; chips Mix / Students / Campus / Series (store fxPref.s).
- ⋯ on every card (fxTune sheet): Show more like this (+1 per topic, +2 per author, capped at 5; lifts within each section via fxpBoost in fxnOrder; card says why: "You asked for more from X" / "More like posts you liked · Topic"), Hide this source (author or calendar), Reset feed tuning. Instant repaint, saved on device (store fxPref), logged via feed_log_interaction. Hidden-everything empty state offers Reset.
- External curation (YouTube/Instagram) not built: needs official API keys set server-side by Raj.
- CSS 99 + 113 z's -feed-tuning.css. Test ~/t/t258.py. Backup src-pre258.html.

## Pass 259 — Curated YouTube stream, club accounts, next-episode cue
- SQL sql/259_curated_and_clubs.sql (Raj to run): external_items (read by members), external_sources (5 seeded student topics), profiles.org_name/org_status + guard trigger, org_request / org_verify (team) / clubs_verified / org_requests.
- Edge Function curate-external (deployed, verify_jwt; source in supabase-functions/curate-external): official YouTube Data API, needs secret YOUTUBE_API_KEY; embeddable + safe search strict + last 30 days; Shorts ≤ 60 s; at most once per 6 h for everyone; prunes > 45 days. The Feed calls it when the newest pick is > 12 h old.
- Feed: chips Mix / Students / Clubs / Campus / Curated / Series. Mix adds a curated video after posts 3, 9, 15… (max 6) besides campus cards. Curated cards link out to YouTube (no embed); ⋯ = more from this channel/topic or hide the channel. Verified club posts say "From campus clubs · Name". Profile › Post as a club (orgSec): ask to verify; team sees requests with Verify/Decline.
- Series shelf card says "Next: Ep N" once you've watched an earlier episode. Instagram not built (needs a Meta app with oEmbed access).
- Test ~/t/t259.py. Backup src-pre259.html.

## Pass 260 — Events nav, Meetup-style (step 1 of 5)
- Header is now: title · one search row (search + "📍 city" + calendar icon toggle data-ev3mode + "+") · one chip row (For you, Registered n, Invites, Hangouts, Study, Sports, Campus, Nightlife; Registered = data-ev3chip="mine" → EV3.view mine) · small centered "This week" pill (28 px, .ev3-wkp) that opens the 7-day strip. The For you / Registered / Calendar segmented bar is gone. Calendar view swaps the chips for the dropdown filters.
- CSS 99 + 114 z's -events-nav.css. Test ~/t/t260.py. Backup src-pre260.html.

## Pass 261 — Registered events as a swipeable row (step 2 of 5)
- ev3PlansRow / ev3PlanCard: your registered/RSVP'd upcoming events (ev3Mine) in a horizontal scroll-snap row; status pill (Going / Verified / Self-reported / Pending), title, when, where, "N going on Caravan" (real RSVP count, Caravan events only), View (opens details) + Directions. Arrow buttons on mouse screens (data-ev3pg), hidden on touch. Shown as "Your plans" at the top of For you and as the whole Registered view (empty state → "Find something for you").
- CSS appended to -events-nav.css. Test ~/t/t261.py (seeds xrLocal). Backup src-pre261.html.

## Pass 262 — Jobs nav, Meetup-style (step 3 of 5)
- Jobs header = title · one search row (search + "📍 city" + "+" Post a role → data-empopen; the "Hiring an international student?" banner is gone) · one chip row: views Swipe / Browse / Applied n / Saved n (data-jb3view, aria-selected) | one-tap filters Internships / Full-time / Startups (JB3.ty) · Sponsors H-1B / OPT-CPT (JB3.visa) · Pay verified (JB3.payv) via data-jb3fc (tap again to clear). The 4-tab bar and the dropdowns are gone.
- CSS appended to -events-nav.css. Test ~/t/t262.py. Backup src-pre262.html.

## Pass 263 — Friends going + go together (step 4 of 5)
- SQL sql/263_friends_going.sql (Raj to run): friends_going(p_keys) → which mutual friends (not blocked) RSVP'd going (event_attendees) or registered (event_registrations, confirmed) for the events on screen; first name + last initial only.
- evfLoad (every 2 min while Events is open; off until the RPC exists) → EVF.map; ev3Friends shows a facepile + "Maya, Ben + 1 friend are going" on feed rows and plan cards, with "Go together" (if you're going) / "Ask Maya" → opens a DM with a draft (cwMessage), never sends on its own.
- No made-up signals (netGoing still unused). CSS appended to -events-nav.css. Backup src-pre263.html.

## Pass 264 — Events & Jobs polish (step 5 of 5)
- The "📍 city" in the Events and Jobs search rows is a button (data-slopen) that opens the existing location tool in a #sl-slot under the search row (same tool as elsewhere: search a place, live location, radius; Done closes).
- Chip rows fade at the right edge to hint they scroll; tighter chips under 380 px.
- Checked: the Sponsors H-1B filter works; 1,247 of 1,258 listings already come from employers with H-1B filings, so it barely narrows (worth relabelling or swapping for a stronger filter later).
- Tested at 360 / 390 / 1280 (~/t/t264.py). Backup src-pre264.html.

## Pass 265 — Feed: only the + to post
- Removed the "Share a moment" compose bar (fx-compose) from the Feed; the tab-row button is now a round icon-only + (.fx-plus, aria-label "Create a post: text, photos or video") on every Feed tab. Feed only. Test ~/t/t265.py. Backup src-pre265.html.

## Pass 266 — Confirmation emails (event registration, job application)
- event-mail Edge Function v18 (deployed; source only in Supabase): new action "confirm" (kind event|job) → one email to the member's own address per item (public.mail_confirms, SQL 266, Raj to run), 30/day cap, honours the email opt-out, honest wording (outside events: "finish any ticket/form on the host's page"; jobs: "replies come from the employer directly"; mentions the tailored resume when one was used).
- Client: evConfirm on RSVP going (rsvSet), self-reported/verified outside registrations (xr confirm paths); jobConfirm from liScan for every newly submitted application (any path), within 15 min of submitting.
- curate-external v2 deployed (HTML entities decoded). Backup src-pre265.html (covers 265+266).

## Pass 267 — Black buttons: crisp white text in every state
Audit (Playwright, computed styles): every button-like element (button, input buttons, role=button, button-styled a/label/summary, .btn/.cta/.chip/.pill) whose own fill is black or near-black (each channel ≤ #2B), at 390 and 1280, on all main tabs (light and dark surfaces), the sheets/dialogs (new post, tune, calendar, location, new event, Ask, job detail, reach-out, employer, sell form), signed-out screens, the 40 legacy skins, and with :hover, :active, :focus-visible forced through CDP plus a disabled pass. Inverse check: no button with text below 3:1 against its fill.
Found and fixed at the source:
- Invisible (dark text on black): .ev3-plus and .ev3-reset (lost to `.sp button{color:inherit}`; raised specificity), Profile LinkedIn "Connect" .li-upb (lost to a label reset), the shared .sp-go/.sp-msgbtn/.sp-sec (99r-system set the #141417 fill but no colour → "Cancel" was #18191B on black; now --on-black), Ask hint "Post" .fs-hint-ok (#111 on #212529).
- Grey/off-white on black → #FFFFFF: .mkf-phb, .mkf-free, sell-form .sp-sec (#F8F9FA), .sl-a location buttons, .sp-chip, .nf-* chips, .fdp-btn, .fdk-chip, .tlg-pill, skin 4 active tab (was yellow), .mkv-pill pressed count and legacy .fx-pbtn <b> now inherit.
- Anchor CTAs: the light-surface rule `.sp-main a[href]{background:#FFF!important}` erased the black fill of link-buttons (Events "Register on …" .jb3-cta was white on white; Feed .fx-cu-go grey on white). It now skips [class*=cta], [class*=btn], [class*=-go].
- New shared file redesign/99…(115 z)-black-buttons.css: --on-black token, state-proof white for the black-filled set, children (span/b/small/label/.num/svg) inherit, Ask × turns white on its dark hover.
Not buttons (left alone): .fx-pill, .ej-pill, .jb-pill tags. Backups: backups/pre267-redesign.tar, backups/src-pre267.html.

## Pass 268 — Apply through Caravan: tailored Easy Apply, employer hiring-system link, honest emails
What really gets submitted: only roles employers post on Caravan (job_posts → job_apply → job_applications). Scraped listings (Workday, Greenhouse, …) can't be submitted by Caravan; no bypassing employers' systems.
- Easy Apply drawer: "Use a resume tailored to this role" (rsAI resume → rsPdf) attaches that PDF; the employer receives exactly that file. Success copy says the employer has it on Caravan, plus a second email once it's in their hiring system.
- Employers get an email for every new applicant (sql 268 trigger ej_notify_employer → email_outbox → send-receipts).
- Hiring-system link (employer drawer → "Hiring system" tab): Greenhouse (board token + Job Board API key), Lever (site + postings key, EU option) or Ashby (API key). Key goes once to employer_ats_connect → Supabase Vault; never readable again (employer_ats_status shows no key; ats_secret() is service-role only). Role form gets "Job ID in …" + Check (lists required outside questions not yet on the Caravan role).
- Edge Function ats-submit (verify_jwt off; checks the user itself): submit {app} right after Send application, sweep every 5 min via pg_cron (token in ats_config), test, job. Official endpoints only: Greenhouse Job Board POST, Lever postings apply, Ashby applicationForm.submit. Unanswered required outside questions → failed with a clear message (never sends incomplete). Retries 5, 10, 20, 40 min; on success emails the student "Delivered to …". Source: supabase-functions/ats-submit/index.ts.
- job_applications: ats_status (pending|sent|failed), ats_ref, ats_error, … shown to the student ("also in their hiring system") and employer (chips).
- event-mail v19: the job email for outside listings is now "You marked this as applied: …" and says the employer's own confirmation email is the proof. "I sent it" toast says the same.
- CSS redesign/99…(116 z)-apply-through-caravan.css. Test ~/t/t268.py. Backup backups/src-pre268.html.

## Pass 269 — Employer's form inside the application box
- "Apply Inside Caravan" (#jbm): after Caravan's part is saved, Greenhouse and Lever forms (job-boards/boards.greenhouse.io, ?gh_jid= on the JB_GH company sites, jobs.lever.co; about 460 of 1,258 listings) now load INSIDE the same box (jbmEmbedBody: copy-your-answers kit + Download my resume + iframe), instead of a second full-screen layer or a new tab. The box grows to 1040px × 92dvh (modal) / fills the docked pane. Workday, Ashby, Oracle, YC and company sites block framing (X-Frame-Options / frame-ancestors), so they still open in a new tab.
- "I submitted it" (and "Already sent", and the older full-screen form's button) now call jb3Mark → job_track_apply on the account → liScan → confirmation email. Before, these only saved on the device, so no email went out.
- CSS redesign/99…(117 z)-apply-in-box.css. Test ~/t/t269.py (Greenhouse 37 inputs and Lever 70 inputs load in the frame). Backup backups/src-pre269.html.

## Pass 270 — Handoff agent: carry work from one part of Caravan into the next, no re-typing
- sql/270_handoff_sessions.sql: handoff_sessions (one private row per member + idem key, version bump on re-save, status open/consumed/submitted, expires 14 days for jobs / 2 days otherwise, daily cleanup), handoff_put / handoff_mark RPCs, RLS owner-only.
- Client HO block (before Pass 99): HO_ALLOW per kind (privacy: only these fields move; never chat text, notes, call data, demographic answers), hoPut (local + Supabase, idempotent), hoValidate (live re-check: past times, end before start, price rules → non-blocking notes), hoBind (carried-over fields fold into "Carried over from Ask Caravan" pills with Edit / Edit all; first missing thing or the first changed field gets focus).
- Ask Caravan tools (hoTools): prepare_listing (Sell form, only the photo left), prepare_sublease (new sublease form: lease-term badge, roommate-fit module only for rooms, video tour required → submit_listing kind 'sublease'), prepare_event (event form; online study groups → "Online · Caravan video room"), plan_food (Food & deals filtered; group, budget, diet pills + bill splitter), finish_onboarding (saves languages / looking-for, opens only the school step if missing).
- Jobs: the application box shows "Fill it with Caravan Autofill" (or "get Caravan Autofill"). hoJobSend bundles details, AX answers, cover note and the tailored (or saved) resume and posts it to the extension; the Greenhouse/Lever form inside the box reloads and fills; other sites open in a new tab and fill there. Member presses Submit, then "I submitted it".
- Extension: ../caravan-autofill-extension (README), zip at caravan-site/site/caravan-autofill.zip (/caravan-autofill.zip). Not on the Chrome Web Store yet (needs Raj's developer account).
- CSS redesign/99…(118 z)-handoff.css. Tests ~/t/t270.py (all five tools through Ask) and ~/t/t270x.py (extension simulated: Verkada's Greenhouse form inside the box got 10 fields + the resume). Backup backups/src-pre270.html.

## UI QA (Dec 10, 2026) — reliability sweep, see UI_QA_BACKLOG.md
Playwright sweeps (layout/a11y, sheets, click-every-handler twice, empty/invalid submits) at 360–1280: no runtime errors or overflow. Fixed: notify status called once per 6 h (was every load, 404 while texts are off); profile pills and .sp-link buttons reach 24 px tap targets (redesign/99…(119 z)-ui-qa.css); Ask's online event handoff selects the Online format and asks for the link.

## Pass 294 — website page split into cached files
- `caravan-site/split_assets.py` (run by build.sh after the page is written): data:image >3 KB → `site/i/<sha12>.<ext>`; `<script id="wl-js">` → `site/js/wl-<sha>.js` (window.CARAVAN_WL_URL, loaded by cultPage on demand); PLACES_RAW → `site/d/places-<sha>.json` (window.CARAVAN_PLACES_URL, placesLoad() after idle; re-routes if `.nearyou` is on screen). `pwa/_headers` caches /i, /js, /d for a year. artifact.html stays self-contained. Page 17.3 MB/6.8 MB gzip → 6.9 MB/1.9 MB gzip.
- `PLACES_RAW` is now `let`. Image filter regex also accepts `/i/` paths.

## Pass 295 — app-wide safety net
- `appCrashHtml()`; spView wraps spViewRaw in try/catch; route() wraps shell(); window error → `#app-err` bar (own-origin only, 20 s throttle); unhandled rejections are logged only. CSS `redesign/99z{133}-safety.css`.

## Pass 296 — Supabase function lockdown (sql/294_function_lockdown.sql, run by Raj)
- 12 trigger functions: revoked from public/anon/authenticated. 12 sign-in-only RPCs: revoked from anon. Kept for anon on purpose: mfa_gate/mfa_ok (db_pre_request), policy helpers, public reads, restaurant staff token RPCs.

## Pass 297 — settings follow the member (sql/297_user_prefs.sql, run by Raj)
- `public.user_prefs` (own-row RLS) + `user_prefs_merge(jsonb)` (security invoker). Client `prefSync` mirrors PREF_SYNC keys (store.set hook + raw discsave writes); pull on auth state, push 1.5 s debounced; only uploads device values when `caravan2x.prefUid` matches the member.

## Pass 298 — sample content off for real members
- `seedScrub()` (called from route(), reset in memberReset): when lvOn(), removes SEED_THREADS threads the member never added to and CONN_SEED names from conns.

## Pass 299 — repo hygiene
- Backups/duplicates/screenshots moved to git-ignored `_local_archive/`; .gitignore also blocks `src-pre*.html`, `* (1).*`, `_shots/`.

## Pass 300 — password rule matches Supabase Auth
- Raj set Supabase Auth to min 10 chars + lower/upper/digit/symbol (leaked-password check needs Pro; Caravan is on Free). `PW_SYM`, `pwRules(v)`, `pwOk(p)` drive every new-password form (#start/#join/#signup checklist, #reset hint, the face-check script's own guard).

## Pass 301 — one format for every event listing
- Raj: all listings should look like Reggae on the Rooftop. The For you and Happening soon sections no longer pass `tag` to ev3Row (no kicker line); Later already had none. Invites keep their "Invite" tag. Price stays in the side slot (Free / See host).

## Pass 302 — why it's picked, and the second function review
- ev3Pane shows `.evi-why` "Picked for you · ev3Why(e)" above the date/time rows (not for past events). CSS `redesign/99z{134}-evwhy.css`.
- Reviewed all 187 SECURITY DEFINER functions authenticated can execute: 169 use auth.uid(); 6 team-gated; 7 public read-only; 3 staff-token. mk_note (writes a notification to any user) and mk_first are internal helpers of offer_make/offer_respond → revoked in sql/302_function_lockdown_2.sql (Raj runs it).
- Page weight after Pass 294: 1.88 MB gzip = ~1.15 MB app code + 270 KB CSS + ~660 KB data (DATA 319, schools 135, flags 71, geo 71, topo 39, curated spots 27). GEO/SCHOOLS/FLAGS are read at start-up, so getting under 1 MB means splitting the app code by page, not just moving data.

## Pass 303 — page split, step 1: colleges table
- `SCHOOLS` is now a const array filled by `schoolsFill(raw)`; `SCHOOLS_RAW` is `let`. On the website split_assets.py moves SCHOOLS_RAW to `site/d/schools-<sha>.json` (window.CARAVAN_SCHOOLS_URL); `schoolsLoad()` fetches at parse time and calls `viewRefresh()` (keeps scroll; waits for blur if an input is focused). dfdSyncMaybe awaits it. Page 1.88 → 1.74 MB gzip.
- Next steps of the split, one at a time: GEO + FLAGS (read at start-up by ORIGINS, needs a re-run hook), then DATA.jobs (66 KB gz, Jobs page only), then per-city events.

## Pass 304 — page split, step 2: flags and hometowns
- `FLAGS` is `let`; split_assets.py moves it to `site/d/flags-<sha>.json` (CARAVAN_FLAGS_URL) and pulls `GEO.cities` (hometowns per country, onboarding only) into `site/d/geo-cities-<sha>.json` (CARAVAN_GEOCITIES_URL). GEO.countries and GEO.us stay inline: ORIGINS and CITIES are built from them at start-up. `refLoad()` fetches both at parse time, then viewRefresh(). Page 1.74 → 1.62 MB gzip.

## Pass 305 — page split, step 3: job postings
- split_assets.py moves `DATA.jobs` to `site/d/jobs-<sha>.json` (CARAVAN_JOBS_URL) and leaves `jobs: []`; `jobsLoad()` pushes into the same array, then viewRefresh(). `jobsPending()` drives the loading states: jb3 list ("Loading roles…"), swipe deck, and the OPEN ROLES count ("…"). Tested with the jobs file held back 4 s. Page 1.62 → 1.55 MB gzip.
- Remaining split step: per-city events (DATA.cities[*].ev, ~250 KB gz), which is read in many places (city(), area(), allCities, findEvent).

## Pass 306 — page split, step 4: every city's events
- split_assets.py writes `site/d/events-<sha>.json` ({city: {region: [events]}}) and leaves `DATA.cities[k].ev[r] = []`. `eventsLoad()` pushes into those arrays (same identity, so evGroups/findEvent/allAreaEvents/calData/hmPool all just work), then viewRefresh(). `eventsPending()` drives "Loading events…" (ev3 list), "Loading event…" (?ev= shared link) and the "…" UPCOMING count. dfdSyncMaybe awaits it.
- Website first load: 6.8 MB (this morning) → 1.30 MB gzip. What remains is app code (~1.15 MB) + CSS (~270 KB) + small start-up data; the next cut would be splitting the code itself.
- tqa can run against the website build (serve caravan-site/site on 8811); it shows the login page there, which found the 18px "Forgot password?" link (now 28px, craft.css).

## Pass 307 — Food & Nightlife + Market as a food/marketplace experience
- Raj's choices: coral accent, Plus Jakarta Sans on these two pages only, map delivery-app patterns to what's real (no cart, fees or ETAs invented).
- `redesign/99z{135}-food-market.css`, scoped with `.sp-view:has(#fnf)` / `.sp-view:has(.sp-rows-mk)`: --fm-accent #D93A24 (white text 4.58:1; hover #C9331D); sticky `.dfd-bar` inside .sp-scroll; coral active pills + .fnf-cta + .cb-act (Sell) + .mkv-pill active + Market .fc-btn.pri; Market `.fc-media` order:-1 edge to edge 4:3; `.fc-pills` render as one dotted text line; zero like/comment counts hidden via aria-label.
- fnfCard: `.fnf-dist` distance badge on the photo (place/event/market) and distance dropped from the text line; FNF quick-filter labels lost the "#".

## Pass 308 — Market category pills, Food "Open now"
- searchWithFilterBar `o.pillsOut` (Market only): category chips (`.cb-pills.cb-cats`, same data-nftag/data-nffy handlers) in a scroll row under the search; not repeated in the filter menu or as removable chips. CSS needs 3+ ids to beat `.cb-menu .cb-pills{display:none}`.
- /api/venue-cards (preview-site/src/routes/venues.ts) also asks Google for businessStatus + currentOpeningHours.{openNow,nextOpenTime,nextCloseTime} (same request, never cached). venueModel `venueHours()` → `hours: {status: open|closed|temp_closed|perm_closed, nextChange}`; vitest covers it. Client `venOpen(v)` badge (`.fnf-open`, green when open) sits with the distance in `.fnf-bdg` on the photo; times in the member's time zone; nothing shown without Google hours.

## Pass 309 — events: one card / detail / drawer system, cobalt Register
- `redesign/99z{136}-events.css` (scoped `.sp-view.ev3`, `.evd`, `.evi`). Tokens: --ev-cta #2563EB (hover #1D4ED8), --ev-pill #F3F4F6 / --ev-pill-t #1F2937, --ev-ink #111827, --ev-mute #6B7280, --ev-line #E5E7EB.
- Register = `.jb3-pane .jb3-cta:not(.sec)`, `.evd [data-evdreg]`, `.ev3-qa .ev3-qb:is([data-ev3sel], .pri)` (Join/Accept too); 48px in the pane/bar, 44px on cards. `.evi-cal` outlined 44px. All evi-pill variants n/fm/at/free/more neutral (status st-* pills keep their colour); card `.evp` rows back to soft pills (supersedes Pass 286's borderless rows). `.evi-kv` = grid 76–96px label + value, stacks under 360px. Spotlight (`.ev3-spot`, `.ev3-spotbar`) light cobalt tint, overriding the dark #1F2937 rule.

## Pass 309 undone (Dec 11, 2026)
- Raj: the cobalt / soft-pill events system looked too AI-generated. File moved to `_local_archive/reverted/pass309-events.css` (git-ignored); events are back to their earlier look.

## Pass 335 (Dec 11, 2026): Jobs (Swipe first, optional WhatsApp, white buttons) + Ask Caravan AI fallback
- Jobs: Swipe tab first (already) and now the default at the start of each visit (sessionStorage caravan2.jbSes); in-visit choice still remembered (jb3View).
- Jobs: jbWaCard(): dismissible "Optional" card: "Connect your WhatsApp account to receive message updates…"; Connect/Manage → #profile › #msgi-sec; "Not now" stores jbWaHide. Nothing on Jobs waits for WhatsApp.
- 2FA gate copy: says two-step sign-in is optional and can be turned off in Profile › WhatsApp (enforcement unchanged, server-side mfa_gate stays).
- html.sp-jobs class; redesign/99+155z-jobs-white-buttons.css: white buttons, #0F172A ink, hover #F1F5F9, active #E2E8F0, selected = ink border, focus-visible 2px ink ring, disabled #64748B on #F8FAFC.
- Ask Caravan AI: visible labels say "Ask Caravan AI"; cbRunAgent falls back to /api/guide for any error when nothing ran yet (401s refresh the session first); CopilotKit path retired on the website. caravan-site index.ts: stale bearer → 401 session_expired (client refreshes + retries).
- Watch Caravan Logs.command → ops/caravan-tail.log (10 min wrangler tail) for debugging.

## Pass 336 (Dec 11, 2026): Market pills uniform + counts, Jobs location pill, WhatsApp card removed
- Market (cbParts + nfBar, p === 'market'): For You is always shown as an .nf-chip.nf-fyc with its count (0 included; no niches → opens niche picker). html.sp-market class. redesign/99+156z-market-pills-jobs-location.css: all Market .nf-chip pills 34px, 0 14px, radius 9999px, 1px #CBD5E1, 13px/600, count always visible (#475569 mono); selected = #0F172A fill / white text; category dots hidden on Market for one structure.
- Jobs: jbWaCard removed (and its CSS). Location moved out of the search box to .jb3-locrow > button.jb3-loc[data-slopen] under the search row: round pill "📍 Location: <city> | Change", opens the existing location picker (#sl-slot).

## Pass 337 (Dec 11, 2026): restaurant card photos must match the restaurant's cuisine
- Restaurant cards (Food & Nightlife near-you + curated spots via fcFoodMedia; Feed place cards via dfdMedia/foodDishTiers; deal coupons rp-cimg; venue deal cards fnv) try the restaurant's OWN photo first (/api/place-media: Google Places food photo when GOOGLE_PLACES_KEY is set, else the free-licence Wikimedia photo of that exact place; both checked server-side to show food).
- Fallback is a labelled "Representative photo" of the restaurant's OWN cuisine/dish only. Removed generic stand-ins: pasta catch-all, sit-down → fried chicken / pasta, casual eats → hamburger, late-night/fast food → burger/"Fast food". Unknown cuisine → no photo, the type card shows.
- Alt text: "Photo of <cuisine> food at <name>" / "Representative photo of <dish> (<cuisine>), not from <name>".
- Audit: 54,128 restaurants in places.json; 48,629 map to a cuisine photo; 5,499 have no cuisine tag → listed in prototype-v2/docs/restaurant-images-needing-verified-photo.csv. All 47 /vendor/food photos return 200 image/jpeg live.

## Pass 338 (Dec 11, 2026): Google Places free-tier guard
- placeMedia.ts gSpend(): R2 counters quota/google/<YYYY-MM-DD|YYYY-MM>/<search|photo> (SHARE_BUCKET). Caps GQ: 150 searches + 30 photos a day, 4,500 / 900 a month (Google free: Text Search Pro 5,000, Place Details Photos 1,000). No bucket or over cap -> Google skipped -> Wikimedia / labelled cuisine photo.
- Food-photo check looks at 2 photos (was 6). meta=1 (credit) does the search only, no photo call.
- "Set Google Places Key.command": Raj pastes the key into `wrangler secret put GOOGLE_PLACES_KEY` himself.
- test/googleQuota.test.ts (4 tests); vitest 62/62.

## Pass 339 (Dec 11, 2026): Jobs buttons all rounded + AskCaravan brief
- redesign/99+157z-jobs-rounded-buttons.css: every button on the Jobs board (html.sp-jobs) is a pill/circle (radius 9999px); job rows (.fc-row/[data-jb3sel]) and the swipe card keep card shape. Checked 390/1280, Swipe + Browse: 0 square buttons.
- Raj's AskCaravan system brief (identity, modes incl. slash commands, grounding, intent routing, style, privacy) merged into caravanAgent.ts SYSTEM (primary path; it had never had Pass 333's prompt), guide.ts SYSTEM and cbIntro0. Visible name stays "Ask Caravan AI". "1 to 3 sentences" replaced by "short by default, match requested length/format"; replies kept up to 3,000 chars (was 900).

## Pass 340 (Dec 11, 2026): WhatsApp code out of sign-in, verification lives in Settings only
- Sign-up never had a WhatsApp code; the code Raj saw was the two-step sign-in gate (tfaGate, Pass 194) after log-in. Retired: sql/340_retire_whatsapp_signin_code.sql sets account_2fa.enabled = false (1 account), so mfa_gate lets everyone through and tfaGate never opens. Gate code kept as a safety net (it only shows if the server still requires it).
- Settings › Reply from WhatsApp or iMessage: the two-step block (tfaBlock) is no longer rendered; WhatsApp row = Not connected / Pending / Verified, 6-box numeric code (otp6: inputmode numeric, maxlength 6, paste keeps 6 digits), Confirm code (client checks /^\d{6}$/ first, inline error), Resend, Change number, Disconnect.

## Pass 341 (Dec 11, 2026): faceted filters on Feed, Events, Jobs, Market, Food & Nightlife
- One engine (NF_SUB facets [key, label, options[value,label,test], 'one'|'many']): OR inside a facet, AND across; a test is true only when the item's own data confirms it. nfSubTest(p, x, skip) also powers live option counts (nfPanel) and the empty-state "Remove <facet> · N results" hints (nfEmpty, data-nfrelax). Values live in the address as lists (?tab=events&cat=cultural,music&access=free&when=custom&from=&to=; market pmin/pmax).
- Events (EV3): ev3FilterBar = "Filters" drawer (When incl. custom dates, Type, Access, In-person only, Sort Soonest/Nearby) + count + removable chips + Clear all; ev3Base applies the facets; the old Free/Paid control moved into Access (evPrice evidence).
- Market: Listed, Category (electronics/home/books/apparel/tickets/other from category + title words), Condition, Free/trade + min/max price, Fulfillment (pickup, delivery, has photos); sorts Newest, Price low→high, high→low.
- Food & Nightlife: the filter bar is always there; any facet switches the page from the food feed to matching spots. Type, Cuisine (10 incl. Other), Dietary, Nightlife venue type, Active deals (real deals rows), Price tier (curated picks only).
- Jobs: "More filters" drawer (JBF): Role type (co-op/intern/full-time/part-time/contract-fellowship from type + title), Date posted, Work mode, City/state, Sort Relevance/Most recent; URL jtype/jposted/jmode/jcity/jsort; empty-state relax.
- Feed: Posted (Any/Today/24h/This week) + URL sync of tab/media/topic/scope/when (ftab/fmedia/ftopic/fscope/fwhen).
- Left out (no data, not guessed): event popularity sort, cover/age policy, crowd vibe, open now (needs Google hours), takeout/delivery/rating, job pay/min salary/start term, feed post types.
- Styles: redesign/99+158z-faceted-filters.css (11px/16px chips, px 10 py 2, 11px uppercase group labels, 12px sort/count/date inputs).

## Pass 342 (Dec 11, 2026): white 3-field sign-up + sign-in WhatsApp code screen removed
- joinNew: html.sj-light + .sj-white; fields Full name / Email (you@example.com) / Password (Create a password, show/hide). Removed the "I'm a…" role picker, the .edu hint and .edu rule, and the password checklist (the Supabase rule is still checked and only explained if it fails). joinRole stored as null. Styles: redesign/99+159z-signup-white.css (white surfaces, #0F172A text, #CBD5E1 inputs, #111827 CTA, Google/Facebook on white). Log-in screen untouched.
- Sign-in: tfaGate()/tfgPaint/tfgSend/[data-tfg] handlers removed and its call in sbSignedIn; leftover tfa-gate-on class cleared. Server still enforces 2FA (mfa_gate) for any account with account_2fa.enabled = true (1 account): run sql/340_retire_whatsapp_signin_code.sql. msg-2fa Edge Function and the 2FA tables remain (unused by the UI).

## Pass 343 (Dec 11, 2026): landing page conversion pass (screen 1 of 13 in Raj's run)
- Headline "New to the US? / Your people are already here." (2nd line gold #F2C14E, was near-invisible grey). Lede names the audience + "Free". One primary CTA "Get started free" (→ #start, same flow), secondary "See what's inside". Proof row under the CTAs from real data (jobs, cultural events, campuses, US cities). "Have an account? Log in". Footer CTA same label.
- Phones: hero order h → c → stamps, so the promise + CTA are above the fold; nav "Get started" hidden under 480px (hero button right below). Desktop h1 clamp(48px, 5vw, 72px).
- "New look" preview switch hidden for everyone (SHOW_PANEL = false); effects keep their saved setting.
- redesign/99+160z-landing-convert.css.

## Pass 344 (Dec 11, 2026): sign-up conversion pass (screen 2 of 13)
- Social sign-in stays at the bottom but is now labelled, full-width "Continue with Google" / "Continue with Facebook" (socialAuthRow(true), sign-up only; log-in keeps the icon row).
- One-tap email typo fix (emailSuggest: gmail/yahoo/outlook/hotmail/icloud/… within 2 edits; never for .edu): "Did you mean raj@gmail.com?" under the email field.
- Normal word/letter spacing on the white sign-up (labels and subtitle were running words together). redesign/99+161z-signup-convert.css.

## Pass 345 (Dec 12, 2026): one type system (Raj)
- Tokens in redesign/99+162z-type-scale.css (px, because the html root isn't 16px): --fs/--lh/--fw(/--ls) for display 24, h2 18, h3 16, body 14, meta 13, caption 12. --font-sans = Plus Jakarta Sans; --font-code = JetBrains Mono (code/pre/kbd/samp only). Old font vars (--fig, --display, --body, --mono, …) point at --font-sans.
- Codemod (~/t/typo/codemod.py, backups in _local_archive/pre345/): every font-size in src.html <style> + inline styles, redesign/*.css and the Culture CSS in culture/culture3d.js snapped to the nearest tier (ties toward 14px); font shorthands expanded; line-height/weight/tracking set to the tier in the same rule. Report: prototype-v2/docs/typography-audit-pass345.md.
- Note: display is 24px everywhere, including the landing hero headline (was 48-72px).

## Pass 346 (Dec 12, 2026): sign-in conversion pass (screen 3 of 13)
- Sign-in (account('login') site markup) moved to the white system of sign-up (html.sj-light + .sj-white.sj-login): white surfaces, dark CTA, labelled "Continue with Google / Facebook".
- Email placeholder you@example.com; same one-tap email typo fix (emailSuggest); email field focused on desktop.
- Wrong password message now links "Reset your password" first; footer "New to Caravan? Create a free account". Passkey (Face ID) button and notes restyled for white.
- Note: the headless test machine has no web fonts, so its screenshots squeeze word spaces; phones render normally.

## Pass 347 (Dec 12, 2026): Feed conversion pass (screen 4 of 13)
- The four filter rows (post type, topic, place, time) fold under one "Filters" button with a count (fxFilterToggle, FX.fopen); active picks show as removable dark chips next to it, so posts start right under the tabs.
- Language picker restyled as a compact pill.
- Empty feed always offers a next step: "Share a moment" (data-fxnew) + "See events near you".
- redesign/99+163z-feed-convert.css.

## Pass 348 (Dec 12, 2026): Events conversion pass (screen 5 of 13)
- One control row under the chips: location pill (data-slopen, out of the search box) · This week · Filters · count (ev3FilterBar(n, lead)); the separate "This week" row is gone.
- Event cards: full titles (2-line clamp, no "…" after 20 characters), the price tag is a small 64px caption that wraps instead of squeezing the title, and the source pill is dropped when it repeats the host line.
- redesign/99+164z-events-convert.css.

## Pass 349 (Dec 12, 2026): Jobs conversion pass (screen 6 of 13)
- Title "Visa-friendly jobs" (was "Campus & Local Opportunities"); count kept.
- Location pill moved into the More filters row (jbfBar(n, lead)): location · More filters · count on one row that scrolls sideways on phones.
- Swipe view: the deck comes first; "Apply with Caravan" (employer-posted roles) follows it. Browse view unchanged.
- redesign/99+165z-jobs-convert.css.

## Pass 350 (Dec 12, 2026): Market conversion pass (screen 7 of 13)
- The sell button reads "+ Sell" on every screen size (phones showed a bare red "+").
- Empty market (no listings at all): "No listings near you yet" + a "List an item" button (data-spmpost="sell") instead of "Show all". spEmpty(h, p, k, cta) takes an optional CTA; filtered-empty states keep "Show all".
- redesign/99+166z-market-convert.css.

## Pass 351 (Dec 12, 2026): Food & Nightlife conversion pass (screen 8 of 13)
- One search box: in feed mode (fFeed) the compact bar has no search (the food feed keeps its own); the filter button floats onto the "Curated for …" row (CSS :has on .cb-grow) instead of taking a row.
- Empty food feed: "Share a spot you love" (data-fxnew="photo") + "Widen the radius" (data-slopen); filtered/error states keep their buttons.
- redesign/99+167z-food-convert.css.

- **Pass 352 (Dec 12, 2026) — Connect conversion:** the icon-only pen button now reads "Message"; the profile nudge names exactly which fields are missing ("Add your university and degree level…") with a "Finish profile" CTA; the empty directory says "You’re early here. Invite a classmate and you’ll see each other on Caravan." No quick-filter pills (Raj, Dec 2). CSS: redesign/99…(168z)-connect-convert.css.

- **Pass 353 (Dec 12, 2026) — Messages conversion:** header is one row on phones (Messages + New message); no endless "Connecting…" line; the page has no close X; an inbox with only the assistant reads "Start your first conversation" with a "Find someone to message" button (opens the People tab); the assistant chat shows as "Ask Caravan AI". CSS: redesign/99…(169z)-messages-convert.css.

- **Pass 354 (Dec 12, 2026) — Profile & Settings conversion:** profile-strength meter ("Your profile is N% done", names what is missing, "Finish profile" opens the first empty detail row); zero activity counts hidden; sample "Tagged" posts never show on the live site (jTagged returns [] when SITE()); Settings hides the "What Caravan learned" card when it fails to load instead of leading with an error. CSS: redesign/99…(170z)-profile-convert.css.

- **Pass 355 (Dec 12, 2026) — Passport conversion:** #passport links (profile count, Tier "Attend an event") opened Home; spPage now maps passport to Profile > Passport. With no stamps, "Earn your first stamp · Find an event" sits above the book; the "Add event photos" row is hidden until a stamp exists. CSS: redesign/99…(171z)-passport-convert.css.

- **Pass 356 (Dec 12, 2026) — Employers conversion:** the company sign-up now leads with what an employer gets (visa-friendly reach, complete applications, optional Greenhouse/Lever/Ashby sync; all existing features) and a "Next: post your first role" line; a company with no roles sees one "Post your first role" card (copy depends on verified vs pending) instead of "No roles yet." plus a separate button. CSS: redesign/99…(172z)-employers-convert.css. This completes the 13-screen conversion series (Passes 343–356).

- **Pass 357 (Dec 12, 2026):** /api/place-media?gdiag=1 reports whether GOOGLE_PLACES_KEY is set on the live worker and, if so, Google’s HTTP status/reason for one test search (never the key; uses 1 of the 150 daily searches). First check after Raj ran Set Google Places Key.command: key not set on the worker.

- **Pass 358 (Dec 12, 2026) — Ask Caravan AI fixed:** two server problems stopped every answer. (1) The Anthropic account behind ANTHROPIC_API_KEY has no credit ("credit balance is too low"), so the main agent (/api/caravan-agent/run) fails; guide.ts now falls back to Cloudflare Workers AI when Claude is unavailable. (2) The page sends 31 tools and /api/guide refused more than 30 (400 bad_tools), so the fallback failed too; the cap is now 60. Verified live, signed in: "Cheap eats near Atlanta" opened Food with 45 spots. Suggestion chips still fill the bar and wait for Go (Pass 104/107, Raj).

- **Pass 359 (Dec 12, 2026, Raj):** Ask Caravan AI suggestion chips send on one tap (requestSubmit on #sp-cmd); replaces Pass 104/107 fill-then-Go.

- **Pass 360 (Dec 12, 2026) — Ask Caravan AI never depends on Claude credit:** the main agent (/api/caravan-agent/run, claudeStep) now falls back to Cloudflare Workers AI when Claude fails (credit/billing/outage) and skips Claude for 10 minutes after an account error (guide.ts claudeDown/markClaudeDown); a third Workers AI model (llama-4-scout) backs up the first two; the page retries a 5xx/429 from /api/guide once before showing an error.

- **Pass 361 (Dec 12, 2026, Raj):** Ask Caravan AI no longer tells members results are "sample data in this prototype". Its instructions now say: mention only what tools returned; if empty, say none are on Caravan yet and offer a next step. On the live site find_people returns no built-in profiles (points to Connect), find_services drops sample providers, and the context no longer lists the built-in profiles.

- **Pass 362 (Dec 12, 2026, Raj) — Ask Caravan AI messaging workflow:** Raj’s parse → find first → then message brief is in caravanAgent.ts and guide.ts SYSTEM and cbIntro0 (intent/recipient/context/body/tone; latest correction wins; one match send, several ask, none say what was searched, no body ask; direct second-person text, nothing invented; reply shows who, via which listing, exact text). Wiring: find_listings returns real member listings (MKR.rows + own live) with a messageable seller name; find_people on the live site searches the member’s real connections (lvFriends); cbPerson resolves only real recipients on the live site; cbSend now delivers through lvSend (before, Ask’s messages stayed on the device).

- **Pass 363 (Dec 12, 2026):** Ask Caravan AI test (Message Dhruv) failed and sent nothing: Claude has no credit AND Cloudflare Workers AI hit its free 10,000-neuron daily allowance (error 4006); glm-5.3-flash was also retired by Cloudflare (5028) and is removed. The app now says "Ask Caravan AI has used today’s free AI allowance. It’s back tomorrow." instead of a generic error (server code ai_limit).

- **Pass 364 (Dec 12, 2026, Raj) — LinkedIn outreach from the job board (slice 1 of the Claude Doc spec):** every "Reach out" (job detail, after first apply) opens lxOpen: Recruiter or hiring manager / Someone in the space; ranked people from Connections.csv on the device (recruiter title rules, same function, warm first, contacted people sink but stay visible) plus Caravan members at the company (job_warm_leads) and a LinkedIn people-search row; composer with Connection note 200 / Message 8000 / InMail 1900 limits; Copy note and open LinkedIn, then "I sent it" (logs, 5-day follow-up, agent daily cap) or "Not yet"; 30-day per-person and 14-day per-company duplicate warnings; daily cap (Settings, default 10). Caravan never sends to LinkedIn. Not built yet: Sign In with LinkedIn (needs a LinkedIn developer app + secrets), opted-in contact directory, employer-listed recruiter. CSS: redesign/99…(173z)-linkedin-outreach.css.

- **Pass 365 (Dec 12, 2026, Raj) — LinkedIn outreach parts 2-4:** (a) Sign In with LinkedIn: caravan-site/src/linkedin.ts (/api/linkedin/status|start|callback|claim; scopes openid profile email; state in R2 for 10 min; LinkedIn token used once for userinfo and never stored; name/photo saved on the member’s own profiles row with their own token). Profile › LinkedIn shows Connect / Disconnect; the Reach out sheet shows the status. Needs Raj: a LinkedIn developer app + "Set LinkedIn Keys.command" (LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET). (b) Contactable members: space_contacts(p_title, p_company) RPC finds members in the same field at other companies who turned on "Open to questions about my team" (profiles.referrals_open); shown on the Someone in the space path. (c) Employer-listed recruiter: job_posts.recruiter_name/title/linkedin, fields in Employers › Post a role, job_post_recruiters(p_company) RPC, shown first on the Recruiter path. SQL: sql/364_linkedin_outreach.sql (Raj runs it).

- **Pass 367 (Dec 12, 2026, Raj) — Settings as four screens, opened from the profile icon:** the profile menu now lists Passport, Profile & Appearance, Contacts and Security, each with a one-line status (pfSums), and opens that screen (data-pfdest; routes /#settings/passport|profile-appearance|contacts|security; old ?pt=settings → Profile & Appearance, reach → Contacts). Tabs: Passport (new Passport design: finish Classic/Midnight/Forest/Sand, which fields show, Share my card / Save as image; saved as ppDesign, synced like other prefs), Profile & Appearance (details, app theme, feed, topics, event accounts, invitations, What Caravan learned), Contacts (email/mobile/WhatsApp preferences, phone, messaging apps, arrival alerts), Security (new Sign-in and devices: email masked with Show, sign-in method, last sign-in, member since, password reset link and sign out of other devices, each needing a second tap; Face ID; Account), University. Unsaved profile edits stay when switching screens and the tab shows "Unsaved". CSS: redesign/99…(174z)-settings-screens.css.

- **Pass 367b (Dec 12, 2026):** the profile menu never opened on #feed: toggling redraws as spPage(S.page) = "home", and spPage treated home vs feed as a page change and reset SP.menu. spPage now compares the mapped tab, so #feed and home count as the same page.
- **Pass 368 (Dec 12, 2026, Raj) — Marketplace: dual-source photos, category schemas, multi-facet filters:** the Sell form adds photos from the camera roll (several at once) or Google Photos (Picker API via `caravan-site/src/gphotos.ts`, `/api/gphotos/*`; the member's Google token lives only in the tab), up to 6 per listing (MK_MAXPH). Screenshots are skipped (filename, or PNG without camera EXIF / Google item without camera make), blurry/small/dark photos are flagged (`details.flags`), every photo is redrawn by photoPrep so EXIF/GPS never upload, and a required photo-privacy tick blocks submit. Listing type For sale / Free / Swap (`details.mode`, `swap_for`); category schemas MK_SCHEMA for Food, Apartments & housing, Textbooks, Computers & tech (+ generic) stored in `details.f`; new LCATS food + housing. Drafts live on the device (store `mkDrafts`), show under My listings and the Status → Draft filter, reopen with Finish listing. Market filters (NF_SUB.market) add Photo source, Seller (Founder feed = MK_FOUNDERS / Onboarded members), Status (Ready / Needs review / Draft), and the Price facet became Listing type & price (key `deal`, price range kept). `details.src`, `details.source_mode` ('bootstrap_owner' for the founder) record provenance. Google Photos stays off until Raj sets GOOGLE_PHOTOS_CLIENT_ID (`Set Google Photos Client ID.command`). CSS: 99 + 175 z's `-market-dual-source.css`. Spec: Claude Doc "Caravan Marketplace — dual-source feed and filters".
- **Pass 369 (Dec 12, 2026, Raj) — "Tell Caravan what you're looking for" on Events, Jobs and Food:** each page now opens with no prepopulated results and no filter menus, only a request box (afGate). A deterministic parser (afParse) turns plain words into filters (dates, time of day, distance, online/in person, free / max price, event type, international, diet, access; job type, work mode, H-1B / OPT-CPT, state or city, posted, pay; food kind, cuisine, budget, late night, diet, live music, rooftop, deals; leftover words become required keywords), asks at most two short follow-ups (AF_Q), then shows ONLY items where every filter test is true (afOk). Tests return true/false/null; null = the record lacks that field (job pay is never in the records, so a pay filter honestly returns zero) and the item counts as missing details. Past events, events without a time or place and Market-style posts are left out. The result box shows the count, removable filter chips, what was left out and why, and when nothing matches names the one filter whose removal brings results back. Registered / Applied / Saved stay reachable and ungated. Requests persist per page (store `af`). Food now shows matching spots instead of the food feed. CSS: 99 + 176 z's `-ask-filter.css`.
- **Pass 370 (Dec 12, 2026, Raj) — requests match strictly, reach every city, and Market joins:** culture / nationality words (AF_CULT, e.g. "Indian" = India, Diwali, Bollywood, Telugu …) are a filter that needs one of those words in the event (word match, not a whole region); leftover keywords match whole words (+ common endings) so "indian" never matches "Indiana". Events requests that name a city ("in Boston") or say anywhere / all cities search every city's events (afEvPool, ev3All when afScope()). With a request on, the Events feed hides Your plans and Invites (still under Registered / Invites), and the Jobs page's Caravan employer roles go through the same request (their stated pay now satisfies a pay filter). Market gets the same request box (afGate / afBox 'market'): category, free / swap, under $N, condition, has photos, culture and keywords; My listings and Sell stay one tap away.
- **Pass 371 (Dec 12, 2026, Raj) — Ask Caravan AI as a chat-first discovery page (#ask, the signed-in landing page):** the dock's Ask opens it (was: the top Ask bar). Empty until the member asks; a broad request (only a city, no topic) gets up to 3 short questions as tap answers (what / when / H-1B). Answers fill five sections — Events, Jobs, Marketplace, Food, Community — through the Pass 369–370 engine (afParse / afRun, strict, null = left out). Follow-ups refine the same state (AK): a new city / culture / visa / price / date replaces the old one, naming domains narrows the sections, a message about one domain doesn't change the others' filters, "start over" clears. A culture word applies across events, food (cuisine) and community. Community = organizations that host events in the records (AK_ORG), never invented. Jobs show H-1B: Confirmed (posting says it sponsors), Likely (employer H-1B filings / OPT-CPT named) or Unverified — confirm with employer; an H-1B requirement drops Unverified roles. Other cities come from every city's events (afEvPool), that city's curated food, and jobs by city name. window.askCaravanState() returns the AskCaravan JSON contract (chat_reply, clarifying_questions, active_preferences, feed.events/jobs/marketplace/food/community). The tab bar stays. CSS: 99 + 177 z's `-ask-discovery.css`.
- **Pass 372 (Dec 12, 2026, Raj):** Ask Caravan AI's first screen shows the "What are you looking for?" choices (Events, Jobs, Marketplace, Food, Community, Everything) right away, so one tap fills that section instead of a blank page; each section shows 12, then "Show N more" (+24); the reply counts all matches.
- **Pass 373 (Dec 12, 2026, Raj) — the Ask box no longer drops:** spRefresh redraws the whole page whenever data arrives (events from each city, listings, messages), which wiped the Ask Caravan AI box mid-typing and closed the phone keyboard. spRefresh now keeps every text box's text, focus and cursor across the redraw (all pages). The Ask box also sticks above the bottom tab bar while the chat and results grow, and the chat shows the last 4 messages.
- **Pass 374 (Dec 12, 2026, Raj) — nothing covers Ask on phones:** the "Get the Caravan app" sheet (nudgeShow) opened ~0.6 s after sign-in, right over Ask Caravan AI (the landing page), so on a phone the Ask box couldn't be tapped. nudgeDue now never fires on #ask or while a text box has focus; it waits for another page.
- **Pass 375 (Dec 12, 2026, Raj) — AskCaravan AI spec built in (Claude Doc "AskCaravan AI — system prompt, actions, university grounding and safety"):** every write tool in the Ask chat (send_message, invite_to_event, request_meetup, connect_with, send_photo, rsvp_event, register_event, request_service, create_listing) is wrapped by acWrap: it only prepares a confirmation card (#ac-card) that the member must tap; duplicates within 24 h are refused, 20 Caravan messages / 10 off-Caravan drafts a day, cards expire after 10 min (store `acLog`). New tools p375Tools: convert_packing_to_checklist (ackAdd, undo_checklist_import), open_matching_jobs / open_matching_events (set the Pass 369 page request and open the page), send_message_request (internal_caravan = confirmed Caravan DM; external_offplatform = a mail draft, a copied LinkedIn note or the share sheet the member sends themselves). acMask hides SSN, A-number, I-94, receipt, card / account and passport / visa numbers before the AI sees them. CB_P375 rules (sources, clarify, H-1B no legal advice + closing line, sponsorship labels, privacy, university boundaries) go into the chat prompt and both server prompts (caravanAgent.ts, guide.ts). The #ask page gets a packing list (general guidance, by season) with "Make it a checklist" + Undo, and an RSVP button with the same card on Caravan-hosted events. Live AI answers still need Anthropic credit or Workers AI paid. CSS: 99 + 178 z's `-ask-confirm.css`.
- **Pass 376 (Dec 12, 2026, Raj) — university grounding finished:** the School advisor shows the school's verified international office page (guide_campus_offices, 80 schools, by unitid then name) first, labelled "[School] · [office]" with "link last checked" when verified_at is over 180 days old; it stays as the fallback when the live advisor fails. /api/advisor now asks for a DATES line, returns each citation's pageDate + retrievedAt and a stale flag (all cited pages over 12 months old, or a time-sensitive question with no recent date); the panel shows "page dated …" / "no date on page" and an out-of-date note. Evals: prototype-v2/tests/askcaravan-evals.json (40 prompts across 7 domains + the 16-row safety matrix), to run once live AI is on.
- **Pass 376b / 377 (Dec 12, 2026, Raj):** (1) hashed data files (/d/, /js/, /i/) now go through the worker (run_worker_first) and any non-200 is sent no-store, and the page's loaders (dJson) retry once past the browser cache — a cached 404 of the schools file had stopped School advisor from finding any school. (2) Ask page per the single-page spec: sections Events, Jobs, Market, Food, Connection (was Marketplace / Community) plus "Top matches" (feed: the top 2 of each section shown, max 6, only when 2+ sections are on); at most 2 clarifying questions; H-1B "Unverified in record"; window.askCaravanState() now returns { page: 'askcaravan_single_page', search_query, needs_clarification, clarifying_questions, status_message, active_filters {city, cultural_or_demographic, visa_or_h1b, keywords}, compiled_sections {feed, events, jobs, market, food, connection} } with id/title/summary/location_or_mode/meta_tag/match_reason. Fixed a crash when a follow-up turned Events off ("only jobs").
- **Pass 378 (Dec 12, 2026, Raj) — conversation pattern for Ask Caravan AI** (Claude Doc "Conversational agent spec: answer, steps, follow-ups"): every reply = a direct answer (1-4 sentences) + 2-4 small steps (do-now and check-or-get) + 2-4 follow-up questions that change the next step; scaled down for yes/no or one-line asks, stated assumptions for vague ones, no repeats across turns, no grading or filler. CB_P378 in the chat prompt and the same rule in caravanAgent.ts and guide.ts.
- **Pass 379 (Dec 12, 2026, Raj) — the answer + steps + questions pattern everywhere in Caravan:** School advisor (/api/advisor: answer, 2-4 steps incl. a check step naming the school page, NEXT chips = follow-ups that change the steps), the CopilotKit prompt (copilot.ts), and the Ask page: every results reply now carries 2-4 small steps (RSVP / event page, price check, sponsorship check, listing, hours, group's next event, or which chip to remove) and up to 3 tap follow-ups for what's still unknown (when, in person/online, H-1B, dietary needs, budget, which city). Vague asks still get at most 2 questions. Form helper, menus, job briefs, resume and translation aren't conversations, so they're unchanged.
- **Pass 380 (Dec 12, 2026, Raj) — the Ask box never hides:** the Ask Caravan AI box is fixed just above the bottom tab bar (not sticky), so however many results or messages open, it stays on screen. The chat shows only the latest exchange (question + answer + steps); earlier messages fold into "Earlier messages (n)". After each answer the page scrolls the newest answer into view, so content moves up instead of piling below. Also: "events and food" no longer turns into a "Food events" filter.
- **Pass 381 (Dec 12, 2026, Raj) — talk about any finding inside Ask Caravan AI:** every Ask card has "Ask about this" (AK.focus; a chip above the box shows it). Questions about what's on screen ("when is the first event?", "is this job remote?", "how do I get there?", "is it halal?") are routed by akConvo / akRef (focus, ordinals, title words, this/it) and answered instantly from the record by akFact in the answer + steps + follow-up pattern (directions open Maps; missing fields are said plainly). Anything the record can't answer, and general questions, go to the Ask Caravan AI agent (cbAsk with CB.sink 'ak', on-screen findings added to its prompt via CB.akCtx) and the reply lands in the Ask chat. Refinements ("what about Boston", "only jobs", "this weekend") still re-run the search.
- **Pass 381 (Dec 12, 2026, Raj) — talk about any finding inside Ask Caravan AI:** every Ask card has "Ask about this" (AK.focus chip above the box). Questions about results ("when is it?", "is the first job remote?", "how do I get there?") are answered from the record (akConvo / akRef / akFact); anything else goes to the Ask Caravan AI agent (CB.sink 'ak', findings in CB.akCtx). Refinements ("what about Boston") still re-run the search.
- **Pass 382 (Dec 12, 2026, Raj) — one page, ask-until-sure, short replies:** (1) Ask Caravan AI now covers Events, Jobs, Market, Food, People (new: the Connect directory, AF page 'people' with from/where/who/lvl/open/major/lang filters, afMe for "my city / my school / my country") and Connection groups. The dock's Events / Jobs / Market / Food / Connect tabs open Ask with that section (akOpenDom); direct #events etc. links still open the full pages (My listings, Sell, saved roles). (2) Ask asks one follow-up at a time (akNeed / AK_SLOT: section → city → two key details per section, one each when 3+ sections), with a typed answer or "anything" counting as an answer, and only shows results once those are known ("Show what you have" after the first question, or "just show me"). (3) Replies are 3–4 short lines of about 5–8 words, no bullet symbols (akShort in akReply; the AI agent gets the same rule via akCtx).
- **Pass 383 (Dec 12, 2026, Raj) — one section, one page:** SP_TABS is empty (the dock shows only Ask) and the menu lists Ask + Messages. #home/#feed/#events/#jobs/#market/#food/#connect (and student/people/services) all open #ask with that section picked (akOpenDom). Feed is now a section of Ask (members' posts via fxAll/fxLoad; filters: photos/videos, following, today/this week, city, culture; fxCard cards). Ask's header has Post, Sell something and Messages. The old page code is still in src.html (nothing deleted from the repo), only unreachable from the UI; Messages and Profile stay as screens behind the header.
- **Pass 384 (Dec 12, 2026, Raj) — FAQ-style chat:** a new message replaces the previous answer: only your latest message and Caravan's answer show (no "Earlier messages"), the old question chips and results disappear at once (AK.hide until the new results), and the "Showing" filter pills and section toggle pills are gone (a small "New chat" link resets).
- **Pass 385 (Dec 12, 2026, Raj) — motion, glass and startup patterns on Ask:** route rail for follow-up questions (Ro), passport-stamp result count with count-up + section jump chips (Ramp), "How I found these" trace with ✓/! badges (Greptile), context hint inside the composer only while focused (Cluely), / and ⌘K focus + 1–9 picks an option (Raycast; capture listener so older shortcuts don't fire), tactile chip press, ambient light fields + falling bubbles behind (#ak-amb, mounted once, z -1, Ask only), frosted glass on composer/dock/quick actions only. Motion once per answer (turn ids). Reduced motion / transparency / more contrast fallbacks. Also: answering an open question only changes that section and never drops a section. Spec: design/askcaravan-motion-spec.md.
- **Pass 385d (Dec 12, 2026, Raj's ui-feel checklist):** Send shows hover (teal), pressed (scale .97), dimmed while the box is empty, and three white dots + aria-busy while Caravan is answering; chips and the trace toggle get teal hover; disabled chips fade.
- **Pass 386 (Dec 12, 2026, Raj chatbot brief):** collapsible Chats sidebar of past chats (store akHist, 15 max; glass panel on desktop beside the page, drawer + scrim on phones; reopening a chat re-runs its saved filters), source pills under each result answer (Event listings / Job postings + H-1B filings / Caravan Market / Caravan food guide / Member profiles / Member posts / Event hosts), quick-prompt chips docked in the composer (hidden while a question is open), Enter sends.
- **Pass 387 (Dec 12, 2026, Raj layout/surface audit):** top clipping root cause: .sp is fixed and .sp-main is overflow:hidden; the Ask view had no scroll container, so scrollIntoView scrolled the hidden-overflow main and members couldn't scroll back up to the title. Ask now renders .sp-view.ak-view > .sp-scroll.ak-sc > .ak (own scroll, spRefresh keeps its position, ios-doc rule respected). One surface system (redesign/…-ask-surface.css): base #F8F9FA on html + ambient, one glass recipe for header/dock/composer/sidebar, solid white content with one edge color, one set of control states (hover teal edge, pressed scale .97, selected teal tint, focus ring, disabled .45). Ambient trimmed to one teal light field + bubbles. Swipe tip no longer shows (one page).
- **Pass 388 (Dec 12, 2026, Raj):** the full-screen button is gone from the top bar (fsBtn2 no longer rendered).
- **Pass 389 (Dec 12, 2026, Raj: Ramp / Greptile / Convallax brief):** Ask restyled to canvas #FAFAFA, white cards on 1px #E5E5E5 hairlines, ink #1A1A1A, muted #666, hover #F5F5F4, one accent #FFE74C for primary actions and active states, 4px grid, 150ms cubic-bezier(.16,1,.3,1), mono status badges (redesign/…-ask-ramp.css). New: sticky 52px bar (breadcrumb Caravan / Ask Caravan AI / section, live records count, New chat primary); 240px left rail open by default on wide screens (Ask anything ⌘K, Browse sections, Do: Post / Sell / Messages, Recent chats, Preferences: results per section 6/12/24 segmented + Motion switch with "All changes saved"); summary strip (Matches, per-section counts that jump, Left out, H-1B unverified); query-builder chips with × and + Add condition on the latest answer; trace badges Read / Verified / Left out / Rule; Details on every result opens a right slide-over drawer (record fields, Apply / Event page / View listing, Ask about this; Esc closes); skeleton cards while answering. Removed: the floating Ask bubble (.sp-askfab), ambient light glow (bubbles are now flat hairline rings).
- **Pass 390 (Dec 12, 2026, Raj): sidebar-centric shell, no top-bar icons, no clubs, no LinkedIn connections.** Top bar: connection requests, notifications, messages and account buttons no longer render (.sp-acts empty and hidden); on Ask the top bar is hidden and the sidebar runs full height (open by default from 900px, drawer on phones). Sidebar now holds: Caravan brand, Ask anything ⌘K, Live card (events, today, jobs, updated time), Browse, Do, Activity (Messages + unread, Notifications [data-bell] + count, Connection requests [data-cwp] + count), Recent chats, Preferences, Account (name, Profile & settings, Passport, Log out). Live pill removed from the workspace bar. Removed: Profile › Post as a club (orgSec returns ''), the "Run a club?" prompt, Profile › LinkedIn connections (liSec ''), LinkedIn connected line, Reach out (LinkedIn outreach) buttons on job cards, LinkedIn in the share sheet, LinkedIn in the contact-handle placeholder, and the worker's Sign In with LinkedIn route (/api/linkedin*; caravan-site/src/linkedin.ts kept on disk, no longer imported). LinkedIn as a content source (posts in feeds, job links) is unchanged.
- **Pass 391 (Dec 12, 2026, Raj): glass Ask Caravan AI button + Send.** Sidebar "Ask anything" and the dock's Ask get a semi-opaque frosted pill (rgba(255,255,255,.72), blur 16px saturate 1.8, 1px rgba(26,26,26,.14) edge, top specular inset); Send is now an arrow icon button (aria-label "Send message", aria-busy while answering) in accent-tinted glass rgba(255,231,76,.82) with a 1px ink edge, grey when the box is empty (aria-disabled synced on input). Composer and sidebar are solid so neither control is glass-on-glass; solid fallbacks without backdrop-filter or with reduced transparency (redesign/…-ask-glass-controls.css).

- **Pass 392 (Dec 12, 2026, Raj): in-flight state + ambient back.** akPendHtml: rotating ring + label + staggered dots in the answer slot while the AI agent (AK.busy) or people/posts (AK.cwWait/fxWait) load; 8s → "Still working on it" + Cancel (data-akcancel); failures/cancels get "Try again" (data-akretry, AK.lastQ); request tokens (AK.tok) drop late answers. Ambient light fields (yellow + sky, 35%) and glassy bubbles restored behind frosted controls; Motion switch / reduced motion / reduced transparency turn them off (redesign/…-ask-inflight.css). UI loop iterations 1–4 (composer docked to bottom edge, one-line breadcrumb, 32/44px tap targets, 12px text floor, no repeated filter line, sidebar link reset) are in redesign/…-ui-loop.css; see UI_LEARNINGS.md and - **Pass 393 (Dec 12, 2026, Raj): obsidian glass on the live Ask page** (from the CaravanGlassChat prototype Raj preferred). redesign/…-ask-obsidian.css: canvas #090A0F with drifting blue (12%) and violet (10%) orbs; glass rgba(255,255,255,.04) blur 24px saturate 160% with top/left rim highlights and 0 20px 40px -15px shadow on answers, result cards, summary strip, sidebar, thinking pill, drawer and composer; active surfaces .08 + inner highlight; text #F8FAFC / #94A3B8; accent sky #7DD3FC (New chat, Send, selected chips, progress, counts); composer is a 28px pill with follow-up chips floating above it and a fade behind; thinking pill gets a pulsing border; JS adds a cursor-tracking sheen on glass cards and a magnetic Send (mouse only, off with Motion off / reduced motion). Icons unchanged (Raj isn't sold on them yet). Fallbacks: reduced transparency / no backdrop-filter → solid #151821.

- **Pass 394 (Dec 12, 2026, Raj): glass duotone icon system, icons only.** Solar Bold Duotone bodies (94 glyphs) live in icons/solar-bold-duotone.json and are inlined as GI in src.html. glassIcon(key, size, cls) is the single wrapper (vanilla equivalent of a GlassIcon component): primary layer .gi-1 at 95%, frosted secondary .gi-2 at 28% → 45% on parent hover/press/current (200ms), soft white drop-shadow light. spSvg() and gIc() route every mapped Lucide/nav name to it 1:1 with the same width/height and the same classes (lucide ci ci-N / g-ic), so layouts don't move; unmapped names fall back to the old strokes. Send arrow and the sidebar toggle use it too. CSS: redesign/…-glass-icons.css (icon rules only). Verified: same composer/bar positions and tap-target sizes as before.

- **Pass 395 (Dec 12, 2026, Raj): Messages, Notifications and Connection requests on light frosted blue glass** (redesign/…-frost-blue-panels.css). Shared tokens (--fb-*): fill rgba(232,242,255,.82) + blur 24px saturate 160%, unread/raised rgba(219,234,254,.92), 1px rgba(96,165,250,.38) edge, top light, soft lift, ink #0F172A, muted #475569, sky actions. Panels: #bellp, .cwp-card, .mdw, .mpanel; items: li.bn-r (unread = brighter + blue rail + bold), .cwp-row, .mrow; bubbles .msg.them (white glass) / .msg.me (ink); inputs, Accept (sky) / Decline (white glass), hover/press/focus; fallbacks for reduced transparency, no backdrop-filter, forced colors. Content still comes only from real records (empty states unchanged).

- **Pass 396 (Dec 12, 2026, Raj): Messages on the same obsidian canvas as Ask** (html.sp-msg; redesign/…-messages-canvas.css): ambient orbs + bubbles behind the light frosted blue panels, dark glass top bar with the light logo, light page heading. Don't hide .sp-top on Messages: the inbox pane's height is laid out below it (hiding it collapsed the pane to 0px).
- **Pass 397 (Dec 12, 2026, Raj): arrow-free Enter button** (.enter-btn, redesign/…-enter-button.css). Ask's Send is now "Enter ↵" (aria-label "Enter: send your question"); the Messages composer's paper-plane is now "Send ↵". Light frosted blue glass (ice-blue fill .86, blur 20px saturate 160%, 1px blue edge, top light, soft lift), ink #0F172A; hover lifts tint/edge, pressed moves 1px down, focus ring, disabled dims, submitting shows dots; solid fallback, reduced motion/transparency and forced-colors handled.

- **Pass 398 (Dec 12, 2026, Raj): the frosted panels actually win now; Market/Sell sheets and every remaining icon.** Root cause of "still the old UI": the live page adds older light-theme rules with four to five `:not(#id)` guards (e.g. `html.sp-light body #bellp.bellp:not(#_a)…:not(#_d)` → white .84), which beat Pass 395/397's two-guard rules. All selectors in …-frost-blue-panels.css and …-enter-button.css now carry seven guards (`:not(#_a)…:not(#_g)`). New …-sheets-glass.css puts every `aside.sp-drw` sheet (Sell something, listing details) on the same light frosted blue glass (inputs white glass, For sale/Free/Swap and photo-source pills, sky Post button, bottom-sheet shape on phones, fallbacks). Icons: GI now has 128 Solar glyphs (all Lucide names in LC that have a Solar match); giUpgrade() + a MutationObserver converts any icon still drawn the old way (IC.* strings, inline literals) by matching its shapes to LC (and first-path fallbacks GI_D), so every rendered icon becomes glass duotone with the same size and classes. Only the stamp glyph has no Solar match and stays as is.

- **Pass 399 (Dec 12, 2026, Raj): response / suggestion pills as translucent bluish glass** (redesign/…-ask-blue-pills.css, seven-guard selectors). Targets .ak-qc (composer quick prompts), .ak-chat .ak-opts .af-opt (follow-ups, Try again) and .ak-qs .af-opt (question options, Show what you have) + their .ak-k keycaps. Fill linear-gradient(rgba(30,88,145,.36)→rgba(18,52,92,.48)) + blur 12px, 1px rgba(110,185,255,.34) edge, inset top light rgba(180,225,255,.28), text #F4F8FF, padding 18px, radius 9999px, min-height 40px (44px on touch). Hover/active: rgba(42,115,185,.48) fill, rgba(140,205,255,.55) edge, 0 4px 18px rgba(37,130,220,.22) glow, press scale .98. Scrolling pill rows get vertical padding so the glow isn't clipped. Post / Sell / Messages, filter chips, New chat and Enter unchanged. Fallbacks: no blur / reduced transparency → #16406E; reduced motion; forced colors.

- **Pass 400 (Dec 12, 2026, Raj): light blue reflective glass on three tabs only — Posts (New post sheet), Sell something (listing sheet) and Messages (page)** (redesign/…-light-glass-tabs.css). Shared tokens --lbg-*: layered white→ice→sky translucency + a soft diagonal sheen, blur 28px saturate 170%, 1px rgba(125,180,245,.45) edge, top light, gentle lift; inner cards rgba(255,255,255,.82) with a cool edge; ink #0F172A / muted #475569; sky primary, white-glass secondary; solid #E8F2FF fallback. Scoped with :has(): `.fx-sheet .fs-hint-card:has(.fx-big,.fx-capin)`, `aside.sp-drw:has(.mkf)`, `html.sp-msg .sp-main` (Messages leaves the obsidian canvas for this light glass). Sell's sticky action bar keeps a readable backing. Bug found and fixed: giving .sp-top a backdrop-filter (Pass 396) made it the containing block for the fixed dock inside it, so the Ask dock jumped to the top on Messages; .sp-top never gets backdrop-filter now.

- **Pass 401 (Dec 12, 2026, Raj): mobile clean-up of the Ask results view** (redesign/…-ask-mobile-clean.css; one markup change: filter chip label gets a colon). Filter chips are one surface "City: Boston ×" (12px radius, no internal dividers, 32px round ×); + Add condition is a quiet sky text action; Sources is an inline caption ("Sources: Job postings + H-1B filings"), not a pill; card metadata (H-1B, pay) #CBD5E1 (12:1); summary strip is a grid whose cells share the full width (no blank third slot), compact on phones. Phones (≤600px): opaque single-row header (menu / title truncates / compact New chat), Post·Sell·Messages row hidden once a conversation is on screen (it slid under the header; still in the menu), the user's own short answer shows as a caption "You: Not needed" instead of a stray bubble, prompt row scrolls with an end fade and 12px chips, Enter becomes a 44px ↵ key so the input gains ~50px.

- **Pass 402 (Dec 12, 2026, Raj): phones — results area on a near-black void, no boxes, trimmed copy, missing details asked for in chat** (redesign/…-ask-mobile-void.css). ≤600px: canvas #09090B; the results answer loses its card; summary is one stat line "27 matches · 27 jobs · 5 left out"; guidance prose and the sources caption are hidden there (sources stay in How I found these); filter tokens show the value only ("Boston ×", key kept in the × aria-label) on a faint fill, "+ Add"; result cards have no border (faint #fff 3.5% surface), the Why line is hidden, job metadata shortened everywhere to "H-1B likely · No pay listed". New akMissing()/akNudge(): result-state quick chips and the composer placeholder ask for what the results don't pin down ("With H-1B sponsorship", "Internships only", "Remote only", "This weekend", "Free only", "Halal options", "Under $50", "In <your city>" → "Add visa or work mode…"); "+ Add" focuses the composer with that nudge. Touch targets keep 44px via invisible hit areas.

- **Pass 403 (Dec 12, 2026, Raj): Passport + Settings in blue/aqua; Jobs + Events detail sheet in white** (redesign/…-prof-aqua-detail-white.css; html.sp-prof toggled with the profile tab; drawer gets .ak-dlight for jobs/events and badge classes ok/info/warn). Settings: canvas #EFF8FF, white cards with #BAE6FD edges, active tab #0369A1 (white text), badges #E0F2FE/#075985 and aqua verified #CFFAFE/#155E75, primary #0369A1, ghost white/#7DD3FC, aqua #0891B2 toggles and row icons, sky focus rings; the passport artwork's own themes untouched. Detail sheet: #FFFFFF, ink #0F172A, labels #52525B, #E4E4E7 dividers, H-1B badge green (confirmed) / blue (likely) / amber (unverified), ink primary (Apply / Event page) and white secondary buttons at 44px; bottom sheet with rounded top on phones. Also Pass 402's results-void is in.

### Pass 404 (Dec 12, 2026, Raj): Profile, app language, navy glass pages, Events ice glass, frosted result cards, /sections, job audit
- **Profile tab = 4 sections only:** Name, About, Language (one `<select id="pf-lang1" data-applang>`), Phone number (opens Contacts). Meter, badges, invites, feed, topics, event accounts and theme moved to the **App & security** tab (PB_DEFS pages changed; `details` block wrapper dropped). `html[data-pft]` marks the open tab.
- **App language** (`appLang()`, `setAppLang()`, `UIL_*` near the Feed language block): saved as `appLang` + `S.account.langs=[name]` (synced). Static copy: built-in dictionary (es fr pt de hi zh ko ja vi ar) applied by a TreeWalker over Caravan's own text (UIL_EL) skipping other people's words (UIL_SKIP); other words go to `/api/translate` **lines mode** (`{lines,to}` → `{lines}`), cached in `ui18n.<code>`. Dynamic: sets `readLang` so Feed posts and received messages translate through XLR/fxlPaint. "Caravan AI" is never translated. Fallback: saved → first profile language → English.
- **Navy glass pages** (`…navy-glass-pages.css`, 15–16 guards): Messages, Passport, Settings, Profile, Notifications (#bellp), Connection requests (.cwp-card) on #070E21 with rgba(30,64,128,.42) blur 28px glass, white text, sky #7DD3FC actions. Supersedes Pass 395/400/403 light styles on these screens.
- **Events detail** drawer gets `.ak-dice` → light ice-blue glass (`…events-ice-glass.css`); Jobs detail stays white.
- **Events + Jobs result cards** light frosted glass with dark text and press states (`…frost-cards-slash.css`); result sections carry `data-aks`.
- **/sections in Ask:** typing `/` opens a listbox (feed, events, jobs, market, food, people); picking one sets `AK.sec`, section chips (AK_SEC), placeholder and a `/jobs ×` pill; akSend forces `named=[AK.sec]`. `/jobs remote roles` also works in one go.
- **Job audit:** data.json jobs checked at their ATS APIs (Greenhouse/Lever/Ashby/Workday cxs) → 838 kept (`live: open|unverified`), 420 removed with reasons in `jobs-removed.json`. `/api/job-search` now does the same per posting (30-day freshness, Workday canApply, careers-home redirects, evergreen titles) and returns `removed` with reasons; the Jobs page lists them under "N closed or stale postings removed".

### Pass 405 (Dec 13, 2026, Raj): nationwide /food
- 445,175 US food places (OpenStreetMap, ODbL) in a static geo-sharded index `food-idx/` on the CDN, queried in the browser (`FDX`, `fdxQuery`, `fdxNear`, `fdxTest`). Built by `tools/food_fetch.py` + `tools/food_index.py`; `food-idx/` is git-ignored, and `caravan-site/build.sh` copies it into the site. Architecture: `docs/food-nationwide.md`.
- `/food` opens with results. Every filter change shows a summary line (`.ak-fsum`) plus Ask's funnel explanation (`fdxExplain`). New food filters: `open` (open now), `dish` (biryani, pho, tacos…). Any US city or ZIP typed in the message is used (`AK.fdxPlace`).
- `/api/food-live` (Google Places live details, needs the GOOGLE_PLACES_KEY secret, nothing stored) and `/api/food-menu` (schema.org menus on the restaurant's own site, robots.txt honoured, R2 7 days), in `preview-site/src/routes/foodLive.ts`.
- Lesson: when checking syntax, node --check EVERY inline script; the biggest one is the data blob, not the app.

### Pass 406 (Dec 13, 2026, Raj): /feed topic search (YouTube + Instagram, embeds + takeaways)
- `/api/feed-topic?q=&city=&lang=` (`preview-site/src/routes/feedTopic.ts`, signed-in members only, R2 cache 12 h).
  - YouTube Data API search + videos.list (embeddable, public, not live; daily unit budget FEED_TOPIC_UNITS, default 3000), plus Caravan's checked seed videos.
  - Instagram: hand-picked seeds, plus the official hashtag search when IG_GRAPH_BUSINESS_ID is set (max 25 new hashtags a week; hashtag ids cached).
- **Relevance gate:** topic words (stop words out, light stemming, OPT/H-1B/F-1 synonyms) must appear in the item's own title, description or caption: all of them for 1–2 word topics, half for longer ones. Rank = coverage, phrase-in-title, recency, views, length; at most 3 Instagram posts and 2 videos per creator; top 10.
- **Takeaways:** Claude writes 1–2 per item plus a 2–3 bullet summary, only from the items' own text, in the app language. If that fails, plain facts are used (what it covers, length, creator, date).
- **Client** (`FTP`, `ftTopic`, `ftRun`, `ftHtml`, `ftCard`): in /feed (or any message naming the feed), the words left after removing feed/filler words become `AK.feedQ`. A "Videos on “…”" section sits above members' posts and shows them only when posts also match.
  - Cards: tap-to-play (the iframe mounts on tap; youtube-nocookie or Instagram embed/captioned), fixed aspect ratios (16:9, Shorts 9:16 capped, Instagram 4:5), lazy thumbnails, and an "Open on YouTube / Instagram" link on every card.
  - CSS: `…feed-topic.css`.

### Pass 407 (Dec 13, 2026, Raj): /ask, /askcaravan, /caravan — open questions, .edu sources first
- **Entering the mode:** the three commands are in the `/` menu (AK_SEC entries; `AK_ASKS`). Picking one sets `AK.sec = 'ask'`, and akSend sends every message to `akResearch()` instead of the section search.
  - `/ask <question>` works in one step.
  - Another `/section`, the pill's ×, "start over" or New chat leaves the mode (New chat now also clears sec/feedQ/fdxPlace).
- **Server:** `/api/ask-research` (`preview-site/src/routes/askResearch.ts`, signed-in members only).
  - Claude searches the web with "site:.edu" first and uses other reputable sources only for points no .edu page covers.
  - The Worker keeps a URL only if it appeared in this answer's search results; any other link becomes url '' (shown as "no verified source").
  - Bullets are ordered .edu, then other sources, then unsourced, with a note when no .edu page was found.
  - Answers are in the app language. 20 an hour per connection; first questions cached 24 h.
- **Rendering:** `akrHtml`. Each bullet ends with its source in parentheses: the university's IPEDS name for .edu links (else the short URL), linked.

### Pass 408 (Dec 13, 2026, Raj): connected picks across domains, no per-section tallies
- **`akConnect(D, R)`** (only when 1–2 domains were asked for) adds a "Connected" section (`R.conn`, `akConnHtml`, `…connected.css`). It is one list, ranked by shared signals (role/topic words, culture, cuisine, city) plus how soon an event is, max 8, each with a reason line:
  - jobs → career events and members in that field;
  - events → matching-culture food and posts from the named city;
  - food → food or cultural events;
  - people → culture/topic events;
  - feed topic → events on the topic.
- Connected rows open Details / Ask about this as their own kind (`conn|i` is resolved in akInspHtml and the akabout handler).
- **Counts removed:** section headers have no numbers; "Show more x" (no count); the reply leads with "Best match: …" instead of "Found N …"; the summary strip is just Jump-to buttons (2+ sections); no count on the food summary or the videos header; the "Results per section" setting is gone (akLimD = 24).

### Pass 409 (Dec 13, 2026, Raj): six pages — Notifications, Connection requests, Messages, Profile, Settings, Passport
- **Profile, Passport and Settings are separate pages** inside the settings view (`PF_PAGE`, `html[data-pfpage]`).
  - The `.pf-pagebar` page bar has the title and a close button (`.pg-close[data-pgclose]` → #ask).
  - Profile = the hero + the 4 fields.
  - Passport = the pass only.
  - Settings = Contacts · App & security · University tabs (other tabs `hidden`; arrow keys skip hidden tabs).
  - The account menu has three links: Passport, Profile, Settings.
- Messages has a close button in its header. On phones (≤700 px), Notifications (#bellp) and Connection requests (.cwp-card) are full-screen pages; their own close buttons are 44 px.
- **Look** (`…six-pages.css`, 17 guards): re-tokens the Pass 404 navy file (`--nv-*`).
  - Background: black→#040A16→#0A1733.
  - Glass: rgba(255,255,255,.035) with an 8 px blur.
  - Borders: gray rgba(161,161,170,.28); white text.
  - Chips, badges, active tabs and buttons use the homepage pill (`--pg-pill`: rgba(30,88,145,.36)→rgba(18,52,92,.48), edge rgba(110,185,255,.34), ink #F4F8FF).

### Pass 410 (Dec 13, 2026, Raj): Passport clean-up, bottom-docked Ask, /design preview, strict /section answers
- **Passport:**
  - The pass (with "Earn your first stamp" at the top) comes before the Share / Save section (PB_ORDER passport first).
  - "Find an event" uses the homepage navy pill.
  - The Finish and "Shows on your pass" rows are gone; the saved design still applies.
  - The `.pb-sw` label no longer paints a rectangle; only the track is coloured. Passport blocks have no outline.
- **Bottom dock (≤900 px):** `#ak-form` is fixed at the bottom with safe-area padding (chips scroll sideways, no hint line).
  - Every other page gets `#ak-gbar` (input + Enter, homepage pill), which hands the text to Ask, `/commands` included. The old dock is hidden on those pages.
  - Hidden inside an open message thread.
- **/design** (`DS`, `DS_RULES`, `akDesign`, `dsCss`, `dsPaint`, `#ds-bar`): typed changes become tokens (text size, corners, spacing, glass, borders, background, pill colour, motion), drawn as CSS in `#ds-style`.
  - The preview bar's switch flips new/current; Apply saves `dsApplied` (re-applied on load); Discard drops it; `/design reset` previews the defaults.
  - Plain requests like "make the text bigger" also open the preview.
- **Strict /section answers:** no Connected picks while a /section is active. The food place says "Your city ·" when it came from the profile, not the message. The Jump-to strip is gone; /commands switch sections.

### Pass 411 (Dec 13, 2026, Raj): navy-glass results + People cards, side view and / menu in sync
- **Cards** (`…navy-glass-results.css`, 19 guards): Ask results (.ak-sec .ak-card, People .fc cards, Connected rows, Top matches) use rgba(10,23,51,.55) with an 8px blur, gray edge rgba(161,161,170,.28), white titles, #C4C9D4 details, the homepage navy pill for the main link, and gray outlines for Details / Ask about this. The Events detail sheet is unchanged.
- **Side view:** "Browse" lists the same sections as the / menu (feed, events, jobs, market, food, people, ask, design) with their /command. Tapping one calls `akSecSet()`, exactly like typing it, and aria-current follows `AK.sec`.

### Pass 412 (Dec 13, 2026, Raj): sponsorship pill on job cards, simple chat in Messages
- **Job cards:** the H-1B status is a pill (`.ak-spons`: #061A44, white 600, 999px, 6px 14px). Jobs/Events cards sit on navy rgba(15,30,61,.78) with gray edges. Events records have no sponsorship field, so they get no pill.
- **Messages:**
  - The "Live · synced with your Caravan friends" status line is gone from the header; the call code is untouched.
  - The canvas is #050C1C.
  - Bubbles: sent #A8C7FA / #041E49 on the right; received #0F2A5C / white on the left. Max 75% width, 18px radius with a 6px tail corner on the last bubble of a run; timestamps 11.5px and muted.
  - CSS: `…spons-pill-chat.css` (20 guards).

### Pass 413 (Dec 13, 2026, Raj): no white surfaces — one navy palette everywhere
- `…navy-everywhere.css` (21 guards) sets the palette:
  - canvas #080E1E; elevated #0F1B33 (result/People/Connected cards, drawers incl. the Jobs/Events detail sheets, side drawer, Connection-requests "you" card, design bar);
  - pills #132342 + rgba(255,255,255,.15) border, 9999px; hover/focus #1D3564; active #1E3A6E bold; primary actions #1B325E;
  - inputs #0D162B; borders rgba(255,255,255,.12); text #FFFFFF, secondary rgba(255,255,255,.65).
- It re-tokens the --nv-* / --pg-pill variables. The sponsorship pill stays #061A44.
- **Messages:**
  - The picker's header is a pill; search is a #0D162B pill; the Chats|People track is #0D162B with the active tab #1E3A6E.
  - Names and the typing indicator are white.
  - Bubbles: sent #1E3A6E, received #132342, both white text (replaces Pass 412's light blue).
- **Avatars:** initials tiles (were 2.6–3.1:1) are #1E3A6E with white initials.
- **Checked:** runtime audits (light-background scan and text-contrast scan) over Ask states, drawers, side view, all six pages, the message picker and thread, Notifications and Connection requests found nothing left, apart from hidden inputs, presence dots and photo avatars.

### Pass 414 (Dec 13, 2026, Raj): UI audit sweep (`.ui-audit-ledger.md` at the project root)
- `…polish-sweep.css` (22 guards):
  - Sign-up, log-in, school/city setup (.sj) and password reset (.ob) moved to navy; they were white or failing contrast.
  - Welcome page: two contrast slips fixed.
  - Polish layer: press feedback (.98), eased transitions, tracking-tight headings, tabular numbers, one focus ring, radius scale (cards 18 / inputs 14 / pills 9999), hairline top highlight, readable empty states, navy toasts and account menu.
  - Phone Notifications / Connection requests are plain #080E1E; filter-chip × is 44×44. Reduced motion is respected.
- Audit scripts (VM ~/t): `disc.py` (signed-out + setup routes), `tw.py` (light surfaces), `tw2.py` (contrast), `audit.py`.

### Pass 415 (Dec 13, 2026, Raj): obsidian craft layer
- `…obsidian-craft.css` (23 guards):
  - cards: navy #0F1B33 + a white/.03 layer, white/.08 hairline (→ .16 on hover), top rim inset white/.06, 1px hover lift;
  - overlays (drawer, side view, slash menu, account menu, /design bar): rgba(12,17,30,.9) + 24px blur;
  - Ask composer: obsidian glass with a blue focus glow, input 48px;
  - prompt chips: white/.04 → .08;
  - text: headings #F4F4F5, metadata #A1A1AA; active tabs glow; 200ms ease-out; 4/8 spacing.
- Action pills keep the navy #132342 from Pass 413.

### Pass 416 (Dec 13, 2026): MCP content curation + work-authorization pills
- mcp-server/src/curate/{types,workauth,rank,adapters,tools,fixtures}.ts; tools search_feed / search_events / search_jobs / search_food / curate_platform_content registered in buildServer when ServerOpts.curate is set; /api/agent-mcp passes curateContext(env) (ASSETS reads /mcp-data + /food-idx; keys only from Worker secrets).
- Ranking = recency + keywords only (no lat/lng/radius). workAuth parse never invents sponsorship; restrictive wording wins.
- tools/mcp_data.py → caravan-site/site/mcp-data (build.sh). Tests: mcp-server/test/curate.ts (npm test).
- Client: waParse/waPills/waBar/waFilter in src.html; /jobs filter pills (OPT, CPT, Sponsorship, Hide no sponsorship), job + event recency pills; CSS …z-workauth-pills.css (hover #1A2E56, active #1E3A6E, edge .22, secondary .68, navy connection buttons).
- Adding keys later: mcp-server/README.md "Adding API keys later".

### Pass 417 (Dec 13, 2026): free sources wired
- tools/ats_live.py (build.sh, before mcp_data.py): Greenhouse + Workday public APIs → ats-live.json (US/remote, wa_text = posting's own work-auth sentences); merged into mcp-data jobs only (NOT the site's sponsored-jobs list, which stays H-1B-evidence only).
- Eventbrite (EVENTBRITE_TOKEN + EVENTBRITE_ORG_IDS) and Instagram hashtag (6 fixed tags) adapters ready; YouTube official search already wired. All activate when Raj adds keys.
- workAuth fixes (server + src.html): "opt out/in" ≠ OPT; "sponsorship (and relocation) is/are unavailable" = no sponsorship; OPT/CPT stay true unless citizen-only/clearance. rank: "intern" ≠ "internal".

### Pass 418 (Dec 13, 2026): Eventbrite live
- EVENTBRITE_TOKEN secret (Raj, dashboard) verified valid. EVENTBRITE_ORG_IDS var in caravan-site/wrangler.jsonc = ORGANIZER ids from /o/<slug>-<id> pages; endpoint is /v3/organizers/{id}/events/?status=live (no page_size: Eventbrite rejects it).
- GET /api/eventbrite-status: public health check (token present/valid + live event count per organiser; never returns the token).

### Pass 419 (Dec 13, 2026): more free sources
- ats_live.py: +10 Greenhouse boards (Pinterest, Lyft, Affirm, Samsara, Verkada, Cloudflare, Datadog, Scale AI, Anthropic, Brex) and +3 Workday (Visa early careers, Workday, Boeing); 150 s budget (ATS_BUDGET_S), atomic write, slow boards keep their previous rows.
- EVENTBRITE_ORG_IDS +3: international-student networking coach (78722848333), Chicagoland Chamber of Commerce, Haibayô Language Club.

### Pass 420 (Dec 13, 2026): filter pills on Feed / Events / Food + Google ratings in search_food
- src.html: SPF / spfBar / spfApply (names chosen to avoid the existing pfOn/pfApply/pfBar at ~21339). Feed: Newest, YouTube, Instagram; Events: Soonest, Free, Online, Eventbrite, Meetup, Campus; Food: Vegetarian, Vegan, Halal, Kosher. A pill shows only if it can change the results. Feed cards get a recency pill.
- mcp-server tools.ts placesEnrich: top 3 food results get Google rating / price / Maps link (Places API New, 6 h in-memory cache, never stored).

### Pass 421 (Dec 13, 2026): Sell + Post navy cards, zero rectangular containers, functional sweep
- CSS …z-sell-post-navy.css (25–28 guards): Post (.rsv-card/.fx-form) and Sell (.sp-drw #mk-form.mkf) sections = rounded #132342 cards (16px), inputs #0D162B white text, primary #1B325E, mode segment active #1E3A6E; Post preview (.fx-th/.fx-card/.spf-av) navy; Messages thread panel (.mh, icon buttons, #composer, .wlbar selects) navy; floating rounded #ak-form/#ak-gbar (8px inset ≤900px), rounded inbox/thread/bell/cwp heads, desktop #ak-side + .ak-drawer floating; .sp-dock navy; .ak-sw knob #94A3B8.
- BUG FIXED: Pass 420 pill handler used [data-pf] which the Passport page already uses → Passport switches were blocked. Renamed to data-spf. Always grep an attribute/function name before adding it.
- BUG FIXED: Enter / phone Send key did not send on the full Messages page (handler bailed when !S.msgOpen). Enter check now runs first.
- Tests: ~/t/t421s.py (light surface + square-container scan, phone/desktop), t421x.py (passport/bell/requests/messages/jobs functions), t421g.py (post/sell uploads).

### Pass 422 (Dec 13, 2026): toggle centring, Events bottom sheet (phones), click audit
- CSS …z-toggles-event-sheet.css: .ak-swrow min-height 44 + flex centre; .ak-sw knob 22px centred (was 14px, 4px high) and slides left 3→19px; cm-sw / cf-prow / ds-sw / bn-share / pb-h rows flex-centred.
- src.html evsHtml/evsMap/EVS: akInspHtml returns the sheet for events at ≤700px. Bullets: Date & time, Location (+ Maps link), Host, Spots left (rsvInfo; "Not listed" for outside listings), RSVP status pill, Details, About. Pinned Join/Leave (rsvSet; Caravan-hosted → rsvGoing modal; EVS.busy prevents double-fire), Share (navigator.share → clipboard → execCommand), Message host (outside hosts aren't members → organiser's event page). Card tap opens it. Closes with ×, scrim, Escape.
- Empty send (Messages composer, Ask box, bottom bar, Messages search) focuses the box instead of a dead click.
- Tests: ~/t/t422.py (label/switch centre), t422c.py (knob), t422e.py (sheet 375/390), t422k.py (click crawler: no change = dead).

### Pass 423 (Dec 13, 2026): Messages without container box; no overlapping content
- CSS …z-no-overlap-messages.css: .sp-inbox, #mdw, .mdw-thread and the list-view .mpanel transparent and borderless (one floating layout; thread rows are their own rounded #0F1B33 cards); search input inside its pill; .sp-dock Ask label no longer clipped.
- Desktop (≥901): #ak-form back in the page flow (was relative with top:-12px/left offsets from older layers, sitting over the section options); .ak-quick chips inside the form; no fade gradient. Phones: chips inside the docked composer's solid panel; --akdock (JS, src.html) = docked composer height, used as scroll padding.
- Answer card: chip × 36×32 inside its row; How I found these only shows its list when open (rows wrap). .ak-bar opaque.
- Test: ~/t/tov.py desk|phone "<queries>" (visible-element overlap detector, top + scrolled to bottom).

### Pass 424 (Dec 13, 2026): platform audit loop (took over from the ui-elevation session, Raj's call)
- New prototype-v2/DESIGN.md = the live Navy system (night-editorial kept as DESIGN-night-editorial-2026-12.md). PRODUCT.md capabilities updated.
- ~/t/caudit.py: 24 surfaces × phone/desktop, detectors light/palette/contrast/square/overlap/target/fsize/clip/hscroll (+ SCROLL=1). Baseline 33 findings → 0.
- CSS …z-platform-normalize.css: headings #F4F4F5 (were rgb(24,25,27) on navy), overlays above docks (bell 9300, requests 9310), sheet titles clear the ×, logo + bottom-bar input 44px, Messages thread stacks bubbles above suggestion chips, gbar solid.
- Work is on branch ui-elevation (Raj: stay there, merge later).

### Pass 425 (Dec 13, 2026): live signed-in check, merge, verification
- Merged: prototype-v2-social-mobile fast-forwarded to ui-elevation (no checkout) and pushed via `Merge ui-elevation into social-mobile.command`; stale ref "prototype-v2-social-mobile (1)" (63bd072, already in history) removed, sha kept in .git/stale-ref-backup.txt.
- The other (ui-elevation) session added redesign/~system.css: an @layer cv-system file that loads last and beats unlayered !important. New style work goes there, not into more 99z files.
- Live signed-in check found what test data couldn't: received/sent bubble text near-black (inherited text-fill), white "Synced with WhatsApp" badge, thread and chat list stopping half-way, header badge under the action buttons. Fixed in ~system.css. Local repro: ~/t/tthr.py (seeds a human thread via localStorage caravan2.threads).
- Verification: caudit 0 (phone + desktop), inline scripts parse, mcp-server tests 44 + 39 + curate pass, worker bundles with esbuild, dead-click crawl 0.

### Pass 426 (Dec 13, 2026): single-focus Ask, live as you type
- src.html AKLV / aklvRank / aklvPaint / aklvSchedule: typing in #ak-in (debounce 180 ms, run counter drops stale runs) shows #ak-live: 1 auto-picked category + up to 3 others (each must match every content word or be named), top 4 compact rows, Enter commits, Esc clears (window capture listener; Esc on empty box = New chat). Category words (food, jobs…) are removed before matching; word-start matching. Off in /ask, /design, slash typing and while Caravan's own follow-up question is open.
- akSend: a new entry (not a follow-up answer, not a question about a shown result, not "also…") wipes doms, F, city, feedQ, fdxPlace, res, focus and keeps only the new turn.
- akLimD: 6 per section on phones, 12 on desktop (was 24), "Show more" for the rest.
- Styles in ~system.css (.aklv-*). Test: ~/t/t426.py phone|desk; caudit group e (live mode).

### Pass 427 (Dec 13, 2026): 2–3 other categories, word matching, React/TS version in caravan-next
- Live app: aklvRank always offers the best match + 2–3 others (full matches, then partial ≥2 hits, then the best match's neighbours shown as "Nearby" with the latest items); words match whole words or a common ending (AKLV_SUF) so "indian" no longer hits "Indiana".
- caravan-next (React/Next/TS/Tailwind, not deployed): packages/shared/src/focus.ts (rankCategories, contentTokens, hasWord) + test/focus.test.ts; apps/web/lib/useActiveEntry.ts (debounce 180 ms, AbortController + run id, Enter commit = full wipe, Esc/Esc, Clear); components/focus/{FocusStage,CategoryPills,FocusResults}.tsx; app/(main)/ask/page.tsx (labelled sample data); apps/web/test/focus-stage.test.tsx (jsdom). Verified in a scratch copy: tsc strict 0 errors, 17/17 vitest tests. apps/web needs `npm install` for vitest/jsdom/testing-library before `npm test`.

### Pass 428 (Dec 13, 2026): Ask Caravan AI page locked to the viewport, composer pinned
- Scope: html.sp-ask only, in redesign/~system.css (@layer cv-system, layered !important beats every older 99z rule). No other page changed.
- .sp is calc(100dvh - var(--kb)) tall with one grid row; #sp-cmd is hidden on Ask (Ask has its own composer); #main padding-bottom 0 on Ask (undoes the Pass 424 96px rule there).
- .sp-scroll.ak-sc is the only scroller (flex 1 1 auto, min-height 0, overscroll-behavior-y contain). #ak is a flex column; #ak-form is order 99, position sticky at the bottom (8px + safe area on phones, 16px on desktop), max-width 768px and centered at >=768px. This replaces the old fixed composer plus --akdock padding.
- 44px minimum on .ak-sidebtn, .ak-primary, .af-opt, .ak-qc, .ak-send, .ak-x, [data-akfx], [data-akreset], .aklv-p; disabled state is opacity .5. #ak-in is 16px under 768px. Sidebar .ak-ri icon no longer flex:1 (labels were centered); .ak-ri radius 10px.
- src.html: akKeyboard IIFE sets --kb from visualViewport (resize + scroll) so the composer sits above the on-screen keyboard.
- Test: ~/t/t428.py (375x667, 393x852, 412x915, 1440x900; start, typing, answered, scrolled bottom): 0 findings.

### Pass 429 (Dec 13, 2026): Jobs view tightened, 44px targets
- Scope: #ak.ak-jobs only. src.html spAskView adds the ak-jobs class when AK.sec is jobs or the only domain is jobs. akSecSet puts the Jobs intro on two lines (akShort's 9-word cap was cutting it to "type what…").
- ~system.css: card actions (Apply, Details, Ask about this) share one row; card padding 14/16, grid gap 10px, section margin 12px; .wa-bar is one horizontally scrolling row with a clear aria-pressed state; .ak-feed padding-bottom max(16px, safe area).
- Composer on Jobs is a grid: /jobs pill beside the quick filters on row 1, the input full width with send on row 2 (input was 159px on a 393px phone).
- 44px on .ak-more, .ak-secx, .ak-qchip x, .ak-qadd, .ak-trace summary, card buttons; .ak-more disabled is opacity .5.
- Overrode: 99z…-polish-sweep (.ak-more 36px), 99z…-ask-obsidian (.ak-secx 32px), 99z…-navy-glass-results (card column layout).
- Test: ~/t/t429.py (375x667, 393x852, 412x915, 1440x900; start, live typing, Esc clears, results, filter toggle, bottom, Show more, details): 0 findings. t428 and caudit a/b still 0.

### Pass 430 (Dec 13, 2026): Events view tightened, 44px targets
- Scope: #ak.ak-events only. src.html spAskView adds ak-events when AK.sec is events or the only domain is events; akSecSet's two-line intro now covers events too.
- ~system.css: the Pass 429 Jobs block repeated as #ak.ak-events rules (one-row card actions, one-row scrolling filter bar with aria-pressed state, /events pill beside quick filters, full-width input, 44px on .ak-more/.ak-secx/chip x/.ak-qadd/summary, max(16px, safe area) feed padding).
- Event detail sheet (Pass 422 .evs-*): Open in Maps 44px, sheet buttons 44px, disabled .5; at <=420px the footer is Join full width over Share + Message host (the 3-up row cut "Message host"); body and footer get safe-area padding.
- Test: ~/t/t430.py (375x667, 393x852, 412x915, 1440x900): 0 findings. t428, t429, caudit a/b still 0. t429/t430 now skip overlaps between the sticky composer and content scrolling under it.

### Pass 431 (Dec 13, 2026): Food / restaurants view tightened, 44px targets
- Scope: #ak.ak-food only. src.html spAskView adds ak-food when AK.sec is food or the only domain is food. akInspHtml's food branch now shows the address and the same Google Maps (FDX.live uri or a maps search) and Menu (data-fdxmenu) actions as the card; before, the drawer had only "Ask about this".
- ~system.css: the Jobs/Events compaction repeated as #ak.ak-food rules, plus .ak-fsum margin 8px, drawer .ak-dbtn 44px, and on phones the drawer is a bottom sheet sized to its content (max 88dvh, safe-area padding) instead of a mostly empty full-height panel.
- Note: another session's ~~a-condense.css (Ask rules scoped #ak:not(.ak-jobs):not(.ak-events)) also applies to Food; no conflicts found.
- Test: ~/t/t431.py (375x667, 393x852, 412x915, 1440x900): 0 findings. t428, t429, t430, caudit a still 0.

### Pass 432 (Dec 13, 2026): Ask Caravan AI audit (caravan-next FocusStage + live port)
- caravan-next: FocusStage (composer 48px, 16px input on phones, clear-draft ×, primary Send icon button with disabled + aria-disabled, idle suggestions, skeleton + aria-busy while loading, error alert with Retry, long text wraps, docks above bottom nav --cv-dock and keyboard --kb), CategoryPills (48px, tabs linked to panel, Home/End/arrows move focus, fixed arrow keys when nothing selected), FocusResults (FocusSkeleton, tabpanel id, min-w-0 truncation), useActiveEntry (error + retry), new lib/useKeyboardInset.ts, ask/page.tsx (full-bleed navy, title, suggestions). Tests 13/13, tsc 0.
- prototype-v2 (live): #ak-live tabs get ids, aria-controls, roving tabindex, arrow/Home/End keys, aria-busy during the debounce; ~system.css: composer input, send and quick chips 48px, live pills 48px, rows 56px, focus-visible ring, :active press (reduced-motion safe), long queries wrap. Test ~/t/t432.py at 320/375/393/412/1440: 0; t428–t431 still 0.

### Pass 433 (Dec 13, 2026): phone sidebar drawer reaches the bottom; stale keyboard offset fixed
- Cause: akKeyboard (Pass 428) set --kb = innerHeight - visualViewport.height - offsetTop on every viewport change. On phones that value can stay at keyboard height after the keyboard closes (or be non-zero from pinch zoom), and .sp is calc(100dvh - var(--kb)), so the Ask page stopped 2–3 inches above the browser's bottom bar.
- src.html akKeyboard: --kb only while a text field has focus and only when >= 80px; re-measured on focusin/focusout/orientationchange.
- ~system.css (phones <768px only): #ak-side top 0, height/max-height 100dvh (100vh fallback), width min(280px, 86vw) capped at 100vw - 48px, overflow-x hidden, overflow-y auto, overscroll contain, padding-bottom max(16px, safe area). Desktop untouched.
- Test ~/t/t433.py (320x568, 375x667, 393x852, 412x915, 1440x900): 0; t428/t429/t431/t432 still 0.

## UI Standards.

## UI Standards
Rules promoted from `UI_LEARNINGS.md` (they came up more than once). Every UI change must follow them.
- Fixed and sticky chrome: when one fixed element is added, hidden or removed, re-check the position of every other fixed/sticky element (composer, dock, sidebar, sticky bar) at phone and desktop sizes. (Composer offsets after the dock went away; top clipping after the Ask view lost its scroll container.)
- Inline `//` comments never go inside a line that continues with code; put them at the end of the statement or on their own line. (Broke the build twice: Pass 381 and Pass 385.)
- Tap targets: 32px minimum with a mouse, 44px on touch. Text: 12px minimum.
- Ask page layout: content scrolls in `.sp-view.ak-view > .sp-scroll.ak-sc`; never scroll `.sp-main` (it is overflow:hidden).
- Verify every UI pass with the Playwright audit (iPhone 13 + 1280×820; start → results → drawer) before deploying.
- Overrides of legacy light-theme surfaces (panels, sheets, buttons) use seven `:not(#_a)…:not(#_g)` guards plus `!important`; legacy rules carry up to five. Verify on the LIVE page by listing matching rules in CSSOM (local test pages can lack the live data-ui attributes).
- Never put backdrop-filter, filter or transform on `.sp-top`: it contains the fixed dock, and any of those makes the bar the dock's containing block (the dock jumps into the top bar).

## Mobile craft + HIG pass (Dec 13, 2026, Raj; committed, NOT deployed)
- Three CSS files that load after ~system.css, all in @layer cv-system, phones (≤760px) mostly: `redesign/~~a-condense.css` (headings/copy hidden or sr-only, one-line pill rows, 4/8 spacing, Profile hero one row, Settings rows ~66px, thread header 52px, Sell sheet shorter), `redesign/~~b-polish.css` (blurred shadows/glows → 1px hairlines, radii on the token scale, weights 500/600 outside passport art + wordmark, tabular-nums, 44px targets via min-size or invisible ::after hit areas, sticky bottom actions in Sell + Details, :active scale .98 150ms, navy alerts sheet / Notifications / Requests), `redesign/~~c-hig.css` (safe-area insets on Ask header, Messages composer, full-screen sheets, sign-up/log-in; sign-up Back arrow contrast; 200% text fixes).
- Five copy edits in src.html: settings summaries (theme, passport design), Sell photo hint, arrival alerts text, Post hint.
- Rules scoped to #ak.ak-jobs / ak-events / ak-food were left to the Pass 429–433 session. Still open there: filter-chip × is 43px tall, Jobs `.wa-f` pills 24px tall at 375×667, Details drawer label column 112px fixed (clips at 200% text), Events chip × 1px from "+ Add", first Events/Jobs card under the composer at 375×667.
- Leaving Messages from an open thread is now Back → list → × (the thread's duplicate × is hidden).
- Test scripts (session scratchpad, playwright-core + local Chrome): pw/h.js (seed: origin '356', uni entries need n:), a2.js (targets/shadows), a3.js (click-through), hig.js (contrast, targets, names, reduced motion MODE=rm, 200% text MODE=t200, notch SAFE=1).

### Pass 428 (Dec 13, 2026): Ask bar pinned to the bottom on every page + audit polish
- Pinned bar (phone and desktop): `#ak-form` (Ask) and `#ak-gbar` (every other page) are fixed at the bottom; desktop was in the page flow on Ask and showed only an "Ask" dock button elsewhere (`.sp-dock` now hidden on desktop). `akPin()` in src.html replaces `akDockPad`: sets `--akdock` (live bar height, 0 when none), `--akkb` (keyboard height via visualViewport, `html.ak-kb`), `--akcol-l/-w` (desktop column; clipped beside an open `.ak-drawer.in`). `window.akPinTick()` forces a recompute.
- `#ak-in` / `#ak-gin` are textareas (maxlength 1000, `aria-describedby` key help; `role=combobox`/`aria-expanded` dropped, slash menu keeps `aria-activedescendant`). Height goes through `--akh` (an older layer pins them at `height:44px !important`); grows to 168px then scrolls. Enter sends via requestSubmit after the slash menu had its turn (defaultPrevented); Shift+Enter / IME composition add text. Empty Enter keeps focus.
- CSS `redesign/~zpinned-ask.css` (layer cv-system): bar look, phone/desktop placement, safe area, keyboard lift, chips hidden while typing on phones, no `#ak-form::before` fade band, scroller padding `--akdock + 32px`, parents of a scroller lose the old stacked dock clearances (phones had a ~190px blank band above the bar on Profile), bar hidden in an open conversation / Messages drawer.
- CSS `redesign/~zpolish.css`: passport "Earn your first stamp" card (was white text on white), message hover actions contrast, Security "Show" toggle size, side-menu labels next to their icons (icon slot was flex:1) and descenders no longer cut (14px line box + overflow hidden), 44px phone targets (New chat, side button, filter-chip ×, Messages tabs/search, thread header and composer icons, passport buttons, chips).
- Tests in the repo: `prototype-v2/tests/ui/` (`t428.py` 123 checks; `audit.py` 16 surfaces × top/scrolled). Before → after: phone 61 → 0 findings, desktop 163 → 0 (clip 144 = cut side-menu descenders on every surface, pinned 15 = no bar on desktop). Also checked 320, 768, 1024 widths: 0. Inline scripts parse; mcp-server 44 + 39 + curate pass; preview-site vitest 62/62 + typecheck clean.
- Not done here: signed-out screens (landing, sign-up, log-in) have no Ask bar by design; real iPhone keyboard/home-screen behaviour still needs a device check (simulated with a visualViewport stand-in); the `/impeccable` commands and `~/t/caudit.py` live on Raj's Mac, not in this repo.

### Merge (Dec 14, 2026)
- Local ui-elevation (Pass 428–433 + Mobile craft/HIG) merged with origin's Pass 428 pinned Ask bar. One controller (`akPin`): origin's pinned bar on every page + textarea growth + desktop column, with local Pass 433's keyboard guard (focused text field, ≥80px); it sets both `--akkb` (~zpinned-ask.css) and `--kb` (~system.css, 99i-agent.css). Local `akDockPad`/`akKeyboard` removed (akPin covers both).

### Light glass theme (Dec 14, 2026; built on ui-elevation, NOT committed or deployed)
- Founder chose "Add a real Light theme": Navy stays the default. `redesign/~~d-light-glass.css` (cv-system layer, only under
  `html[data-theme="light"]`): tokens, base text/edge reset, role rules generated from a dark-mode inventory of 310 selectors
  (scratchpad gen.py/mkcss.py), id-weight overrides for the Ask composer/side rows, printed things (passport cover) pinned to
  their own ink, conversations (incoming white glass, outgoing navy). Tokens: DESIGN.md §1b.
- src.html: `spPage` no longer forces `data-theme="dark"` on every page (reads `caravanTheme.get()`); `lookTheme()` connects the
  Appearance cards (Crisp/Warm → Light, Midnight/Contrast → Navy, Match device follows the device); `skinPicker` ticks the card
  that matches what's on screen (with nothing saved that's Midnight).
- Checks: t428 123/123; audit.py phone/desk all 0 (dark); light audit 0 except the passport cover gradient (false positive);
  contrast scans 0 both themes; theme round-trip e2e 32/32, no console errors.
- Dec 14, 2026 (later, Raj): Crisp Light is the DEFAULT. Boot script `dev()` returns 'light'; one-time switch (`caravan2.themeV` = 2) sets every member to Light unless their Appearance look is Midnight / High Contrast (or Match device on a dark device), because `darkOnSignIn` used to save 'dark' at every sign-in; `darkOnSignIn` is now a no-op; theme-color meta follows the theme. tests/ui/h.py seeds themeV 2 so the seeded theme holds.
- Dec 14, 2026 (Raj: "fix the review findings"): ui-ux-designer review fixes (agent: `.claude/agents/ui-ux-designer.md`, gitignored).
  `~~d-light-glass.css` §8: Chats/People switch shows only the chosen side navy; pinned Ask bar is 88% glass; duotone icons
  slate ink with a firmer back layer; cards' first action (Apply ↗ / Event page ↗) is the navy primary, "H-1B likely" is a tint;
  your own Ask messages are navy bubbles; content cards solid white (glass stays on bars/menus/overlays).
  New `~~e-review-layout.css` (both themes): Chats/People no longer cut off; heart/reply/copy bar sits next to its bubble;
  phones: message box on its own row above attach/event/mic/Send. src.html Ask: empty result names a chip to drop
  ("Remove “In person” to see more."), no "Is the first one free?" when nothing matched, fallback heading reads
  "Nothing matched, so here’s what’s related". Checked: the bar covers no results at the end of the scroll (only mid-scroll);
  body font IS Plus Jakarta Sans (review was wrong). Not done (needs a decision): phone tab bar (phones navigate via the menu).
  Checks: t428 123/123, dark audits 0/0, light audit only the 7 passport-gradient false positives, contrast 0 both sizes, e2e 32/32.
- **Dec 14, 2026 (Raj): phone tab bar + platform-first Ask Caravan (LIVE: caravan 59bc5db1, Dec 14).** Phones (≤767px) get a
  bottom tab bar `nav.cv-tabs` (Home · Events · Chat · Jobs · Messages) from `cvTabs()` in `spShell`; `cvTabOn()` reads the
  `.ak` section class (#events/#jobs become #ask), Chat = `botOpen()` (the pinned Ask Caravan conversation), Home clears the
  section, Messages has the unread badge. `cvTabsSync` only touches attributes (giUpgrade rewrites icons). The bar hides while
  typing (`html.cv-kb` from visualViewport, or the pinned bar's `ak-kb`). CSS `redesign/~~f-tabbar.css`: `.sp` ends above the
  bar, ✦ fab + header dock hidden on phones, `#ak-gbar` lifted above it, the Messages pane's full-screen min-height cleared.
  Ask Caravan: `cbScan(text)` runs find_events/jobs/listings/places/services before every answer (status "Checking Caravan…"),
  keeps only rows containing the member's words (≤3-letter words whole, fuzzy ≥0.7 only for 5+ letter words, fuzzy retry when
  nothing matched, "under $60" → Market max_price) and adds `<platform_scan>` to `cbIntro()` with `CB_GROUND` rules (closest
  match says what differs, current items first, .edu via ask_school_advisor, no invention, phone: ≤2 follow-ups). Server prompt
  (caravanAgent.ts SYSTEM) has the same platform-first block. t428 now measures the bar from the tab bar's top on phones.
  Checks: t428 123/123, dark audits 0/0, contrast 0 both sizes, e2e 32/32, light audit 7 (passport gradient), preview-site
  62 tests + typecheck. Backup: scratchpad src.pre-tabbar.html.

## Options + Discover tabs (Dec 16, 2026, Raj)
- Phone tab bar is now Home · Discover · Chat · Options · Yours (CV_TABS; unread badge on Chat; Yours = #profile). Desktop dock adds Discover / Options / Yours after Ask. Feed and Ask unchanged.
- OD module in src.html (before `const spView`): spOptionsView() (Housing/Banking/Phone/Insurance/… comparison: guidance panel, category switcher, search #od-q, budget, eligibility pills, cards with Cost & fees / Eligibility / Documents / Student reviews + disclosure, Compare up to 3 as a table) and spDiscoverView() (stage nudge, For your stage, Events, Groups, Walked a similar path). Same data contract as caravan-next /next/chat (Options/Discover).
- Data: SITE().rpc('options_catalog') / rpc('discover_catalog'); own profiles row for budget_range / move_in_month; falls back to OD_SAMPLE (fictional providers, labelled Sample) when there is no client, the function is missing or the catalog is empty. Order = lowest first-year cost; commercial relationship never changes order.
- SQL APPLIED Dec 16, 2026 by Raj in the SQL editor (verified: 7 categories, 15 options, 15 live reviews, 12 events, 7 groups; profiles.budget_range/move_in_month; RLS on; anon can call options_catalog/discover_catalog but not read the tables). Files, in order: supabase/migrations/20261216_options_discover.sql, then 20261216_options_discover_seed.sql. Both are additive and re-runnable. No Worker wiring needed (clients call the RPCs).
- CSS redesign/~~j-options-discover.css (@layer cv-system, --sys-* tokens). Compare bar sits above the Ask Caravan AI bar. Backup backups/src-pre-20261216-options.html. Rollback of the site: `npx wrangler@4 rollback 86d5d594-56b3-472c-ae48-26b253301174` in caravan-site.

## Pass 379 (Dec 16, 2026, Raj) — black and white everywhere (navy retired)
- Raj: change from navy to the black-and-white style of /next/events. Codemod (scratchpad bw/bw.py): every blue/navy/slate/indigo colour (hue 185–300) in redesign/*.css and in src.html <style> blocks + style="" attributes became the gray of the same WCAG luminance (3,634 values, 241 files; contrast unchanged). JS data (school colours, flags, stamps) untouched; status colours keep their hue.
- New last layer `redesign/~~k-black-white.css`: /next tokens for Dark (#08080A + white grid, zinc surfaces, ink #F4F4F5/#A1A1AA, charcoal selected, near-white primary with dark text) and Light (white/zinc, black ink, black primary); system SF font stack as on /next. theme-color #08080A / #F4F4F5.
- Checked signed in at 390px, Dark and Light, on ask/feed/events/jobs/market/food/connect/profile: 0 blue colours on screen, no page errors. Backups: backups/pre-bw-20261216-redesign.tar, backups/src-pre-bw-20261216.html.
- caravan-next: shared spring `apple` 320/28 → 400/34 (mass 0.9) in primitives, MotionProvider and the 5 hardcoded copies; `snap` easing → [0.22, 1, 0.36, 1]. tsc clean, vitest 287/287.
