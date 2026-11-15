// Supabase Edge Function: ask-stream (Nov 8, 2026)
// Streaming Ask Caravan for the terminal client (caravan-cli). Same grounding, prompt, link checks, daily limit and
// logging as ask-claude's web answer, but the reply arrives as Server-Sent Events while Claude writes it.
// ask-claude (used by the website) is not touched.
//
// POST { question, school, domains?, history?, kb?, help?, language?, profile? }  with the student's access token.
// Events (text/event-stream, each `event: <name>` + `data: <json>`):
//   status  { kind: "search", query, n } | { kind: "fetch", url, n } | { kind: "writing" }
//   delta   { text }                 raw text as Claude writes it ([[OFFICIAL]] markers and [K1] tags included)
//   done    { official, students, general, searches, usage: { input, output } }   cleaned parts with sources
//   error   { code, message }
// Secrets: the same as ask-claude (ANTHROPIC_API_KEY, CLAUDE_MODEL, DAILY_LIMIT, WEB_MAX_SEARCHES, WEB_MAX_FETCHES).
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const MODEL = () => Deno.env.get("CLAUDE_MODEL") || "claude-sonnet-5-5";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ code: "bad_request" }, 405);
  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ code: "not_signed_in", message: "Log in to use this." }, 401);
  const w = await req.json().catch(() => ({}));
  return streamAnswer(user.id, w, req.signal);
});

// ---------- shared with ask-claude (copied, kept in step by hand) ----------
const GOV = ["studyinthestates.dhs.gov", "ice.gov", "uscis.gov", "travel.state.gov", "cbp.gov", "ssa.gov", "irs.gov", "fmjfee.com"];
const ORG_DIRS = ["campuslabs.com", "presence.io", "collegiatelink.net", "campusgroups.com", "getinvolved", "orgsync.com"];
const clean = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");
type Kb = { title: string; url: string; text: string };

function webSystem(school: string, domains: string[], language: string, office: string, hasKb: boolean): string {
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "America/New_York" });
  const fallback = `I want to make sure you get the right information, but I don't have that exact detail in my system yet. Please reach out directly to ${office}.`;
  return [
    `You are Ask Caravan, a knowledgeable, warm and supportive campus assistant for students of ${school}: prospective, incoming and current students and their families, especially international students. You are part of Caravan, not the university: never claim to speak for ${school} or to be its official assistant.`,
    "Tone: professional, welcoming and clear, like a top campus guide. Explain processes step by step, avoid dense academic jargon, and write plainly for someone whose first language may not be English. Make the answer specific to this student (their school, student type, home country, degree, major, class year and interests are given with the question).",
    `Today is ${today}. The current year is ${new Date().getFullYear()}. Prefer academic calendars, costs and deadlines marked for the current or upcoming academic year; if a source is for an older year, say so.`,
    "GROUNDING (most important):",
    `- Facts about ${school} and official rules (dates, deadlines, fees, numbers, policies, offices, rooms, programs, visa and work rules) come ONLY from the <campus_knowledge_base> in the student's message and from your web search results and the pages you open. Never from memory.`,
    hasKb ? "- The <campus_knowledge_base> holds pages Caravan saved from the school's official sites and U.S. government sites. Use it FIRST for institutional policies. After each fact you take from it, put its tag, like [K2]." : "- No campus knowledge base came with this question; rely on your searches.",
    "- Use live web search for real-time information (today's events, news, weather, sports, recent changes) and for anything the knowledge base doesn't cover. Search in this order:",
    `  1. ${school}'s official websites. Use site: searches on these domains: ${domains.join(", ") || "the school's own .edu site"}. Prefer the international student office and the office that owns the topic.`,
    `  2. U.S. government websites (${GOV.slice(0, 7).join(", ")}) for visas, work permission (CPT/OPT), SEVIS, Social Security numbers and taxes.`,
    "  3. The wider web for what students commonly say: student forums (for example Reddit and College Confidential), student newspapers and international student blogs.",
    "- When a search result looks like the right official page, open it with web_fetch and read it, so you can give exact steps, deadlines, costs and office names. Don't open more pages than you need.",
    `- If neither the knowledge base nor your searches have a fact the student needs, don't guess: write exactly "${fallback}" for that part, after giving whatever you did find.`,
    `- Clubs and student organizations: search the school's club directory (often on ${ORG_DIRS.slice(0, 4).join(", ")} or a "get involved" page) for each of the student's interests and for their home country (for example "${school} Indian Students Association"). Name the clubs you find, one line each, and link to their pages. Cover every interest listed.`,
    "- Be concrete: name the specific office, club, program, event, building or form when your sources show it.",
    "Write the parts that apply, each starting with its marker alone on a line, in this order:",
    "[[OFFICIAL]]",
    `The answer from official sources (the knowledge base, ${school}'s own sites and club directory, U.S. government sites). Leave this part out if no official source covers the question.`,
    "[[STUDENTS]]",
    "The 2 to 4 most common answers or tips from students and other non-official sources, most common first, saying how widely each was repeated. Only from your search results. Leave it out if you found nothing useful.",
    "[[GENERAL]]",
    `Only for everyday questions that don't depend on ${school}'s or the government's rules (life in the U.S., culture, cooking, study skills, careers in general): a helpful answer from your own knowledge, tailored to this student. Never use it for dates, numbers, fees, policies, office details, visa or work rules, or links; for those, use the sentence above instead. Leave it out otherwise.`,
    "FORMAT (inside each part):",
    "- Start with ONE sentence that answers the question directly.",
    "- Multi-step processes: a numbered list (1. 2. 3.), one short step per line. Requirements, options or features: lines starting with \"- \".",
    "- Bold the key details with **double asterisks**: dates and deadlines (e.g. **Deadline: November 1, 2026**), room numbers and buildings, amounts and other specific figures. Bold nothing else. No headings, tables or italics.",
    "- Links: write [short label](URL) only with a URL copied exactly from the knowledge base or from your search results and opened pages. Never shorten, guess or complete a URL. At most 4 links.",
    "- When a fact comes from live web results, say so smoothly, for example \"According to the school's events calendar…\".",
    "- Short paragraphs, never a wall of text. Under 300 words in total (up to 400 when listing clubs).",
    "RULES:",
    "- Never name or quote individual students, usernames or personal email addresses. Clubs, offices and staff roles are fine.",
    "- If students and official sources disagree, follow the official source and say that students' experiences differ.",
    "- For visa status, travel, OPT/CPT, H-1B, transfers or dropping below full time, the international office (DSO) must authorize or confirm: make that a step.",
    "- Don't end with a question unless you truly can't answer without one; if the question is ambiguous, answer the most likely meaning and mention the other in one line.",
    `- Write everything in ${language}. Keep page titles, office names, club names and U.S. document names (I-20, F-1, OPT) as they appear on the source.`,
  ].join("\n");
}

