-- 20261217_event_attendance.sql (Dec 17, 2026): "Friends going" + "Who else is attending" on /next/events.
-- Run once in Supabase › SQL editor. Safe to run again. Additive: one new function, nothing else changes.
--
-- For the events on screen, returns per event:
--   total    everyone going on Caravan (confirmed registrations + "going" RSVPs to Caravan events), you included,
--            people you blocked or who blocked you left out
--   friends  your connections who are going (friendships, both directions): id, first name, last initial, photo
--   others   other members going who chose "Show me in the community" (profiles.show_in_community): first name,
--            last initial, photo; no ids. Members who didn't opt in only count toward `total`.
-- The caller says which events with p_events = [{ "id": "<page id>", "keys": ["eb:123", "t:title|2026-12-19", ...] }]
-- (the same keys event_registrations.event_key uses). At most 60 events and 8 keys per event.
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
           g.user_id = (select id from me) as is_me,
           pr.first_name, left(coalesce(pr.last_name, ''), 1) as last_initial, pr.avatar_url,
           coalesce(pr.show_in_community, false) as listed
    from g left join profiles pr on pr.id = g.user_id
  )
  select p.event_id, count(*)::int,
    coalesce(jsonb_agg(jsonb_build_object('id', p.user_id, 'first_name', p.first_name, 'last_initial', p.last_initial, 'avatar_url', p.avatar_url)
             order by p.first_name) filter (where p.is_friend and not p.is_me and p.first_name is not null), '[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object('first_name', p.first_name, 'last_initial', p.last_initial, 'avatar_url', p.avatar_url)
             order by p.first_name) filter (where not p.is_friend and not p.is_me and p.listed and p.first_name is not null), '[]'::jsonb)
  from p
  where (select id from me) is not null
  group by p.event_id;
$$;
revoke all on function public.event_attendance(jsonb) from public, anon;
grant execute on function public.event_attendance(jsonb) to authenticated;
