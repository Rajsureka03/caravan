// Supabase Edge Function: event-mail (Nov 28, 2026, Raj)
// Emails for Caravan events, sent with Brevo (or Resend):
//   1. Invites: when a member registers for an event, every friend Caravan just invited (public.event_invites) gets an email.
//   2. Reminders: 2 hours before an event a member registered for (or said "I'll go too" to), they get a reminder email.
//
// POST (signed-in member, Authorization: Bearer <their Supabase token>)
//   {action:"invites", event_id}                      -> {sent}   emails this member's not-yet-emailed invites for that event
//   {action:"remind", event:{id,title,start,when,venue,city,url}} -> {ok, remind_at}   queues a reminder
//   {action:"app_invite", to, link, note?}             -> {ok}     emails a friend an invite to Caravan (10/day, same person once a week)
//   {action:"unremind", event_id}                      -> {ok}     member isn't going any more
// POST {action:"due"}  (no sign-in: pg_cron calls it every 10 min) -> {sent}   sends reminders that are due now. Safe to call
//   by anyone: it only ever sends reminders whose time has come, once.
// GET  ?optout=<sha256 of email>  -> "You're unsubscribed" (shared with send-invite: public.invite_optouts)
// GET  ?status=1                  -> {enabled}
//
// Secrets (Project Settings -> Edge Functions -> Secrets):
//   BREVO_API_KEY  (brevo.com -> SMTP & API -> API keys)   or RESEND_API_KEY
//   MAIL_FROM      e.g.  Caravan <rajsureka03@gmail.com>   (with Brevo: a sender you verified in Brevo -> Senders)
//   SITE_URL       optional, default https://caravan.rajsureka03.workers.dev
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
// Deploy with "Enforce JWT verification" OFF (the cron call and the opt-out link have no sign-in; POST checks the member itself).
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const env = (k: string) => Deno.env.get(k) || "";
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const clip = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const SITE = () => env("SITE_URL") || "https://caravan.rajsureka03.workers.dev";
const enabled = () => !!((env("BREVO_API_KEY") || env("RESEND_API_KEY")) && env("MAIL_FROM"));