function officialUrl(url: string, domains: string[]): boolean {
  let host = "";
  try { host = new URL(url).hostname.toLowerCase(); } catch (_) { return false; }
  const on = (d: string) => host === d || host.endsWith("." + d);
  return domains.some(on) || GOV.some(on) || /\.edu$/.test(host) || ORG_DIRS.some((d) => d.includes(".") ? on(d) : host.includes(d));
}

// deno-lint-ignore no-explicit-any
function splitParts(content: any[], domains: string[], kb: Kb[]) {
  const parts: Record<string, { text: string; sources: { url: string; title: string }[] }> = {
    official: { text: "", sources: [] }, students: { text: "", sources: [] }, general: { text: "", sources: [] },
  };
  let cur = "official";
  const searched: string[] = [], opened: string[] = [];
  const seenUrls = new Set<string>(kb.map((k) => k.url));
  for (const b of content || []) {
    if (b.type === "server_tool_use" && b.input && b.input.query) searched.push(String(b.input.query));
    if (b.type === "server_tool_use" && b.input && b.input.url) { opened.push(String(b.input.url)); seenUrls.add(String(b.input.url)); }
    if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const x of b.content) if (x && x.url) seenUrls.add(String(x.url));
    if (b.type === "web_fetch_tool_result" && b.content && b.content.url) seenUrls.add(String(b.content.url));
    if (b.type !== "text") continue;
    const pieces = String(b.text || "").split(/\[\[(OFFICIAL|STUDENTS|GENERAL)\]\]/);
    for (let i = 0; i < pieces.length; i++) {
      if (i % 2 === 1) { cur = pieces[i] === "STUDENTS" ? "students" : pieces[i] === "GENERAL" ? "general" : "official"; continue; }
      parts[cur].text += pieces[i];
    }
    for (const c of b.citations || []) {
      if (!c || !c.url) continue;
      seenUrls.add(String(c.url));
      const list = parts[cur].sources;
      if (!list.some((x) => x.url === c.url)) list.push({ url: String(c.url), title: String(c.title || c.url) });
    }
  }
  for (const k of Object.keys(parts)) {
    let t = parts[k].text;
    t = t.replace(/\s*\[K(\d{1,2})\]/g, (_m, n) => {
      const page = kb[Number(n) - 1];
      if (page && !parts[k].sources.some((x) => x.url === page.url)) parts[k].sources.push({ url: page.url, title: page.title });
      return "";
    });
    t = t.replace(/\[([^\]\n]{1,80})\]\((https?:\/\/[^)\s]+)\)/g, (m, label, url) => (seenUrls.has(url) ? m : label));
    if (k !== "official") t = t.replace(/\*\*/g, "");
    parts[k].text = t.replace(/\n{3,}/g, "\n\n").trim();
  }
  const off = parts.official;
  if (off.text && !off.sources.some((s) => officialUrl(s.url, domains)) && !/reach out directly to/i.test(off.text)) {
    parts.general.text = (off.text.replace(/\*\*/g, "") + (parts.general.text ? "\n\n" + parts.general.text : "")).trim();
    parts.general.sources = parts.general.sources.concat(off.sources);
    parts.official = { text: "", sources: [] };
  } else if (off.text) {
    const keep = off.sources.filter((s) => officialUrl(s.url, domains)), other = off.sources.filter((s) => !officialUrl(s.url, domains));
    parts.official.sources = keep;
    for (const s of other) if (!parts.students.sources.some((x) => x.url === s.url)) parts.students.sources.push(s);
  }
  return { official: parts.official, students: parts.students, general: parts.general, searched, opened };
}

