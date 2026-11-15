// Caravan Marketplace follow-up agent (Supabase Edge Function, Deno).
//
// Every hour it finds students who viewed a live listing 24 h - 7 days ago but haven't messaged the seller
// (public.market_followup_candidates, see supabase/migrations/20261114_listing_views.sql), asks Claude whether a
// follow-up would genuinely help and, if so, to write one short, friendly message from the facts given, then sends
// it to the student's Caravan inbox from the "Caravan Market" account. Guardrails:
//   * at most one follow-up per listing per student, two per student per day (enforced in SQL);
//   * never for sold/removed listings, the seller themselves, or students who opted out;
//   * Claude may decide to skip; it is told never to pressure, invent facts, or ask for payment.
//
// NOT DEPLOYED. To ship:
//   supabase secrets set ANTHROPIC_API_KEY=... MARKET_BOT_USER_ID=<uuid of the "Caravan Market" auth user>
//   supabase functions deploy market-followups --no-verify-jwt
//   then schedule it hourly (Dashboard > Integrations > Cron, or pg_cron + net.http_post with the service key).
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to Edge Functions automatically.

import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = "claude-opus-5-5";
const TAG = "[[caravan-followup]]";   // the app renders these with "Ask the seller" / "Not interested" / "Stop these"
const MAX_PER_RUN = 40;

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const anthropic = new Anthropic();   // reads ANTHROPIC_API_KEY
const BOT = Deno.env.get("MARKET_BOT_USER_ID")!;

type Candidate = {
  listing_id: string; viewer_id: string; seller_id: string; title: string; price_cents: number; category: string | null;
  details: Record<string, unknown> | null; listed_at: string; first_seen: string; views: number; views_today: number;
};

const DECISION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["send", "message", "reason"],
  properties: {
    send: { type: "boolean", description: "true only if a follow-up would genuinely help this student" },
    message: { type: "string", description: "the follow-up text, or empty when send is false" },
    reason: { type: "string", description: "one short sentence on why it sends or skips (for the team's logs)" },
  },
};

const RULES = `You write follow-up messages for Caravan Marketplace, where international students and immigrants buy and sell used things near campus.
A student looked at a listing a day or more ago and hasn't messaged the seller. Decide whether one short follow-up would genuinely help them, and if so write it.
Rules:
- Use only the facts given. Never invent features, discounts, deadlines or scarcity. Mention a price drop, bundle saving, seller extra, distance or recent interest only if the facts include it.
- Friendly and low-pressure: no "act now", no guilt, no emojis spam. At most 280 characters. Address them by first name.
- End with one easy next step, e.g. offering to ask the seller if it's still available or when they can meet.
- Never ask for or mention payment details; payment happens in person. You may remind them to meet somewhere public.
- Write in English, plus one short greeting in their home language if one is given.
- Skip (send=false) if the facts suggest it isn't useful, e.g. nothing new and the listing is old, or the item looks inappropriate.`;

async function profile(id: string): Promise<{ first: string; homeLang: string | null }> {
  // profiles columns as used by caravan-auth.js: first_name, language (chat language)
  const { data } = await supabase.from("profiles").select("first_name, language").eq("id", id).maybeSingle();
  return { first: String(data?.first_name ?? "there").split(" ")[0] || "there", homeLang: data?.language ?? null };
}

async function decide(c: Candidate, viewer: { first: string; homeLang: string | null }, sellerFirst: string) {
  const d = c.details ?? {};
  const facts = {
    student_first_name: viewer.first,
    student_home_language: viewer.homeLang,
    listing: c.title,
    category: c.category,
    price: `$${(c.price_cents / 100).toFixed(c.price_cents % 100 ? 2 : 0)}`,
    previous_price: (d as { prevPrice?: number }).prevPrice ?? null,
    bundle: (d as { bundle?: unknown }).bundle ?? null,
    seller_first_name: sellerFirst,
    listed_days_ago: Math.round((Date.now() - Date.parse(c.listed_at)) / 864e5),
    viewed_days_ago: Math.round((Date.now() - Date.parse(c.first_seen)) / 864e5),
    total_views: c.views,
    views_last_24h: c.views_today,
  };
  const response = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: DECISION_SCHEMA } },
    messages: [{ role: "user", content: `${RULES}\n\nFacts (JSON):\n${JSON.stringify(facts)}` }],
  });
  if (response.stop_reason === "refusal") return { send: false, message: "", reason: "declined by safety filter" };
  const text = response.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") return { send: false, message: "", reason: "no answer" };
  const out = JSON.parse(text.text) as { send: boolean; message: string; reason: string };
  out.message = String(out.message ?? "").trim().slice(0, 400);
  if (!out.message) out.send = false;
  return out;
}

Deno.serve(async () => {
  const { data, error } = await supabase.rpc("market_followup_candidates", { p_limit: MAX_PER_RUN });
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  const results: Array<{ listing: string; decision: string; reason: string }> = [];
  for (const c of (data ?? []) as Candidate[]) {
    try {
      const [viewer, seller] = await Promise.all([profile(c.viewer_id), profile(c.seller_id)]);
      const out = await decide(c, viewer, seller.first);
      if (out.send) {
        const body = TAG + JSON.stringify({ id: c.listing_id, seller: c.seller_id }) + "\n" + out.message;
        const { error: e } = await supabase.from("messages").insert({ sender_id: BOT, recipient_id: c.viewer_id, body });
        if (e) throw e;
      }
      // Record the decision either way, so nobody is considered twice for the same listing.
      await supabase.from("market_followups").upsert({
        listing_id: c.listing_id, viewer_id: c.viewer_id, decision: out.send ? "sent" : "skipped", reason: out.reason.slice(0, 300),
      });
      results.push({ listing: c.listing_id, decision: out.send ? "sent" : "skipped", reason: out.reason });
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) break;   // try the rest next hour
      results.push({ listing: c.listing_id, decision: "error", reason: e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : String(e) });
    }
  }
  return new Response(JSON.stringify({ checked: results.length, results }), { headers: { "content-type": "application/json" } });
});
