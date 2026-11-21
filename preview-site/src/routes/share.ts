/* Share links for journal photos and videos: the piece that lets Messages (iMessage / Android Messages), WhatsApp,
 * Snapchat and Instagram receive the actual media from a web page.
 *
 * LIVE since Nov 18, 2026 (R2 bucket caravan-shares bound as SHARE_BUCKET, 30-day lifecycle rule on s/).
 *
 *   POST   /api/share            multipart/form-data, signed-in members only (Supabase access token: Authorization: Bearer ...)
 *                                fields: file (1-10 images, or 1 video), title, text (optional)
 *                                answer: { id, url, media: [url, ...], expires }
 *   DELETE /api/share/<id>       the member who made the link can take it down at any time
 *   GET    /s/<id>               the share page: shows the photos / video with the caption, and carries Open Graph tags
 *                                (og:image, og:video) so Messages, WhatsApp, Snapchat and others show the media in the
 *                                link preview. Not indexed by search engines.
 *   GET    /s/<id>/<n>           the media file itself (also the public URL Instagram's publishing API fetches from)
 *
 * Why links: from a web page, WhatsApp (wa.me), SMS (sms:) and Snapchat (snapchat.com/scan?attachmentUrl=) only accept
 * text or a link. Phones can hand real files to those apps through the share menu (navigator.share), which the page
 * already uses; computers can't, so a link whose preview is the photo is the way to get the media through.
 *
 * Privacy: links are unguessable (128-bit random ids), not listed anywhere, expire after 30 days (also set an R2
 * lifecycle rule), and can be deleted by their owner. Nothing is shared unless the member taps Share.
 *
 * To turn it on (needs the owner's OK; changes Cloudflare):
 *   1. npx wrangler r2 bucket create caravan-shares
 *   2. R2 > caravan-shares > Settings > Object lifecycle rules: delete objects after 30 days (prefix "s/")
 *   3. wrangler.jsonc: add  "r2_buckets": [{ "binding": "SHARE_BUCKET", "bucket_name": "caravan-shares" }]
 *      and add "/s/*" to assets.run_worker_first
 *   4. Cloudflare dashboard: rate-limit POST /api/share (e.g. 20 per hour per IP)
 *   5. npx wrangler deploy
 */
export type ShareEnv = {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SHARE_BUCKET?: R2Bucket;
};

