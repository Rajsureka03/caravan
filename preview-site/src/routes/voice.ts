/* Nov 18, 2026: so nothing in the browser's or computer's settings has to be switched on for Caravan's features.
 *
 *  POST /api/voice?lang=hi   body: a short voice clip (what MediaRecorder makes: audio/mp4 in Safari, audio/webm in Chrome)
 *       -> { text }   Speech to text on Cloudflare (Workers AI, Whisper large v3 turbo, zero data retention). Used where the
 *       browser's own speech recognition needs a system setting (Safari needs Siri/Dictation switched on) or is missing.
 *       Needs the Workers AI binding "AI" (wrangler.jsonc). Limits: 4 MB (about 2 minutes), 300 clips per connection per day.
 *       Cost: about $0.0005 per minute of speech.
 *
 *  GET  /api/where  -> { city, region, regionCode, country, lat, lon }   The approximate place of the visitor's internet
 *       connection (Cloudflare's own lookup, no permission prompt). Used to suggest a city when the browser's location is
 *       off or blocked; it is only a suggestion the member confirms.
 */
type R2 = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown> };
export type VoiceEnv = { AI?: { run(model: string, input: Record<string, unknown>): Promise<{ text?: string }> }; SHARE_BUCKET?: R2 };

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });
const MAX = 4 * 1024 * 1024, PER_DAY = 300;

async function underLimit(req: Request, env: VoiceEnv): Promise<boolean> {
  if (!env.SHARE_BUCKET) return true;
  const ip = req.headers.get('cf-connecting-ip') || 'x', d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('caravan-voice:' + ip));
  const h = [...new Uint8Array(d)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
  const k = `rl/voice/${new Date().toISOString().slice(0, 10)}/${h}`, o = await env.SHARE_BUCKET.get(k), n = o ? Number(await o.text()) || 0 : 0;
  if (n >= PER_DAY) return false;
  await env.SHARE_BUCKET.put(k, String(n + 1)); return true;
}

export async function handleVoice(req: Request, env: VoiceEnv, url: URL): Promise<Response> {
  if (url.pathname === '/api/where') {
    const cf = (req as unknown as { cf?: Record<string, unknown> }).cf || {};
    return json({ city: cf.city || '', region: cf.region || '', regionCode: cf.regionCode || '', country: cf.country || '', lat: Number(cf.latitude) || null, lon: Number(cf.longitude) || null });
  }
  // /api/voice
  if (!env.AI) return json({ error: 'not_configured' }, 503);
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const from = req.headers.get('origin'); if (from) { try { if (new URL(from).host !== url.host) return json({ error: 'forbidden' }, 403); } catch { return json({ error: 'forbidden' }, 403); } }
  const buf = await req.arrayBuffer();
  if (buf.byteLength < 800) return json({ text: '' });
  if (buf.byteLength > MAX) return json({ error: 'too_long', hint: 'Keep it under about 2 minutes.' }, 413);
  if (!(await underLimit(req, env))) return json({ error: 'daily_limit' }, 429);
  const bytes = new Uint8Array(buf); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const lang = (url.searchParams.get('lang') || '').toLowerCase().slice(0, 2);
  try {
    const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', Object.assign({ audio: btoa(bin), task: 'transcribe', vad_filter: true }, /^[a-z]{2}$/.test(lang) ? { language: lang } : {}));
    // Whisper invents repeated words (often in a random language) from silence or noise: keep only confident speech.
    type Seg = { text?: string; no_speech_prob?: number; avg_logprob?: number; compression_ratio?: number };
    const segs: Seg[] = Array.isArray((r as { segments?: Seg[] })?.segments) ? (r as { segments: Seg[] }).segments : [];
    let text = segs.length ? segs.filter(s => !((s.no_speech_prob ?? 0) > 0.6 || (s.avg_logprob ?? 0) < -1.2 || (s.compression_ratio ?? 0) > 2.4)).map(s => s.text || '').join(' ') : String(r && r.text || '');
    text = text.replace(/\s+/g, ' ').trim();
    const w = text.toLowerCase().match(/[\p{L}\p{N}']+/gu) || [];
    if (w.length >= 4 && new Set(w).size / w.length < 0.45) text = '';
    return json({ text });
  } catch (e) {
    return json({ error: 'transcribe_failed', detail: String((e as Error)?.message || e).slice(0, 200) }, 502);
  }
}
