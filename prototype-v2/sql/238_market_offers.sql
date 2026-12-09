-- 238_market_offers.sql  (Pass 238, Dec 8, 2026, Raj): offers (bids) and price drops on the Market, in the bell.
-- Run once in Supabase → SQL editor. Safe to run again.
--
-- ALSO FIXES A LIVE BUG: system_notifications only allowed 5 types, so the confirmations added in sql/223
-- (event_registered, job_applied) could not be written, and the trigger that writes them made those saves fail.
--
-- Offers: a buyer offers up to the asking price on a live listing posted on Caravan; one open offer per buyer per
-- listing (a new amount replaces it). The seller Accepts, Counters or Passes; a counter goes back to the buyer to Accept
-- or Pass. Offers and counters expire after 48 hours. Each step notifies the other side in the bell.
-- Price drops: when a seller lowers a live listing's price, everyone who liked it gets one bell row (the latest drop
-- replaces an unread earlier one).

-- 1. notification types (keep every existing one)
alter table public.system_notifications drop constraint if exists system_notifications_type_check;
alter table public.system_notifications add constraint system_notifications_type_check check (type in (
  'incoming_call', 'scheduled_meeting', 'reminder', 'connection_request', 'connection_accepted',
  'event_registered', 'job_applied', 'price_drop', 'bid', 'counter', 'offer_accepted', 'offer_declined'));

-- 2. offers
create table if not exists public.market_offers (
  id            uuid primary key default gen_random_uuid(),
  listing_id    uuid not null references public.market_listings(id) on delete cascade,
  buyer_id      uuid not null references auth.users(id) on delete cascade,
  seller_id     uuid not null references auth.users(id) on delete cascade,
  amount_cents  integer not null check (amount_cents between 100 and 10000000),
  counter_cents integer check (counter_cents is null or counter_cents between 100 and 10000000),
  status        text not null default 'pending' check (status in ('pending', 'countered', 'accepted', 'declined', 'withdrawn')),
  expires_at    timestamptz not null default now() + interval '48 hours',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists market_offers_open_uq on public.market_offers (listing_id, buyer_id) where status in ('pending', 'countered');
alter table public.market_offers enable row level security;
drop policy if exists "buyer or seller reads" on public.market_offers;
create policy "buyer or seller reads" on public.market_offers for select to authenticated using ((select auth.uid()) in (buyer_id, seller_id));
grant select on public.market_offers to authenticated;

create or replace function public.mk_first(p uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(coalesce(first_name, '') || ' ' || coalesce(left(last_name, 1) || '.', '')), ''), 'A member') from public.profiles where id = p $$;

create or replace function public.mk_note(p_user uuid, p_type text, p_offer public.market_offers, p_title text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.system_notifications (user_id, sender_id, type, payload, read)
  values (p_user, case when p_user = p_offer.seller_id then p_offer.buyer_id else p_offer.seller_id end, p_type,
          jsonb_build_object('offer_id', p_offer.id, 'listing_id', p_offer.listing_id, 'title', left(p_title, 80),
            'amount_cents', p_offer.amount_cents, 'counter_cents', p_offer.counter_cents, 'expires_at', p_offer.expires_at,
            'from', public.mk_first(case when p_user = p_offer.seller_id then p_offer.buyer_id else p_offer.seller_id end)), false);
end $$;

create or replace function public.offer_make(p_listing uuid, p_amount_cents integer) returns public.market_offers
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); l public.market_listings; o public.market_offers;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into l from public.market_listings where id = p_listing;
  if not found or l.status <> 'live' then raise exception 'not_open'; end if;
  if l.seller_id = me then raise exception 'own_listing'; end if;
  if p_amount_cents is null or p_amount_cents < 100 then raise exception 'bad_amount'; end if;
  if coalesce(l.price_cents, 0) > 0 and p_amount_cents > l.price_cents then raise exception 'over_price'; end if;
  if (select count(*) from public.market_offers where buyer_id = me and created_at > now() - interval '1 day') >= 20 then raise exception 'too_many'; end if;
  update public.market_offers set amount_cents = p_amount_cents, counter_cents = null, status = 'pending', expires_at = now() + interval '48 hours', updated_at = now()
   where listing_id = p_listing and buyer_id = me and status in ('pending', 'countered') returning * into o;
  if not found then
    insert into public.market_offers (listing_id, buyer_id, seller_id, amount_cents) values (p_listing, me, l.seller_id, p_amount_cents) returning * into o;
  end if;
  perform public.mk_note(l.seller_id, 'bid', o, l.title);
  return o;
