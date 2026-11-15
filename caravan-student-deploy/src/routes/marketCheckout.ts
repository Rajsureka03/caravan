/* Caravan Marketplace: Stripe Checkout for one listing (Nov 10, 2026).
   POST /api/market/checkout  { listingId }  with the buyer's Supabase access token (Authorization: Bearer …)
   → 200 { url } (Stripe-hosted checkout) | 4xx/5xx { error, detail? }

   Money goes to the seller through Stripe Connect (destination charge), minus Caravan's fee, so it needs:
     - secret STRIPE_SECRET_KEY            (npx wrangler secret put STRIPE_SECRET_KEY)
     - secret SUPABASE_SERVICE_ROLE_KEY    (to read market_payouts, which only the server can see)
     - table public.market_payouts (seller_id uuid primary key, stripe_account_id text, charges_enabled bool), filled by a
       future "Set up card payouts" onboarding flow (Stripe Connect Express). Until those exist this returns 503
       payments_not_configured, and the page tells buyers to use the seller's other payment methods.
   The price is read from market_listings on the server (never from the browser), and only live listings that accept
   Stripe can be bought. Errors are logged with console.error and returned as { error, detail }. */

export interface MarketEnv {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  STRIPE_SECRET_KEY?: string;
  MARKET_FEE_BPS?: string;   // Caravan's fee in basis points (default 500 = 5%)
}

class HttpError extends Error { constructor(public status: number, public code: string, detail?: string) { super(detail || code); } }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function buyer(req: Request, env: MarketEnv): Promise<{ id: string; token: string }> {
  const m = /^Bearer (.+)$/.exec(req.headers.get('authorization') || '');
  if (!m) throw new HttpError(401, 'not_signed_in');
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${m[1]}` } });
  if (!r.ok) throw new HttpError(401, 'not_signed_in');
  const u = (await r.json()) as { id?: string };
  if (!u.id) throw new HttpError(401, 'not_signed_in');
  return { id: u.id, token: m[1] };
}

async function supabaseGet<T>(env: MarketEnv, key: string, bearer: string, path: string): Promise<T> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: key, authorization: `Bearer ${bearer}`, accept: 'application/json' } });
  if (!r.ok) throw new HttpError(502, 'supabase_error', `Supabase ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json() as Promise<T>;
}

interface Listing { id: string; seller_id: string; title: string; price_cents: number; status: string; kind: string; details: { pays?: string[] } | null }

export async function handleMarketCheckout(req: Request, env: MarketEnv, url: URL): Promise<Response> {
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
    const origin = req.headers.get('origin');
    if (origin && origin !== url.origin) throw new HttpError(403, 'bad_origin');
    if (!env.STRIPE_SECRET_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) throw new HttpError(503, 'payments_not_configured');
    const me = await buyer(req, env);
    let body: { listingId?: unknown };
    try { body = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
    const id = typeof body.listingId === 'string' && /^[0-9a-f-]{36}$/i.test(body.listingId) ? body.listingId : '';
    if (!id) throw new HttpError(400, 'bad_listing');

    // the listing as the buyer can see it (RLS), so only live listings come back
    const rows = await supabaseGet<Listing[]>(env, env.SUPABASE_ANON_KEY, me.token, `market_listings?id=eq.${id}&select=id,seller_id,title,price_cents,status,kind,details`);
    const l = rows[0];
    if (!l || l.status !== 'live' || l.kind !== 'item') throw new HttpError(404, 'not_available');
    if (l.seller_id === me.id) throw new HttpError(400, 'own_listing');
    if (!(l.details && Array.isArray(l.details.pays) && l.details.pays.includes('stripe'))) throw new HttpError(400, 'stripe_not_accepted');
    if (!(l.price_cents >= 100)) throw new HttpError(400, 'bad_price');

    // where the money goes: the seller's Stripe Connect account (server-only table)
    const pay = await supabaseGet<{ stripe_account_id: string; charges_enabled: boolean }[]>(env, env.SUPABASE_SERVICE_ROLE_KEY, env.SUPABASE_SERVICE_ROLE_KEY,
      `market_payouts?seller_id=eq.${l.seller_id}&select=stripe_account_id,charges_enabled`).catch((e) => {
        console.error('Supabase market_payouts error:', e);   // e.g. the table doesn't exist yet
        throw new HttpError(503, 'payments_not_configured');
      });
    if (!pay[0] || !pay[0].charges_enabled) throw new HttpError(409, 'seller_not_onboarded');

    const feeBps = Math.max(0, Math.min(3000, Number(env.MARKET_FEE_BPS || '500')));
    const f = new URLSearchParams({
      mode: 'payment',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': String(l.price_cents),
      'line_items[0][price_data][product_data][name]': l.title.slice(0, 120),
      'payment_intent_data[application_fee_amount]': String(Math.round((l.price_cents * feeBps) / 10000)),
      'payment_intent_data[transfer_data][destination]': pay[0].stripe_account_id,
      'payment_intent_data[metadata][listing_id]': l.id,
      'metadata[listing_id]': l.id,
      client_reference_id: me.id,
      success_url: `${url.origin}/?market=paid&listing=${l.id}`,
      cancel_url: `${url.origin}/?market=cancelled&listing=${l.id}`,
    });
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST', body: f,
      headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'content-type': 'application/x-www-form-urlencoded', 'idempotency-key': `${me.id}:${l.id}:${Math.floor(Date.now() / 60000)}` },
    });
    const s = (await r.json()) as { url?: string; error?: { message?: string } };
    if (!r.ok || !s.url) throw new HttpError(502, 'stripe_error', s.error?.message || `Stripe ${r.status}`);
    return json({ url: s.url });
  } catch (e) {
    if (e instanceof HttpError) {
      if (e.status >= 500) console.error('Market checkout error:', e.code, e.message);
      return json({ error: e.code, ...(e.message !== e.code ? { detail: e.message } : {}) }, e.status);
    }
    console.error('Market checkout error:', e);
    return json({ error: 'server_error', detail: e instanceof Error ? e.message : String(e) }, 500);
  }
}
