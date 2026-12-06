# Caravan messaging bridge: WhatsApp now, iMessage later

Members can get their Caravan messages on WhatsApp and reply from there. Replies go back into the same Caravan conversation. Apple Messages for Business (iMessage) is written against the same interface but stays off until Apple approves Caravan.

**Status (Dec 5, 2026):**
- **Code:** written and tested offline.
- **SQL:** not applied; waiting for your review.
- **Edge Functions:** not deployed.
- **App section:** behind a switch that is off (`MSGI_ON = false`).
- **Live site:** unchanged until you say so.

## What it can and can't do (platform rules, not choices)

**WhatsApp**
- **Number:** messages come from Caravan's own WhatsApp Business number, not the member's account. Meta has no API to read or sync a person's personal WhatsApp chats.
- **24-hour window:** for 24 hours after a member last messaged the Caravan number, Caravan can send them free-form text. Outside that window, Meta only allows a pre-approved template ("Aditi sent you a message on Caravan: …"). The dispatcher picks the right one automatically.
- **Cost:** Meta charges per conversation (template "utility" conversations, user-initiated "service" conversations). Check current pricing in WhatsApp Manager.
- **Text only:** photos, voice notes and stickers from WhatsApp are not bridged yet. The webhook records them as `unsupported:<type>`.

**iMessage**
- **No public API:** Apple has no public iMessage API. The sanctioned route is Apple Messages for Business, which needs:
  - Apple Business Register approval;
  - a certified Messaging Service Provider (MSP).
- **The member starts the chat:** Apple only gives Caravan an opaque id for each member, never their number or Apple ID.
- **No Mac relay:** a relay script on a Mac would send from someone's personal Apple ID, which breaks Apple's terms at any scale, so it isn't built.

## How it works

```
Caravan member A sends a message ──► public.messages (insert)
                                        │ trigger messages_bridge (never blocks the insert)
                                        ▼
                     recipient B has a connected WhatsApp link?  (and is away from Caravan, unless they chose "every message")
                                        │ yes
                                        ▼
                     public.msg_outbox (queued) ──► msg-bridge-dispatch  (woken right away; cron every 2 min for retries)
                                                        │  free-form text inside 24h, template outside
                                                        ▼
                                   Meta Cloud API  POST /{phone-number-id}/messages
                                                        │
B replies on WhatsApp ──► Meta webhook ──► msg-wa-webhook (HMAC-checked)
                                              ├─ statuses: sent / delivered / read / failed → msg_outbox
                                              └─ message → right Caravan conversation (swipe-reply target, else latest)
                                                           → public.messages (metadata.via = 'whatsapp', not echoed back out)
```

## Files

| Path | What it is |
|---|---|
| `sql/001_messaging_bridge.sql` | The tables, the trigger on `public.messages`, the RPCs, the cron jobs and the vault key. **Not applied.** |
| `supabase/functions/_shared/bridge.ts` | Shared helpers: provider interface, retry and backoff policy, HMAC and constant-time compare, phone validation, code generation. |
| `supabase/functions/_shared/whatsapp.ts` | Meta Cloud API provider: text, template, verification code, mark-as-read, error classification. |
| `supabase/functions/_shared/apple.ts` | Apple Messages for Business adapter. Off; you adapt it to whichever MSP you pick. |
| `supabase/functions/_shared/inbound.ts` | Routes replies into the right conversation. Handles STOP/START, de-duplicates webhook retries. |
| `supabase/functions/msg-link/index.ts` | Used by the app. Link / confirm code / pause / resume / unlink / "away only" mode / status. Needs the member's session. |
| `supabase/functions/msg-wa-webhook/index.ts` | Meta webhook (GET verify, POST messages and statuses). |
| `supabase/functions/msg-bridge-dispatch/index.ts` | Sends the queue. Retries with backoff. |
| `supabase/functions/msg-apple-webhook/index.ts` | Inbound for Apple Messages for Business, including finishing a link by code. Off. |
| `../caravan-site/src/index.ts` | New route `/api/v1/integrations/whatsapp/webhook`. It passes requests straight to `msg-wa-webhook` so Meta can use Caravan's own domain. |
| `../prototype-v2/src.html` (Pass 154) | Settings › **Messaging integrations** and the chat-header badges ("🟢 Connected to WhatsApp", "🔵 Connected to iMessage", "⚠️ Sync paused"). |
| `../prototype-v2/redesign/99zzzzzzzzzzzzzzzzzzzzzzzzzzzzz-msgi.css` | Styles for that section and the badges. |

## Turning it on, in order

1. **Approve and apply the SQL.** Review `sql/001_messaging_bridge.sql`, then ask Claude to apply it (or run it in the Supabase SQL editor). It generates the dispatcher key inside Vault; nobody ever sees it.
2. **Set up Meta.** You do this; Claude never handles these keys.
   1. Meta Business account (verified) → developers.facebook.com → create an app → add **WhatsApp**.
   2. Add and verify Caravan's phone number. Note its **Phone number ID**.
   3. Business Settings → System users → create one → generate a **permanent token** with `whatsapp_business_messaging`.
   4. App settings → Basic → copy the **App secret**.
   5. Pick any long random **verify token**.
3. **Submit two templates** in WhatsApp Manager:
   - **`caravan_new_message`**
     - Category: Utility. Language: English (US).
     - Body: `{{1}} sent you a message on Caravan: "{{2}}" Reply here to answer, or open Caravan.`
   - **`caravan_verify_code`**
     - Category: Authentication, with a copy-code button.
     - The body is Meta's standard text for authentication templates.
