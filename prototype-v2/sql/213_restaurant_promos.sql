-- Pass 213 (Dec 7, 2026, Raj): live restaurant deals + redeemable QR codes, on restaurant cards only.
-- Run once in the Supabase SQL editor. Undo block at the bottom.
--
-- restaurants          one row per restaurant Caravan shows (key = "<lower name>|<City, ST>", the same key the app builds)
-- restaurant_sources   where its deals come from: its own website, its Instagram (official Business Discovery API),
--                      its TikTok (only deals the restaurant / Caravan team submits; TikTok has no API to read them)
-- restaurant_promos    deals found or submitted; only active, unexpired, recently confirmed deals are readable
--
-- Who can do what (RLS):
--   everyone (signed in or not) reads restaurants + promos that are active, not expired, and seen in the last 7 days
--   only the Caravan team (is_caravan_team()) adds/edits sources and submits deals by hand
--   the restaurant-promos Edge Function writes scan results with the service role (bypasses RLS)

create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (char_length(key) between 3 and 200),
  name text not null check (char_length(name) between 1 and 120),
  city text not null default '',
  lat double precision, lng double precision,
  created_at timestamptz not null default now()
);

create table if not exists public.restaurant_sources (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  kind text not null check (kind in ('website', 'instagram', 'tiktok')),
  value text not null check (char_length(value) between 2 and 300),   -- https URL for website; handle for instagram / tiktok
  status text not null default 'pending' check (status in ('pending', 'ok', 'blocked', 'error', 'manual')),
  last_checked_at timestamptz,
  last_error text,
  added_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (restaurant_id, kind)
);

create table if not exists public.restaurant_promos (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  source_kind text not null check (source_kind in ('website', 'instagram', 'tiktok')),
  source_url text check (source_url is null or source_url ~ '^https://'),
  title text not null check (char_length(title) between 2 and 160),
  code text check (code is null or code ~ '^[A-Za-z0-9_-]{3,24}$'),
  terms text check (terms is null or char_length(terms) <= 400),
  expires_at timestamptz,
  media_only boolean not null default false,          -- the deal is in a picture / video with no text code
  fingerprint text not null,                          -- same deal seen again = same row
  status text not null default 'active' check (status in ('active', 'expired', 'removed')),
  origin text not null default 'scan' check (origin in ('scan', 'team')),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  last_checked_at timestamptz not null default now(),
  submitted_by uuid,
  unique (restaurant_id, fingerprint)
);
create index if not exists restaurant_promos_live on public.restaurant_promos (restaurant_id) where status = 'active';

alter table public.restaurants enable row level security;
alter table public.restaurant_sources enable row level security;
alter table public.restaurant_promos enable row level security;

drop policy if exists "restaurants readable" on public.restaurants;
create policy "restaurants readable" on public.restaurants for select using (true);
drop policy if exists "restaurants team write" on public.restaurants;
create policy "restaurants team write" on public.restaurants for all using (public.is_caravan_team()) with check (public.is_caravan_team());

drop policy if exists "sources team only" on public.restaurant_sources;
create policy "sources team only" on public.restaurant_sources for all using (public.is_caravan_team()) with check (public.is_caravan_team());

drop policy if exists "live promos readable" on public.restaurant_promos;
create policy "live promos readable" on public.restaurant_promos for select
  using (status = 'active' and (expires_at is null or expires_at > now()) and last_seen_at > now() - interval '7 days'
         or public.is_caravan_team());
drop policy if exists "promos team write" on public.restaurant_promos;
create policy "promos team write" on public.restaurant_promos for all using (public.is_caravan_team()) with check (public.is_caravan_team());

grant select on public.restaurants, public.restaurant_promos to anon, authenticated;
grant insert, update, delete on public.restaurants, public.restaurant_sources, public.restaurant_promos to authenticated;   -- RLS limits it to the team
grant select on public.restaurant_sources to authenticated;

