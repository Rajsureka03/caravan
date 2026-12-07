-- 200b: Discover ranking — location + recency + tags, shelves + vertical feed, cursor paging, source/venue diversity.
-- Run after 200_discover_schema.sql.  Called from the page as  sb.rpc('discover_feed', { ... }).
--
-- score = 0.45·proximity + 0.35·recency + 0.20·tag_overlap + source_base     (then × 0.97^(n-1) for the n-th item of
--   proximity    exp(-distance / (radius/2)) inside the radius; 0.35 for items with no location (videos)    the same source,
--   recency      posts/videos/listings: exp(-age_hours / 72)                                                 so sources mix)
--                events: 1.0 → 0.5 across the next 48 h (urgency), then exp(-(h-48)/168)·0.5; ended events are dropped
--                places: 0.20 (evergreen), chains 0.05
--   tag_overlap  |item tags ∩ selected tags| / |selected tags|   (selected tags also act as a filter)
-- Paging: keyset on (score, id) with a fixed p_as_of from the first page, so later pages are consistent.
-- Shelves (first page only): Happening tonight (events in the next ~30 h, soonest first), Trending videos, Late-night eats
-- (bars, live music and late-night places, nearest first, no chains). Shelf items are kept out of the vertical feed.

-- What a card needs (kept small: no raw rows leave the database).
create or replace function public.discover_card(d record) returns jsonb language plpgsql stable set search_path = public, extensions as $$
begin
  return jsonb_build_object(
    'id', d.id, 'source', d.source, 'platform', d.platform, 'title', d.title, 'subtitle', d.subtitle, 'body', left(d.body, 220),
    'url', d.url, 'thumb', d.cached_thumbnail_url, 'media', d.scraped_media_url, 'embed', d.embed_url, 'fallback', d.fallback_image_url,
    'kind', d.media_kind, 'aspect', d.aspect, 'expires_at', d.expires_at, 'starts_at', d.starts_at, 'ends_at', d.ends_at,
    'published_at', d.published_at, 'price_cents', d.price_cents, 'tags', to_jsonb(d.normalized_tags[1:4]),
    'dist_m', case when d.dist is null then null else round(d.dist::numeric) end,
    'lat', case when d.geo_point is null then null else round(st_y(d.geo_point::geometry)::numeric, 5) end,
    'lng', case when d.geo_point is null then null else round(st_x(d.geo_point::geometry)::numeric, 5) end,
    'chain', d.is_chain, 'college', d.college_code, 'extra', d.extra, 'score', round(d.score::numeric, 4));
end $$;

drop function if exists public.discover_feed(double precision, double precision, integer, text[], text[], text, timestamptz, double precision, uuid, integer, text);
create or replace function public.discover_feed(
  p_lat double precision default null, p_lng double precision default null, p_radius_m integer default 16093,
  p_tags text[] default '{}', p_sources text[] default '{}', p_q text default null,
  p_as_of timestamptz default null, p_cursor_score double precision default null, p_cursor_id uuid default null,
  p_limit integer default 24, p_prev_venue text default null, p_scope text default 'all'
) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$   -- volatile: builds a temp table; definer: reads active rows only
declare
  as_of timestamptz := coalesce(p_as_of, now());
  me geography := case when p_lat is not null and p_lng is not null then st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography end;
  rad double precision := least(greatest(coalesce(p_radius_m, 16093), 500), 80467);   -- 0.3 – 50 miles
  tags text[] := public.feed_norm_tags(coalesce(p_tags, '{}'));
  lim integer := least(greatest(coalesce(p_limit, 24), 1), 60);
  q text := nullif(trim(coalesce(p_q, '')), '');
  food boolean := coalesce(p_scope, 'all') = 'food';   -- Food & Nightlife page: places + food/nightlife events, listings and videos
  food_tags text[] := array['food', 'nightlife', 'late-night', 'music', 'coffee', 'free-food', 'restaurant', 'dining', 'bar', 'brunch', 'dessert'];
  food_rx text := '\m(food|eat|eats|restaurant|dining|brunch|dinner|lunch|pizza|ramen|tacos?|burgers?|coffee|cafe|bakery|dessert|bars?|nightlife|cocktails?|halal|biryani|sushi|bbq|street food)\M';
  shelf_ids uuid[]; shelves jsonb := null; page jsonb := '[]'::jsonb; rec record; pending jsonb := '[]'::jsonb;
  out_items jsonb := '[]'::jsonb; last_venue text := p_prev_venue; i integer; nxt jsonb := null; picked boolean;
