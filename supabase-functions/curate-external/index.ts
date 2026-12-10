// curate-external (Pass 259, Dec 10, 2026, Raj): fills public.external_items from the official YouTube Data API.
// Deployed to Supabase (verify_jwt on). Needs the secret YOUTUBE_API_KEY (Supabase > Edge Functions > Secrets).
// Without it: {error:'no_key'}. Signed-in members only; runs at most once every 6 hours for everyone (quota-safe).
// Embeddable videos only, safe search strict, English, published in the last 30 days. Shorts = 60 s or less.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
const unesc = (t: string) => String(t || '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');   // YouTube returns HTML-escaped text
const secs = (d: string) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || ''); return m ? (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0)) : 0; };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = Deno.env.get('SUPABASE_URL')!, svc = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const auth = req.headers.get('Authorization') || '';
  const user = await createClient(url, anon, { global: { headers: { Authorization: auth } } }).auth.getUser();
  if (!user.data?.user) return json({ error: 'not_signed_in' }, 401);
  const key = Deno.env.get('YOUTUBE_API_KEY');
  if (!key) return json({ error: 'no_key' });
  const db = createClient(url, svc);
  const { data: src } = await db.from('external_sources').select('id,query,topic,last_run').eq('active', true).eq('platform', 'youtube');
  if (!src || !src.length) return json({ ok: true, added: 0, note: 'no sources' });
  const last = Math.max(...src.map(s => s.last_run ? Date.parse(s.last_run) : 0));
  if (Date.now() - last < 6 * 3600e3) return json({ ok: true, skipped: 'ran_recently' });
  await db.from('external_sources').update({ last_run: new Date().toISOString() }).in('id', src.map(s => s.id));
  const after = new Date(Date.now() - 30 * 864e5).toISOString();
  const rows: Record<string, unknown>[] = []; const seen = new Set<string>(); const errs: string[] = [];
  for (const s of src.slice(0, 8)) {
    try {
      const q = new URLSearchParams({ part: 'snippet', type: 'video', q: s.query, maxResults: '8', safeSearch: 'strict', videoEmbeddable: 'true', relevanceLanguage: 'en', publishedAfter: after, key });
      const r = await fetch('https://www.googleapis.com/youtube/v3/search?' + q); if (!r.ok) { errs.push(s.query + ': ' + r.status); continue; }
      const items = ((await r.json()).items || []).filter((i: any) => i.id?.videoId && !seen.has(i.id.videoId));
      if (!items.length) continue; items.forEach((i: any) => seen.add(i.id.videoId));
      const v = await fetch('https://www.googleapis.com/youtube/v3/videos?' + new URLSearchParams({ part: 'contentDetails,status', id: items.map((i: any) => i.id.videoId).join(','), key }));
      const det: Record<string, any> = {}; if (v.ok) ((await v.json()).items || []).forEach((x: any) => { det[x.id] = x; });
      for (const i of items) { const d = det[i.id.videoId]; if (d && d.status && d.status.embeddable === false) continue;
        const sn = i.snippet || {}, short = d ? secs(d.contentDetails?.duration) <= 60 : false;
        rows.push({ id: 'yt:' + i.id.videoId, platform: 'youtube', kind: short ? 'short_video' : 'video', title: unesc(sn.title).slice(0, 300) || 'Video', channel: unesc(sn.channelTitle).slice(0, 200), channel_id: String(sn.channelId || '').slice(0, 120),
          url: (short ? 'https://www.youtube.com/shorts/' : 'https://www.youtube.com/watch?v=') + i.id.videoId, thumb: sn.thumbnails?.high?.url || sn.thumbnails?.medium?.url || null, topic: s.topic, published_at: sn.publishedAt || null, fetched_at: new Date().toISOString() }); }
    } catch (e) { errs.push(s.query + ': ' + String(e).slice(0, 80)); }
  }
  if (rows.length) { const { error } = await db.from('external_items').upsert(rows, { onConflict: 'id', ignoreDuplicates: false }); if (error) return json({ error: error.message }, 500); }
  await db.from('external_items').delete().lt('published_at', new Date(Date.now() - 45 * 864e5).toISOString());
  return json({ ok: true, added: rows.length, errors: errs });
});
