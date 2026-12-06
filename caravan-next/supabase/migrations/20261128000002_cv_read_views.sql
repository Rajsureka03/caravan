-- Read views for the edge layer: plain lat/lng instead of PostGIS values, RLS of the base tables still applies
-- (security_invoker). Plus a safe name lookup for authors.

create view cv.events_v with (security_invoker = true) as
  select e.id, e.title, e.description, e.kind, e.starts_at, e.ends_at, e.metro_id, e.campus_id, e.venue_name,
         -- precision-aware: only 'exact' events expose the exact point; others are snapped to ~1 km
         case when e.point is null then null
              when e.precision = 'exact' then extensions.st_y(e.point::extensions.geometry)
              else round(extensions.st_y(e.point::extensions.geometry)::numeric, 2)::float8 end as lat,
         case when e.point is null then null
              when e.precision = 'exact' then extensions.st_x(e.point::extensions.geometry)
              else round(extensions.st_x(e.point::extensions.geometry)::numeric, 2)::float8 end as lng,
         e.precision, e.transit_minutes_from_campus, e.cost_usd, e.topics, e.lens_ids, e.stages, e.source_id, e.host_id,
         e.url, e.audience, e.rsvp_count
    from cv.events e;

create view cv.feed_v with (security_invoker = true) as
  select f.id, f.kind, f.title, f.body, f.url, f.media_url, f.author_id, f.source_id, f.event_id, f.metro_id, f.campus_id,
         extensions.st_y(f.point::extensions.geometry) as lat, extensions.st_x(f.point::extensions.geometry) as lng,
         f.topics, f.lens_ids, f.stages, f.audience, f.evergreen, f.trust, f.saves, f.replies, f.published_at
    from cv.feed_items f;

-- Display names for a batch of ids (feed authors, pod members). Only discoverable, unblocked members.
create or replace function cv.display_names(ids uuid[]) returns table (id uuid, display_name text)
language sql stable security definer set search_path = cv, public as $$
  select p.id, p.display_name from cv.profiles p
   where p.id = any(ids[1:200]) and (p.discoverable or p.id = auth.uid())
     and (auth.uid() is null or not cv.is_blocked(auth.uid(), p.id));
$$;

-- events_near now returns the view's columns + distance (meters)
drop function if exists cv.events_near(double precision, double precision, double precision, text, timestamptz, timestamptz, text[], text[], int);
create or replace function cv.events_near(
  lat double precision, lng double precision, radius_m double precision,
  metro text, from_ts timestamptz, to_ts timestamptz,
  want_topics text[] default null, want_lenses text[] default null, lim int default 150
) returns table (
  id uuid, title text, description text, kind cv.event_kind, starts_at timestamptz, ends_at timestamptz, metro_id text, campus_id text,
  venue_name text, lat double precision, lng double precision, "precision" cv.location_precision, transit_minutes_from_campus smallint,
  cost_usd numeric, topics text[], lens_ids text[], stages cv.life_stage[], source_id uuid, host_id uuid, url text, audience cv.visibility,
  rsvp_count int, distance_m double precision
) language sql stable security invoker set search_path = cv, public, extensions as $$
  select v.*, case when e.point is null then null else st_distance(e.point, st_makepoint(events_near.lng, events_near.lat)::geography) end
    from cv.events e join cv.events_v v on v.id = e.id
   where not e.hidden
     and e.starts_at between from_ts and to_ts
     and (metro is null or e.metro_id = metro)
     and (radius_m is null
          or (e.point is null and e.metro_id = metro)
          or st_dwithin(e.point, st_makepoint(events_near.lng, events_near.lat)::geography, radius_m))
     and (want_topics is null or e.topics && want_topics)
     and (want_lenses is null or e.lens_ids && want_lenses)
   order by e.starts_at
   limit greatest(1, least(lim, 400));
$$;

grant select on cv.events_v, cv.feed_v to anon, authenticated;
grant execute on function cv.display_names(uuid[]), cv.events_near(double precision, double precision, double precision, text, timestamptz, timestamptz, text[], text[], int) to anon, authenticated;

