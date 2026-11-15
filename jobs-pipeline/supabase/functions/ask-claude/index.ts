// Supabase Edge Function: ask-claude
// Lets signed-in Caravan students use Claude for resume reading, the job agent and Ask Caravan on the live site.
// Secrets (Edge Functions -> Secrets):
//   ANTHROPIC_API_KEY   from console.anthropic.com (never put this in the website)
//   CLAUDE_MODEL        optional, default "claude-sonnet-5-5"
//   DAILY_LIMIT         optional, requests per student per day, default 30
//   TRANSLATE_MODEL     optional, model for translating Caravan's page text, default "claude-haiku-5-5"
//   TRANSLATE_DAILY_LIMIT optional, translation batches per student per day, default 300 (shared cache: most text is translated once)
//   WEB_MAX_SEARCHES    optional, web searches per Ask Caravan question, default 5 (each search costs about $0.01)
// Ask Caravan sends { web: {...} }: Claude searches the web live (school's official sites first, then U.S. government
// sites, then what students commonly say) and the answer comes back in two labeled parts with their sources.
// Web search must be allowed for the API key's organization in the Claude Console.
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const MAX_PROMPT = 60000;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ code: "bad_request" }, 405);

  // 1. Only signed-in students.
  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ code: "not_signed_in", message: "Log in to use this." }, 401);

  const body = await req.json().catch(() => ({}));
  if (body.web && typeof body.web === "object") return webAnswer(user.id, body.web);
  if (body.translate && typeof body.translate === "object") return translateUi(user.id, body.translate);

  // 2. Input: a prompt string, or [{role, content}] ending with the user.
  let messages: { role: string; content: string }[] = [];
  if (typeof body.input === "string") messages = [{ role: "user", content: body.input }];
  else if (Array.isArray(body.input)) messages = body.input.filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string");
  const size = messages.reduce((n, m) => n + m.content.length, 0);
  if (!messages.length || messages[messages.length - 1].role !== "user") return json({ code: "bad_request", message: "Empty request." }, 400);
  if (size > MAX_PROMPT) return json({ code: "too_large", message: "That's too much text." }, 413);

  // 3. Per-student daily limit, so nobody can run up the bill.
  if (!(await spend(user.id))) return json({ code: "rate_limited", message: "Daily limit reached. Try again tomorrow." }, 429);

  // 4. Ask Claude.
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("CLAUDE_MODEL") || "claude-sonnet-5-5",
      max_tokens: Math.min(Number(body.maxTokens) || 4000, 8000),
      system: typeof body.system === "string" ? body.system.slice(0, 4000) : undefined,
      messages,
    }),
  });
  if (r.status === 429) return json({ code: "rate_limited", message: "Busy right now. Try again in a minute." }, 429);
  if (!r.ok) return json({ code: "upstream_error", message: "Claude couldn't answer right now." }, 502);
  const d = await r.json();
  const text = (d.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  return json({ text, truncated: d.stop_reason === "max_tokens" });
});

// Per-student daily limit (shared by everything that calls Claude).
async function spend(userId: string): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10);
  const limit = Number(Deno.env.get("DAILY_LIMIT") || 30);
  const { data: use } = await admin.from("ai_usage").select("count").eq("user_id", userId).eq("day", day).maybeSingle();
  if ((use?.count || 0) >= limit) return false;
  await admin.from("ai_usage").upsert({ user_id: userId, day, count: (use?.count || 0) + 1 });
  return true;
}

// ---------- Ask Caravan: live web search ----------
const GOV = ["studyinthestates.dhs.gov", "ice.gov", "uscis.gov", "travel.state.gov", "cbp.gov", "ssa.gov", "irs.gov", "fmjfee.com"];
const clean = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");

function webSystem(school: string, domains: string[], language: string): string {
  return [
    "You are Caravan's assistant for international students. Students can ask you anything. Answer every question helpfully, and make the answer as specific to this student as you can (their school, student type, home country, degree, major, class year and interests are given with the question).",
    "For anything about their school, U.S. immigration (visas, I-20, SEVIS, OPT/CPT, travel), work, taxes, Social Security, health insurance, housing or campus life, search the web first, in this order:",
    `1. ${school}'s official websites. Use site: searches on these domains: ${domains.join(", ") || "the school's own .edu site"}. Prefer the international student office and the office that owns the topic.`,
    `2. U.S. government websites (${GOV.slice(0, 7).join(", ")}) for visas, work permission (CPT/OPT), SEVIS, Social Security numbers and taxes.`,
    "3. The wider web for what students commonly say: student forums (for example Reddit and College Confidential), student newspapers and international student blogs.",
    "For general questions (everyday life, cooking, culture, study skills, careers, coding, anything else), search only if it helps.",
    "Write the parts that apply, each starting with its marker alone on a line, in this order:",
    "[[OFFICIAL]]",
    `What official sources say (${school}'s own sites and U.S. government sites). Be specific: which office, steps, deadlines, costs. Only from your search results. Leave this part out if no official source covers the question.`,
    "[[STUDENTS]]",
    "The 2 to 4 most common answers or tips from students and other non-official sources, most common first, saying how widely each was repeated. Only from your search results. Leave this part out if you found nothing useful.",
    "[[GENERAL]]",
    "A helpful answer from your own knowledge, tailored to this student. Use it for general questions, and to fill in what the official sources don't cover. Don't present it as official policy, and don't invent specific numbers, deadlines, office hours, fees or links. For visas, immigration status or school rules, add one sentence telling them to confirm with the school's international student office.",
    "Rules:",
    "- Never name or quote individual students, usernames or personal email addresses.",
    "- If students and official sources disagree, follow the official source and say that students' experiences differ.",
    "- Plain language. Short paragraphs or lines starting with \"- \". No headings or bold besides the markers. Under 300 words in total.",
    `- Write everything in ${language}. Keep page titles, office names and U.S. document names (I-20, F-1, OPT) as they appear on the source.`,
  ].join("\n");
}