async function spend(userId: string): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10);
  const limit = Number(Deno.env.get("DAILY_LIMIT") || 30);
  const { data: use } = await admin.from("ai_usage").select("count").eq("user_id", userId).eq("day", day).maybeSingle();
  if ((use?.count || 0) >= limit) return false;
  await admin.from("ai_usage").upsert({ user_id: userId, day, count: (use?.count || 0) + 1 });
  return true;
}
async function refund(userId: string) {
  const day = new Date().toISOString().slice(0, 10);
  const { data: use } = await admin.from("ai_usage").select("count").eq("user_id", userId).eq("day", day).maybeSingle();
  if (use?.count) await admin.from("ai_usage").upsert({ user_id: userId, day, count: use.count - 1 });
}
// deno-lint-ignore no-explicit-any
async function logAsk(school: string, question: string, out: any, searches: number, error: string) {
  try {
    await admin.from("ask_log").insert({ school, question: question.slice(0, 500), searches, error: error || null,
      official: !!out?.official?.text, students: !!out?.students?.text, general: !!out?.general?.text,
      sources: (out?.official?.sources || []).length + (out?.students?.sources || []).length, opened: (out?.opened || []).slice(0, 6) });
  } catch (_) { /* table not created: fine */ }
}
async function upstreamError(r: Response): Promise<{ code: string; message: string }> {
  const err = await r.text().catch(() => "");
  console.error("ask-stream failed", r.status, err.slice(0, 500));
  if (r.status === 429) return { code: "rate_limited", message: "Busy right now. Try again in a minute." };
  if (/credit balance/i.test(err)) return { code: "billing", message: "Caravan's Claude account is out of credit." };
  if (r.status === 401 || /invalid x-api-key|authentication/i.test(err)) return { code: "bad_key", message: "Caravan's Claude key isn't set up correctly." };
  if (/web_search|web_fetch|not enabled|not allowed/i.test(err) && r.status === 400) return { code: "web_disabled", message: "Web search isn't turned on for Caravan's Claude account." };
  if (r.status === 529 || r.status >= 500) return { code: "upstream_busy", message: "Claude is busy right now. Try again in a minute." };
  return { code: "upstream_error", message: "Claude couldn't answer right now." };
}

