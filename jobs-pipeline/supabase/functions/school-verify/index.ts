// Supabase Edge Function: school-verify
// POST {action:"send", email}  -> checks the address is at the student's school domain, emails a one-time link
// GET  ?token=...              -> confirms the link and grants the Verified badge
// Secrets to set (Project Settings -> Edge Functions -> Secrets):
//   RESEND_API_KEY   (or swap sendEmail() for Postmark/SendGrid)
//   MAIL_FROM        e.g. "Caravan <verify@caravan.app>"  (a domain you own and have verified with the email service)
//   APP_URL          e.g. "https://caravan.app"           (where to send students after confirming)
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import { createClient } from "jsr:@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const atDomain = (email: string, domain: string) => {
  const d = email.split("@")[1] || "";
  return !!domain && (d === domain || d.endsWith("." + domain));
};

async function sendEmail(to: string, link: string, school: string) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: Deno.env.get("MAIL_FROM"), to, subject: "Confirm your school email for Caravan",
      text: `Open this link to confirm you're a student at ${school}:\n\n${link}\n\nThe link works once and expires in 24 hours. If you didn't ask for this, ignore this email.`,
    }),
  });
  if (!r.ok) throw new Error("email_failed");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);

  // Step 2: the student opens the link from their school inbox.
  if (req.method === "GET") {
    const token = url.searchParams.get("token") || "";
    const app = Deno.env.get("APP_URL") || "/";
    const { data: t } = await admin.from("school_email_tokens").select("*").eq("token_hash", await sha256(token)).maybeSingle();
    if (!t || t.used_at || new Date(t.expires_at) < new Date()) return Response.redirect(`${app}?verify=expired`, 302);
    await admin.from("school_email_tokens").update({ used_at: new Date().toISOString() }).eq("token_hash", t.token_hash);
    await admin.from("profiles").update({ verified_school_unitid: t.school_unitid, verified_at: new Date().toISOString() })
      .eq("id", t.user_id).eq("school_unitid", t.school_unitid);
    return Response.redirect(`${app}?verify=ok`, 302);
  }

  // Step 1: a signed-in student asks for a link.
  const auth = req.headers.get("Authorization") || "";
  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "not_signed_in" }, 401);

  const { email } = await req.json().catch(() => ({ email: "" }));
  const addr = String(email || "").trim().toLowerCase();
  const { data: prof } = await admin.from("profiles").select("school_unitid").eq("id", user.id).maybeSingle();
  if (!prof?.school_unitid) return json({ error: "no_school" }, 400);
  const { data: school } = await admin.from("schools").select("name, domain").eq("unitid", prof.school_unitid).single();
  if (!atDomain(addr, school.domain)) return json({ error: "wrong_domain", domain: school.domain }, 400);

  // Simple rate limit: at most 3 links per student per hour.
  const since = new Date(Date.now() - 3600e3).toISOString();
  const { count } = await admin.from("school_email_tokens").select("*", { count: "exact", head: true })
    .eq("user_id", user.id).gt("expires_at", new Date(Date.parse(since) + 24 * 3600e3).toISOString());
  if ((count || 0) >= 3) return json({ error: "too_many" }, 429);

  const token = crypto.randomUUID() + crypto.randomUUID();
  await admin.from("school_email_tokens").insert({
    token_hash: await sha256(token), user_id: user.id, school_unitid: prof.school_unitid, email: addr,
    expires_at: new Date(Date.now() + 24 * 3600e3).toISOString(),
  });
  const link = `${Deno.env.get("SUPABASE_URL")}/functions/v1/school-verify?token=${token}`;
  try { await sendEmail(addr, link, school.name); } catch { return json({ error: "email_failed" }, 502); }
  return json({ sent: true });
});