// Turns Claude's content blocks into the two parts, each with the pages it cited.
// deno-lint-ignore no-explicit-any
function splitParts(content: any[]) {
  const parts: Record<string, { text: string; sources: { url: string; title: string }[] }> = {
    official: { text: "", sources: [] }, students: { text: "", sources: [] }, general: { text: "", sources: [] },
  };
  let cur = "official";
  const searched: string[] = [];
  for (const b of content || []) {
    if (b.type === "server_tool_use" && b.input && b.input.query) searched.push(String(b.input.query));
    if (b.type !== "text") continue;
    let t = String(b.text || "");
    const pieces = t.split(/\[\[(OFFICIAL|STUDENTS|GENERAL)\]\]/);
    // pieces: [before, MARK, after, MARK, after...]
    for (let i = 0; i < pieces.length; i++) {
      if (i % 2 === 1) { cur = pieces[i] === "STUDENTS" ? "students" : pieces[i] === "GENERAL" ? "general" : "official"; continue; }
      parts[cur].text += pieces[i];
    }
    for (const c of b.citations || []) {
      if (!c || !c.url) continue;
      const list = parts[cur].sources;
      if (!list.some((x) => x.url === c.url)) list.push({ url: String(c.url), title: String(c.title || c.url) });
    }
  }
  for (const k of Object.keys(parts)) parts[k].text = parts[k].text.replace(/\*\*/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return { official: parts.official, students: parts.students, general: parts.general, searched };
}

// deno-lint-ignore no-explicit-any
async function webAnswer(userId: string, w: any): Promise<Response> {
  const question = clean(w.question, 1500);
  const school = clean(w.school, 200);
  const language = /^[\p{L} ()-]{2,40}$/u.test(clean(w.language, 40)) ? clean(w.language, 40) : "English";
  if (!question || !school) return json({ code: "bad_request", message: "Empty request." }, 400);
  const domains = (Array.isArray(w.domains) ? w.domains : []).map((d: unknown) => clean(d, 80).toLowerCase())
    .filter((d: string) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)).slice(0, 12);
  const p = w.profile || {};
  const about = [
    p.student_type ? `Student type: ${clean(p.student_type, 30)}` : "", p.country ? `Home country: ${clean(p.country, 80)}` : "",
    p.degree ? `Degree: ${clean(p.degree, 60)}` : "", p.major ? `Major: ${clean(p.major, 120)}` : "",
    p.field ? `Field of interest: ${clean(p.field, 120)}` : "", p.grad_year ? `Class of ${clean(p.grad_year, 10)}` : "",
    p.own_school && p.own_school !== school ? `Their own school: ${clean(p.own_school, 200)}` : "",
    Array.isArray(p.interests) && p.interests.length ? `Interests: ${p.interests.slice(0, 8).map((x: unknown) => clean(x, 40)).filter(Boolean).join(", ")}` : "",
  ].filter(Boolean).join("; ");
  if (!(await spend(userId))) return json({ code: "rate_limited", message: "Daily limit reached. Try again tomorrow." }, 429);

  // deno-lint-ignore no-explicit-any
  const messages: any[] = [];
  for (const m of (Array.isArray(w.history) ? w.history : []).slice(-6)) {
    if (m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim()) {
      if (messages.length && messages[messages.length - 1].role === m.role) continue;   // roles must alternate
      if (!messages.length && m.role !== "user") continue;
      messages.push({ role: m.role, content: clean(m.content, 2000) });
    }
  }
  if (messages.length && messages[messages.length - 1].role === "user") messages.pop();
  messages.push({ role: "user", content: `School: ${school}${about ? "\n" + about : ""}\n\nQuestion: ${question}` });

  const maxUses = Math.min(Math.max(Number(Deno.env.get("WEB_MAX_SEARCHES") || 5), 1), 10);
  // deno-lint-ignore no-explicit-any
  let content: any[] = [];
  let searches = 0;
  for (let turn = 0; turn < 3; turn++) {   // the API may pause a long search turn; continue it
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("CLAUDE_MODEL") || "claude-sonnet-5-5",
        max_tokens: 2500,
        system: webSystem(school, domains, language),
        tools: [{ type: "web_search_20250305", name: "web_search", max_uses: maxUses }],
        messages: turn === 0 ? messages : messages.concat([{ role: "assistant", content }]),
      }),
    });
    if (r.status === 429) return json({ code: "rate_limited", message: "Busy right now. Try again in a minute." }, 429);
    if (!r.ok) {
      const err = await r.text().catch(() => "");
      console.error("web answer failed", r.status, err.slice(0, 500));
      return json({ code: "upstream_error", message: "Live search isn't available right now." }, 502);
    }
    const d = await r.json();
    content = turn === 0 ? (d.content || []) : content.concat(d.content || []);
    searches += Number(d.usage?.server_tool_use?.web_search_requests || 0);
    if (d.stop_reason !== "pause_turn") break;
  }
  const out = splitParts(content);
  if (!out.official.text && !out.students.text && !out.general.text) return json({ code: "upstream_error", message: "Live search didn't return an answer." }, 502);
  return json({ ...out, searches });
}

