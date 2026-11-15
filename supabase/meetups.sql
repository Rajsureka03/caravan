-- Caravan Meetup Concierge. APPLIED Nov 10, 2026 to javznbuiujiywzavssiw as migrations meetup_concierge,
-- meetup_suggest_fix_alias and campus_venues_split_team_policy. This file is the combined, current version.
-- Works with the existing friendships(user_a < user_b) and profiles tables. Nothing here exposes anyone's location:
-- coordinates are rounded to ~100 m, kept for 2 hours, readable only inside the SECURITY DEFINER functions below,
-- and the functions return distances to venues, never the other person's position.

-- 1. Curated campus spots -------------------------------------------------------------------------------
create table if not exists public.campus_venues (
  id          text primary key,                                   -- e.g. 'gt-jlsc'
  school      text not null,                                      -- matches profiles.school
  name        text not null,
  kind        text not null check (kind in ('cafe', 'study', 'outdoor', 'student_center', 'dining', 'other')),
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  note        text,
  indoor      boolean not null default true,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists campus_venues_school on public.campus_venues (school) where active;
alter table public.campus_venues enable row level security;
drop policy if exists "campus_venues: signed-in read" on public.campus_venues;
create policy "campus_venues: signed-in read" on public.campus_venues for select to authenticated using (active);
drop policy if exists "campus_venues: team write" on public.campus_venues;
drop policy if exists "campus_venues: team insert" on public.campus_venues;
drop policy if exists "campus_venues: team update" on public.campus_venues;
drop policy if exists "campus_venues: team delete" on public.campus_venues;
create policy "campus_venues: team insert" on public.campus_venues for insert to authenticated with check ((select public.verify_is_team()));
create policy "campus_venues: team update" on public.campus_venues for update to authenticated using ((select public.verify_is_team())) with check ((select public.verify_is_team()));
create policy "campus_venues: team delete" on public.campus_venues for delete to authenticated using ((select public.verify_is_team()));

-- Seed (coordinates approximate: check each on a map before launch)
insert into public.campus_venues (id, school, name, kind, lat, lng, note, indoor) values
  ('gt-jlsc',    'Georgia Institute of Technology', 'John Lewis Student Center',        'student_center', 33.7739, -84.3988, 'Lounges, food court and the Bagel Break crowd', true),
  ('gt-culc',    'Georgia Institute of Technology', 'Clough Commons (CULC)',            'study',          33.7746, -84.3964, 'Open study tables, easy to find', true),
  ('gt-green',   'Georgia Institute of Technology', 'Tech Green',                       'outdoor',        33.7748, -84.3972, 'The big lawn in the middle of campus', false),
  ('gt-library', 'Georgia Institute of Technology', 'Price Gilbert Library',            'study',          33.7743, -84.3955, 'Quiet floors and group rooms', true),
  ('gt-techsq',  'Georgia Institute of Technology', 'Tech Square cafes',                'cafe',           33.7768, -84.3893, 'Coffee and food on 5th Street', true),
  ('gt-kendeda', 'Georgia Institute of Technology', 'Kendeda Building',                 'study',          33.7787, -84.3996, 'Bright atrium with seating', true),
  ('gt-crc',     'Georgia Institute of Technology', 'Campus Recreation Center',         'outdoor',        33.7756, -84.4038, 'Grab a smoothie or shoot hoops', true),
  ('gt-moore',   'Georgia Institute of Technology', 'Bill Moore Student Success Center','student_center', 33.7727, -84.3930, 'Next to Bobby Dodd Stadium', true),
  ('em-esc',     'Emory University',                'Emory Student Center',             'student_center', 33.7893, -84.3238, 'Dining, lounges and the main hangout', true),
  ('em-quad',    'Emory University',                'The Quad',                         'outdoor',        33.7908, -84.3245, 'The green heart of campus', false),
  ('em-woodruff','Emory University',                'Woodruff Library',                 'study',          33.7904, -84.3237, 'Cox Hall and group study nearby', true),
  ('em-village', 'Emory University',                'Emory Village cafes',              'cafe',           33.7956, -84.3243, 'Coffee just off campus', true)
on conflict (id) do nothing;

-- 2. Optional self-described tags (transfer, first-gen, peer mentor...) beyond the profile fields ---------
-- Students add these themselves; only visible ones are shared, and only with friends. No ethnicity or other
-- sensitive categories here: profiles.ethnicity stays opt-in and is never used for matching or meetups.
create table if not exists public.student_tags (
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('transfer', 'first_gen', 'peer_mentor', 'grad_student', 'commuter', 'athlete', 'veteran', 'language')),
  value      text not null default '' check (char_length(value) <= 60),
  visible    boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, value)
);
alter table public.student_tags enable row level security;
drop policy if exists "student_tags: own rows" on public.student_tags;
create policy "student_tags: own rows" on public.student_tags for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 3. Once-per-pair prompt, short-lived locations, proposals -----------------------------------------------
create table if not exists public.meetup_prompts (
  user_id  uuid not null references auth.users (id) on delete cascade,
  other_id uuid not null references auth.users (id) on delete cascade,
  shown_at timestamptz not null default now(),
  primary key (user_id, other_id)
);
alter table public.meetup_prompts enable row level security;   -- no policies: only the functions below touch it

