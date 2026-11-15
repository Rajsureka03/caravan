-- Caravan: audio/video calls in direct messages + system notifications (Nov 9, 2026).
-- Needs messages.sql / invites.sql first (public.friendships). Safe to run again.
--
-- Who can do what
--   dm_calls              read: only the two people on the call. No direct writes: rows are created and moved
--                         between statuses only by the functions below, which check friendship and who may do what.
--   system_notifications  read: only the person it is for. No direct writes: created with the call, marked read by RPC.
-- The Worker (/api/dm/calls/*) creates the Daily.co room, then calls create_dm_call() with the caller's own Supabase
-- token, so every rule here applies to it too. Clients never join from room_url: they ask the Worker for a URL + a
-- short-lived Daily meeting token (/api/dm/calls/join), which re-checks this table.
--
-- dm_channel_id: '<smaller user id>:<larger user id>', the same pair key as the typing channel 'dm:<a>:<b>'.
-- status: pending (instant, ringing) -> active (accepted) -> completed
--         pending -> declined | cancelled (host hung up) | missed (nobody answered)
--         scheduled -> active (someone joined) -> completed;  scheduled -> cancelled

create table if not exists public.dm_calls (
  id             uuid primary key default gen_random_uuid(),
  dm_channel_id  text not null,
  host_id        uuid not null references auth.users (id) on delete cascade,
  participant_id uuid not null references auth.users (id) on delete cascade,
  call_mode      text not null check (call_mode in ('instant', 'scheduled')),
  scheduled_at   timestamptz,
  type           text not null check (type in ('audio', 'video')),
  status         text not null check (status in ('pending', 'scheduled', 'active', 'completed', 'declined', 'cancelled', 'missed')),
  room_name      text not null check (room_name ~ '^[A-Za-z0-9_-]{6,64}$'),
  room_url       text not null,
  created_at     timestamptz not null default now(),
  started_at     timestamptz,
  ended_at       timestamptz,
  constraint dm_calls_two_people check (host_id <> participant_id),
  constraint dm_calls_channel check (dm_channel_id = least(host_id, participant_id)::text || ':' || greatest(host_id, participant_id)::text),
  constraint dm_calls_when check ((call_mode = 'scheduled') = (scheduled_at is not null))
);
create index if not exists dm_calls_channel_idx on public.dm_calls (dm_channel_id, created_at desc);
create index if not exists dm_calls_host_idx on public.dm_calls (host_id, created_at desc);
create index if not exists dm_calls_participant_idx on public.dm_calls (participant_id, created_at desc);

create table if not exists public.system_notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  sender_id  uuid references auth.users (id) on delete set null,
  type       text not null check (type in ('incoming_call', 'scheduled_meeting', 'reminder')),
  payload    jsonb not null default '{}'::jsonb,   -- { dm_channel_id, call_id, call_type, call_mode, scheduled_at, sender_name }
  read       boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists system_notifications_user_idx on public.system_notifications (user_id, created_at desc);

-- ---------- Row level security ----------
alter table public.dm_calls enable row level security;
alter table public.system_notifications enable row level security;

drop policy if exists "call participants read their calls" on public.dm_calls;
create policy "call participants read their calls" on public.dm_calls
  for select to authenticated using ((select auth.uid()) in (host_id, participant_id));

drop policy if exists "people read their own notifications" on public.system_notifications;
create policy "people read their own notifications" on public.system_notifications
  for select to authenticated using (user_id = (select auth.uid()));

-- No insert/update/delete policies: writes only through the functions below.
revoke insert, update, delete, truncate on public.dm_calls from anon, authenticated;
revoke insert, update, delete, truncate on public.system_notifications from anon, authenticated;
revoke all on public.dm_calls from anon;
revoke all on public.system_notifications from anon;
grant select on public.dm_calls to authenticated;
grant select on public.system_notifications to authenticated;

-- ---------- Functions ----------
-- Create a call with a friend and notify them. Called by the Worker after it creates the Daily.co room.
create or replace function public.create_dm_call(
  p_with uuid, p_mode text, p_type text, p_scheduled_at timestamptz, p_room_name text, p_room_url text)
returns public.dm_calls
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  my_name text;
  c public.dm_calls;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_with is null or p_with = me then raise exception 'bad_recipient'; end if;
  if p_mode not in ('instant', 'scheduled') then raise exception 'bad_mode'; end if;
  if p_type not in ('audio', 'video') then raise exception 'bad_type'; end if;
  if not exists (select 1 from public.friendships where user_a = least(me, p_with) and user_b = greatest(me, p_with)) then
    raise exception 'not_friends';
  end if;
  if p_mode = 'scheduled' and (p_scheduled_at is null or p_scheduled_at < now() + interval '2 minutes' or p_scheduled_at > now() + interval '90 days') then
    raise exception 'bad_time';
  end if;
  if p_room_url !~ '^https://[a-z0-9-]+\.daily\.co/[A-Za-z0-9_-]+$' then raise exception 'bad_room'; end if;
  if (select count(*) from public.dm_calls where host_id = me and created_at > now() - interval '1 day') >= 40 then
    raise exception 'too_many_calls';
  end if;

  -- One ringing call per pair: a new instant call replaces an unanswered one.
  if p_mode = 'instant' then
    update public.dm_calls set status = 'cancelled', ended_at = now()
      where host_id = me and participant_id = p_with and status = 'pending';
  end if;

  insert into public.dm_calls (dm_channel_id, host_id, participant_id, call_mode, scheduled_at, type, status, room_name, room_url)
  values (least(me, p_with)::text || ':' || greatest(me, p_with)::text, me, p_with, p_mode,
          case when p_mode = 'scheduled' then p_scheduled_at end, p_type,
          case when p_mode = 'instant' then 'pending' else 'scheduled' end, p_room_name, p_room_url)
  returning * into c;

  select nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), '') into my_name from public.profiles where id = me;
  insert into public.system_notifications (user_id, sender_id, type, payload)
  values (p_with, me, case when p_mode = 'instant' then 'incoming_call' else 'scheduled_meeting' end,
          jsonb_build_object('dm_channel_id', c.dm_channel_id, 'call_id', c.id, 'call_type', c.type, 'call_mode', c.call_mode,
                             'scheduled_at', c.scheduled_at, 'sender_name', coalesce(my_name, 'A Caravan student')));
  return c;
end $$;

-- Move a call to a new status. Who may do what:
--   participant: pending -> active (accept) | declined
--   host:        pending -> cancelled | missed (nobody answered)
--   either:      scheduled -> active (joined) | cancelled;  active -> completed
create or replace function public.set_dm_call_status(p_call uuid, p_status text)
returns public.dm_calls
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  c public.dm_calls;
  ok boolean := false;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into c from public.dm_calls where id = p_call for update;
  if not found or me not in (c.host_id, c.participant_id) then raise exception 'not_found'; end if;
  if c.status = p_status then return c; end if;

  ok := case
    when c.status = 'pending'   and p_status in ('active', 'declined') then me = c.participant_id
    when c.status = 'pending'   and p_status in ('cancelled', 'missed') then me = c.host_id
    when c.status = 'scheduled' and p_status = 'active' then c.scheduled_at <= now() + interval '5 minutes'
    when c.status = 'scheduled' and p_status = 'cancelled' then true
    when c.status = 'active'    and p_status = 'completed' then true
    else false end;
  if not ok then raise exception 'bad_transition'; end if;

  update public.dm_calls set
    status = p_status,
    started_at = case when p_status = 'active' then coalesce(started_at, now()) else started_at end,
    ended_at = case when p_status in ('completed', 'declined', 'cancelled', 'missed') then now() else ended_at end
  where id = p_call returning * into c;
  return c;
end $$;

-- Mark some (or, with null, all) of my notifications as read.
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns void language sql security definer set search_path = public as $$
  update public.system_notifications set read = true
  where user_id = auth.uid() and read = false and (p_ids is null or id = any (p_ids));
$$;

revoke execute on function public.create_dm_call(uuid, text, text, timestamptz, text, text) from public, anon;
revoke execute on function public.set_dm_call_status(uuid, text) from public, anon;
revoke execute on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.create_dm_call(uuid, text, text, timestamptz, text, text) to authenticated;
grant execute on function public.set_dm_call_status(uuid, text) to authenticated;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

-- ---------- Realtime ----------
-- Supabase Realtime sends row changes only to people whose RLS select policy allows the row.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'system_notifications') then
    alter publication supabase_realtime add table public.system_notifications;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dm_calls') then
    alter publication supabase_realtime add table public.dm_calls;
  end if;
end $$;