// ---------- translating Caravan's own page text (needs language.sql) ----------
const LANGS = ["Chinese (Simplified)", "Chinese (Traditional)", "Hindi", "Spanish", "Korean", "Vietnamese", "Arabic", "Portuguese", "Japanese", "French",
  "Bengali", "Urdu", "Nepali", "Turkish", "Persian", "Indonesian", "Thai", "German", "Russian", "Telugu", "Tamil", "Swahili"];
async function sha(t: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
// deno-lint-ignore no-explicit-any
async function translateUi(userId: string, t: any): Promise<Response> {
  const lang = typeof t.lang === "string" && LANGS.includes(t.lang) ? t.lang : "";
  if (!lang) return json({ code: "bad_request", message: "Unsupported language." }, 400);
  const texts: string[] = (Array.isArray(t.texts) ? t.texts : []).filter((x: unknown) => typeof x === "string").map((x: string) => x.slice(0, 2000)).slice(0, 120);
  if (!texts.length) return json({ translations: [] });
  // own daily allowance (not the Ask Caravan one); skipped quietly if language.sql hasn't been run
  const day = new Date().toISOString().slice(0, 10), cap = Number(Deno.env.get("TRANSLATE_DAILY_LIMIT") || 300);
  const { data: use, error: useErr } = await admin.from("translate_usage").select("count").eq("user_id", userId).eq("day", day).maybeSingle();
  if (!useErr) {
    if ((use?.count || 0) >= cap) return json({ code: "rate_limited", message: "Translation limit reached for today." }, 429);
    await admin.from("translate_usage").upsert({ user_id: userId, day, count: (use?.count || 0) + 1 });
  }
  const hashes = await Promise.all(texts.map(sha));
  const known: Record<string, string> = {};
  const { data: rows } = await admin.from("ui_translations").select("src_hash, dst").eq("lang", lang).in("src_hash", [...new Set(hashes)]);
  for (const r of rows || []) known[r.src_hash] = r.dst;
  const missing = [...new Set(texts.filter((_, i) => !(hashes[i] in known)))];
  if (missing.length) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("TRANSLATE_MODEL") || "claude-haiku-5-5", max_tokens: 8000,
        system: `You translate the interface text of Caravan, a website for international students in the U.S., from English into ${lang}. ` +
          "Return ONLY a JSON array of strings, the same length and order as the input. Keep these unchanged: people's names, university, college, office and " +
          "organization names, city and place names, Caravan, Ask Caravan, YouTube, Instagram, U.S. documents and terms (I-20, DS-2019, F-1, J-1, OPT, CPT, " +
          "STEM OPT, SEVIS, I-94, I-901, SSN, ITIN), emails, links, numbers and symbols such as ★ · › ✕. Keep the tone short and friendly. " +
          "If a string is not English or should not change, return it as it is.",
        messages: [{ role: "user", content: JSON.stringify(missing) }],
      }),
    });
    if (!r.ok) return json({ code: "upstream_error", message: "Translation isn't available right now." }, 502);
    const d = await r.json();
    const text = (d.content || []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
    let out: unknown = null;
    try { out = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1)); } catch (_) { out = null; }
    if (!Array.isArray(out) || out.length !== missing.length) return json({ code: "upstream_error", message: "Translation came back incomplete." }, 502);
    const fresh = [];
    for (let i = 0; i < missing.length; i++) {
      const dst = typeof out[i] === "string" ? (out[i] as string).slice(0, 4000) : missing[i];
      const h = await sha(missing[i]);
      known[h] = dst;
      fresh.push({ lang, src_hash: h, src: missing[i], dst });
    }
    await admin.from("ui_translations").upsert(fresh);   // shared: the next student gets these instantly
  }
  return json({ translations: texts.map((x, i) => known[hashes[i]] ?? x) });
}