async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function sender() {
  const m = env("MAIL_FROM").match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].replace(/^"|"$/g, "") || "Caravan", email: m[2] } : { name: "Caravan", email: env("MAIL_FROM").trim() };
}
// Nov 29, 2026: every email carries one-click unsubscribe headers (Gmail/Yahoo sender rules; helps keep mail out of spam)
async function sendMail(to: string, subject: string, text: string, html: string) {
  const unsub = await optLink(to);
  const listHeaders = { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
  if (env("BREVO_API_KEY")) {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", headers: { "api-key": env("BREVO_API_KEY"), "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: sender(), to: [{ email: to }], subject, textContent: text, htmlContent: html, headers: listHeaders, ...(env("MAIL_REPLY_TO") ? { replyTo: { email: env("MAIL_REPLY_TO") } } : {}) }),
    });
    if (!r.ok) throw new Error("brevo " + r.status + " " + (await r.text()).slice(0, 200));
    const j = await r.json().catch(() => ({}));
    return (j && j.messageId) || "";
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("MAIL_FROM"), to, subject, text, html, headers: listHeaders }),
  });
  if (!r.ok) throw new Error("resend " + r.status + " " + (await r.text()).slice(0, 200));
}
async function emailOf(uid: string) {
  const { data } = await admin.auth.admin.getUserById(uid);
  const e = (data?.user?.email || "").toLowerCase();
  if (!e) return null;
  const { data: out } = await admin.from("invite_optouts").select("contact_hash").eq("contact_hash", await sha256(e)).maybeSingle();
  return out ? null : e;
}
async function nameOf(uid: string) {
  const { data } = await admin.from("v2_members").select("data").eq("user_id", uid).maybeSingle();
  const n = clip((data as any)?.data?.account?.name, 60);
  if (n) { const [a, b] = n.split(" "); return b ? `${a} ${b[0]}.` : a; }
  const { data: p } = await admin.from("profiles").select("first_name").eq("id", uid).maybeSingle();
  return clip((p as any)?.first_name, 40) || "A friend";
}
const safeUrl = (u: unknown) => { const s = clip(u, 500); return /^https:\/\//i.test(s) ? s : ""; };
function whenOf(ev: any) {
  if (ev.when) return clip(ev.when, 80);
  const t = Date.parse(ev.start); if (isNaN(t)) return "";
  return new Date(t).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" });
}
function shell(title: string, body: string, optout: string) {
  return `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px 20px;color:#0E1F4D">
<p style="font-size:13px;letter-spacing:.08em;color:#D7262E;font-weight:700;margin:0 0 12px">CARAVAN</p>
<h1 style="font-size:22px;line-height:1.25;margin:0 0 14px">${esc(title)}</h1>${body}
<p style="font-size:12px;color:#667;margin-top:28px;border-top:1px solid #e3e6ee;padding-top:12px">You’re getting this because you have a Caravan account. <a href="${esc(optout)}" style="color:#667">Don’t email me about events</a>.</p></div>`;
}
function eventBlock(ev: any) {
  const u = safeUrl(ev.url), where = [ev.venue, ev.city].map((x: unknown) => clip(x, 120)).filter(Boolean).join(" · ");
  return `<div style="border:1.5px solid #e3e6ee;border-radius:12px;padding:14px 16px;margin:0 0 16px"><b style="font-size:16px">${esc(clip(ev.title, 140))}</b>
<div style="font-size:14px;color:#445;margin-top:4px">${esc(whenOf(ev))}${where ? "<br>" + esc(where) : ""}</div></div>
<p style="margin:0 0 8px">${u ? `<a href="${esc(u)}" style="display:inline-block;background:#D7262E;color:#fff;text-decoration:none;padding:10px 16px;border-radius:999px;font-weight:700">See the event</a>&nbsp; ` : ""}<a href="${esc(SITE())}/#events" style="color:#1F3D8C">Open Caravan</a></p>`;
}
const optLink = async (email: string) => `${env("SUPABASE_URL")}/functions/v1/event-mail?optout=${await sha256(email)}`;

async function sendInvites(uid: string, eventId: string) {
  const since = new Date(Date.now() - 3 * 3600e3).toISOString();
  const { data: rows } = await admin.from("event_invites").select("id, recipient_id, event, note").eq("sender_id", uid).eq("event_id", eventId)
    .is("emailed_at", null).gt("created_at", since).limit(100);
  if (!rows || !rows.length) return 0;
  const from = await nameOf(uid);
  let sent = 0;
  for (const r of rows as any[]) {
    const to = await emailOf(r.recipient_id);
    await admin.from("event_invites").update({ emailed_at: new Date().toISOString() }).eq("id", r.id);   // mark first: never double-send
    if (!to) continue;
    const ev = r.event || {}, title = `${from} is going to ${clip(ev.title, 90)}`;
    const note = clip(r.note, 200) || `${from} registered and is going. Come along?`;
    const text = `${note}\n\n${clip(ev.title, 140)}\n${whenOf(ev)}${ev.venue ? "\n" + clip(ev.venue, 140) : ""}\n\n${safeUrl(ev.url) ? "See the event: " + safeUrl(ev.url) + "\n" : ""}Say you'll go too in Caravan: ${SITE()}/#events\n\nDon't email me about events: ${await optLink(to)}`;
    try { await sendMail(to, title, text, shell(title, `<p style="font-size:15px;margin:0 0 14px">${esc(note)}</p>${eventBlock(ev)}<p style="font-size:14px;color:#445">Tap the bell in Caravan to say you’ll go too, and you’ll get a reminder 2 hours before it starts.</p>`, await optLink(to))); sent++; }
    catch (e) { console.error("invite mail", String(e)); }
  }
  return sent;
}

async function sendDue() {
  const now = new Date().toISOString(), soon = new Date(Date.now() - 6 * 3600e3).toISOString();
  const { data: rows } = await admin.from("event_reminders").select("user_id, event_id, event, remind_at").is("sent_at", null)
    .lte("remind_at", now).gt("remind_at", soon).order("remind_at").limit(200);
  let sent = 0;
  for (const r of (rows || []) as any[]) {
    const { data: claimed } = await admin.from("event_reminders").update({ sent_at: new Date().toISOString() })
      .eq("user_id", r.user_id).eq("event_id", r.event_id).is("sent_at", null).select("event_id");   // claim it: one send even if two crons overlap
    if (!claimed || !claimed.length) continue;
    const to = await emailOf(r.user_id); if (!to) continue;
    const ev = r.event || {}, title = `Starting soon: ${clip(ev.title, 100)}`;
    const text = `Reminder: ${clip(ev.title, 140)} starts in about 2 hours.\n${whenOf(ev)}${ev.venue ? "\n" + clip(ev.venue, 140) : ""}\n\n${safeUrl(ev.url) ? "Event page: " + safeUrl(ev.url) + "\n" : ""}Check in on Caravan when you arrive to collect your passport stamp: ${SITE()}/#passport\n\nDon't email me about events: ${await optLink(to)}`;
    try { await sendMail(to, title, text, shell(title, `<p style="font-size:15px;margin:0 0 14px">Your event starts in about 2 hours.</p>${eventBlock(ev)}<p style="font-size:14px;color:#445">Check in on Caravan when you arrive to collect your passport stamp.</p>`, await optLink(to))); sent++; }
    catch (e) { console.error("reminder mail", String(e)); await admin.from("event_reminders").update({ sent_at: null }).eq("user_id", r.user_id).eq("event_id", r.event_id); }
  }
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  if (req.method === "GET") {
    if (url.searchParams.has("status")) return json({ enabled: enabled() });
    if (url.searchParams.has("mailcheck")) {   // Nov 29, 2026: team-only delivery check (uses the deals feed key as the password)
      const { data: cfg } = await admin.from("deal_feed_config").select("token").eq("id", 1).maybeSingle();
      if (!cfg?.token || url.searchParams.get("mailcheck") !== cfg.token) return json({ code: "forbidden" }, 403);
      const { data: rows } = await admin.from("app_invite_log").select("id, sent_at, message_id").order("sent_at", { ascending: false }).limit(10);
      const out = [];
      for (const r of (rows || []) as any[]) {
        let events: unknown = null;
        if (r.message_id && env("BREVO_API_KEY")) {
          const e = await fetch("https://api.brevo.com/v3/smtp/statistics/events?limit=20&messageId=" + encodeURIComponent(r.message_id), { headers: { "api-key": env("BREVO_API_KEY"), accept: "application/json" } });
          const ej = await e.json().catch(() => ({}));
          events = e.ok ? (ej.events || []).map((x: any) => ({ event: x.event, date: x.date, reason: x.reason || "" })) : { error: e.status, message: String(ej.message || "").slice(0, 160) };
        }
        out.push({ id: r.id, sent_at: r.sent_at, tracked: !!r.message_id, events });
      }
      const em = clip(url.searchParams.get("email"), 200).toLowerCase();   // optional: all recent mail events for one address
      let byEmail: unknown = null;
      if (em && env("BREVO_API_KEY")) { const e = await fetch("https://api.brevo.com/v3/smtp/statistics/events?limit=30&days=7&email=" + encodeURIComponent(em), { headers: { "api-key": env("BREVO_API_KEY"), accept: "application/json" } }); const ej = await e.json().catch(() => ({})); byEmail = e.ok ? (ej.events || []).map((x: any) => ({ event: x.event, date: x.date, subject: x.subject || "", reason: x.reason || "" })) : { error: e.status, message: String(ej.message || "").slice(0, 160) }; }
      return json({ invites: out, byEmail, from: sender().email.replace(/^(.).*(@.*)$/, "$1•••$2") });
    }
    const h = (url.searchParams.get("optout") || "").replace(/[^a-f0-9]/g, "");
    if (h.length === 64) await admin.from("invite_optouts").upsert({ contact_hash: h });
    return new Response("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><body style='font-family:system-ui;max-width:480px;margin:60px auto;padding:0 16px'><h1>You’re unsubscribed</h1><p>Caravan won’t email you about events or invites any more.</p>", { headers: { "content-type": "text/html; charset=utf-8" } });
  }
  if (req.method !== "POST") return json({ code: "bad_request" }, 405);
  if (url.searchParams.has("optout")) {   // one-click unsubscribe from the mail app (RFC 8058: POST List-Unsubscribe=One-Click)
    const h = (url.searchParams.get("optout") || "").replace(/[^a-f0-9]/g, "");
    if (h.length === 64) await admin.from("invite_optouts").upsert({ contact_hash: h });
    return new Response("ok", { headers: cors });
  }
  const body = await req.json().catch(() => ({}));
  try {
    if (body.action === "due") return json({ sent: enabled() ? await sendDue() : 0, enabled: enabled() });

    const userClient = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ code: "not_signed_in" }, 401);

    if (body.action === "remind") {
      const e = body.event || {}, id = clip(e.id, 200), title = clip(e.title, 140), start = Date.parse(e.start);
      if (!id || !title || isNaN(start)) return json({ code: "bad_event" }, 400);
      if (start < Date.now()) return json({ ok: false, code: "past" });
      const remind_at = new Date(Math.max(Date.now() + 60e3, start - 2 * 3600e3)).toISOString();
      const ev = { title, start: clip(e.start, 40), when: clip(e.when, 80), venue: clip(e.venue, 140), city: clip(e.city, 80), url: safeUrl(e.url) };
      const { count } = await admin.from("event_reminders").select("event_id", { count: "exact", head: true }).eq("user_id", user.id).is("sent_at", null);
      if ((count || 0) >= 60) return json({ code: "too_many" }, 429);
      const { error } = await admin.from("event_reminders").upsert({ user_id: user.id, event_id: id, event: ev, remind_at, sent_at: null });
      if (error) throw error;
      return json({ ok: true, remind_at, enabled: enabled() });
    }
    if (body.action === "unremind") {
      await admin.from("event_reminders").delete().eq("user_id", user.id).eq("event_id", clip(body.event_id, 200)).is("sent_at", null);
      return json({ ok: true });
    }
    if (body.action === "app_invite") {   // Nov 29, 2026: "Invite by email" on the profile, sent by Caravan (max 10 a day, same person once a week)
      if (!enabled()) return json({ code: "not_configured" });
      const to = clip(body.to, 200).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(to)) return json({ code: "bad_email" }, 400);
      if (to === (user.email || "").toLowerCase()) return json({ code: "own_email" }, 400);
      const link = safeUrl(body.link);
      if (!link || !link.startsWith(SITE())) return json({ code: "bad_link" }, 400);
      const h = await sha256(to);
      const { data: out } = await admin.from("invite_optouts").select("contact_hash").eq("contact_hash", h).maybeSingle();
      if (out) return json({ code: "opted_out" });
      const { count: today } = await admin.from("app_invite_log").select("id", { count: "exact", head: true }).eq("sender_id", user.id).gt("sent_at", new Date(Date.now() - 864e5).toISOString());
      if ((today || 0) >= 10) return json({ code: "daily_limit" }, 429);
      const { count: again } = await admin.from("app_invite_log").select("id", { count: "exact", head: true }).eq("contact_hash", h).eq("sender_id", user.id).gt("sent_at", new Date(Date.now() - 7 * 864e5).toISOString());
      if ((again || 0) > 0) return json({ code: "already_invited" }, 429);
      const from = await nameOf(user.id), note = clip(body.note, 300);
      const title = `${from} invited you to Caravan`;
      const text = `${note || from + " is on Caravan, the app for international students to find events, people from home, jobs that sponsor visas and student deals."}\n\nJoin here: ${link}\n\nDon't email me about Caravan: ${await optLink(to)}`;
      const html = shell(title, `<p style="font-size:15px;margin:0 0 14px">${esc(note || from + " is on Caravan, the app for international students to find events, people from home, jobs that sponsor visas and student deals.")}</p><p style="margin:0 0 8px"><a href="${esc(link)}" style="display:inline-block;background:#D7262E;color:#fff;text-decoration:none;padding:10px 16px;border-radius:999px;font-weight:700">Join Caravan</a></p>`, await optLink(to))
        .replace("You’re getting this because you have a Caravan account. ", `You’re getting this because ${esc(from)} invited you. `).replace("Don’t email me about events", "Don’t email me about Caravan");
      const { data: logRow } = await admin.from("app_invite_log").insert({ sender_id: user.id, contact_hash: h }).select("id").single();
      try { const mid = await sendMail(to, title, text, html); if (logRow && mid) await admin.from("app_invite_log").update({ message_id: mid }).eq("id", logRow.id); console.log("app invite accepted by mail service"); }
      catch (e) { console.error("app invite", String(e)); return json({ code: "send_failed" }, 502); }
      return json({ ok: true });
    }
    if (body.action === "invites") {
      if (!enabled()) return json({ sent: 0, code: "not_configured" });
      return json({ sent: await sendInvites(user.id, clip(body.event_id, 200)) });
    }
    return json({ code: "bad_request" }, 400);
  } catch (e) {
    console.error("event-mail", String(e));
    return json({ code: "server_error" }, 500);
  }
});
