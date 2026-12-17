-- 20261217_job_connections.sql (Dec 17, 2026): connections' plans on /next Events and Jobs, opt-in only.
-- Run once in Supabase › SQL editor. Safe to run again.
--
-- Consent: two switches on each member's own profile, both OFF for everyone until they choose:
--   share_event_activity  "Let my connections see events I've registered for"
--   share_job_activity    "Let my connections see jobs I've applied to"
--   activity_privacy_set_at  when the member made that choice (null = not chosen yet, so the app asks; still private).
-- Who can be shown, for events and jobs alike: only the viewer's connections (friendships, both directions) who switched
-- that kind of sharing on. Never: blocked people (either direction), hidden connections (connection_hidden, either
-- direction), withdrawn / not-selected applications, or anything to signed-out visitors.
-- Changes to live behaviour: event_attendance and friends_going (also used by the main app's "friends going") now name a
-- member only after they opted in to share event registrations. Everyone still counts toward an event's headcount.
alter table public.profiles add column if not exists share_event_activity boolean not null default false;
alter table public.profiles add column if not exists share_job_activity boolean not null default false;
alter table public.profiles add column if not exists activity_privacy_set_at timestamptz;

-- Events on /next: total (everyone going, blocked people left out), friends = opted-in connections,
-- others = opted-in members who also chose "Show me in the community" (no ids). Connections who didn't opt in only count.
create or replace function public.event_attendance(p_events jsonb)
returns table (event_id text, total int, friends jsonb, others jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select auth.uid() as id),
  ev as (
    select left(x.e->>'id', 200) as event_id, left(k.k, 300) as k
    from jsonb_array_elements(case when jsonb_typeof(p_events) = 'array' then p_events else '[]'::jsonb end) with ordinality x(e, n)
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(x.e->'keys') = 'array' then x.e->'keys' else '[]'::jsonb end) with ordinality k(k, m)
    where x.n <= 60 and k.m <= 8 and x.e->>'id' is not null
  ),
  blk as (
    select case when b.blocker = (select id from me) then b.blocked else b.blocker end as uid
    from user_blocks b where (select id from me) in (b.blocker, b.blocked)
  ),
  hid as (
    select case when h.user_id = (select id from me) then h.hidden_id else h.user_id end as uid
    from connection_hidden h where (select id from me) in (h.user_id, h.hidden_id)
  ),
  fr as (
    select case when f.user_a = (select id from me) then f.user_b else f.user_a end as uid
    from friendships f where (select id from me) in (f.user_a, f.user_b)
  ),
  going as (
    select ev.event_id, r.user_id from ev join event_registrations r on r.event_key = ev.k
     where coalesce(r.external_registration_status, 'confirmed') = 'confirmed'
    union
    select ev.event_id, a.user_id from ev join event_attendees a on a.event_id::text = ev.k
     where a.status = 'going'
  ),
  g as (
    select distinct going.event_id, going.user_id from going
    where not exists (select 1 from blk where blk.uid = going.user_id)
  ),
  p as (
    select g.event_id, g.user_id,
           exists (select 1 from fr where fr.uid = g.user_id) as is_friend,
           exists (select 1 from hid where hid.uid = g.user_id) as is_hidden,
           g.user_id = (select id from me) as is_me,
           pr.first_name, left(coalesce(pr.last_name, ''), 1) as last_initial, pr.avatar_url,
           coalesce(pr.show_in_community, false) as listed,
           coalesce(pr.share_event_activity, false) as shares
    from g left join profiles pr on pr.id = g.user_id
  )
  select p.event_id, count(*)::int,
    coalesce(jsonb_agg(jsonb_build_object('id', p.user_id, 'first_name', p.first_name, 'last_initial', p.last_initial, 'avatar_url', p.avatar_url)
             order by p.first_name) filter (where p.is_friend and p.shares and not p.is_hidden and not p.is_me and p.first_name is not null), '[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object('first_name', p.first_name, 'last_initial', p.last_initial, 'avatar_url', p.avatar_url)
             order by p.first_name) filter (where not p.is_friend and not p.is_hidden and not p.is_me and p.listed and p.shares and p.first_name is not null), '[]'::jsonb)
  from p
  where (select id from me) is not null
  group by p.event_id;
