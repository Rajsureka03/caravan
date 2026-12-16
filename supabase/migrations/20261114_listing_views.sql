-- Caravan Marketplace (Nov 14, 2026): listing view counts.
-- Every signed-in student who views a live listing counts once (one row per listing per viewer, re-views only refresh
-- the timestamp), and everyone sees the totals: "47 views · 5 today". Sellers viewing their own listing don't count.
-- Same conventions as 20261113_market_messaging.sql: security-definer functions, RLS on with no table policies, so the
-- table is only reachable through these functions. View counts are public (anon can read them).
-- APPLIED Dec 16, 2026 (founder approved). market_listings has no category column: it is details->>'cat' (else kind).

create table if not exists public.market_listing_views (
  listing_id  uuid not null references public.market_listings(id) on delete cascade,
  viewer_id   uuid not null references auth.users(id) on delete cascade,
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  primary key (listing_id, viewer_id)
);
create index if not exists market_listing_views_recent on public.market_listing_views (listing_id, last_seen desc);
alter table public.market_listing_views enable row level security;   -- no policies: functions only

-- Record that the signed-in student viewed a live listing. Idempotent per viewer; returns the new totals.
create or replace function public.market_record_view(p_listing uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); l public.market_listings;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into l from public.market_listings where id = p_listing;
  if l.id is null or l.status <> 'live' then raise exception 'not_live'; end if;
  if l.seller_id <> me then
    insert into public.market_listing_views (listing_id, viewer_id) values (p_listing, me)
    on conflict (listing_id, viewer_id) do update set last_seen = now();
  end if;
  return public.market_view_counts(array[p_listing]) -> p_listing::text;
end $$;

-- Totals for a page of listings: {"<id>": {"views": n, "today": n}}. Counts only, never who viewed.
create or replace function public.market_view_counts(p_listings uuid[])
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(v.listing_id::text, jsonb_build_object('views', v.views, 'today', v.today)), '{}'::jsonb)
  from (
    select listing_id, count(*) as views, count(*) filter (where last_seen > now() - interval '24 hours') as today
    from public.market_listing_views
    where listing_id = any((coalesce(p_listings, '{}'::uuid[]))[1:200])
    group by listing_id
  ) v
$$;

revoke all on function public.market_record_view(uuid) from public, anon;
revoke all on function public.market_view_counts(uuid[]) from public;
grant execute on function public.market_record_view(uuid) to authenticated;
-- View counts are public: anyone browsing the marketplace, signed in or not, sees how many people viewed a listing.
grant execute on function public.market_view_counts(uuid[]) to anon, authenticated;

-- ================= follow-up agent (supabase/functions/market-followups) =================
-- Students who viewed a live listing 24 h to 7 days ago, haven't messaged the seller since, and haven't opted out get
-- at most ONE follow-up per listing, and at most two follow-ups a day. The agent runs with the service role.
create table if not exists public.market_followups (
  listing_id  uuid not null references public.market_listings(id) on delete cascade,
  viewer_id   uuid not null references auth.users(id) on delete cascade,
  sent_at     timestamptz not null default now(),
  decision    text not null check (decision in ('sent', 'skipped')),
  reason      text,
  primary key (listing_id, viewer_id)
);
create table if not exists public.market_followup_optouts (
  viewer_id   uuid not null references auth.users(id) on delete cascade,
  listing_id  uuid references public.market_listings(id) on delete cascade,   -- null = no follow-ups at all
  created_at  timestamptz not null default now()
);
create unique index if not exists market_followup_optouts_one on public.market_followup_optouts (viewer_id, coalesce(listing_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table public.market_followups enable row level security;
alter table public.market_followup_optouts enable row level security;

-- Who is due a follow-up right now (service role only). Contact = any message from the viewer to the seller since the view.
create or replace function public.market_followup_candidates(p_limit integer default 50)
returns table (listing_id uuid, viewer_id uuid, seller_id uuid, title text, price_cents integer, category text,
               details jsonb, listed_at timestamptz, first_seen timestamptz, views bigint, views_today bigint)
language sql stable security definer set search_path = public as $$
  select v.listing_id, v.viewer_id, l.seller_id, l.title, l.price_cents, coalesce(l.details->>'cat', l.kind), l.details, l.created_at, v.first_seen,
         c.views, c.today
  from public.market_listing_views v
  join public.market_listings l on l.id = v.listing_id and l.status = 'live' and l.seller_id <> v.viewer_id
  cross join lateral (select count(*) as views, count(*) filter (where w.last_seen > now() - interval '24 hours') as today
                      from public.market_listing_views w where w.listing_id = v.listing_id) c
  where v.first_seen between now() - interval '7 days' and now() - interval '24 hours'
    and not exists (select 1 from public.market_followups f where f.listing_id = v.listing_id and f.viewer_id = v.viewer_id)
    and not exists (select 1 from public.market_followup_optouts o where o.viewer_id = v.viewer_id and (o.listing_id is null or o.listing_id = v.listing_id))
    and not exists (select 1 from public.messages m where m.sender_id = v.viewer_id and m.recipient_id = l.seller_id and m.created_at >= v.first_seen)
    and (select count(*) from public.market_followups f2 where f2.viewer_id = v.viewer_id and f2.decision = 'sent' and f2.sent_at > now() - interval '24 hours') < 2
  order by v.first_seen
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
$$;
revoke all on function public.market_followup_candidates(integer) from public, anon, authenticated;
grant execute on function public.market_followup_candidates(integer) to service_role;

-- A student turns follow-ups off for one listing (p_listing) or for everything (null).
create or replace function public.market_followups_optout(p_listing uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into public.market_followup_optouts (viewer_id, listing_id) values (auth.uid(), p_listing) on conflict do nothing;
end $$;
revoke all on function public.market_followups_optout(uuid) from public, anon;
grant execute on function public.market_followups_optout(uuid) to authenticated;

-- Applied with it (Dec 16, 2026): the tables are reachable only through the functions above.
revoke all on public.market_listing_views, public.market_followups, public.market_followup_optouts from anon, authenticated;
