-- 20261217_plan_share_scope.sql (Dec 17, 2026, Raj): who sees a member's connection plans (event sign-ups and job
-- applications). Run once in Supabase › SQL editor. Safe to run again. Replaces the two profile switches from
-- 20261217_job_connections.sql (those columns stay, unused).
--
-- Stored on the existing per-member settings table public.user_prefs (Caravan has no user_settings table):
--   connection_plan_share_scope  'friends_only' (default) | 'broader_connections' (your connections + theirs)
--   has_seen_plan_share_prompt   set once the member has seen the one-time pop-up (choosing or closing it)
-- Nothing is shown to anyone before the member has seen the pop-up. Blocked and hidden people never see it, withdrawn
-- and not-selected applications never show, signed-out visitors get nothing.
-- RLS on user_prefs (already in place, kept): members read, insert and update only their own row; no delete policy.
alter table public.user_prefs add column if not exists connection_plan_share_scope text not null default 'friends_only';
alter table public.user_prefs drop constraint if exists user_prefs_plan_scope_ok;
alter table public.user_prefs add constraint user_prefs_plan_scope_ok check (connection_plan_share_scope in ('friends_only', 'broader_connections'));
alter table public.user_prefs add column if not exists has_seen_plan_share_prompt boolean not null default false;

alter table public.user_prefs enable row level security;
drop policy if exists user_prefs_own_select on public.user_prefs;
drop policy if exists user_prefs_own_insert on public.user_prefs;
drop policy if exists user_prefs_own_update on public.user_prefs;
create policy user_prefs_own_select on public.user_prefs for select to authenticated using (user_id = (select auth.uid()));
create policy user_prefs_own_insert on public.user_prefs for insert to authenticated with check (user_id = (select auth.uid()));
create policy user_prefs_own_update on public.user_prefs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Members who opted in under the earlier switches keep sharing with friends and aren't asked again. Members who chose
-- "keep private" there are NOT switched to sharing: they stay unseen, so the pop-up asks them on their next sign-up.
insert into public.user_prefs (user_id, connection_plan_share_scope, has_seen_plan_share_prompt)
select id, 'friends_only', true from public.profiles where activity_privacy_set_at is not null and (share_event_activity or share_job_activity)
on conflict (user_id) do update set connection_plan_share_scope = excluded.connection_plan_share_scope, has_seen_plan_share_prompt = true;

-- Who may see member p's plans: the viewer v is p's connection (friends_only or broader_connections), or a connection
-- of one of p's connections (broader_connections only); p has seen the pop-up; neither blocked or hid the other.
-- Returns 1 = direct connection, 2 = wider network, null = not visible.
create or replace function public.plan_visible_degree(p_viewer uuid, p_member uuid)
returns int language sql stable security definer set search_path = public, pg_temp as $$
  with pref as (
    select u.connection_plan_share_scope as scope from user_prefs u where u.user_id = p_member and u.has_seen_plan_share_prompt
  ),
  ok as (
    select 1 where p_viewer is not null and p_member is not null and p_viewer <> p_member
      and not exists (select 1 from user_blocks b where (b.blocker = p_viewer and b.blocked = p_member) or (b.blocker = p_member and b.blocked = p_viewer))
      and not exists (select 1 from connection_hidden h where (h.user_id = p_viewer and h.hidden_id = p_member) or (h.user_id = p_member and h.hidden_id = p_viewer))
  ),
  direct as (select exists (select 1 from friendships f where (f.user_a = p_viewer and f.user_b = p_member) or (f.user_a = p_member and f.user_b = p_viewer)) as yes),
  wider as (
    select exists (
      select 1 from friendships f1 join friendships f2
        on (case when f1.user_a = p_member then f1.user_b else f1.user_a end) in (f2.user_a, f2.user_b)
      where p_member in (f1.user_a, f1.user_b) and p_viewer in (f2.user_a, f2.user_b)
    ) as yes
  )
  select case
    when not exists (select 1 from ok) or not exists (select 1 from pref) then null
    when (select yes from direct) then 1
    when (select scope from pref) = 'broader_connections' and (select yes from wider) then 2
    else null end;