$$;
revoke all on function public.event_attendance(jsonb) from public, anon;
grant execute on function public.event_attendance(jsonb) to authenticated;

-- The older friends-only lookup (main app + /next fallback): same consent and hidden rules.
create or replace function public.friends_going(p_keys text[])
returns table (event_key text, user_id uuid, first_name text, last_initial text)
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select auth.uid() as id),
  fr as (
    select case when f.user_a = (select id from me) then f.user_b else f.user_a end as uid
    from friendships f where (select id from me) in (f.user_a, f.user_b)
  ),
  ok as (
    select fr.uid from fr join profiles p on p.id = fr.uid
    where p.share_event_activity
      and not exists (select 1 from user_blocks b where (b.blocker = (select id from me) and b.blocked = fr.uid) or (b.blocker = fr.uid and b.blocked = (select id from me)))
      and not exists (select 1 from connection_hidden h where (h.user_id = (select id from me) and h.hidden_id = fr.uid) or (h.user_id = fr.uid and h.hidden_id = (select id from me)))
  ),
  keys as (select k from unnest(coalesce(p_keys, '{}'::text[])) with ordinality u(k, n) where n <= 300),
  hits as (
    select a.event_id::text as event_key, a.user_id from event_attendees a join ok on ok.uid = a.user_id
     where a.status = 'going' and a.event_id::text in (select k from keys)
    union
    select r.event_key, r.user_id from event_registrations r join ok on ok.uid = r.user_id
     where r.event_key in (select k from keys) and coalesce(r.external_registration_status, 'confirmed') = 'confirmed'
  )
  select h.event_key, h.user_id, p.first_name, left(coalesce(p.last_name, ''), 1)
  from hits h join profiles p on p.id = h.user_id
  where (select id from me) is not null
  limit 500;
$$;
revoke all on function public.friends_going(text[]) from public, anon;
grant execute on function public.friends_going(text[]) to authenticated;

-- Jobs on /next: opted-in connections who applied (tracked applications), per job key; at most 300 keys.
create or replace function public.jobs_connections_applied(p_keys text[])
returns table (job_key text, friends jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select auth.uid() as id),
  keys as (select left(k, 300) as k from unnest(coalesce(p_keys, '{}'::text[])) with ordinality u(k, n) where n <= 300),
  fr as (
    select case when f.user_a = (select id from me) then f.user_b else f.user_a end as uid
    from friendships f where (select id from me) in (f.user_a, f.user_b)
  ),
  ok as (
    select fr.uid from fr join profiles p on p.id = fr.uid
    where p.share_job_activity
      and not exists (select 1 from user_blocks b
                       where (b.blocker = (select id from me) and b.blocked = fr.uid) or (b.blocker = fr.uid and b.blocked = (select id from me)))
      and not exists (select 1 from connection_hidden h
                       where (h.user_id = (select id from me) and h.hidden_id = fr.uid) or (h.user_id = fr.uid and h.hidden_id = (select id from me)))
  ),
  hits as (
    select distinct t.job_key, t.user_id from job_tracked_applications t
    join ok on ok.uid = t.user_id
    where t.job_key in (select k from keys) and t.status in ('applied', 'interviewing', 'offer', 'hired')
  )
  select h.job_key,
         jsonb_agg(jsonb_build_object('id', h.user_id, 'first_name', p.first_name, 'last_initial', left(coalesce(p.last_name, ''), 1),
                   'avatar_url', p.avatar_url) order by p.first_name)
  from hits h join profiles p on p.id = h.user_id
  where (select id from me) is not null and p.first_name is not null
  group by h.job_key;
$$;
revoke all on function public.jobs_connections_applied(text[]) from public, anon;
grant execute on function public.jobs_connections_applied(text[]) to authenticated;
