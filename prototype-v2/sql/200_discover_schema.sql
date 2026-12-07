-- 200: Curated Discovery Feed — schema, normalisation, sync triggers, social upsert, static sync.  Dec 7, 2026.
-- Run in the Supabase SQL editor, then 200b_discover_feed_query.sql. Undo at the bottom.
-- One table, feed_items, holds everything the Discover feed can show:
--   source 'event'  (events table + the bundled events.json)      'place'  (food_nightlife_spots + bundled OSM places)
--          'market' (market_listings, live only)                  'member' (feed_posts, public, not hidden)
--          'video'  (feed_items_cache: YouTube today; Instagram/TikTok columns ready for official-API / embed ingest)
-- Media resilience: cached_thumbnail_url (our mirror) is tried first, then scraped_media_url (may expire: expires_at),
-- then embed_url (click-to-play), then fallback_image_url / the card's own designed fallback.

create extension if not exists postgis with schema extensions;

create table if not exists public.feed_items (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('event', 'place', 'market', 'member', 'video')),
  source_ref text not null,                         -- the row id (or bundled id) in its source
  platform text not null default 'caravan' check (platform in ('caravan', 'youtube', 'instagram', 'tiktok')),
  external_post_id text,                            -- the platform's post id (social only)
  title text not null,
  subtitle text,                                    -- host / venue / seller / channel
  body text,
  url text,                                         -- canonical link (event page, post permalink)
  scraped_media_url text,                           -- direct media URL from the platform (can expire)
  cached_thumbnail_url text,                        -- our own mirrored thumbnail (preferred)
  embed_url text,                                   -- iframe src for click-to-play embeds
  fallback_image_url text,                          -- venue / listing picture if the media 404s
  media_kind text not null default 'none' check (media_kind in ('image', 'video', 'embed', 'none')),
  aspect text not null default '4:5' check (aspect in ('4:5', '9:16', '16:9', '1:1')),
  expires_at timestamptz,                           -- when scraped_media_url stops working
  starts_at timestamptz, ends_at timestamptz,       -- events
  published_at timestamptz not null default now(),  -- recency clock
  raw_hashtags text[] not null default '{}',
  normalized_tags text[] not null default '{}',
  city_key text, venue_key text,                    -- venue_key powers the "no same venue twice in a row" rule
  geo_point extensions.geography(Point, 4326),
  price_cents integer, is_chain boolean not null default false,
  college_code text,                                -- 'GT', 'UGA'…: the campus an item belongs to (badge on Food / Marketplace cards)
  extra jsonb not null default '{}'::jsonb,         -- source-specific bits the card needs (event id, place kind…)
  sync_version text,                                -- bundled-data version that wrote the row (static sources)
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (source, source_ref)
);
create unique index if not exists feed_items_platform_post on public.feed_items (platform, external_post_id) where external_post_id is not null;
create index if not exists feed_items_geo on public.feed_items using gist (geo_point);
create index if not exists feed_items_tags on public.feed_items using gin (normalized_tags);
create index if not exists feed_items_recent on public.feed_items (published_at desc) where active;
create index if not exists feed_items_starts on public.feed_items (starts_at) where source = 'event' and active;
create index if not exists feed_items_city on public.feed_items (city_key, source) where active;
create index if not exists feed_items_college on public.feed_items (college_code) where active and college_code is not null;

alter table public.feed_items enable row level security;
drop policy if exists "feed items: anyone reads active" on public.feed_items;
create policy "feed items: anyone reads active" on public.feed_items for select to anon, authenticated using (active);
revoke insert, update, delete on public.feed_items from anon, authenticated;
grant select on public.feed_items to anon, authenticated;

-- ---------- tag normalisation: '#LateNight', 'late night', 'Late-Night' → 'late-night'; plus a few synonyms ----------
create or replace function public.feed_norm_tags(p text[]) returns text[]
language sql immutable as $$
  select coalesce(array_agg(distinct t) filter (where t <> '' and length(t) <= 40), '{}')
  from (
    select case x
      when 'nightlife' then 'nightlife' when 'bar' then 'nightlife' when 'bars' then 'nightlife' when 'pub' then 'nightlife'
      when 'latenight' then 'late-night' when 'late' then 'late-night'
      when 'livemusic' then 'music' when 'concert' then 'music' when 'concerts' then 'music'
      when 'eats' then 'food' when 'foodie' then 'food' when 'restaurant' then 'food'
      when 'cafe' then 'coffee' when 'café' then 'coffee'
      else x end as t
    from (
      select trim(both '-' from regexp_replace(lower(regexp_replace(coalesce(v, ''), '^#+', '')), '[^a-z0-9à-ÿ]+', '-', 'g')) as x
      from unnest(coalesce(p, '{}')) v
    ) a
  ) b;
