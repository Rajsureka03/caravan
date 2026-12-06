/**
 * Local mock API: runs the real Worker handler inside Next with MOCK=1 (seed data, no Supabase, no wrangler).
 * Only used when NEXT_PUBLIC_API_URL is empty. In production the web app calls the deployed Worker directly.
 */
import { handle } from '@caravan/worker/src/index';

const env = { MOCK: '1', ALLOWED_ORIGINS: '' };
async function proxy(req: Request) {
  const u = new URL(req.url);
  const inner = new Request(new URL(u.pathname.replace(/^\/api/, '') + u.search, 'http://worker'), {
    method: req.method, headers: req.headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.text(),
  });
  return handle(inner, env);
}
export { proxy as GET, proxy as POST, proxy as PATCH };
export const dynamic = 'force-dynamic';
