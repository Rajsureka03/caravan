# Caravan Autofill (Chrome extension, Manifest V3)

Carries an application the member prepared in Caravan into the employer's own online form.

- `bridge.js` runs only on https://caravan.rajsureka03.workers.dev. Caravan's page sends one job handoff with
  `window.postMessage({ caravanExt: 1, from: 'page', type: 'handoff', payload })`; the bridge checks it (allowed fields only,
  resume PDF/Word up to 8 MB) and keeps it in `chrome.storage.local` for 24 hours. `ping` → `pong` tells Caravan it's installed.
- `fill.js` runs on https pages (and their frames, so the Greenhouse/Lever form shown inside Caravan too) but does nothing
  unless a saved handoff lists that site. It fills empty fields only, attaches the resume, shows a banner, and keeps filling
  as multi-page forms (Workday) move on. It never presses Submit/Next, never types passwords, never answers voluntary
  demographic, consent, salary or date-of-birth questions, and stops at sign-in pages and CAPTCHAs.
- `popup.html` lists what's waiting and lets the member forget it.

Try it: chrome://extensions → Developer mode → Load unpacked → this folder.
Publish: Chrome Web Store developer account (one-time fee) → zip this folder → new item → single purpose "fill job
applications with details the user prepared in Caravan"; justify the https host access (employers' career sites vary)
and storage; link Caravan's privacy policy.