end $$;

create or replace function public.offer_respond(p_offer uuid, p_action text, p_counter_cents integer default null) returns public.market_offers
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); o public.market_offers; t text;
begin
  select * into o from public.market_offers where id = p_offer for update;
  if not found then raise exception 'not_found'; end if;
  select title into t from public.market_listings where id = o.listing_id;
  if o.expires_at < now() then raise exception 'expired'; end if;
  if me = o.seller_id and o.status = 'pending' then
    if p_action = 'accept' then update public.market_offers set status = 'accepted', updated_at = now() where id = o.id returning * into o; perform public.mk_note(o.buyer_id, 'offer_accepted', o, t);
    elsif p_action = 'decline' then update public.market_offers set status = 'declined', updated_at = now() where id = o.id returning * into o; perform public.mk_note(o.buyer_id, 'offer_declined', o, t);
    elsif p_action = 'counter' then
      if p_counter_cents is null or p_counter_cents <= o.amount_cents then raise exception 'bad_counter'; end if;
      update public.market_offers set status = 'countered', counter_cents = p_counter_cents, expires_at = now() + interval '48 hours', updated_at = now() where id = o.id returning * into o;
      perform public.mk_note(o.buyer_id, 'counter', o, t);
    else raise exception 'bad_action'; end if;
  elsif me = o.buyer_id and o.status = 'countered' then
    if p_action = 'accept' then update public.market_offers set status = 'accepted', amount_cents = o.counter_cents, updated_at = now() where id = o.id returning * into o; perform public.mk_note(o.seller_id, 'offer_accepted', o, t);
    elsif p_action = 'decline' then update public.market_offers set status = 'declined', updated_at = now() where id = o.id returning * into o; perform public.mk_note(o.seller_id, 'offer_declined', o, t);
    else raise exception 'bad_action'; end if;
  elsif me = o.buyer_id and p_action = 'withdraw' and o.status in ('pending', 'countered') then
    update public.market_offers set status = 'withdrawn', updated_at = now() where id = o.id returning * into o;
  else raise exception 'not_allowed'; end if;
  return o;
end $$;
revoke all on function public.offer_make(uuid, integer), public.offer_respond(uuid, text, integer), public.mk_note(uuid, text, public.market_offers, text), public.mk_first(uuid) from public, anon;
grant execute on function public.offer_make(uuid, integer), public.offer_respond(uuid, text, integer) to authenticated;

-- 3. price drops → people who liked the listing
create or replace function public.mk_price_drop() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'live' and old.price_cents is not null and new.price_cents is not null and new.price_cents < old.price_cents then
    delete from public.system_notifications n using public.market_likes l
     where l.listing_key = new.id::text and n.user_id = l.user_id and n.type = 'price_drop' and not n.read and n.payload->>'listing_id' = new.id::text;
    insert into public.system_notifications (user_id, sender_id, type, payload, read)
    select l.user_id, new.seller_id, 'price_drop', jsonb_build_object('listing_id', new.id, 'title', left(new.title, 80), 'old_cents', old.price_cents, 'new_cents', new.price_cents), false
      from public.market_likes l where l.listing_key = new.id::text and l.user_id <> new.seller_id;
  end if;
  return new;
end $$;
drop trigger if exists mk_price_drop on public.market_listings;
create trigger mk_price_drop after update of price_cents on public.market_listings for each row execute function public.mk_price_drop();