$$;
revoke all on function public.plan_visible_degree(uuid, uuid) from public, anon, authenticated;

-- Events on /next: total = everyone going (blocked people left out); friends = direct connections who share with the
-- viewer (with ids); others = wider-network members who share with the viewer (names only).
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
    select g.event_id, g.user_id, public.plan_visible_degree((select id from me), g.user_id) as deg,
           pr.first_name, left(coalesce(pr.last_name, ''), 1) as last_initial, pr.avatar_url
    from g left join profiles pr on pr.id = g.user_id
  )
  select p.event_id, count(*)::int,
    coalesce(jsonb_agg(jsonb_build_object('id', p.user_id, 'first_name', p.first_name, 'last_initial', p.last_initial, 'avatar_url', p.avatar_url)
             order by p.first_name) filter (where p.deg = 1 and p.first_name is not null), '[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object('first_name', p.first_name, 'last_initial', p.last_initial, 'avatar_url', p.avatar_url)
             order by p.first_name) filter (where p.deg = 2 and p.first_name is not null), '[]'::jsonb)
  from p
  where (select id from me) is not null
  group by p.event_id;
$$;
revoke all on function public.event_attendance(jsonb) from public, anon;
grant execute on function public.event_attendance(jsonb) to authenticated;

-- The main app's "friends going": direct connections who share with the viewer.
create or replace function public.friends_going(p_keys text[])
returns table (event_key text, user_id uuid, first_name text, last_initial text)
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select auth.uid() as id),
  keys as (select k from unnest(coalesce(p_keys, '{}'::text[])) with ordinality u(k, n) where n <= 300),
  hits as (
    select a.event_id::text as event_key, a.user_id from event_attendees a
     where a.status = 'going' and a.event_id::text in (select k from keys)
    union
    select r.event_key, r.user_id from event_registrations r
     where r.event_key in (select k from keys) and coalesce(r.external_registration_status, 'confirmed') = 'confirmed'
  )
  select h.event_key, h.user_id, p.first_name, left(coalesce(p.last_name, ''), 1)
  from hits h join profiles p on p.id = h.user_id
  where (select id from me) is not null and public.plan_visible_degree((select id from me), h.user_id) = 1
  limit 500;
$$;
revoke all on function public.friends_going(text[]) from public, anon;
grant execute on function public.friends_going(text[]) to authenticated;

-- Jobs on /next: per job key, direct connections (friends, with ids) and wider network (others, names only) who applied.
drop function if exists public.jobs_connections_applied(text[]);
create function public.jobs_connections_applied(p_keys text[])
returns table (job_key text, friends jsonb, others jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select auth.uid() as id),
  keys as (select left(k, 300) as k from unnest(coalesce(p_keys, '{}'::text[])) with ordinality u(k, n) where n <= 300),
  hits as (
    select distinct t.job_key, t.user_id from job_tracked_applications t
    where t.job_key in (select k from keys) and t.status in ('applied', 'interviewing', 'offer', 'hired')
  ),
  p as (
    select h.job_key, h.user_id, public.plan_visible_degree((select id from me), h.user_id) as deg,
           pr.first_name, left(coalesce(pr.last_name, ''), 1) as last_initial, pr.avatar_url
    from hits h join profiles pr on pr.id = h.user_id
    where (select id from me) is not null and pr.first_name is not null
  )
  select p.job_key,
    coalesce(jsonb_agg(jsonb_build_object('id', p.user_id, 'first_name', p.first_name, 'last_initial', p.last_initial, 'avatar_url', p.avatar_url)
             order by p.first_name) filter (where p.deg = 1), '[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object('first_name', p.first_name, 'last_initial', p.last_initial, 'avatar_url', p.avatar_url)
             order by p.first_name) filter (where p.deg = 2), '[]'::jsonb)
  from p where p.deg is not null
  group by p.job_key;
$$;
revoke all on function public.jobs_connections_applied(text[]) from public, anon;
grant execute on function public.jobs_connections_applied(text[]) to authenticated;