begin
  drop table if exists _ds;
  create temp table _ds on commit drop as
  with base as (
    select f.*, case when me is not null and f.geo_point is not null then st_distance(f.geo_point, me) end as dist
    from public.feed_items f
    where f.active
      and (cardinality(coalesce(p_sources, '{}')) = 0 or f.source = any (p_sources))
      and (cardinality(tags) = 0 or f.normalized_tags && tags)
      and (q is null or f.title ilike '%' || q || '%' or coalesce(f.subtitle, '') ilike '%' || q || '%' or coalesce(f.body, '') ilike '%' || q || '%')
      and (f.source <> 'event' or (coalesce(f.ends_at, f.starts_at + interval '3 hours') >= as_of and f.starts_at <= as_of + interval '60 days'))
      and (f.source <> 'place' or me is not null)                                  -- places only make sense near you
      and (f.geo_point is null or me is null or st_dwithin(f.geo_point, me, rad))
      and (not food or f.source = 'place' or f.normalized_tags && food_tags or f.title ~* food_rx)
  ), s as (
    select b.*,
      (0.45 * case when b.dist is null then 0.35 else exp(-b.dist / (rad / 2.0)) end
     + 0.35 * case b.source
          when 'event' then case when extract(epoch from b.starts_at - as_of) / 3600.0 <= 48
                                 then 1.0 - greatest(extract(epoch from b.starts_at - as_of) / 3600.0, 0) / 48.0 * 0.5
                                 else exp(-((extract(epoch from b.starts_at - as_of) / 3600.0) - 48) / 168.0) * 0.5 end
          when 'place' then case when b.is_chain then 0.05 else 0.20 end
          else exp(-greatest(extract(epoch from as_of - b.published_at) / 3600.0, 0) / 72.0) end
     + 0.20 * case when cardinality(tags) = 0 then 0
                   else (select count(*) from unnest(b.normalized_tags) t where t = any (tags))::double precision / cardinality(tags) end
     + case b.source when 'event' then 0.08 when 'member' then 0.07 when 'video' then 0.05 when 'market' then 0.05 else 0 end
      ) as raw_score
    from base b
  )
  select s.*, s.raw_score * power(0.97, (row_number() over (partition by s.source order by s.raw_score desc, s.id desc)) - 1) as score from s;

  -- shelves (computed every call so the vertical feed can leave them out consistently)
  if food then
    -- Food & Nightlife shelves: late-night spots nearby, trending food videos, campus food drops (food listings + food events this week)
    with late as (select id from _ds where source = 'place' and not is_chain and ((extra ->> 'kind') in ('n', 'm') or normalized_tags && array['late-night', 'nightlife']) order by dist nulls last, id limit 12),
      vids as (select id from _ds where source = 'video' order by score desc, id desc limit 12),
      drops as (select id from _ds where (source = 'market' or (source = 'event' and starts_at <= as_of + interval '7 days')) order by coalesce(starts_at, published_at), id limit 12)
    select coalesce(array_agg(id), '{}') into shelf_ids from (select id from late union all select id from vids union all select id from drops) z;
    if p_cursor_score is null then
      shelves := jsonb_build_object(
        'late', coalesce((select jsonb_agg(public.discover_card(d) order by d.dist nulls last, d.id) from _ds d where d.id in (select id from _ds where source = 'place' and not is_chain and ((extra ->> 'kind') in ('n', 'm') or normalized_tags && array['late-night', 'nightlife']) order by dist nulls last, id limit 12)), '[]'),
        'videos', coalesce((select jsonb_agg(public.discover_card(d) order by d.score desc, d.id desc) from _ds d where d.id in (select id from _ds where source = 'video' order by score desc, id desc limit 12)), '[]'),
        'drops', coalesce((select jsonb_agg(public.discover_card(d) order by coalesce(d.starts_at, d.published_at), d.id) from _ds d where d.id in (select id from _ds where (source = 'market' or (source = 'event' and starts_at <= as_of + interval '7 days')) order by coalesce(starts_at, published_at), id limit 12)), '[]'));
    end if;
  else
    with tonight as (
      select id from _ds where source = 'event' and starts_at between as_of - interval '1 hour' and as_of + interval '30 hours' order by starts_at, id limit 12
    ), vids as (
      select id from _ds where source = 'video' order by score desc, id desc limit 12
    ), late as (
      select id from _ds where source = 'place' and not is_chain
        and ((extra ->> 'kind') in ('n', 'm') or normalized_tags && array['late-night', 'nightlife', 'music'])
      order by dist nulls last, id limit 12
    )
    select coalesce(array_agg(id), '{}') into shelf_ids from (select id from tonight union all select id from vids union all select id from late) z;

    if p_cursor_score is null then
      shelves := jsonb_build_object(
        'tonight', coalesce((select jsonb_agg(public.discover_card(d) order by d.starts_at, d.id) from _ds d where d.id in
            (select id from _ds where source = 'event' and starts_at between as_of - interval '1 hour' and as_of + interval '30 hours' order by starts_at, id limit 12)), '[]'),
        'videos', coalesce((select jsonb_agg(public.discover_card(d) order by d.score desc, d.id desc) from _ds d where d.id in
            (select id from _ds where source = 'video' order by score desc, id desc limit 12)), '[]'),
        'late', coalesce((select jsonb_agg(public.discover_card(d) order by d.dist nulls last, d.id) from _ds d where d.id in
            (select id from _ds where source = 'place' and not is_chain and ((extra ->> 'kind') in ('n', 'm') or normalized_tags && array['late-night', 'nightlife', 'music'])
             order by dist nulls last, id limit 12)), '[]'));
    end if;
  end if;

  -- the next page in score order (keyset), then reorder within the page so one venue never shows twice in a row
  for rec in
    select d.*, public.discover_card(d) as card from _ds d
    where not (d.id = any (shelf_ids))
      and (p_cursor_score is null or (d.score, d.id) < (p_cursor_score, p_cursor_id))
    order by d.score desc, d.id desc limit lim
  loop
    page := page || jsonb_build_array(rec.card || jsonb_build_object('_v', coalesce(rec.venue_key, rec.id::text)));
    nxt := jsonb_build_object('score', rec.score, 'id', rec.id);
  end loop;

  pending := page;
  while jsonb_array_length(pending) > 0 loop
    picked := false;
    for i in 0 .. jsonb_array_length(pending) - 1 loop
      if (pending -> i ->> '_v') is distinct from last_venue then
        out_items := out_items || jsonb_build_array(pending -> i);
        last_venue := pending -> i ->> '_v'; pending := pending - i; picked := true; exit;
      end if;
    end loop;
    if not picked then   -- only one venue left: take it anyway
      out_items := out_items || jsonb_build_array(pending -> 0); last_venue := pending -> 0 ->> '_v'; pending := pending - 0;
    end if;
  end loop;

  return jsonb_build_object(
    'as_of', as_of, 'radius_m', rad, 'located', me is not null,
    'shelves', shelves,
    'items', out_items,
    'next', case when jsonb_array_length(page) = lim then nxt end,
    'last_venue', last_venue);
end $$;

grant execute on function public.discover_feed(double precision, double precision, integer, text[], text[], text, timestamptz, double precision, uuid, integer, text, text) to anon, authenticated;
revoke all on function public.discover_card(record) from public, anon, authenticated;