$$;

-- ---------- sync triggers (source tables → feed_items) ----------
create or replace function public.feed_put_event(r public.events) returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  insert into feed_items (source, source_ref, title, subtitle, starts_at, published_at, normalized_tags, venue_key, extra, active)
  values ('event', 'db:' || r.id, r.title, r.venue, r.starts_at, coalesce(r.created_at, now()),
          feed_norm_tags(array['event'] || case when r.is_free then array['free'] else '{}'::text[] end),
          lower(coalesce(r.venue, r.id)), jsonb_build_object('event_id', r.id, 'going', r.going_count, 'source', r.source),
          r.starts_at > now() - interval '3 hours')
  on conflict (source, source_ref) do update set title = excluded.title, subtitle = excluded.subtitle, starts_at = excluded.starts_at,
    normalized_tags = excluded.normalized_tags, venue_key = excluded.venue_key, extra = excluded.extra, active = excluded.active, updated_at = now();
end $$;
create or replace function public.feed_sync_event() returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if tg_op = 'DELETE' then update feed_items set active = false, updated_at = now() where source = 'event' and source_ref = 'db:' || old.id; return old; end if;
  perform public.feed_put_event(new); return new;
end $$;

create or replace function public.feed_put_market(r public.market_listings) returns void language plpgsql security definer set search_path = public, extensions as $$
declare m jsonb; img text;
begin
  m := case when jsonb_typeof(r.media) = 'array' then r.media -> 0 else null end;
  img := coalesce(m ->> 'url', m ->> 'src', case when jsonb_typeof(r.media -> 0) = 'string' then r.media ->> 0 end);
  insert into feed_items (source, source_ref, title, subtitle, body, price_cents, cached_thumbnail_url, media_kind, aspect, published_at,
                          normalized_tags, venue_key, city_key, extra, active)
  values ('market', r.id::text, r.title, coalesce(r.seller_first, 'Seller'), left(r.description, 400), r.price_cents, img,
          case when img is null then 'none' else 'image' end, '4:5', coalesce(r.created_at, now()),
          feed_norm_tags(array['marketplace', coalesce(r.kind, '')] || coalesce(r.tags, '{}')), 'seller:' || r.seller_id, r.school,
          jsonb_build_object('kind', r.kind, 'school', r.school), r.status = 'live')
  on conflict (source, source_ref) do update set title = excluded.title, body = excluded.body, price_cents = excluded.price_cents,
    cached_thumbnail_url = excluded.cached_thumbnail_url, media_kind = excluded.media_kind, normalized_tags = excluded.normalized_tags,
    extra = excluded.extra, active = excluded.active, updated_at = now();
end $$;
create or replace function public.feed_sync_market() returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if tg_op = 'DELETE' then update feed_items set active = false, updated_at = now() where source = 'market' and source_ref = old.id::text; return old; end if;
  perform public.feed_put_market(new); return new;
end $$;

create or replace function public.feed_put_member(r public.feed_posts) returns void language plpgsql security definer set search_path = public, extensions as $$
declare m jsonb; kind text; img text; vid text;
begin
  select x into m from jsonb_array_elements(case when jsonb_typeof(r.media) = 'array' then r.media else '[]'::jsonb end) x
    where coalesce(x ->> 'role', '') <> 'selfie' and coalesce(x ->> 'url', '') <> '' limit 1;
  kind := coalesce(m ->> 'type', 'image');
  img := case when kind = 'video' then m ->> 'poster' else m ->> 'url' end;
  vid := case when kind = 'video' then m ->> 'url' end;
  insert into feed_items (source, source_ref, title, subtitle, body, cached_thumbnail_url, scraped_media_url, media_kind, aspect, published_at,
                          normalized_tags, city_key, venue_key, geo_point, extra, active)
  values ('member', r.id::text, coalesce(nullif(left(coalesce(r.body, r.caption, ''), 120), ''), 'A moment' || coalesce(' near ' || r.place_name, '')),
          coalesce(r.place_name, r.neighborhood, r.city), left(coalesce(r.body, r.caption), 500), img, vid,
          case when m is null then 'none' when kind = 'video' then 'video' else 'image' end,
          case when kind = 'video' then '9:16' else '4:5' end, coalesce(r.created_at, now()),
          feed_norm_tags(coalesce(r.tags, '{}') || coalesce(r.categories, '{}') || coalesce(r.subtopics, '{}')),
          r.city, 'member:' || r.user_id,
          case when r.lat_r is not null and r.lng_r is not null then extensions.st_setsrid(extensions.st_makepoint(r.lng_r::float8, r.lat_r::float8), 4326)::extensions.geography end,
          jsonb_build_object('post_id', r.id, 'event_key', r.event_key),
          not coalesce(r.hidden, false) and coalesce(r.visibility, 'public') = 'public' and m is not null)
  on conflict (source, source_ref) do update set title = excluded.title, subtitle = excluded.subtitle, body = excluded.body,
    cached_thumbnail_url = excluded.cached_thumbnail_url, scraped_media_url = excluded.scraped_media_url, media_kind = excluded.media_kind,
    aspect = excluded.aspect, normalized_tags = excluded.normalized_tags, geo_point = excluded.geo_point, active = excluded.active, updated_at = now();