// ---------- streaming ----------
// Reads one Anthropic streaming response, rebuilding its content blocks (so a paused turn can be continued and the
// finished answer can go through splitParts) and reporting progress as it goes.
// deno-lint-ignore no-explicit-any
export async function pumpAnthropic(body: ReadableStream<Uint8Array>, on: (name: string, data: any) => void) {
  // deno-lint-ignore no-explicit-any
  const blocks: any[] = [];
  const raw: Record<number, string> = {};
  let stop = "", input = 0, output = 0, searches = 0, fetches = 0, wrote = false;
  const reader = body.getReader(), dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let cut;
    while ((cut = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, cut); buf = buf.slice(cut + 2);
      const line = chunk.split("\n").find((l) => l.startsWith("data:"));
      if (!line) continue;
      // deno-lint-ignore no-explicit-any
      let ev: any; try { ev = JSON.parse(line.slice(5).trim()); } catch (_) { continue; }
      if (ev.type === "message_start") input += Number(ev.message?.usage?.input_tokens || 0);
      else if (ev.type === "content_block_start") {
        const b = JSON.parse(JSON.stringify(ev.content_block || {}));
        if (b.type === "text") { b.text = b.text || ""; if (!b.citations || !b.citations.length) delete b.citations; }
        if (b.type === "server_tool_use") raw[ev.index] = "";
        blocks[ev.index] = b;
      } else if (ev.type === "content_block_delta") {
        const b = blocks[ev.index], d = ev.delta || {};
        if (!b) continue;
        if (d.type === "text_delta") { b.text += d.text; if (!wrote) { wrote = true; on("status", { kind: "writing" }); } on("delta", { text: d.text }); }
        else if (d.type === "input_json_delta") raw[ev.index] += d.partial_json || "";
        else if (d.type === "citations_delta" && d.citation) (b.citations = b.citations || []).push(d.citation);
      } else if (ev.type === "content_block_stop") {
        const b = blocks[ev.index];
        if (b && b.type === "server_tool_use") {
          try { b.input = raw[ev.index] ? JSON.parse(raw[ev.index]) : (b.input || {}); } catch (_) { b.input = b.input || {}; }
          if (b.input.query) on("status", { kind: "search", query: String(b.input.query).slice(0, 200), n: ++searches });
          else if (b.input.url) on("status", { kind: "fetch", url: String(b.input.url).slice(0, 300), n: ++fetches });
        }
      } else if (ev.type === "message_delta") {
        if (ev.delta?.stop_reason) stop = ev.delta.stop_reason;
        output += Number(ev.usage?.output_tokens || 0);
      } else if (ev.type === "error") throw new Error("stream_error:" + JSON.stringify(ev.error || {}).slice(0, 300));
    }
  }
  return { blocks: blocks.filter(Boolean), stop, input, output, searches };
}

