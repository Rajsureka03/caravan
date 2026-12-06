> **Merged into the main build on Nov 24, 2026** (src.html `<script id="fc-js">` + redesign/70-agecheck.css). This folder is the history; edit the main build, not these files.

# Age check with the camera (experiment, not deployed)

Confirms a new Caravan v2 member is 18+. After "Create account", a 10-second camera check: centre your face,
then two random prompts (blink, turn left, turn right, smile) so a photo can't pass. While the face is held in
the oval, a few frames are run through an on-device age model (@vladmandic/face-api) and the median is used.

- Challenge age: the face scan passes only if the median estimate is 25+ (`CHALLENGE` in facecheck.js).
  Everyone else, or an unclear scan, goes to a photo-ID check (mocked: "Simulate: ID approved").
- The account is only created once 18+ is confirmed. "Cancel sign-up" creates nothing.
- The estimated age is never shown, saved or sent. Kept in the browser: `{ at, method, over18: true }`.

- Face tracking runs on the device (MediaPipe Face Landmarker, loaded from jsDelivr and Google's model bucket).
  No image or face data is saved or sent. Only `{ at, method: 'liveness-v1' }` is kept in the browser
  (localStorage key `caravan2x.facecheck`).
- Passport: "18+ verified ✓" under Status; existing accounts see a "Verify 18+" button there.
- Demo modes: `?facedemo` (passes) and `?facedemo=young` (sent to the photo-ID step).
- Fallbacks: camera blocked, no camera, model didn't load, more than one face, 25-second timeout.

## Why it can't reach the public site
`preview-site/build-site.sh` (run by Deploy Caravan.command) only copies `prototype-v2/index.html`.
Nothing in `experiments/` is read by `build.py` or the deploy.

## Try it
    cd ~/Downloads/"Caravan Prototype"/prototype-v2
    python3 experiments/face-check/build-facecheck.py   # re-run after any normal build; writes experiments/face-check/index.html
    cd experiments/face-check && python3 -m http.server 8790
Open http://localhost:8790/index.html#start in Chrome or Safari and sign up (the camera needs localhost or https).
Add `?facedemo` or `?facedemo=young` (e.g. http://localhost:8790/index.html?facedemo=young#join) for a simulated camera.

## Before shipping for real
- Biometric-privacy consent (Illinois BIPA, Texas, Washington; GDPR for EU students): written notice,
  a retention policy, and an explicit opt-in, even though nothing is stored.
- On-device age models are rough (often off by 5+ years, and less accurate for some groups), hence the 25 buffer.
  For production, use a certified age-estimation vendor (Yoti, Persona, Incode) with ID fallback.
- On-device liveness can be fooled by a replayed video or a deepfake. For ID-level proof, use a vendor
  (Stripe Identity, Persona, Veriff, Onfido) through the Cloudflare Worker.
- Test across skin tones, glasses, head coverings, and low light. Keep the skip path.
