-- Caravan v3 core schema (Nov 28, 2026)
-- Lives in its own Postgres schema `cv` so it can sit next to the prototype's public.* tables
-- (public.profiles, public.feed_sources, ... already exist). Expose `cv` in Supabase:
-- Dashboard > Project Settings > API > Exposed schemas: add `cv`.
--
-- Design notes
--  * Culture is modelled as optional, situational LENSES (holiday calendar, housing norms, regional hub, ...),
--    never as a single required bucket. Every lens a user holds has its own visibility and "use for matching" flag.
--  * Topics (h1b, opt, housing, sublease, ...) are a flat, composable vocabulary shared by events, feed items and
--    filters. Filters combine topics + lenses + life stage + proximity; ranking is done at the edge (Worker).
--  * Field-level privacy: RLS decides which ROWS a viewer may read; cv.profile_card() decides which FIELDS of a
--    profile row a viewer sees. Clients never select cv.profiles of other people directly.

create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create schema if not exists cv;
grant usage on schema cv to anon, authenticated, service_role;

-- ---------------------------------------------------------------- enums
create type cv.life_stage as enum ('pre_arrival', 'current_student', 'early_career');
create type cv.visibility as enum ('public', 'campus', 'connections', 'private');
create type cv.location_precision as enum ('exact', 'neighborhood', 'campus', 'metro');
create type cv.event_kind as enum ('campus', 'neighborhood', 'cultural', 'city_integration', 'career', 'sports', 'social');
create type cv.feed_kind as enum ('post', 'thread', 'curated', 'resource', 'event_promo', 'listing');
create type cv.source_kind as enum ('campus_calendar', 'community_org', 'ambassador', 'rss', 'newsletter', 'official_gov', 'partner');
create type cv.lens_kind as enum ('holiday_calendar', 'housing_norms', 'family_context', 'regional_hub', 'language', 'food_practice', 'community');
create type cv.connection_status as enum ('pending', 'accepted', 'declined', 'blocked');
create type cv.interaction_kind as enum ('view', 'save', 'hide', 'rsvp', 'click', 'report');

-- ---------------------------------------------------------------- catalogs (read-only for clients)
create table cv.metros (
  id          text primary key,                       -- 'atlanta-ga'
  name        text not null,
  region      text not null,                          -- 'GA'
  country     text not null default 'US',
  center      extensions.geography(point, 4326) not null,
  radius_km   real not null default 40                -- metro fallback radius
);

create table cv.campuses (
  id          text primary key,                       -- 'gatech'
  name        text not null,
  metro_id    text not null references cv.metros(id),
  center      extensions.geography(point, 4326) not null,
  email_domain text,
  public_school_id bigint                              -- optional link to public.schools.id
);

create table cv.topics (
  id          text primary key check (id ~ '^[a-z0-9_]{2,32}$'),   -- 'h1b', 'opt', 'housing'
  label       text not null,
  parent_id   text references cv.topics(id),          -- 'h1b' -> 'immigration' (broaden on demand)
  stages      cv.life_stage[] not null default '{pre_arrival,current_student,early_career}',
  sensitive   boolean not null default false           -- never used as a public profile tag
);

create table cv.lenses (
  id          text primary key check (id ~ '^[a-z0-9_:-]{2,48}$'),  -- 'holiday:diwali', 'hub:south_asia'
  kind        cv.lens_kind not null,
  label       text not null,
  description text,
  -- months a holiday-calendar lens is "active" (1-12); boosts related items in-season
  active_months smallint[] not null default '{}',
  related_topics text[] not null default '{}'
);

create table cv.interests (
  id          text primary key check (id ~ '^[a-z0-9_]{2,32}$'),   -- 'cricket', 'bouldering', 'late_night_study'
  label       text not null,
  category    text not null check (category in ('hobby', 'sport', 'study_habit', 'work_habit', 'food', 'arts', 'tech', 'faith_service', 'outdoors'))
);

