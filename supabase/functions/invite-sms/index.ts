// invite-sms (Pass 231, Dec 8, 2026, Raj): Profile › Settings › Invitations › Text message.
// Sends one invite text from Caravan's number. Caravan's SMS sending is OFF (Twilio not set up), so until the secrets
// TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM exist this answers { ok:false, code:"sms_off" } and the app
// opens the member's own Messages app instead. Signed-in members only; 20 texts a day each; numbers are never stored
// (only a hash in app_invite_log, like email invites).
import { createClient } from "npm:@supabase/supabase-js@2";
const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, x-client-info, apikey, content-type", "content-type": "application/json" };
const j = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: H });
async function sha(t: string) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join(""); }
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: H });
  if (req.method !== "POST") return j({ ok: false, code: "method" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!, svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth = req.headers.get("authorization") || "";
  const user = await createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { authorization: auth } } }).auth.getUser();
  const me = user.data.user; if (!me) return j({ ok: false, code: "not_signed_in" }, 401);
  let b: { to?: string; link?: string; message?: string } = {}; try { b = await req.json(); } catch { return j({ ok: false, code: "bad_request" }, 400); }
  const to = String(b.to || "").replace(/[\s().-]/g, ""), link = String(b.link || "");
  if (!/^\+[1-9]\d{7,14}$/.test(to)) return j({ ok: false, code: "bad_number" }, 400);
  if (!/^https:\/\/[^\s]+$/.test(link) || link.length > 400) return j({ ok: false, code: "bad_link" }, 400);
  const sid = Deno.env.get("TWILIO_ACCOUNT_SID"), tok = Deno.env.get("TWILIO_AUTH_TOKEN"), from = Deno.env.get("TWILIO_FROM");
  if (!sid || !tok || !from) return j({ ok: false, code: "sms_off" });
  const db = createClient(url, svc), since = new Date(Date.now() - 864e5).toISOString(), hash = await sha("sms:" + to);
  const { count } = await db.from("app_invite_log").select("id", { count: "exact", head: true }).eq("sender_id", me.id).like("message_id", "sms:%").gte("sent_at", since);
  if ((count || 0) >= 20) return j({ ok: false, code: "daily_limit" }, 429);
  const text = (String(b.message || "").trim().slice(0, 300) || "Join me on Caravan, the community for international students.") + " " + link;
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, { method: "POST",
    headers: { authorization: "Basic " + btoa(sid + ":" + tok), "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ To: to, From: from, Body: text }) });
  if (!r.ok) return j({ ok: false, code: "send_failed" }, 502);
  const m = await r.json().catch(() => ({}));
  await db.from("app_invite_log").insert({ sender_id: me.id, contact_hash: hash, message_id: "sms:" + (m.sid || "") });
  return j({ ok: true });
});
