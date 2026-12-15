-- Places near a university or city (Dec 16, 2026). APPLIED Dec 16, 2026 (gate 1, founder approved) as migration places_areas.
--
-- Option B (founder's choice): Caravan keeps only what Google's terms allow:
--   * Google place IDs, kept indefinitely;
--   * coordinates for at most 30 days (coords_fetched_at), refreshed by the collector, cleared by places_expire_coords().
-- Names, addresses, ratings and photos are never stored: the page fetches them live from Google when it shows a place.
--
-- An area = an anchor point + a radius (2.5 miles = 4,023.36 m). The anchor is a known point (campus coordinates already in
-- the database, or a geocoded city), and `anchor_updated_at` says when it last moved: "the latest point" for the area.
-- Pattern: RLS on, no table policies; reads go through security-definer functions, writes only through the service role.

create table if not exists public.search_areas (
  id                text primary key,                                   -- e.g. 'gatech'
  kind              text not null check (kind in ('university', 'city')),
  label             text not null,                                      -- "Georgia Tech"
  school_unitid     integer references public.schools(unitid),
  city              text,
  state             text,
  anchor_lat        double precision not null check (anchor_lat between -90 and 90),
  anchor_lng        double precision not null check (anchor_lng between -180 and 180),
  anchor_source     text not null check (anchor_source in ('campus', 'geocoded', 'manual')),
  anchor_updated_at timestamptz not null default now(),
  radius_m          double precision not null default 4023.36 check (radius_m between 100 and 20000),
  aliases           text[] not null default '{}',                       -- lower-case names people type
  created_at        timestamptz not null default now()
);

create table if not exists public.google_places (
  place_id          text primary key,                                   -- Google place ID (storable indefinitely)
  kinds             text[] not null check (kinds <@ array['restaurant', 'bakery', 'bar']::text[] and cardinality(kinds) > 0),
  lat               double precision,                                   -- kept at most 30 days (coords_fetched_at)
  lng               double precision,
  coords_fetched_at timestamptz,
  first_seen        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists google_places_coords_age on public.google_places (coords_fetched_at);

create table if not exists public.area_places (
  area_id    text not null references public.search_areas(id) on delete cascade,
  place_id   text not null references public.google_places(place_id) on delete cascade,
  distance_m real not null check (distance_m >= 0),
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  primary key (area_id, place_id)
);
create index if not exists area_places_by_distance on public.area_places (area_id, distance_m);

create table if not exists public.place_ingest_runs (
  id          bigserial primary key,
  area_id     text not null references public.search_areas(id) on delete cascade,
  kind        text not null check (kind in ('restaurant', 'bakery', 'bar')),
  mode        text not null check (mode in ('test', 'run')),
  status      text not null default 'running' check (status in ('running', 'done', 'stopped', 'failed')),
  anchor_lat  double precision not null,
  anchor_lng  double precision not null,
  radius_m    double precision not null,
  max_requests integer not null,
  requests    integer not null default 0,              -- Google calls made (each page is one call)
  cells_done  integer not null default 0,
  cells_split integer not null default 0,
  found       integer not null default 0,              -- places returned (with repeats across cells)
  kept        integer not null default 0,              -- unique places inside the circle
  queue       jsonb not null default '[]'::jsonb,      -- cells still to search, so a run can continue
  error       text,
  started_at  timestamptz not null default now(),
  finished_at timestamptz
);

-- The collector's shared secret (same pattern as deal_feed_config): only the service role and cron can read it.
create table if not exists public.places_config (
  id    integer primary key check (id = 1),
  token text not null default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
);
insert into public.places_config (id) values (1) on conflict do nothing;

alter table public.search_areas      enable row level security;
alter table public.google_places     enable row level security;
alter table public.area_places       enable row level security;
alter table public.place_ingest_runs enable row level security;
alter table public.places_config     enable row level security;
revoke all on public.search_areas, public.google_places, public.area_places, public.place_ingest_runs, public.places_config from anon, authenticated;

-- Georgia Tech, anchored on the campus point already in the database (deal_campuses 'gatech'), founder's choice.
insert into public.search_areas (id, kind, label, school_unitid, city, state, anchor_lat, anchor_lng, anchor_source, aliases)
select 'gatech', 'university', 'Georgia Tech', 139755, 'Atlanta', 'GA', c.lat, c.lon, 'campus',
       array['georgia tech', 'gatech', 'gt', 'georgia institute of technology', 'tech square', 'georgia tech campus']
from public.deal_campuses c where c.key = 'gatech'
on conflict (id) do nothing;

-- Which area a typed place means ("Georgia Tech", "gatech", "tech square"). Public: area names are not private.
create or replace function public.search_area_find(p_q text)
returns table (id text, label text, anchor_lat double precision, anchor_lng double precision, radius_m double precision,
               anchor_updated_at timestamptz, place_count bigint)
language sql stable security definer set search_path = public as $$
  with q as (select lower(regexp_replace(trim(coalesce(p_q, '')), '\s+', ' ', 'g')) as t)
  select a.id, a.label, a.anchor_lat, a.anchor_lng, a.radius_m, a.anchor_updated_at,
         (select count(*) from area_places ap join google_places g using (place_id)
           where ap.area_id = a.id and g.coords_fetched_at > now() - interval '30 days')
  from search_areas a, q
  where length(q.t) between 2 and 80
    and (q.t = any(a.aliases) or lower(a.label) = q.t or lower(a.label) like q.t || '%'
         or exists (select 1 from unnest(a.aliases) al where q.t like '%' || al || '%' and length(al) >= 4))
  order by (q.t = any(a.aliases) or lower(a.label) = q.t) desc, a.label
  limit 3;
$$;

-- Places of one kind in an area, nearest to the anchor first. Only places with coordinates younger than 30 days.
create or replace function public.places_near(p_area text, p_kind text default 'restaurant', p_limit integer default 20, p_offset integer default 0)
returns table (place_id text, lat double precision, lng double precision, distance_m real, total bigint)
language sql stable security definer set search_path = public as $$
  with hits as (
    select g.place_id, g.lat, g.lng, ap.distance_m
    from area_places ap join google_places g using (place_id)
    where ap.area_id = p_area and p_kind = any(g.kinds)
      and g.coords_fetched_at > now() - interval '30 days' and g.lat is not null
  )
  select h.place_id, h.lat, h.lng, h.distance_m, (select count(*) from hits)
  from hits h
  order by h.distance_m, h.place_id
  limit least(greatest(coalesce(p_limit, 20), 1), 50) offset greatest(coalesce(p_offset, 0), 0);
$$;

-- Google's 30-day limit on coordinates: anything older is cleared (and so drops out of places_near) until refreshed.
create or replace function public.places_expire_coords()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update google_places set lat = null, lng = null, coords_fetched_at = null, updated_at = now()
  where coords_fetched_at is not null and coords_fetched_at <= now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.search_area_find(text), public.places_near(text, text, integer, integer), public.places_expire_coords() from public;
-- Supabase grants new functions to anon/authenticated directly too, so revoke from them before granting back.
revoke all on function public.search_area_find(text), public.places_near(text, text, integer, integer), public.places_expire_coords() from anon, authenticated;
grant execute on function public.search_area_find(text) to anon, authenticated;
grant execute on function public.places_near(text, text, integer, integer) to anon, authenticated;
-- places_expire_coords: service role / cron only.

select cron.schedule('caravan-places-expire', '7 4 * * *', 'select public.places_expire_coords()')
where not exists (select 1 from cron.job where jobname = 'caravan-places-expire');