-- ---------------------------------------------------------------- people
create table cv.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text not null check (char_length(display_name) between 1 and 60),
  pronouns      text,
  life_stage    cv.life_stage not null,
  campus_id     text references cv.campuses(id),
  metro_id      text references cv.metros(id),
  home_country  text check (home_country ~ '^[A-Z]{2}$'),
  home_region   text,                                   -- free text e.g. 'Kerala', 'Lagos'
  program       text,                                   -- 'MS CS'
  arrival_term  text check (arrival_term ~ '^(Spring|Summer|Fall) 20[0-9]{2}$'),
  languages     text[] not null default '{}',           -- BCP-47 codes
  bio           text check (char_length(bio) <= 400),
  -- where the user is, at the precision THEY chose. Exact points are never readable by others.
  home_point    extensions.geography(point, 4326),
  home_precision cv.location_precision not null default 'campus',
  -- per-field visibility, e.g. {"home_country":"public","home_region":"connections","program":"campus"}
  field_visibility jsonb not null default
    '{"pronouns":"public","home_country":"public","home_region":"connections","program":"campus","arrival_term":"public","languages":"public","bio":"public","campus_id":"public"}'::jsonb,
  discoverable  boolean not null default true,          -- appears in matches at all
  verified_campus boolean not null default false,       -- set by service role after .edu check
  trust_score   real not null default 0.5 check (trust_score between 0 and 1),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table cv.preferences (
  user_id        uuid primary key references cv.profiles(id) on delete cascade,
  topics         text[] not null default '{}',          -- followed topics (ids in cv.topics)
  muted_topics   text[] not null default '{}',
  radius_km      real not null default 8 check (radius_km between 0.5 and 200),
  max_transit_min smallint check (max_transit_min between 5 and 180),
  feed_sort      text not null default 'relevance' check (feed_sort in ('relevance', 'nearby', 'recent', 'trusted')),
  pod_size_pref  smallint not null default 4 check (pod_size_pref between 2 and 8),
  intro_style    text not null default 'event_anchored' check (intro_style in ('event_anchored', 'pod', 'one_to_one', 'none')),
  quiet_hours    int4range,                              -- minutes after midnight local
  updated_at     timestamptz not null default now()
);

create table cv.user_lenses (
  user_id     uuid not null references cv.profiles(id) on delete cascade,
  lens_id     text not null references cv.lenses(id),
  visibility  cv.visibility not null default 'private',
  use_for_feed     boolean not null default true,       -- boosts feed/events; no one else sees this
  use_for_matching boolean not null default false,      -- opt-in: shared lenses can raise match scores
  weight      real not null default 1 check (weight between 0 and 2),
  primary key (user_id, lens_id)
);

create table cv.user_interests (
  user_id     uuid not null references cv.profiles(id) on delete cascade,
  interest_id text not null references cv.interests(id),
  level       smallint not null default 2 check (level between 1 and 3),   -- 1 curious, 2 regular, 3 core
  visibility  cv.visibility not null default 'public',
  primary key (user_id, interest_id)
);

create table cv.connections (
  requester   uuid not null references cv.profiles(id) on delete cascade,
  addressee   uuid not null references cv.profiles(id) on delete cascade,
  status      cv.connection_status not null default 'pending',
  context     jsonb not null default '{}',               -- {"event_id": "...", "pod_id": "...", "note": "..."}
  created_at  timestamptz not null default now(),
  responded_at timestamptz,
  primary key (requester, addressee),
  check (requester <> addressee)
);