4. **Add the Edge Function secrets** (Supabase → Edge Functions → Secrets):
   - **Required:** `WA_PHONE_NUMBER_ID`, `WA_ACCESS_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN`.
   - **Optional:** `WA_GRAPH_VERSION` (default `v21.0`; v17.0 is past Meta's end of life), `WA_TEMPLATE_NEW_MESSAGE`, `WA_TEMPLATE_VERIFY`, `WA_TEMPLATE_LANG`.
5. **Deploy the functions.** Ask Claude, or run:
   ```
   supabase functions deploy msg-link
   supabase functions deploy msg-wa-webhook --no-verify-jwt
   supabase functions deploy msg-bridge-dispatch --no-verify-jwt
   supabase functions deploy msg-apple-webhook --no-verify-jwt
   ```
   The `--no-verify-jwt` functions don't rely on a Supabase session. Instead:
   - `msg-wa-webhook` checks Meta's signature;
   - `msg-bridge-dispatch` checks the Vault key;
   - `msg-apple-webhook` checks the MSP's signature.
6. **Register the webhook** in Meta (WhatsApp → Configuration):
   - Callback URL: `https://caravan.rajsureka03.workers.dev/api/v1/integrations/whatsapp/webhook`. The direct Supabase function URL also works.
   - Verify token: the one you picked in step 2.
   - Subscribe to the **messages** field.
7. **Test with staff only.**
   - In the browser console on caravan, run `localStorage.setItem('cv-msgi','1')` and reload. Settings now shows Messaging integrations.
   - Link your own number, send yourself a Caravan message from a second account, reply on WhatsApp, and check the reply appears in Caravan.
8. **Go live.** Set `MSGI_ON = true` in `src.html` (Pass 154 block), rebuild, then deploy.

**Turning it off at any time:**
- Set `MSGI_ON = false` (the app hides the section and badges).
- Or remove `WA_ACCESS_TOKEN` (the dispatcher marks queued rows `skipped`; Caravan messaging carries on).

## Security and privacy

- **Secrets:** they live only in Supabase Edge Function secrets and Vault. None are in the page or the repo.
- **Webhook authentication:**
  - Every Meta POST is checked against `X-Hub-Signature-256` (HMAC-SHA256 with the app secret, constant-time compare). Anything else gets 401.
  - The verify-token check is constant-time too.
- **Encryption in transit:** every hop is HTTPS (Meta Graph API, Supabase, Cloudflare). Cloudflare and Supabase negotiate TLS 1.3 when the client supports it. Meta's Graph API sets its own TLS policy; we can't force 1.3 on their side.
- **Encryption at rest:** Supabase encrypts its disks.
- **Message text is kept only while delivering:**
  - It's copied into `msg_outbox.body` and cleared as soon as WhatsApp reports *delivered* or *read*, or when sending is given up on.
  - A nightly job clears any leftover text after 1 day and deletes queue rows after 7 days.
- **Phone numbers:**
  - Stored only in `msg_links`, which has RLS on and no client policies.
  - The app only ever sees the last 4 digits, through `msg_bridge_status()` and `msg-link`.
  - Verification codes are stored as `sha256(link id : code)`. They expire after 10 minutes, allow 5 tries, and at most 3 codes are sent per hour.
- **One account per number:** a unique index stops two Caravan accounts linking the same number.
- **Consent:** linking requires ticking the consent box, which records `opted_in_at`. Replying **STOP** pauses forwarding and **START** resumes, as WhatsApp's business policy expects.

## Reliability

- **Retries:** rate limits (429, Meta codes 130429/131056/80007…), 5xx and network errors are retried with exponential backoff and ±20% jitter: about 30s, 1m, 2m, 4m, 8m, then *failed* after 6 attempts.
- **Outside the 24-hour window:** if Meta says the window closed (131047), the message is resent as the template automatically.
- **Undeliverable numbers:** "not on WhatsApp" errors (131026) pause the link and show "⚠️ Sync paused" in the app.
- **No double sends:** two dispatcher runs can't send the same row (`FOR UPDATE SKIP LOCKED`). Rows stuck in *sending* for 10 minutes go back to the queue.
- **Duplicate webhooks:** Meta's retried deliveries are de-duplicated by provider message id.
- **Caravan keeps working regardless:** the trigger swallows its own errors, so a Caravan message is always saved even if the bridge is down. If the app can't reach `msg-link`, the section says so quietly and the badges disappear.

## Apple Messages for Business checklist (later)

1. Apply at Apple Business Register (Messages for Business). You need a D-U-N-S number, brand assets and a support policy.
2. Pick an Apple-certified MSP. Fill in `send()` and `parseInbound()` in `_shared/apple.ts` and the signature header in `msg-apple-webhook` from its docs.
3. Set `APPLE_MFB_ENABLED=true`, `APPLE_MFB_BUSINESS_ID`, `APPLE_MFB_SEND_URL`, `APPLE_MFB_TOKEN`, `APPLE_MFB_WEBHOOK_SECRET`, then deploy `msg-apple-webhook` and point the MSP at it.
4. In Settings, iMessage's Link button opens Apple Messages with "Link my Caravan account: 123456" filled in. The member sends it, and the webhook finishes the link.

## Tested so far (offline)

- **Functions:**
  - TypeScript strict type-check passes.
  - Unit tests pass for phone parsing, backoff timings, HMAC (matches Node's crypto), constant-time compare and code format.
- **App section:** all states checked against a fake backend in a browser:
  - not linked, then the consent error;
  - code sent, then a wrong code ("4 tries left");
  - connected, with the badge "🟢 Connected to WhatsApp";
  - paused, with the badge "⚠️ Sync paused";
  - unlinked (badge gone).
- **Live app with the switch off:** no section, no badges, no page errors on Profile, Messages or Events.

**Not tested yet:** real Meta traffic. That needs steps 1 to 7 above.
