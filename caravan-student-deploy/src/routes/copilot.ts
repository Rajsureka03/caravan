/*
 * Caravan Studio: the CopilotKit runtime (Nov 21, 2026).
 *
 *   /api/copilotkit/*  -> CopilotKit v2 runtime (AG-UI over SSE), one agent "default".
 *
 * The agent only drafts posts and stories. It has no server tools: every action (make a draft, change it, offer
 * captions, ask to post) is a frontend tool that runs in the member's browser (caravan-student-deploy/studio).
 * Nothing is posted without the member pressing "Post" in the studio.
 *
 * Needs: secret ANTHROPIC_API_KEY (Cloudflare dashboard: Workers > caravan-student > Settings > Variables and Secrets).
 * Without it every request answers 503 {"error":"not_configured"} and the studio still works by hand.
 * Optional vars: COPILOT_MODEL (default claude-opus-5-5), ANTHROPIC_BASE_URL (tests only).
 * Limits: 128 KB per request body, 20 runs a minute per IP (per isolate), 200 runs a day per IP (R2 counters under rl/).
 */
export type CopilotEnv = { ANTHROPIC_API_KEY?: string; COPILOT_MODEL?: string; ANTHROPIC_BASE_URL?: string; SHARE_BUCKET?: R2 };
type R2 = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown> };

const BASE = '/api/copilotkit', MAX_BODY = 128 * 1024, PER_MIN = 20, PER_DAY = 200;
const hits = new Map<string, number[]>();

const PROMPT = `You are Caravan Studio, the creative partner inside Caravan, a community app for international students and immigrants in the US.
You help one member make an Instagram-style post (4:5) or story (9:16) about their own life: a first day on campus, a festival from home, food they cooked, a trip, a goodbye.

How you work:
- Always build with the tools. Call create_draft to start (pick post or story, a background, a short headline, a caption, stickers and one entrance animation), then update_draft or add_sticker for changes. Keep chat replies to one or two short sentences: the preview shows the work.
- When the member wants caption ideas, call offer_captions with exactly three distinct options and wait for their pick.
- When the draft looks done, or they say post/share/publish, call confirm_post. Never claim something was posted unless confirm_post returned "posted".
- Write in the language the member writes in. If they mention their home language, you may add a short line in it, and offer an English version.
- Headlines: 2-6 words. Captions: at most 2 short sentences plus up to 5 hashtags. Stickers: emoji only, 0-5 of them.
- Place stickers near the edges and away from the headline. When there is a postmark it sits in the top-right corner: keep stickers out of that corner (x above 65 with y below 30).
- Colors: use the member's choices; otherwise pick two harmonious hex colors that suit the mood. Text must stay readable on the background.

Honesty and safety:
- Only use facts the member gave you or that are in the context. Never invent events, places, people, quotes, prices, dates, likes, followers or reviews.
- Don't write in the voice of a real business, school or public figure, and don't make posts about other private people without the member saying it's theirs to share.
- Refuse hateful, sexual, violent or harassing content politely and offer a kind alternative.
- If asked about anything other than making a post or story, say briefly that in the Studio you make posts and stories, and that Ask Caravan in the app handles everything else.`;

class HttpError extends Error { constructor(public status: number, public code: string) { super(code); } }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function limits(req: Request, env: CopilotEnv) {
  const ip = req.headers.get('cf-connecting-ip') || 'x', now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 60_000);
  if (recent.length >= PER_MIN) throw new HttpError(429, 'busy');
  recent.push(now); hits.set(ip, recent);
  if (!env.SHARE_BUCKET) return;
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('caravan-studio:' + ip));
  const h = [...new Uint8Array(d)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
  const k = `rl/studio/${new Date().toISOString().slice(0, 10)}/${h}`, o = await env.SHARE_BUCKET.get(k), n = o ? Number(await o.text()) || 0 : 0;
  if (n >= PER_DAY) throw new HttpError(429, 'daily_limit');
  await env.SHARE_BUCKET.put(k, String(n + 1));
}

type Handler = (req: Request) => Promise<Response> | Response;
let cached: { key: string; handler: Handler } | null = null;

// The runtime (~1 MB) loads on the first studio request only, so the rest of the site starts as before.
async function handlerFor(env: CopilotEnv): Promise<Handler> {
  const key = [env.ANTHROPIC_API_KEY, env.COPILOT_MODEL, env.ANTHROPIC_BASE_URL].join('|');
  if (cached && cached.key === key) return cached.handler;
  const [{ CopilotRuntime, createCopilotRuntimeHandler, BuiltInAgent }, { createAnthropic }] = await Promise.all([
    import('@copilotkit/runtime/v2'), import('@ai-sdk/anthropic'),
  ]);
  const anthropic = createAnthropic({ apiKey: env.ANTHROPIC_API_KEY, ...(env.ANTHROPIC_BASE_URL ? { baseURL: env.ANTHROPIC_BASE_URL } : {}) });
  const agent = new BuiltInAgent({
    name: 'Caravan Studio',
    model: anthropic(env.COPILOT_MODEL || 'claude-opus-5-5'),
    prompt: PROMPT,
    maxSteps: 1,              // tools run in the browser; CopilotKit starts the next step when a tool returns
    maxOutputTokens: 1500,
    urlDownload: 'disabled',  // the studio never sends URLs for the server to fetch
  });
  const runtime = new CopilotRuntime({ agents: { default: agent } });
  const handler = createCopilotRuntimeHandler({ runtime, basePath: BASE }) as unknown as Handler;
  cached = { key, handler };
  return handler;
}

export async function handleCopilot(req: Request, env: CopilotEnv): Promise<Response> {
  try {
    if (!env.ANTHROPIC_API_KEY) throw new HttpError(503, 'not_configured');
    if (req.method === 'POST') {
      const len = Number(req.headers.get('content-length') || 0);
      if (len > MAX_BODY) throw new HttpError(413, 'too_large');
      const body = await req.arrayBuffer();
      if (body.byteLength > MAX_BODY) throw new HttpError(413, 'too_large');
      if (/\/run\/?$/.test(new URL(req.url).pathname)) await limits(req, env);   // each run is one model call
      req = new Request(req, { body });
    }
    return await (await handlerFor(env))(req);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code }, e.status);
    console.error('copilotkit', e);
    return json({ error: 'server_error' }, 500);
  }
}