create table if not exists public.meetup_locations (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  lat        numeric(7, 3) not null,                        -- rounded to ~100 m
  lng        numeric(8, 3) not null,
  expires_at timestamptz not null default now() + interval '2 hours'
);
alter table public.meetup_locations enable row level security; -- no policies: never readable directly

create table if not exists public.meetup_proposals (
  id           uuid primary key default gen_random_uuid(),
  proposer     uuid not null references auth.users (id) on delete cascade,
  invitee      uuid not null references auth.users (id) on delete cascade,
  kind         text not null check (kind in ('spot', 'event', 'custom')),
  venue_id     text references public.campus_venues (id) on delete set null,
  event_id     text,                                         -- Caravan Events id, when kind = 'event'
  place        text not null check (char_length(place) between 1 and 120),
  title        text check (char_length(title) <= 160),
  starts_at    timestamptz,
  ends_at      timestamptz,
  status       text not null default 'proposed' check (status in ('proposed', 'accepted', 'declined', 'cancelled')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  check (proposer <> invitee)
);
create index if not exists meetup_proposals_invitee on public.meetup_proposals (invitee, created_at desc);
create index if not exists meetup_proposals_proposer on public.meetup_proposals (proposer, created_at desc);
create index if not exists meetup_proposals_venue on public.meetup_proposals (venue_id);
create index if not exists meetup_prompts_other on public.meetup_prompts (other_id);
alter table public.meetup_proposals enable row level security;
drop policy if exists "meetup_proposals: participants read" on public.meetup_proposals;
create policy "meetup_proposals: participants read" on public.meetup_proposals for select to authenticated
  using ((select auth.uid()) in (proposer, invitee));        -- writes only through the functions below

-- 4. Functions --------------------------------------------------------------------------------------------
create or replace function public.meetup_are_friends(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships f where f.user_a = least(p_a, p_b) and f.user_b = greatest(p_a, p_b));
$$;

-- true the first time this user sees the card for this friend (any device), false after
create or replace function public.meetup_prompt_claim(p_with uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n int;
begin
  if me is null or not public.meetup_are_friends(me, p_with) then return false; end if;
  insert into public.meetup_prompts (user_id, other_id) values (me, p_with) on conflict do nothing;
  get diagnostics n = row_count;
  return n = 1;
end $$;

create or replace function public.meetup_share_location(p_lat double precision, p_lng double precision) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'bad_location'; end if;
  insert into public.meetup_locations (user_id, lat, lng, expires_at) values (me, round(p_lat::numeric, 3), round(p_lng::numeric, 3), now() + interval '2 hours')
  on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng, expires_at = excluded.expires_at;
  delete from public.meetup_locations where expires_at < now();      -- housekeeping
end $$;

-- haversine distance in metres
create or replace function public.meetup_distance(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision) returns double precision
language sql immutable set search_path = '' as $$
  select 2 * 6371000 * asin(least(1, sqrt(power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))));
$$;

-- Spots for the two schools, ranked from the halfway point (both shared a location in the last 2 hours), from you
-- (only you did), or from the middle of the venues (neither). Returns distances, never the friend's position.
create or replace function public.meetup_suggest(p_with uuid, p_limit int default 8)
returns table (venue_id text, school text, name text, kind text, note text, lat double precision, lng double precision,
               basis text, metres_from_you double precision, metres_fair double precision)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); a record; b record; c_lat double precision; c_lng double precision; v_basis text;