end $$;
create or replace function public.feed_sync_member() returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if tg_op = 'DELETE' then update feed_items set active = false, updated_at = now() where source = 'member' and source_ref = old.id::text; return old; end if;
  perform public.feed_put_member(new); return new;
end $$;

create or replace function public.feed_put_spot(r public.food_nightlife_spots) returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  insert into feed_items (source, source_ref, title, subtitle, body, city_key, venue_key, normalized_tags, published_at, extra, active, geo_point)
  values ('place', 'db:' || r.id, r.name, r.area, left(r.description, 300), r.city_key, lower(r.name || '|' || coalesce(r.area, '')),
          feed_norm_tags(array[r.section, r.category] || coalesce(r.tags, '{}')), coalesce(r.created_at, now()),
          jsonb_build_object('kind', case when r.section ilike '%night%' then 'n' else 'r' end, 'price', r.price_tier), coalesce(r.active, true),
          case when (r.metadata ->> 'lat') is not null then extensions.st_setsrid(extensions.st_makepoint((r.metadata ->> 'lng')::float8, (r.metadata ->> 'lat')::float8), 4326)::extensions.geography end)
  on conflict (source, source_ref) do update set title = excluded.title, subtitle = excluded.subtitle, body = excluded.body,
    normalized_tags = excluded.normalized_tags, extra = excluded.extra, active = excluded.active, geo_point = coalesce(excluded.geo_point, feed_items.geo_point), updated_at = now();
end $$;
create or replace function public.feed_sync_spot() returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if tg_op = 'DELETE' then update feed_items set active = false, updated_at = now() where source = 'place' and source_ref = 'db:' || old.id; return old; end if;
  perform public.feed_put_spot(new); return new;
end $$;

-- Social: one upsert for every platform, keyed by (platform, external_post_id). Used by the trigger below for the
-- YouTube cache, and by any future ingest worker (official APIs / oEmbed) with the service role.
create or replace function public.feed_upsert_social(p jsonb) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare r uuid; plat text := lower(p ->> 'platform'); ext text := p ->> 'external_post_id';
begin
  if plat not in ('youtube', 'instagram', 'tiktok') or coalesce(ext, '') = '' then raise exception 'bad social post'; end if;
  insert into feed_items (source, source_ref, platform, external_post_id, title, subtitle, url, scraped_media_url, cached_thumbnail_url, embed_url,
                          fallback_image_url, media_kind, aspect, expires_at, published_at, raw_hashtags, normalized_tags, city_key, venue_key, geo_point, extra)
  values ('video', plat || ':' || ext, plat, ext, coalesce(nullif(p ->> 'title', ''), 'Video'), p ->> 'author', p ->> 'url', p ->> 'media_url',
          p ->> 'thumbnail_url', p ->> 'embed_url', p ->> 'fallback_image_url',
          case when coalesce(p ->> 'embed_url', '') <> '' then 'embed' when coalesce(p ->> 'media_url', '') <> '' then 'video' else 'image' end,
          coalesce(nullif(p ->> 'aspect', ''), case when plat = 'youtube' then '16:9' else '9:16' end),
          (p ->> 'expires_at')::timestamptz, coalesce((p ->> 'published_at')::timestamptz, now()),
          coalesce(array(select jsonb_array_elements_text(p -> 'hashtags')), '{}'),
          feed_norm_tags(coalesce(array(select jsonb_array_elements_text(p -> 'hashtags')), '{}') || array['video']),
          p ->> 'city_key', coalesce(p ->> 'venue_key', plat || ':' || coalesce(p ->> 'author', ext)),
          case when (p ->> 'lat') is not null then extensions.st_setsrid(extensions.st_makepoint((p ->> 'lng')::float8, (p ->> 'lat')::float8), 4326)::extensions.geography end,
          coalesce(p -> 'extra', '{}'::jsonb))
  on conflict (platform, external_post_id) where external_post_id is not null do update set title = excluded.title, subtitle = excluded.subtitle, url = excluded.url,
    scraped_media_url = excluded.scraped_media_url, cached_thumbnail_url = coalesce(excluded.cached_thumbnail_url, feed_items.cached_thumbnail_url),
    embed_url = excluded.embed_url, expires_at = excluded.expires_at, raw_hashtags = excluded.raw_hashtags,
    normalized_tags = excluded.normalized_tags, active = true, updated_at = now()
  returning id into r;
  return r;