-- ---------------------------------------------------------------- sources (opt-in, curated; no scraping)
create table cv.sources (
  id          uuid primary key default gen_random_uuid(),
  kind        cv.source_kind not null,
  name        text not null,
  url         text,
  metro_id    text references cv.metros(id),
  campus_id   text references cv.campuses(id),
  topics      text[] not null default '{}',
  lens_ids    text[] not null default '{}',
  trust       real not null default 0.6 check (trust between 0 and 1),   -- curator-set
  is_default  boolean not null default false,             -- on for everyone in that metro/campus
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table cv.user_sources (
  user_id     uuid not null references cv.profiles(id) on delete cascade,
  source_id   uuid not null references cv.sources(id) on delete cascade,
  enabled     boolean not null default true,               -- false = explicitly opted OUT of a default source
  created_at  timestamptz not null default now(),
  primary key (user_id, source_id)
);

-- ---------------------------------------------------------------- events
create table cv.events (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 3 and 140),
  description text,
  kind        cv.event_kind not null,
  starts_at   timestamptz not null,
  ends_at     timestamptz,
  metro_id    text not null references cv.metros(id),
  campus_id   text references cv.campuses(id),
  venue_name  text,
  point       extensions.geography(point, 4326),
  precision   cv.location_precision not null default 'exact',
  transit_minutes_from_campus smallint,                    -- precomputed by ingest job, nullable
  cost_usd    numeric(8,2) not null default 0,
  topics      text[] not null default '{}',
  lens_ids    text[] not null default '{}',
  stages      cv.life_stage[] not null default '{pre_arrival,current_student,early_career}',
  source_id   uuid references cv.sources(id) on delete set null,
  host_id     uuid references cv.profiles(id) on delete set null,
  url         text,
  audience    cv.visibility not null default 'public',      -- 'campus' = verified members of campus_id only
  rsvp_count  int not null default 0,
  hidden      boolean not null default false,               -- moderation
  created_at  timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at),
  check (audience in ('public', 'campus'))
);

create table cv.event_rsvps (
  event_id    uuid not null references cv.events(id) on delete cascade,
  user_id     uuid not null references cv.profiles(id) on delete cascade,
  status      text not null default 'going' check (status in ('going', 'interested')),
  open_to_intro boolean not null default false,              -- event-anchored intros: "say hi before/at the event"
  created_at  timestamptz not null default now(),
  primary key (event_id, user_id)
);

-- ---------------------------------------------------------------- feed
create table cv.feed_items (
  id          uuid primary key default gen_random_uuid(),
  kind        cv.feed_kind not null,
  title       text not null check (char_length(title) between 3 and 200),
  body        text check (char_length(body) <= 4000),
  url         text,
  media_url   text,
  author_id   uuid references cv.profiles(id) on delete set null,    -- peer / ambassador posts
  source_id   uuid references cv.sources(id) on delete cascade,      -- curated / opt-in sources
  event_id    uuid references cv.events(id) on delete cascade,
  metro_id    text references cv.metros(id),                          -- null = not place-bound (e.g. OPT explainer)
  campus_id   text references cv.campuses(id),
  point       extensions.geography(point, 4326),
  topics      text[] not null default '{}',
  lens_ids    text[] not null default '{}',
  stages      cv.life_stage[] not null default '{pre_arrival,current_student,early_career}',
  audience    cv.visibility not null default 'public' check (audience in ('public', 'campus', 'connections')),
  evergreen   boolean not null default false,                         -- explainers: no freshness decay
  trust       real not null default 0.5 check (trust between 0 and 1),
  saves       int not null default 0,
  replies     int not null default 0,
  hidden      boolean not null default false,
  published_at timestamptz not null default now(),
  check (author_id is not null or source_id is not null)
);

create table cv.feed_interactions (
  user_id     uuid not null references cv.profiles(id) on delete cascade,
  item_id     uuid not null,
  item_type   text not null check (item_type in ('feed', 'event')),
  kind        cv.interaction_kind not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, item_type, item_id, kind)
);

-- ---------------------------------------------------------------- pods (low-pressure groups)
create table cv.pods (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  anchor_interest text references cv.interests(id),
  anchor_event uuid references cv.events(id) on delete set null,
  metro_id    text not null references cv.metros(id),
  campus_id   text references cv.campuses(id),
  max_size    smallint not null default 6 check (max_size between 2 and 12),
  open        boolean not null default true,
  created_by  uuid references cv.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table cv.pod_members (
  pod_id      uuid not null references cv.pods(id) on delete cascade,
  user_id     uuid not null references cv.profiles(id) on delete cascade,
  joined_at   timestamptz not null default now(),
  primary key (pod_id, user_id)
);

create table cv.blocks (
  blocker     uuid not null references cv.profiles(id) on delete cascade,
  blocked     uuid not null references cv.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker, blocked)
);