-- Team: add / change a restaurant's source in one call (creates the restaurant row when needed)
create or replace function public.restaurant_set_source(p_key text, p_name text, p_city text, p_lat double precision, p_lng double precision, p_kind text, p_value text)
returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid; v text := btrim(coalesce(p_value, ''));
begin
  if not public.is_caravan_team() then raise exception 'team only'; end if;
  if p_kind not in ('website', 'instagram', 'tiktok') then raise exception 'bad kind'; end if;
  if p_kind = 'website' and v <> '' and v !~ '^https://[^\s/$.?#].[^\s]*$' then raise exception 'website must be an https:// link'; end if;
  if p_kind <> 'website' then v := lower(regexp_replace(v, '^(https?://(www\.)?(instagram|tiktok)\.com/)?@?', '')); v := split_part(split_part(v, '/', 1), '?', 1);
    if v <> '' and v !~ '^[a-z0-9._]{2,30}$' then raise exception 'not a valid handle'; end if; end if;
  insert into restaurants (key, name, city, lat, lng) values (lower(p_key), p_name, coalesce(p_city, ''), p_lat, p_lng)
    on conflict (key) do update set name = excluded.name, lat = coalesce(excluded.lat, restaurants.lat), lng = coalesce(excluded.lng, restaurants.lng)
    returning id into rid;
  if v = '' then delete from restaurant_sources where restaurant_id = rid and kind = p_kind; return rid; end if;
  insert into restaurant_sources (restaurant_id, kind, value, status) values (rid, p_kind, v, case when p_kind = 'tiktok' then 'manual' else 'pending' end)
    on conflict (restaurant_id, kind) do update set value = excluded.value, status = excluded.status, last_checked_at = null, last_error = null;
  return rid;
end $$;
revoke all on function public.restaurant_set_source(text, text, text, double precision, double precision, text, text) from public, anon;
grant execute on function public.restaurant_set_source(text, text, text, double precision, double precision, text, text) to authenticated;

-- Everyone: live deals for the restaurant cards on screen (by key), newest first
create or replace function public.restaurant_live_promos(p_keys text[])
returns table (key text, id uuid, source_kind text, source_url text, title text, code text, terms text, expires_at timestamptz, media_only boolean, last_checked_at timestamptz)
language sql stable security invoker set search_path = public as $$
  select r.key, p.id, p.source_kind, p.source_url, p.title, p.code, p.terms, p.expires_at, p.media_only, p.last_checked_at
  from restaurant_promos p join restaurants r on r.id = p.restaurant_id
  where r.key = any (select lower(k) from unnest(p_keys[1:200]) k)
    and p.status = 'active' and (p.expires_at is null or p.expires_at > now()) and p.last_seen_at > now() - interval '7 days'
  order by r.key, p.last_seen_at desc;
$$;
grant execute on function public.restaurant_live_promos(text[]) to anon, authenticated;

-- Twice a day: ask the Edge Function to rescan sources that are due (it skips anything checked in the last 12 h).
-- Sends no key: the function (deployed without JWT checks) only re-reads sources the team added, at most every 12 h.
select cron.unschedule(jobid) from cron.job where jobname = 'restaurant-promos-scan';
select cron.schedule('restaurant-promos-scan', '23 6,18 * * *', $$
  select net.http_post(
    url := 'https://javznbuiujiywzavssiw.supabase.co/functions/v1/restaurant-promos',
    headers := '{"content-type": "application/json"}'::jsonb,
    body := '{"action":"scan_due"}'::jsonb, timeout_milliseconds := 120000);
$$);

-- ---------- UNDO ----------
-- select cron.unschedule(jobid) from cron.job where jobname = 'restaurant-promos-scan';
-- drop function if exists public.restaurant_live_promos(text[]);
-- drop function if exists public.restaurant_set_source(text, text, text, double precision, double precision, text, text);
-- drop table if exists public.restaurant_promos, public.restaurant_sources, public.restaurants;