const MAX_FILES = 10, MAX_BYTES = 60 * 1024 * 1024, DAYS = 30;
const OK_TYPES = /^(image\/(jpeg|png|webp|gif|heic|heif)|video\/(mp4|quicktime|webm))$/;
export const ID = /^[A-Za-z0-9_-]{22}$/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const newId = () => { const b = crypto.getRandomValues(new Uint8Array(16)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

export type Meta = { owner: string; title: string; text: string; by: string; files: { n: number; type: string; size: number }[]; created: string; expires: string };

export async function signedIn(req: Request, env: Pick<ShareEnv, 'SUPABASE_URL' | 'SUPABASE_ANON_KEY'>): Promise<{ id: string; name: string } | null> {
  const m = /^Bearer\s+([A-Za-z0-9._-]{20,4096})$/.exec(req.headers.get('authorization') || '');
  if (!m) return null;
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${m[1]}` } });
  if (!r.ok) return null;
  const u = (await r.json()) as { id?: string; user_metadata?: { first_name?: string; full_name?: string } };
  if (!u.id) return null;
  const nm = (u.user_metadata?.first_name || u.user_metadata?.full_name || '').split(' ')[0].slice(0, 40);
  return { id: u.id, name: nm };
}

// No Caravan account needed to share: the share window sends a random device key (x-caravan-device) instead. The owner
// is then "dev:<sha256 of the key>". Uploads without an account are limited per connection (IP) per day.
const sha = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))).map(b => b.toString(16).padStart(2, '0')).join('');
export async function whoIs(req: Request, env: ShareEnv): Promise<{ id: string; name: string; device: boolean } | null> {
  const u = await signedIn(req, env); if (u) return { ...u, device: false };
  const d = req.headers.get('x-caravan-device') || '';
  if (!/^[A-Za-z0-9_-]{22,64}$/.test(d)) return null;
  return { id: 'dev:' + (await sha(d)).slice(0, 40), name: '', device: true };
}
async function underDailyLimit(req: Request, env: ShareEnv, max: number): Promise<boolean> {
  const ip = req.headers.get('cf-connecting-ip') || 'unknown', k = `rl/${new Date().toISOString().slice(0, 10)}/${(await sha('caravan:' + ip)).slice(0, 32)}`;
  const o = await env.SHARE_BUCKET!.get(k), n = o ? Number(await o.text()) || 0 : 0;
  if (n >= max) return false;
  await env.SHARE_BUCKET!.put(k, String(n + 1)); return true;
}

export async function handleShareApi(req: Request, env: ShareEnv, url: URL): Promise<Response> {
  if (!env.SHARE_BUCKET) return json({ error: 'not_configured' }, 503);
  const from = req.headers.get('origin') || '';
  if (from && new URL(from).host !== url.host) return json({ error: 'forbidden' }, 403);   // the page itself only
  const user = await whoIs(req, env);
  if (!user) return json({ error: 'not_signed_in' }, 401);

  if (req.method === 'DELETE') {
    const id = url.pathname.split('/')[3] || '';
    if (!ID.test(id)) return json({ error: 'bad_id' }, 400);
    const metaObj = await env.SHARE_BUCKET.get(`s/${id}/meta.json`);
    if (!metaObj) return json({ ok: true });
    const meta = (await metaObj.json()) as Meta;
    if (meta.owner !== user.id) return json({ error: 'forbidden' }, 403);
    await env.SHARE_BUCKET.delete([`s/${id}/meta.json`, ...meta.files.map(f => `s/${id}/${f.n}`)]);
    return json({ ok: true });
  }
  if (req.method !== 'POST' || url.pathname !== '/api/share') return json({ error: 'method_not_allowed' }, 405);

  if (user.device && !(await underDailyLimit(req, env, 40))) return json({ error: 'daily_limit' }, 429);
  let form: FormData;
  try { form = await req.formData(); } catch { return json({ error: 'bad_form' }, 400); }
  const files = form.getAll('file').filter((f): f is File => typeof f === 'object' && f !== null && 'arrayBuffer' in f);
  if (!files.length || files.length > MAX_FILES) return json({ error: 'bad_files' }, 400);
  const videos = files.filter(f => f.type.startsWith('video/'));
  if (videos.length && files.length > 1) return json({ error: 'one_video_only' }, 400);
  let total = 0;
  for (const f of files) { if (!OK_TYPES.test(f.type)) return json({ error: 'bad_type', type: f.type }, 415); total += f.size; }
  if (total > MAX_BYTES) return json({ error: 'too_large' }, 413);

  const id = newId(), now = new Date(), expires = new Date(now.getTime() + DAYS * 864e5);
  const meta: Meta = {
    owner: user.id, by: user.name,
    title: String(form.get('title') || 'From my Caravan journal').slice(0, 120),
    text: String(form.get('text') || '').replace(/(https?:\/\/|www\.)\S+/gi, '').slice(0, 1000),
    files: files.map((f, n) => ({ n, type: f.type, size: f.size })), created: now.toISOString(), expires: expires.toISOString(),
  };
  for (let n = 0; n < files.length; n++) {
    await env.SHARE_BUCKET.put(`s/${id}/${n}`, files[n].stream(), { httpMetadata: { contentType: files[n].type, cacheControl: 'public, max-age=86400' } });
  }
  await env.SHARE_BUCKET.put(`s/${id}/meta.json`, JSON.stringify(meta), { httpMetadata: { contentType: 'application/json' } });
  const base = `${url.origin}/s/${id}`;
  return json({ id, url: base, media: meta.files.map(f => `${base}/${f.n}`), expires: meta.expires }, 201);
}

export async function handleSharePage(req: Request, env: ShareEnv, url: URL): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  if (!env.SHARE_BUCKET) return new Response('Sharing isn’t switched on yet.', { status: 503 });
  const [, , id, n] = url.pathname.split('/');
  const gone = () => new Response('<!doctype html><meta charset="utf-8"><title>Link expired</title><p style="font:18px system-ui;padding:24px">This Caravan link has expired or was removed.</p>', { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex' } });
  if (!ID.test(id || '')) return gone();
  const metaObj = await env.SHARE_BUCKET.get(`s/${id}/meta.json`);
  if (!metaObj) return gone();
  const meta = (await metaObj.json()) as Meta;
  if (new Date(meta.expires) < new Date()) return gone();

  if (n !== undefined && n !== '') {   // the media file
    if (!/^\d{1,2}$/.test(n) || !meta.files.some(f => String(f.n) === n)) return gone();
    const ranged = req.headers.has('range'), obj = await env.SHARE_BUCKET.get(`s/${id}/${n}`, ranged ? { range: req.headers } : undefined);
    if (!obj) return gone();
    const h = new Headers({ 'content-type': obj.httpMetadata?.contentType || 'application/octet-stream', 'cache-control': 'public, max-age=86400', 'accept-ranges': 'bytes', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' });
    if (ranged && obj.range && 'offset' in obj.range) { const o = obj.range.offset ?? 0, l = obj.range.length ?? obj.size - o; h.set('content-range', `bytes ${o}-${o + l - 1}/${obj.size}`); return new Response(obj.body, { status: 206, headers: h }); }
    return new Response(obj.body, { headers: h });
  }

  const base = `${url.origin}/s/${id}`, first = meta.files[0], isVid = first?.type.startsWith('video/');
  const desc = (meta.text || '').split('\n').filter(Boolean).slice(0, 3).join(' · ').slice(0, 200);
  const media = meta.files.map(f => f.type.startsWith('video/')
    ? `<video src="${base}/${f.n}" controls playsinline preload="metadata"></video>`
    : `<img src="${base}/${f.n}" alt="">`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(meta.title)}</title><meta name="robots" content="noindex,nofollow">
<meta property="og:type" content="${isVid ? 'video.other' : 'article'}"><meta property="og:site_name" content="Caravan">
<meta property="og:title" content="${esc(meta.title)}"><meta property="og:description" content="${esc(desc || 'Shared from Caravan')}"><meta property="og:url" content="${base}">
${isVid ? `<meta property="og:video" content="${base}/0"><meta property="og:video:type" content="${esc(first.type)}">` : `<meta property="og:image" content="${base}/0"><meta property="og:image:type" content="${esc(first?.type || 'image/jpeg')}">`}
<meta name="twitter:card" content="${isVid ? 'player' : 'summary_large_image'}">${isVid ? '' : `<meta name="twitter:image" content="${base}/0">`}
<style>body{margin:0;font:17px/1.55 system-ui,sans-serif;background:#F7F9FC;color:#16181D}main{max-width:640px;margin:0 auto;padding:20px 16px 40px}
.k{font:700 13px system-ui;letter-spacing:.12em;color:#D7262E}h1{margin:6px 0 4px;color:#1F3D8C;font-size:28px;line-height:1.2}
img,video{width:100%;border-radius:12px;margin:10px 0;background:#E9EEF5}p{white-space:pre-wrap}.m{color:#4B5568;font-size:14px}a{color:#1F3D8C;font-weight:700}</style></head>
<body><main><div class="k">PAR AVION · CARAVAN</div><h1>${esc(meta.title)}</h1>${meta.by ? `<p class="m">Shared by ${esc(meta.by)}</p>` : ''}
${media}${meta.text ? `<p>${esc(meta.text)}</p>` : ''}
<p class="m">This link expires ${esc(new Date(meta.expires).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }))}. <a href="/">Join Caravan</a></p></main></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' } });
}