-- ---------------------------------------------------------------- indexes
create index events_point_gix      on cv.events using gist (point);
create index events_metro_time_idx on cv.events (metro_id, starts_at) where not hidden;
create index events_campus_time_idx on cv.events (campus_id, starts_at) where not hidden and campus_id is not null;
create index events_topics_gin     on cv.events using gin (topics);
create index events_lenses_gin     on cv.events using gin (lens_ids);
create index events_title_trgm     on cv.events using gin (title extensions.gin_trgm_ops);

create index feed_point_gix        on cv.feed_items using gist (point);
create index feed_metro_pub_idx    on cv.feed_items (metro_id, published_at desc) where not hidden;
create index feed_global_pub_idx   on cv.feed_items (published_at desc) where not hidden and metro_id is null;
create index feed_topics_gin       on cv.feed_items using gin (topics);
create index feed_lenses_gin       on cv.feed_items using gin (lens_ids);
create index feed_source_idx       on cv.feed_items (source_id, published_at desc);
create index feed_author_idx       on cv.feed_items (author_id, published_at desc);

create index profiles_metro_idx    on cv.profiles (metro_id) where discoverable;
create index profiles_campus_idx   on cv.profiles (campus_id) where discoverable;
create index profiles_home_gix     on cv.profiles using gist (home_point);
create index user_interests_interest_idx on cv.user_interests (interest_id);
create index user_lenses_match_idx on cv.user_lenses (lens_id) where use_for_matching;
create index connections_addressee_idx on cv.connections (addressee, status);
create index rsvps_user_idx        on cv.event_rsvps (user_id);
create index interactions_user_time_idx on cv.feed_interactions (user_id, created_at desc);
create index sources_metro_idx     on cv.sources (metro_id) where active;
create index pod_members_user_idx  on cv.pod_members (user_id);

-- ---------------------------------------------------------------- helpers
create or replace function cv.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger profiles_touch before update on cv.profiles for each row execute function cv.touch_updated_at();
create trigger prefs_touch before update on cv.preferences for each row execute function cv.touch_updated_at();

-- users may not grant themselves verification or trust
create or replace function cv.guard_profile_columns() returns trigger language plpgsql as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    new.verified_campus := old.verified_campus;
    new.trust_score := old.trust_score;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on cv.profiles for each row execute function cv.guard_profile_columns();