begin
  if me is null or not public.meetup_are_friends(me, p_with) then return; end if;
  select l.lat::float8 as la, l.lng::float8 as ln into a from public.meetup_locations l where l.user_id = me and l.expires_at > now();
  select l.lat::float8 as la, l.lng::float8 as ln into b from public.meetup_locations l where l.user_id = p_with and l.expires_at > now();
  if a.la is not null and b.la is not null and public.meetup_distance(a.la, a.ln, b.la, b.ln) < 30000 then
    -- short distances: the plain average is within metres of the true geographic midpoint
    c_lat := (a.la + b.la) / 2; c_lng := (a.ln + b.ln) / 2; v_basis := 'midpoint';
  elsif a.la is not null then c_lat := a.la; c_lng := a.ln; v_basis := 'you';
  else v_basis := 'campus';
  end if;
  return query
  with sc as (select p.school as sch from public.profiles p where p.id in (me, p_with) and p.school is not null),
  vs as (select v.id as vid, v.school as vschool, v.name as vname, v.kind as vkind, v.note as vnote, v.lat as vlat, v.lng as vlng
         from public.campus_venues v where v.active and v.school in (select sc.sch from sc)),
  ctr as (select coalesce(c_lat, avg(vs.vlat)) as clat, coalesce(c_lng, avg(vs.vlng)) as clng from vs),
  scored as (
    select vs.*,
           case when a.la is not null then public.meetup_distance(a.la, a.ln, vs.vlat, vs.vlng) end as d_you,
           case when v_basis = 'midpoint' then greatest(public.meetup_distance(a.la, a.ln, vs.vlat, vs.vlng), public.meetup_distance(b.la, b.ln, vs.vlat, vs.vlng)) end as d_fair,
           public.meetup_distance(ctr.clat, ctr.clng, vs.vlat, vs.vlng) as d_ctr
    from vs, ctr)
  select s.vid, s.vschool, s.vname, s.vkind, s.vnote, s.vlat, s.vlng, v_basis, s.d_you, s.d_fair
  from scored s
  order by coalesce(s.d_fair, s.d_ctr)
  limit greatest(1, least(p_limit, 20));
end $$;

-- What two friends bring each other: the friend's shareable profile fields (never ethnicity) + visible tags
create or replace function public.meetup_bridge(p_with uuid)
returns table (major text, segment text, degree text, grad_year text, country text, school text, orgs text[], tags text[])
language sql stable security definer set search_path = '' as $$
  select p.major, p.segment, p.degree, p.grad_year, p.country, p.school, p.orgs,
         array(select t.kind || case when t.value <> '' then ':' || t.value else '' end from public.student_tags t where t.user_id = p_with and t.visible)
  from public.profiles p
  where p.id = p_with and public.meetup_are_friends((select auth.uid()), p_with);
$$;

-- Save a proposal (the chat card is sent separately with send_message). p_plan = the card's JSON.
create or replace function public.meetup_propose(p_with uuid, p_plan jsonb) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); new_id uuid; k text := coalesce(p_plan->>'kind', 'spot');
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.meetup_are_friends(me, p_with) then raise exception 'not_friends'; end if;
  if (select count(*) from public.meetup_proposals where proposer = me and created_at > now() - interval '1 day') >= 30 then raise exception 'too_many'; end if;
  insert into public.meetup_proposals (proposer, invitee, kind, venue_id, event_id, place, title, starts_at, ends_at)
  values (me, p_with, case when k in ('spot', 'event', 'custom') then k else 'custom' end,
          (select v.id from public.campus_venues v where v.name = p_plan->>'place' limit 1), nullif(p_plan->>'event_id', ''),
          left(coalesce(nullif(p_plan->>'place', ''), 'Somewhere on campus'), 120), left(nullif(p_plan->>'title', ''), 160),
          (nullif(p_plan->>'when', ''))::timestamptz, (nullif(p_plan->>'end', ''))::timestamptz)
  returning id into new_id;
  return new_id;
end $$;

-- The invitee answers (accepted / declined); either side can cancel
create or replace function public.meetup_respond(p_id uuid, p_status text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if p_status not in ('accepted', 'declined', 'cancelled') then raise exception 'bad_status'; end if;
  update public.meetup_proposals m set status = p_status, responded_at = now()
  where m.id = p_id and m.status = 'proposed'
    and ((p_status in ('accepted', 'declined') and m.invitee = me) or (p_status = 'cancelled' and me in (m.proposer, m.invitee)));
  if not found then raise exception 'not_allowed'; end if;
end $$;

revoke all on function public.meetup_are_friends(uuid, uuid) from public, anon, authenticated;
revoke all on function public.meetup_prompt_claim(uuid) from public, anon;
revoke all on function public.meetup_share_location(double precision, double precision) from public, anon;
revoke all on function public.meetup_suggest(uuid, int) from public, anon;
revoke all on function public.meetup_bridge(uuid) from public, anon;
revoke all on function public.meetup_propose(uuid, jsonb) from public, anon;
revoke all on function public.meetup_respond(uuid, text) from public, anon;
grant execute on function public.meetup_prompt_claim(uuid), public.meetup_share_location(double precision, double precision), public.meetup_suggest(uuid, int),
  public.meetup_bridge(uuid), public.meetup_propose(uuid, jsonb), public.meetup_respond(uuid, text) to authenticated;
grant execute on function public.meetup_distance(double precision, double precision, double precision, double precision) to authenticated;
