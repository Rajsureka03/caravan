import { HttpError } from './store';

export interface Env { MOCK?: string; ALLOWED_ORIGINS?: string; SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string }

export function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('origin') ?? '', allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'vary': 'origin',
    'access-control-allow-headers': 'authorization,content-type,x-mock-member', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS' };
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

export function fail(e: unknown): Response {
  if (e instanceof HttpError) return json({ error: e.code }, e.status);
  console.error('unhandled', e);
  return json({ error: 'server_error' }, 500);
}

export async function body<T>(req: Request, max = 16_000): Promise<T> {
  const t = await req.text();
  if (t.length > max) throw new HttpError(413, 'too_large');
  try { return JSON.parse(t) as T; } catch { throw new HttpError(400, 'bad_json'); }
}

/** Opaque offset cursor. */
export const encCursor = (o: number) => btoa(String(o)).replace(/=+$/, '');
export const decCursor = (c: string | null) => { try { const n = Number(atob(c ?? '')); return Number.isInteger(n) && n >= 0 && n < 10_000 ? n : 0; } catch { return 0; } };

/** Best-effort per-isolate limiter (use Cloudflare Rate Limiting rules for the real thing). */
const hits = new Map<string, number[]>();
export function limited(req: Request, perMinute: number): boolean {
  const k = req.headers.get('cf-connecting-ip') ?? 'local', now = Date.now(), L = (hits.get(k) ?? []).filter(t => now - t < 60_000);
  L.push(now); hits.set(k, L); return L.length > perMinute;
}