// deno-lint-ignore no-explicit-any
function streamAnswer(userId: string, w: any, signal: AbortSignal): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctl) {
      let closed = false;
      // deno-lint-ignore no-explicit-any
      const send = (name: string, data: any) => { if (closed) return; try { ctl.enqueue(enc.encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`)); } catch (_) { closed = true; } };
      const finish = () => { if (!closed) { closed = true; try { ctl.close(); } catch (_) { /* gone */ } } };
      const question = clean(w.question, 1500), school = clean(w.school, 200);
      const language = /^[\p{L} ()-]{2,40}$/u.test(clean(w.language, 40)) ? clean(w.language, 40) : "English";
      if (!question || !school) { send("error", { code: "bad_request", message: "Ask a question and set your school." }); return finish(); }
      const domains = (Array.isArray(w.domains) ? w.domains : []).map((d: unknown) => clean(d, 80).toLowerCase())
        .filter((d: string) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)).slice(0, 12);
      let kbSize = 0;
      const kb: Kb[] = (Array.isArray(w.kb) ? w.kb : []).map((k: Kb) => ({ title: clean(k && k.title, 200), url: clean(k && k.url, 400), text: clean(k && k.text, 2000) }))
        .filter((k: Kb) => /^https:\/\//.test(k.url) && k.text && (kbSize += k.text.length) <= 14000).slice(0, 10);
      const helpName = clean(w.help && w.help.name, 120), helpUrl = clean(w.help && w.help.url, 300);
      const office = helpName ? helpName + (/^https:\/\//.test(helpUrl) ? ` (${helpUrl})` : "") : `${school}'s international student office`;
      const p = w.profile || {};
      const about = [
        p.student_type ? `Student type: ${clean(p.student_type, 30)}` : "", p.country ? `Home country: ${clean(p.country, 80)}` : "",
        p.degree ? `Degree: ${clean(p.degree, 60)}` : "", p.major ? `Major: ${clean(p.major, 120)}` : "",
        p.field ? `Field of interest: ${clean(p.field, 120)}` : "", p.grad_year ? `Class of ${clean(p.grad_year, 10)}` : "",
        p.own_school && p.own_school !== school ? `Their own school: ${clean(p.own_school, 200)}` : "",
        Array.isArray(p.interests) && p.interests.length ? `Interests: ${p.interests.slice(0, 8).map((x: unknown) => clean(x, 40)).filter(Boolean).join(", ")}` : "",
      ].filter(Boolean).join("; ");
      if (!(await spend(userId))) { send("error", { code: "rate_limited", message: "Daily limit reached. Try again tomorrow." }); return finish(); }

      // deno-lint-ignore no-explicit-any
      const messages: any[] = [];
      for (const m of (Array.isArray(w.history) ? w.history : []).slice(-6)) {
        if (m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim()) {
          if (messages.length && messages[messages.length - 1].role === m.role) continue;
          if (!messages.length && m.role !== "user") continue;
          messages.push({ role: m.role, content: clean(m.content, 2000) });
        }
      }
      if (messages.length && messages[messages.length - 1].role === "user") messages.pop();
      const kbBlock = kb.length ? "<campus_knowledge_base>\n" + kb.map((k, i) => `[K${i + 1}] ${k.title} (${k.url})\n${k.text}`).join("\n\n") + "\n</campus_knowledge_base>\n\n" : "";
      messages.push({ role: "user", content: `${kbBlock}School: ${school}${about ? "\n" + about : ""}\nOffice to contact when something isn't covered: ${office}\n\nQuestion: ${question}` });

      const maxUses = Math.min(Math.max(Number(Deno.env.get("WEB_MAX_SEARCHES") || 5), 1), 10);
      const maxFetch = Math.min(Math.max(Number(Deno.env.get("WEB_MAX_FETCHES") ?? 3), 0), 6);
      const search = { type: "web_search_20250305", name: "web_search", max_uses: maxUses, user_location: { type: "approximate", country: "US" } };
      const fetchTool = { type: "web_fetch_20250910", name: "web_fetch", max_uses: maxFetch, citations: { enabled: true }, max_content_tokens: 12000 };
      let useFetch = maxFetch > 0;
      // deno-lint-ignore no-explicit-any
      let content: any[] = [];
      let searches = 0, input = 0, output = 0;
      try {
        for (let turn = 0; turn < 3; turn++) {
          if (signal.aborted) throw new Error("aborted");
          const headers: Record<string, string> = { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" };
          if (useFetch) headers["anthropic-beta"] = "web-fetch-2025-09-10";
          const r = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST", headers, signal,
            body: JSON.stringify({ model: MODEL(), max_tokens: 3000, stream: true, system: webSystem(school, domains, language, office, kb.length > 0),
              tools: useFetch ? [search, fetchTool] : [search], messages: turn === 0 ? messages : messages.concat([{ role: "assistant", content }]) }),
          });
          if (!r.ok || !r.body) {
            if (useFetch && turn === 0 && r.status === 400) {
              const err = await r.clone().text().catch(() => "");
              if (/web_fetch|web-fetch|anthropic-beta/i.test(err)) { useFetch = false; turn--; continue; }
            }
            await refund(userId);
            await logAsk(school, question, null, searches, "http_" + r.status);
            send("error", await upstreamError(r)); return finish();
          }
          const got = await pumpAnthropic(r.body, send);
          content = content.concat(got.blocks);
          searches += got.searches; input += got.input; output += got.output;
          if (got.stop !== "pause_turn") break;
        }
      } catch (e) {
        if (signal.aborted) { await logAsk(school, question, null, searches, "aborted"); return finish(); }   // the student stopped it: keep the allowance spent (Claude was billed)
        console.error("ask-stream", String(e).slice(0, 300));
        await refund(userId);
        await logAsk(school, question, null, searches, "stream");
        send("error", { code: "upstream_error", message: "The answer was cut off. Try again." }); return finish();
      }
      const out = splitParts(content, domains, kb);
      if (!out.official.text && !out.students.text && !out.general.text) {
        await logAsk(school, question, out, searches, "empty");
        send("error", { code: "upstream_error", message: "Live search didn't return an answer." }); return finish();
      }
      await logAsk(school, question, out, searches, "");
      send("done", { official: out.official, students: out.students, general: out.general, searches, usage: { input, output } });
      finish();
    },
  });
  return new Response(stream, { headers: { ...cors, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache", "X-Accel-Buffering": "no" } });
}