-- One round trip for the Worker: everything about the signed-in member that ranking needs.
create or replace function cv.my_context() returns jsonb
language sql stable security invoker set search_path = cv, public, extensions as $$
  select jsonb_build_object(
    'id', p.id, 'lifeStage', p.life_stage, 'metroId', p.metro_id, 'campusId', p.campus_id, 'verifiedCampus', p.verified_campus,
    'languages', p.languages,
    'point', coalesce(
       case when p.home_point is not null then jsonb_build_object('lat', st_y(p.home_point::geometry), 'lng', st_x(p.home_point::geometry)) end,
       (select jsonb_build_object('lat', st_y(c.center::geometry), 'lng', st_x(c.center::geometry)) from cv.campuses c where c.id = p.campus_id),
       (select jsonb_build_object('lat', st_y(m.center::geometry), 'lng', st_x(m.center::geometry)) from cv.metros m where m.id = p.metro_id)),
    'prefs', (select jsonb_build_object('topics', topics, 'mutedTopics', muted_topics, 'radiusKm', radius_km, 'maxTransitMin', max_transit_min,
                     'feedSort', feed_sort, 'podSizePref', pod_size_pref, 'introStyle', intro_style) from cv.preferences where user_id = p.id),
    'lenses', coalesce((select jsonb_agg(jsonb_build_object('lensId', lens_id, 'visibility', visibility, 'useForFeed', use_for_feed,
                        'useForMatching', use_for_matching, 'weight', weight)) from cv.user_lenses where user_id = p.id), '[]'),
    'interests', coalesce((select jsonb_agg(jsonb_build_object('interestId', interest_id, 'level', level, 'visibility', visibility))
                           from cv.user_interests where user_id = p.id), '[]'),
    'sourceIds', coalesce((
        select jsonb_agg(s.id) from cv.sources s
         where s.active and (
               exists (select 1 from cv.user_sources us where us.user_id = p.id and us.source_id = s.id and us.enabled)
            or (s.is_default and (s.metro_id is null or s.metro_id = p.metro_id) and (s.campus_id is null or s.campus_id = p.campus_id)
                and not exists (select 1 from cv.user_sources us where us.user_id = p.id and us.source_id = s.id and not us.enabled)))), '[]'),
    'hiddenItemIds', coalesce((select jsonb_agg(item_id) from cv.feed_interactions where user_id = p.id and kind in ('hide', 'report')), '[]'),
    'savedTopicAffinity', coalesce((
        select jsonb_object_agg(t, least(1, n / 5.0)) from (
          select unnest(coalesce(f.topics, e.topics)) t, count(*) n
            from cv.feed_interactions i
            left join cv.feed_items f on i.item_type = 'feed' and f.id = i.item_id
            left join cv.events e on i.item_type = 'event' and e.id = i.item_id
           where i.user_id = p.id and i.kind in ('save', 'rsvp') and i.created_at > now() - interval '90 days'
           group by 1) a), '{}'))
  from cv.profiles p where p.id = auth.uid();
$$;

-- Onboarding in one transaction. Lenses chosen here start PRIVATE and feed-only; the member can share them later.
create or replace function cv.complete_onboarding(input jsonb) returns void
language plpgsql security invoker set search_path = cv, public as $$
declare me uuid := auth.uid(); n int;
begin
  if me is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  select count(*) into n from jsonb_array_elements_text(coalesce(input->'interests', '[]'));
  if n < 1 then raise exception 'pick_interests' using errcode = '22023'; end if;
  insert into cv.profiles (id, display_name, life_stage, campus_id, metro_id, arrival_term)
  values (me, coalesce(nullif(input->>'displayName', ''), 'New member'), (input->>'lifeStage')::cv.life_stage,
          nullif(input->>'campusId', ''), input->>'metroId', nullif(input->>'arrivalTerm', ''))
  on conflict (id) do update set life_stage = excluded.life_stage, campus_id = excluded.campus_id, metro_id = excluded.metro_id,
                                 arrival_term = coalesce(excluded.arrival_term, cv.profiles.arrival_term);
  insert into cv.preferences (user_id) values (me) on conflict do nothing;
  insert into cv.user_interests (user_id, interest_id)
    select me, i from jsonb_array_elements_text(input->'interests') i where i in (select id from cv.interests)
    on conflict do nothing;
  insert into cv.user_lenses (user_id, lens_id, visibility, use_for_feed, use_for_matching)
    select me, l, 'private', true, false from jsonb_array_elements_text(coalesce(input->'lenses', '[]')) l where l in (select id from cv.lenses)
    on conflict do nothing;
end $$;

grant execute on function cv.my_context(), cv.complete_onboarding(jsonb) to authenticated;

-- catalogs with plain coordinates
create view cv.metros_v with (security_invoker = true) as
  select id, name, region, country, radius_km, extensions.st_y(center::extensions.geometry) as lat, extensions.st_x(center::extensions.geometry) as lng from cv.metros;
create view cv.campuses_v with (security_invoker = true) as
  select id, name, metro_id, email_domain, extensions.st_y(center::extensions.geometry) as lat, extensions.st_x(center::extensions.geometry) as lng from cv.campuses;
grant select on cv.metros_v, cv.campuses_v to anon, authenticated;