end $$;
revoke all on function public.feed_upsert_social(jsonb) from public, anon, authenticated;
grant execute on function public.feed_upsert_social(jsonb) to service_role;

create or replace function public.feed_sync_video() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare yid text;
begin
  if tg_op = 'DELETE' then update feed_items set active = false, updated_at = now() where platform = old.platform and external_post_id = old.external_post_id; return old; end if;
  yid := case when new.platform = 'youtube' then new.external_post_id end;
  perform feed_upsert_social(jsonb_build_object('platform', new.platform, 'external_post_id', new.external_post_id, 'title', new.title_or_caption,
    'author', new.author_handle, 'url', new.deep_link_url, 'media_url', case when new.platform = 'youtube' then null else new.media_url end,
    'thumbnail_url', coalesce(new.thumbnail_url, case when yid is not null then 'https://i.ytimg.com/vi/' || yid || '/hqdefault.jpg' end),
    'embed_url', case when yid is not null then 'https://www.youtube-nocookie.com/embed/' || yid || '?autoplay=1&playsinline=1' end,
    'published_at', new.published_at, 'hashtags', to_jsonb(coalesce(array(select m[1] from regexp_matches(coalesce(new.title_or_caption, ''), '#([A-Za-z0-9_]+)', 'g') m), '{}'::text[])),
    'venue_key', 'yt:' || coalesce(new.author_handle, new.external_post_id)));
  return new;
end $$;

drop trigger if exists feed_sync on public.events;               create trigger feed_sync after insert or update or delete on public.events               for each row execute function public.feed_sync_event();
drop trigger if exists feed_sync on public.market_listings;      create trigger feed_sync after insert or update or delete on public.market_listings      for each row execute function public.feed_sync_market();
drop trigger if exists feed_sync on public.feed_posts;           create trigger feed_sync after insert or update or delete on public.feed_posts           for each row execute function public.feed_sync_member();
drop trigger if exists feed_sync on public.food_nightlife_spots; create trigger feed_sync after insert or update or delete on public.food_nightlife_spots for each row execute function public.feed_sync_spot();
drop trigger if exists feed_sync on public.feed_items_cache;     create trigger feed_sync after insert or update or delete on public.feed_items_cache     for each row execute function public.feed_sync_video();

-- Backfill what already exists (direct calls: no other triggers on those tables fire).
select public.feed_put_event(e) from public.events e;
select public.feed_put_market(m) from public.market_listings m;
select public.feed_put_member(f) from public.feed_posts f;
select public.feed_put_spot(x) from public.food_nightlife_spots x;
select public.feed_upsert_social(jsonb_build_object('platform', c.platform, 'external_post_id', c.external_post_id, 'title', c.title_or_caption,
  'author', c.author_handle, 'url', c.deep_link_url,
  'thumbnail_url', coalesce(c.thumbnail_url, 'https://i.ytimg.com/vi/' || c.external_post_id || '/hqdefault.jpg'),
  'embed_url', 'https://www.youtube-nocookie.com/embed/' || c.external_post_id || '?autoplay=1&playsinline=1',
  'published_at', c.published_at, 'venue_key', 'yt:' || coalesce(c.author_handle, c.external_post_id)))
from public.feed_items_cache c where c.platform = 'youtube';
revoke all on function public.feed_put_event(public.events), public.feed_put_market(public.market_listings), public.feed_put_member(public.feed_posts), public.feed_put_spot(public.food_nightlife_spots) from public, anon, authenticated;

