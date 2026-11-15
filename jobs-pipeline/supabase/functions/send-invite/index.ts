// Supabase Edge Function: send-invite
// Caravan sends a student's friend invite itself, to the friend's UNIVERSITY email, using Resend.
// POST {contact, code?, note?}   signed-in students only. `code` = the invite the card already created.
// GET  ?optout=<fingerprint>     the "don't send me Caravan invites" link in every email.
// Deploy with "Enforce JWT verification" OFF (the opt-out link must work without an account; POST checks the student itself).
// Secrets (Edge Functions -> Secrets):
//   SITE_URL             https://creative-fox-07a68f.netlify.app  (or your own domain later)
//   RESEND_API_KEY       from resend.com (with your domain verified there)
//   MAIL_FROM            e.g. "Caravan <invites@yourdomain.com>"
//   MAIL_POSTAL_ADDRESS  a mailing address for the footer (U.S. law requires one in this kind of email; a P.O. box is fine)
// Without these it answers {code:"not_configured"} and the page lets the student send it from their own email instead.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const env = (k: string) => Deno.env.get(k) || "";
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The friend's school from their email domain (or a parent domain), using Caravan's official school list.
async function schoolFor(email: string) {
  const dom = email.split("@")[1] || "";
  const parts = dom.split(".");
  const candidates: string[] = [];
  for (let i = 0; i < parts.length - 1; i++) candidates.push(parts.slice(i).join("."));
  if (!candidates.length) return { ok: false, name: "" };
  const { data } = await admin.from("schools").select("name, domain").in("domain", candidates).limit(5);
  const hit = (data || []).sort((a, b) => b.domain.length - a.domain.length)[0];
  return { ok: !!hit || /\.edu$/.test(dom), name: hit ? String(hit.name).replace(/ \([^)]*\)$/, "") : "" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);

  if (req.method === "GET") {
    const h = (url.searchParams.get("optout") || "").replace(/[^a-f0-9]/g, "");
    if (h.length === 64) await admin.from("invite_optouts").upsert({ contact_hash: h });
    return new Response("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><body style='font-family:system-ui;max-width:480px;margin:60px auto;padding:0 16px'><h1>You’re unsubscribed</h1><p>You won’t get any more Caravan invites at this address.</p></body>", { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }

  const userClient = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ code: "not_signed_in", message: "Log in to invite friends." }, 401);

  if (!(env("RESEND_API_KEY") && env("MAIL_FROM") && env("MAIL_POSTAL_ADDRESS") && env("SITE_URL"))) return json({ code: "not_configured" });

  const body = await req.json().catch(() => ({}));
  const to = String(body.contact || "").trim().toLowerCase().slice(0, 200);
  const note = String(body.note || "").replace(/\s+\n/g, "\n").trim().slice(0, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json({ code: "bad_contact", message: "That email doesn’t look right." }, 400);
  const friend = await schoolFor(to);
  if (!friend.ok) return json({ code: "not_university", message: "Caravan only sends invites to university email addresses (like name@gatech.edu)." }, 400);

  const hash = await sha256(to);
  const { data: out } = await admin.from("invite_optouts").select("contact_hash").eq("contact_hash", hash).maybeSingle();
  if (out) return json({ code: "opted_out", message: "This person has asked not to get Caravan invites." });

  // Use the invite the card already created, if it's this student's and for this address.
  let code = String(body.code || "").replace(/[^a-z0-9]/gi, "").slice(0, 40);
  if (code) {
    const { data: inv } = await admin.from("invites").select("code").eq("code", code).eq("inviter_id", user.id).eq("contact_hash", hash).maybeSingle();
    if (!inv) code = "";
  }
  // One email to the same person per week, from anyone (other than this same invite).
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data: recent } = await admin.from("invites").select("code").eq("contact_hash", hash).gt("created_at", since).neq("code", code || "-").limit(1);
  if (recent && recent.length) return json({ code: "recent", message: "This person already got a Caravan invite in the last week." });
  if (!code) {
    const { data, error } = await userClient.rpc("create_invite", { p_channel: "email", p_contact: to });
    if (error) return json({ code: "bad_contact", message: /too_many/.test(error.message) ? "You’ve sent a lot of invites today. Try again tomorrow." : "Caravan only sends invites to university email addresses." }, 400);
    code = data;
  }

  // Personalise from the student's own profile.
  const { data: me } = await admin.from("profiles").select("first_name, last_name, segment, school, major, country").eq("id", user.id).maybeSingle();
  const first = me?.first_name || "A friend";
  const full = [me?.first_name, me?.last_name].filter(Boolean).join(" ") || first;
  const same = !!(me?.school && friend.name && me.school.toLowerCase() === friend.name.toLowerCase());
  const who: string[] = [];
  if (me?.school) who.push(`${first} is ${me.segment ? (me.segment === "incoming" ? "an incoming" : me.segment === "current" ? "a current" : "a prospective") + " student" : "a student"} at ${me.school}${me?.major ? `, studying ${me.major}` : ""}`);
  if (me?.country) who.push(`originally from ${me.country}`);
  const why = same ? `Since you’re at ${friend.name} too, ${first} thought you’d like to join.` : friend.name ? `${first} thought you’d find it useful at ${friend.name}.` : `${first} thought you’d find it useful.`;
  const link = `${env("SITE_URL").replace(/\/$/, "")}/?invite=${code}`;
  const optout = `${env("SUPABASE_URL")}/functions/v1/send-invite?optout=${hash}`;
  const subject = same ? `${first} invited you to Caravan, for international students at ${friend.name}` : `${first} invited you to Caravan, a community for international students`;
  const perks = [
    "Meet international students at your school, and others from your home country, before and after you arrive",
    "Discover campus and community events, from cultural celebrations to career fairs",
    "Browse internships and new-grad jobs, with a clear flag on the ones whose postings say they sponsor visas",
    "Get answers about campus life, housing and student services, drawn from official school sources",
  ];
  const intro = `${full} invited you to Caravan, a community built for international students.`;
  const about = (who.length ? who.join(", ") + ". " : "") + why;
  const footer = `You got this email because ${full} entered your address on Caravan to invite you. Don’t want Caravan invites?`;

  const text = [
    intro, "",
    ...(note ? [`A note from ${first}:`, note, ""] : []),
    about, "",
    "On Caravan you can:", ...perks.map((p) => "• " + p), "",
    `Join through ${first}’s link and you’ll be connected as friends:`, link, "",
    "— The Caravan team", "",
    `${footer} ${optout}`, env("MAIL_POSTAL_ADDRESS"),
  ].join("\n");
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:560px;color:#13261F;font-size:15px;line-height:1.55">
<p style="font-size:17px"><strong>${esc(intro)}</strong></p>
${note ? `<div style="border-left:3px solid #F0B24A;padding:6px 12px;margin:12px 0;background:#FBF6EC"><div style="font-size:13px;color:#5C3F0B">A note from ${esc(first)}</div>${esc(note).replace(/\n/g, "<br>")}</div>` : ""}
<p>${esc(about)}</p>
<p style="margin-bottom:4px">On Caravan you can:</p>
<ul style="margin-top:0;padding-left:20px">${perks.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
<p><a href="${esc(link)}" style="display:inline-block;padding:12px 18px;background:#0E5A4A;color:#fff;border-radius:10px;text-decoration:none;font-weight:600">Join ${esc(first)} on Caravan</a></p>
<p style="font-size:13px;color:#4A5F57">Joining through this link connects you with ${esc(first)} as friends.</p>
<p>— The Caravan team</p>
<hr style="border:0;border-top:1px solid #DCE4DF;margin:20px 0">
<p style="font-size:12px;color:#667">${esc(footer)} <a href="${esc(optout)}">Don’t send me Caravan invites</a>.<br>${esc(env("MAIL_POSTAL_ADDRESS"))}</p></div>`;

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("MAIL_FROM"), to, subject, text, html }),
  });
  if (!r.ok) return json({ code: "send_failed", message: "Caravan couldn’t send the email right now. Try again, or send it from your own email below." }, 502);
  return json({ sent: true, code });
});