create or replace function cv.is_connected(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = cv, public as $$
  select exists (select 1 from cv.connections c
                 where c.status = 'accepted'
                   and ((c.requester = a and c.addressee = b) or (c.requester = b and c.addressee = a)));
$$;

create or replace function cv.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = cv, public as $$
  select exists (select 1 from cv.blocks k where (k.blocker = a and k.blocked = b) or (k.blocker = b and k.blocked = a));
$$;

create or replace function cv.same_verified_campus(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = cv, public as $$
  select exists (select 1 from cv.profiles p, cv.profiles q
                 where p.id = a and q.id = b and p.verified_campus and q.verified_campus and p.campus_id = q.campus_id);
$$;

-- can `viewer` see something that `owner` marked with visibility `v`?
create or replace function cv.can_see(viewer uuid, owner uuid, v cv.visibility) returns boolean
language sql stable security definer set search_path = cv, public as $$
  select case
    when viewer = owner then true
    when viewer is null then v = 'public'
    when cv.is_blocked(viewer, owner) then false
    when v = 'public' then true
    when v = 'campus' then cv.same_verified_campus(viewer, owner)
    when v = 'connections' then cv.is_connected(viewer, owner)
    else false end;
$$;

-- Viewer-scoped wrappers for RLS policies. The two-argument helpers above are NOT callable by clients
-- (they would let anyone probe whether two strangers are connected or blocked each other).
create or replace function cv.i_am_connected_to(other uuid) returns boolean
language sql stable security definer set search_path = cv, public as $$ select cv.is_connected(auth.uid(), other) $$;
create or replace function cv.i_am_blocked_with(other uuid) returns boolean
language sql stable security definer set search_path = cv, public as $$ select cv.is_blocked(auth.uid(), other) $$;
create or replace function cv.i_am_in_pod(pod uuid) returns boolean
language sql stable security definer set search_path = cv, public as $$
  select exists (select 1 from cv.pod_members m where m.pod_id = pod and m.user_id = auth.uid()) $$;
create or replace function cv.pod_has_room(pod uuid) returns boolean
language sql stable security definer set search_path = cv, public as $$
  select exists (select 1 from cv.pods p where p.id = pod and p.open
                 and (select count(*) from cv.pod_members m where m.pod_id = p.id) < p.max_size) $$;
create or replace function cv.i_rsvped(ev uuid) returns boolean
language sql stable security definer set search_path = cv, public as $$
  select exists (select 1 from cv.event_rsvps r where r.event_id = ev and r.user_id = auth.uid()) $$;
create or replace function cv.i_am_verified_at(campus text) returns boolean
language sql stable security definer set search_path = cv, public as $$
  select exists (select 1 from cv.profiles me where me.id = auth.uid() and me.verified_campus and me.campus_id = campus) $$;

-- The ONLY way to read another member's profile: fields filtered by that member's field_visibility.
-- Exact location is never returned; distance is bucketed.
create or replace function cv.profile_card(target uuid) returns jsonb
language plpgsql stable security definer set search_path = cv, public, extensions as $$
declare
  me uuid := auth.uid();
  p cv.profiles;
  out jsonb;
  f text;
  vis cv.visibility;
  dist_km real;
begin
  select * into p from cv.profiles where id = target;
  if not found or (me is distinct from target and (not p.discoverable or cv.is_blocked(me, target))) then
    return null;
  end if;
  out := jsonb_build_object('id', p.id, 'display_name', p.display_name, 'life_stage', p.life_stage,
                            'metro_id', p.metro_id, 'verified_campus', p.verified_campus);
  foreach f in array array['pronouns','home_country','home_region','program','arrival_term','languages','bio','campus_id'] loop
    vis := coalesce((p.field_visibility ->> f)::cv.visibility, 'private');
    if cv.can_see(me, target, vis) then
      out := out || jsonb_build_object(f, to_jsonb(p) -> f);
    end if;
  end loop;
  out := out || jsonb_build_object(
    'interests', coalesce((select jsonb_agg(jsonb_build_object('id', ui.interest_id, 'level', ui.level))
                           from cv.user_interests ui where ui.user_id = target and cv.can_see(me, target, ui.visibility)), '[]'),
    'lenses', coalesce((select jsonb_agg(ul.lens_id)
                        from cv.user_lenses ul where ul.user_id = target and cv.can_see(me, target, ul.visibility)), '[]'));
  if me is not null and me <> target then
    select extensions.st_distance(a.home_point, p.home_point) / 1000 into dist_km
      from cv.profiles a where a.id = me and a.home_point is not null and p.home_point is not null;
    if dist_km is not null then
      out := out || jsonb_build_object('distance_bucket',
        case when dist_km < 2 then 'under_2km' when dist_km < 5 then 'under_5km' when dist_km < 15 then 'under_15km' else 'same_metro' end);
    end if;
  end if;
  return out;
end $$;

-- Candidate retrieval for matching. Scoring happens at the edge (packages/shared/src/matching.ts) so it is
-- testable and tunable without migrations. Only data the candidate allows is returned:
--   interests the viewer may see, and lenses the candidate opted in to use_for_matching AND the viewer may see.
create or replace function cv.match_candidates(lim int default 200) returns table (
  user_id uuid, display_name text, life_stage cv.life_stage, campus_id text, same_campus boolean,
  languages text[], interests jsonb, lenses text[], distance_km real, trust real, mutual_events int
) language sql stable security definer set search_path = cv, public, extensions as $$
  with me as (select * from cv.profiles where id = auth.uid())
  select q.id,
         q.display_name,
         q.life_stage,
         case when cv.can_see(me.id, q.id, coalesce((q.field_visibility->>'campus_id')::cv.visibility, 'private')) then q.campus_id end,
         (q.campus_id = me.campus_id),
         case when cv.can_see(me.id, q.id, coalesce((q.field_visibility->>'languages')::cv.visibility, 'private')) then q.languages else '{}' end,
         coalesce((select jsonb_agg(jsonb_build_object('id', ui.interest_id, 'level', ui.level))
                   from cv.user_interests ui where ui.user_id = q.id and cv.can_see(me.id, q.id, ui.visibility)), '[]'),
         coalesce((select array_agg(ul.lens_id) from cv.user_lenses ul
                   where ul.user_id = q.id and ul.use_for_matching and cv.can_see(me.id, q.id, ul.visibility)), '{}'),
         case when me.home_point is not null and q.home_point is not null
              then round((st_distance(me.home_point, q.home_point) / 1000)::numeric, 0)::real end,   -- rounded: no trilateration
         q.trust_score,
         (select count(*)::int from cv.event_rsvps r1 join cv.event_rsvps r2 on r1.event_id = r2.event_id
           join cv.events e on e.id = r1.event_id
          where r1.user_id = me.id and r2.user_id = q.id and e.starts_at > now() - interval '1 day')
    from me, cv.profiles q
   where q.id <> me.id
     and q.discoverable
     and q.metro_id = me.metro_id
     and not cv.is_blocked(me.id, q.id)
     and not exists (select 1 from cv.connections c where (c.requester = me.id and c.addressee = q.id) or (c.requester = q.id and c.addressee = me.id))
   order by (q.campus_id = me.campus_id) desc, q.trust_score desc
   limit greatest(1, least(lim, 500));
$$;

-- Event candidates within a radius (meters) of a point, honoring audience. Called repeatedly by the Worker's
-- cold-start ladder with growing radii / relaxed filters.
create or replace function cv.events_near(
  lat double precision, lng double precision, radius_m double precision,
  metro text, from_ts timestamptz, to_ts timestamptz,
  want_topics text[] default null, want_lenses text[] default null, lim int default 150
) returns table (event cv.events, distance_m double precision)
language sql stable security invoker set search_path = cv, public, extensions as $$
  select e, case when e.point is null then null else st_distance(e.point, st_makepoint(lng, lat)::geography) end
    from cv.events e
   where not e.hidden
     and e.starts_at between from_ts and to_ts
     and (metro is null or e.metro_id = metro)
     and (radius_m is null or e.point is null and e.metro_id = metro
          or st_dwithin(e.point, st_makepoint(lng, lat)::geography, radius_m))
     and (want_topics is null or e.topics && want_topics)
     and (want_lenses is null or e.lens_ids && want_lenses)
   order by e.starts_at
   limit greatest(1, least(lim, 400));
$$;

-- ---------------------------------------------------------------- RLS
alter table cv.metros enable row level security;
alter table cv.campuses enable row level security;
alter table cv.topics enable row level security;
alter table cv.lenses enable row level security;
alter table cv.interests enable row level security;
alter table cv.profiles enable row level security;
alter table cv.preferences enable row level security;
alter table cv.user_lenses enable row level security;
alter table cv.user_interests enable row level security;
alter table cv.connections enable row level security;
alter table cv.sources enable row level security;
alter table cv.user_sources enable row level security;
alter table cv.events enable row level security;
alter table cv.event_rsvps enable row level security;
alter table cv.feed_items enable row level security;
alter table cv.feed_interactions enable row level security;
alter table cv.pods enable row level security;
alter table cv.pod_members enable row level security;
alter table cv.blocks enable row level security;

-- catalogs: world-readable, service-role writes
create policy catalog_read on cv.metros    for select using (true);
create policy catalog_read on cv.campuses  for select using (true);
create policy catalog_read on cv.topics    for select using (true);
create policy catalog_read on cv.lenses    for select using (true);
create policy catalog_read on cv.interests for select using (true);
create policy sources_read on cv.sources   for select using (active);

-- profiles: owners only. Everyone else goes through cv.profile_card() / cv.match_candidates().
create policy own_profile_select on cv.profiles for select using (id = auth.uid());
create policy own_profile_insert on cv.profiles for insert with check (id = auth.uid());
create policy own_profile_update on cv.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy own_profile_delete on cv.profiles for delete using (id = auth.uid());

create policy own_prefs on cv.preferences for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_lenses on cv.user_lenses for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_interests on cv.user_interests for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_sources on cv.user_sources for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_interactions on cv.feed_interactions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_blocks on cv.blocks for all using (blocker = auth.uid()) with check (blocker = auth.uid());

-- connections: both parties read; requester creates pending; addressee answers
create policy conn_read on cv.connections for select using (auth.uid() in (requester, addressee));
create policy conn_request on cv.connections for insert
  with check (requester = auth.uid() and status = 'pending' and not cv.i_am_blocked_with(addressee));
create policy conn_answer on cv.connections for update using (addressee = auth.uid())
  with check (addressee = auth.uid() and status in ('accepted', 'declined', 'blocked'));
create policy conn_withdraw on cv.connections for delete using (auth.uid() in (requester, addressee));

-- events: public ones to all; campus-audience ones to verified members of that campus
create policy events_read on cv.events for select using (
  not hidden and (audience = 'public'
    or (audience = 'campus' and cv.i_am_verified_at(campus_id))
    or host_id = auth.uid()));
create policy events_host_insert on cv.events for insert with check (host_id = auth.uid() and source_id is null);
create policy events_host_update on cv.events for update using (host_id = auth.uid()) with check (host_id = auth.uid());

create policy rsvp_own on cv.event_rsvps for all using (user_id = auth.uid()) with check (user_id = auth.uid());
-- people going who opted into intros are visible to other attendees (names come via profile_card)
create policy rsvp_intro_read on cv.event_rsvps for select using (
  open_to_intro and cv.i_rsvped(event_id));

-- feed: public; campus (verified same campus); connections (author's connections)
create policy feed_read on cv.feed_items for select using (
  not hidden and (
    audience = 'public'
    or author_id = auth.uid()
    or (audience = 'campus' and cv.i_am_verified_at(campus_id))
    or (audience = 'connections' and author_id is not null and cv.i_am_connected_to(author_id))));
create policy feed_author_insert on cv.feed_items for insert with check (author_id = auth.uid() and source_id is null and kind in ('post', 'thread', 'listing'));
create policy feed_author_update on cv.feed_items for update using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy feed_author_delete on cv.feed_items for delete using (author_id = auth.uid());

create policy pods_read on cv.pods for select using (open or cv.i_am_in_pod(id));
create policy pods_create on cv.pods for insert with check (created_by = auth.uid());
create policy pod_members_read on cv.pod_members for select using (cv.i_am_in_pod(pod_id));
create policy pod_join on cv.pod_members for insert with check (user_id = auth.uid() and cv.pod_has_room(pod_id));
create policy pod_leave on cv.pod_members for delete using (user_id = auth.uid());

-- grants (RLS still applies)
grant select on all tables in schema cv to anon;
grant select, insert, update, delete on all tables in schema cv to authenticated;
grant all on all tables in schema cv to service_role;
grant execute on function cv.profile_card(uuid), cv.match_candidates(int), cv.events_near(double precision, double precision, double precision, text, timestamptz, timestamptz, text[], text[], int) to anon, authenticated;
revoke execute on function cv.is_connected(uuid, uuid), cv.is_blocked(uuid, uuid), cv.same_verified_campus(uuid, uuid), cv.can_see(uuid, uuid, cv.visibility) from public, anon, authenticated;
grant execute on function cv.is_connected(uuid, uuid), cv.is_blocked(uuid, uuid), cv.same_verified_campus(uuid, uuid), cv.can_see(uuid, uuid, cv.visibility) to service_role;
grant execute on function cv.i_am_connected_to(uuid), cv.i_am_blocked_with(uuid), cv.i_am_in_pod(uuid), cv.pod_has_room(uuid), cv.i_rsvped(uuid), cv.i_am_verified_at(text) to anon, authenticated;
-- anon reads catalogs, public events and public feed only
revoke select on cv.profiles, cv.preferences, cv.user_lenses, cv.user_interests, cv.connections, cv.user_sources, cv.feed_interactions, cv.blocks, cv.event_rsvps, cv.pod_members from anon;