-- ---------- static sync: the events and OpenStreetMap places bundled with the site ----------
-- Called from a Caravan team member's browser, one city at a time, when the bundled data is newer than what's here.
-- p_items: [{ source:'event'|'place', ref, title, subtitle, body, url, starts_at, ends_at, lat, lng, tags[], venue, chain, extra }]
create or replace function public.discover_sync_static(p_city text, p_version text, p_items jsonb) returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare n integer; v integer := 0; x jsonb;
begin
  if not public.is_caravan_team() then raise exception 'team only'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 3000 then raise exception 'bad items'; end if;
  -- the Feed page's curated, tagged videos: same upsert as any social post (one row per platform + post id)
  for x in select value from jsonb_array_elements(p_items) where value ->> 'source' = 'video' and value ->> 'platform' in ('youtube', 'instagram', 'tiktok') loop
    perform feed_upsert_social(x || jsonb_build_object('city_key', p_city)); v := v + 1;
  end loop;
  insert into feed_items (source, source_ref, title, subtitle, body, url, starts_at, ends_at, published_at, normalized_tags, city_key, venue_key,
                          geo_point, is_chain, college_code, extra, sync_version, active)
  select x ->> 'source', 'static:' || (x ->> 'ref'), left(x ->> 'title', 200), left(x ->> 'subtitle', 200), left(x ->> 'body', 500), x ->> 'url',
         (x ->> 'starts_at')::timestamptz, (x ->> 'ends_at')::timestamptz,
         coalesce((x ->> 'published_at')::timestamptz, now()),
         feed_norm_tags(coalesce(array(select jsonb_array_elements_text(x -> 'tags')), '{}')), p_city,
         lower(coalesce(nullif(x ->> 'venue', ''), x ->> 'title')),
         case when (x ->> 'lat') is not null then st_setsrid(st_makepoint((x ->> 'lng')::float8, (x ->> 'lat')::float8), 4326)::geography end,
         coalesce((x ->> 'chain')::boolean, false), nullif(upper(left(x ->> 'college', 6)), ''), coalesce(x -> 'extra', '{}'::jsonb), p_version, true
  from jsonb_array_elements(p_items) x
  where x ->> 'source' in ('event', 'place') and coalesce(x ->> 'ref', '') <> '' and coalesce(x ->> 'title', '') <> ''
  on conflict (source, source_ref) do update set title = excluded.title, subtitle = excluded.subtitle, body = excluded.body, url = excluded.url,
    starts_at = excluded.starts_at, ends_at = excluded.ends_at, normalized_tags = excluded.normalized_tags, city_key = excluded.city_key,
    venue_key = excluded.venue_key, geo_point = excluded.geo_point, is_chain = excluded.is_chain, college_code = excluded.college_code, extra = excluded.extra,
    sync_version = excluded.sync_version, active = true, updated_at = now();
  get diagnostics n = row_count;
  return n + v;
end $$;
-- After a city's batches are in, rows from an older bundle (events that dropped off, closed places) are switched off.
create or replace function public.discover_sync_finish(p_city text, p_source text, p_version text) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_caravan_team() then raise exception 'team only'; end if;
  update feed_items set active = false, updated_at = now()
   where city_key = p_city and source = p_source and source_ref like 'static:%' and active and coalesce(sync_version, '') <> p_version;
  get diagnostics n = row_count; return n;
end $$;
create or replace function public.discover_sync_versions() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from (
    select source || '|' || city_key k, max(sync_version) v from feed_items where source_ref like 'static:%' and active group by 1) t;
$$;
revoke all on function public.discover_sync_static(text, text, jsonb), public.discover_sync_finish(text, text, text), public.discover_sync_versions() from public, anon;
grant execute on function public.discover_sync_static(text, text, jsonb), public.discover_sync_finish(text, text, text), public.discover_sync_versions() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- UNDO:
--   drop trigger if exists feed_sync on public.events; drop trigger if exists feed_sync on public.market_listings;
--   drop trigger if exists feed_sync on public.feed_posts; drop trigger if exists feed_sync on public.food_nightlife_spots;
--   drop trigger if exists feed_sync on public.feed_items_cache;
--   drop function if exists public.discover_feed(double precision, double precision, integer, text[], text[], text, timestamptz, double precision, uuid, integer);
--   drop table if exists public.feed_items;   -- (PostGIS can stay installed)
