/* Team event review page (Dec 3, 2026, Raj). The "Approve & Publish" / "Reject" links in the new-event email open
 * GET /team/event?id&d&exp&sig. The page shows the event and asks for one more tap (mail apps and link scanners open
 * links on their own, so GET never changes anything). The tap POSTs here; the Worker passes the signed fields to the
 * Supabase Edge Function event-review, which checks the signature and flips pending -> approved (or rejected). */
type Env = { SUPABASE_URL: string };
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const page = (title: string, body: string, status = 200) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{margin:0;background:#0b0b0d;color:#f5f5f7;font:16px/1.5 -apple-system,Segoe UI,Roboto,sans-serif}main{max-width:520px;margin:0 auto;padding:32px 20px}
.k{font-size:12px;letter-spacing:.12em;font-weight:800;color:#F38020;margin:0 0 10px}h1{font-size:24px;line-height:1.25;margin:0 0 6px}p{margin:0 0 14px;color:#c7c7cc}
.d{white-space:pre-wrap;padding:12px 14px;border-radius:12px;background:#1c1c1e}button{width:100%;height:50px;border:0;border-radius:999px;font:800 16px inherit;cursor:pointer}
.yes{background:#F38020;color:#111}.no{background:#2c2c2e;color:#ff8a80}.ok{color:#5FD47A}.bad{color:#ff8a80}a{color:#FB923C}</style></head><body><main>${body}</main></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
const fields = (o: Record<string, string>) => ({ id: String(o.id || '').slice(0, 40), d: String(o.d || '').slice(0, 10), exp: String(o.exp || '').slice(0, 12), sig: String(o.sig || '').slice(0, 100) });
async function call(env: Env, action: string, f: ReturnType<typeof fields>) {
  const r = await fetch(env.SUPABASE_URL + '/functions/v1/event-review', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...f }) });
  return { status: r.status, j: await r.json().catch(() => ({})) as any };
}
const BAD = () => page('Link not valid', '<p class="k">CARAVAN TEAM</p><h1>This link isn’t valid</h1><p>It may have expired (links last 14 days) or been changed. Review the event in Caravan › Events instead.</p>', 403);

export async function handleTeamEvent(req: Request, env: Env, url: URL): Promise<Response> {
  if (req.method === 'GET') {
    const f = fields(Object.fromEntries(url.searchParams));
    const { status, j } = await call(env, 'peek', f);
    if (status !== 200) return BAD();
    const yes = j.decision === 'approve';
    if (j.status !== 'pending') return page('Already reviewed', `<p class="k">CARAVAN TEAM</p><h1>${esc(j.title)}</h1><p>This event was already reviewed: it’s <b>${esc(j.status)}</b>. Nothing changed.</p>`);
    return page(yes ? 'Approve event' : 'Reject event', `<p class="k">CARAVAN TEAM · ${yes ? 'APPROVE' : 'REJECT'}</p><h1>${esc(j.title)}</h1><p>${esc(j.when)}${j.venue ? ' · ' + esc(j.venue) : ''}${j.host ? ' · hosted by ' + esc(j.host) : ''}</p>
${j.desc ? `<p class="d">${esc(j.desc)}</p>` : ''}
<form method="post" action="/team/event">${Object.entries(f).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('')}
<button class="${yes ? 'yes' : 'no'}" type="submit">${yes ? 'Approve & publish to Caravan' : 'Reject this event'}</button></form>`);
  }
  if (req.method === 'POST') {
    const ct = req.headers.get('content-type') || ''; if (!/application\/x-www-form-urlencoded/.test(ct)) return BAD();
    const origin = req.headers.get('origin'); if (origin && origin !== url.origin) return BAD();
    const form = await req.formData(), f = fields({ id: String(form.get('id') || ''), d: String(form.get('d') || ''), exp: String(form.get('exp') || ''), sig: String(form.get('sig') || '') });
    const { status, j } = await call(env, 'decide', f);
    if (status === 403) return BAD();
    if (j.ok) return page('Done', j.status === 'approved'
      ? '<p class="k">CARAVAN TEAM</p><h1 class="ok">Published</h1><p>The event is now live on Caravan. Members can RSVP and register.</p><p><a href="/#events">Open Events</a></p>'
      : '<p class="k">CARAVAN TEAM</p><h1 class="bad">Rejected</h1><p>The event stays hidden. The host sees it wasn’t approved.</p>');
    if (j.code === 'already_reviewed') return page('Already reviewed', `<p class="k">CARAVAN TEAM</p><h1>Already reviewed</h1><p>This event is already <b>${esc(j.status)}</b>. Nothing changed.</p>`);
    return page('Something went wrong', '<p class="k">CARAVAN TEAM</p><h1>Something went wrong</h1><p>Nothing changed. Try the link again in a minute.</p>', 502);
  }
  return new Response('Method not allowed', { status: 405 });
}
