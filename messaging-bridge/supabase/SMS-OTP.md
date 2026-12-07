# SMS one-time codes (not switched on)

Caravan sends phone codes only on WhatsApp today, through the `msg-link` Edge Function and the
`caravan_verify_code` template (category AUTHENTICATION, with a Copy code button, approved Dec 7, 2026).
There is no SMS provider connected, so Supabase phone auth (`signInWithOtp({ phone })`) is off.
Turning SMS on needs a provider (Twilio, MessageBird, Vonage or Textlocal) and costs money per message,
so it stays off until Raj decides otherwise.

## If SMS is switched on: the message template

The last line must be the origin-bound line, so iOS (QuickType "From Messages") and Android Chrome
(WebOTP) fill the code by themselves. Supabase's SMS template variable is `{{ .Code }}`.

```text
Your Caravan code is {{ .Code }}

@caravan.rajsureka03.workers.dev #{{ .Code }}
```

Rules: `@domain` is the site's host only (no https://, no path), then one space and `#code`, as the
final line. The domain must match the page where the code is typed, or autofill won't offer it.

### Where it goes
- Hosted project (javznbuiujiywzavssiw): Supabase Dashboard > Authentication > Templates > SMS message.
  Use the production domain there.
- Local CLI (`supabase/config.toml`): config.toml can only swap a whole value from the environment,
  so keep one template per environment:

```toml
[auth.sms]
enable_signup = true
enable_confirmations = true
template = "env(SMS_OTP_TEMPLATE)"
```

Environment:

| Variable | Production | Staging / preview |
|---|---|---|
| `SMS_OTP_DOMAIN` | `caravan.rajsureka03.workers.dev` | the preview Worker's host |
| `SMS_OTP_TEMPLATE` | `Your Caravan code is {{ .Code }}` + blank line + `@caravan.rajsureka03.workers.dev #{{ .Code }}` | same with the staging host |

If a custom "Send SMS" auth hook is used instead, build the text in the hook as
`` `Your Caravan code is ${code}\n\n@${Deno.env.get('SMS_OTP_DOMAIN')} #${code}` ``.

## Front end
`otp6(id, { sms: true })` in prototype-v2/src.html turns on Android Chrome WebOTP
(`navigator.credentials.get({ otp: { transport: ['sms'] } })`) for that field, with the request aborted
when the field leaves the page. The WhatsApp field leaves it off, since browsers can't read WhatsApp.
