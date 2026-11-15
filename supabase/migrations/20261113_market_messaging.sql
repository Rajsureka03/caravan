-- Caravan Marketplace (Nov 13, 2026): price edits with price-drop history, and no more payment details on Caravan.
-- Buyer <-> seller messaging already exists (send_message / conversation / messages, used by caravan-market-deal.js);
-- nothing about messaging changes here. Bundles are ordinary item listings with details.bundle = {move, items[]}, sent
-- through submit_listing and reviewed by the team like any listing, so they need no schema change.
-- Same conventions as 20261112_threads.sql: security-definer functions; no new tables.

-- ---------- edit price and accepted methods ----------
-- Seller only, item listings that are pending, live or sent back for changes. Lowering the price records the old one in
-- details.prevPrice / details.priceDroppedAt (dollars), which the app shows as "Price drop" and uses for in-app alerts to
-- students watching the listing. Raising the price clears it. Accepted methods are names only (no handles).
create or replace function public.market_update_listing(p_id uuid, p_price_cents integer, p_pays text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); l public.market_listings; d jsonb; pays text[];
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into l from public.market_listings where id = p_id for update;
  if l.id is null or l.seller_id <> me then raise exception 'not_yours'; end if;
  if l.kind <> 'item' or l.status not in ('pending', 'live', 'changes') then raise exception 'bad_state'; end if;
  if p_price_cents is null or p_price_cents < 0 or p_price_cents > 2000000 then raise exception 'bad_price'; end if;
  select coalesce(array_agg(distinct x), '{}') into pays from unnest(coalesce(p_pays, '{}')) x where x in ('cash', 'zelle', 'venmo', 'applecash');
  d := coalesce(l.details, '{}'::jsonb) || jsonb_build_object('pays', to_jsonb(pays));
  if p_price_cents < l.price_cents then
    d := d || jsonb_build_object('prevPrice', round(l.price_cents / 100.0, 2), 'priceDroppedAt', now());
  elsif p_price_cents > l.price_cents then
    d := d - 'prevPrice' - 'priceDroppedAt';
  end if;
  update public.market_listings set price_cents = p_price_cents, details = d where id = p_id;
  return d;
end $$;
revoke all on function public.market_update_listing(uuid, integer, text[]) from public, anon;
grant execute on function public.market_update_listing(uuid, integer, text[]) to authenticated;

-- ---------- stop collecting payment details ----------
-- The app no longer calls market_set_payout or market_pay_info (no handles, QR codes or Pay seller sheet).
-- Revoke them so nothing can store or read payment handles through the API any more.
revoke execute on function public.market_set_payout(uuid, jsonb) from authenticated, anon, public;
revoke execute on function public.market_pay_info(uuid) from authenticated, anon, public;
-- Handles already stored stay in public.market_payout until the team decides. To delete them (cannot be undone):
--   delete from public.market_payout;
