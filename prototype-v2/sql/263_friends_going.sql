-- 263_friends_going.sql  (Pass 263, Dec 10, 2026, Raj): "Maya and 2 friends are going" on event cards
-- Run once in Supabase › SQL editor. Safe to run again.
-- Returns, for the events on screen, which of YOUR FRIENDS (mutual friendships) are going: RSVP'd "going" to a Caravan
-- event (event_attendees) or registered for an outside event (event_registrations, confirmed). First name + last initial
-- only; blocked people (either direction) never show. Nobody else's plans are visible to strangers.
create or replace function public.friends_going(p_keys text[])
returns table (event_key text, user_id uuid, first_name text, last_initial text)
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select auth.uid() as id),
  fr as (
    select case when f.user_a = (select id from me) then f.user_b else f.user_a end as uid
    from friendships f where (select id from me) in (f.user_a, f.user_b)
  ),
  ok as (
    select fr.uid from fr
    where not exists (select 1 from user_blocks b where (b.blocker = (select id from me) and b.blocked = fr.uid) or (b.blocker = fr.uid and b.blocked = (select id from me)))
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
