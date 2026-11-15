-- Caravan: LinkedIn-style connection requests (run in the Supabase SQL Editor; safe to run again).
-- Needs invites.sql (friendships) and schema.sql (profiles) first.
-- A student taps Connect -> the other student gets a request (bell icon) -> Accept makes them friends, Decline doesn't.
-- Only the two students involved can see a request. Requests can only go to students who are visible in Community.

create table if not exists public.connection_requests (
  id            uuid primary key default gen_random_uuid(),
  from_id       uuid not null references auth.users (id) on delete cascade,
  to_id         uuid not null references auth.users (id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  unique (from_id, to_id),
  check (from_id <> to_id)
);
create index if not exists connection_requests_to on public.connection_requests (to_id, status);
alter table public.connection_requests enable row level security;
drop policy if exists "see own connection requests" on public.connection_requests;
create policy "see own connection requests" on public.connection_requests for select using (auth.uid() in (from_id, to_id));
-- No insert/update/delete policies: everything goes through the functions below.

-- Send a request. Returns 'sent', 'connected' (they had already asked you, so you're now friends),
-- 'already_friends', or 'pending' (already sent, or they declined recently — they aren't asked again).
create or replace function public.send_connection_request(p_to uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  back public.connection_requests;
  mine public.connection_requests;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_to is null or p_to = me then raise exception 'bad_request'; end if;
  if exists (select 1 from public.friendships where user_a = least(me, p_to) and user_b = greatest(me, p_to)) then return 'already_friends'; end if;
  -- they already asked me: accepting is the same as connecting
  select * into back from public.connection_requests where from_id = p_to and to_id = me and status = 'pending';
  if found then
    update public.connection_requests set status = 'accepted', responded_at = now() where id = back.id;
    insert into public.friendships (user_a, user_b) values (least(me, p_to), greatest(me, p_to)) on conflict do nothing;
    return 'connected';
  end if;
  if not exists (select 1 from public.profiles where id = p_to and show_in_community and segment in ('incoming', 'current')) then raise exception 'not_visible'; end if;
  if (select count(*) from public.connection_requests where from_id = me and created_at > now() - interval '1 day') >= 50 then raise exception 'too_many'; end if;
  select * into mine from public.connection_requests where from_id = me and to_id = p_to;
  if found then
    if mine.status = 'declined' and mine.responded_at < now() - interval '30 days' then
      update public.connection_requests set status = 'pending', created_at = now(), responded_at = null where id = mine.id;
      return 'sent';
    end if;
    return 'pending';
  end if;
  insert into public.connection_requests (from_id, to_id) values (me, p_to);
  return 'sent';
end $$;

-- Accept (true) or decline (false) a request sent to me.
create or replace function public.respond_connection_request(p_id uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  r public.connection_requests;
begin
  select * into r from public.connection_requests where id = p_id and to_id = me and status = 'pending';
  if not found then return 'gone'; end if;
  update public.connection_requests set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now() where id = r.id;
  if p_accept then
    insert into public.friendships (user_a, user_b) values (least(me, r.from_id), greatest(me, r.from_id)) on conflict do nothing;
    return 'accepted';
  end if;
  return 'declined';
end $$;

-- Withdraw a request I sent that hasn't been answered.
create or replace function public.cancel_connection_request(p_to uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.connection_requests where from_id = auth.uid() and to_id = p_to and status = 'pending';
$$;

-- For the bell: requests waiting for me, requests I'm waiting on, and my requests accepted in the last 14 days.
-- The person who declined is never told who declined; the sender just keeps seeing "Request sent".
create or replace function public.my_connection_requests()
returns table (id uuid, kind text, other_id uuid, first_name text, last_name text, segment text, school text, country text, major text,
               created_at timestamptz, responded_at timestamptz)
language sql security definer set search_path = public stable as $$
  select r.id,
         case when r.to_id = auth.uid() then 'incoming' when r.status = 'accepted' then 'accepted' else 'outgoing' end,
         p.id, p.first_name, p.last_name, p.segment, p.school, p.country, p.major, r.created_at, r.responded_at
  from public.connection_requests r
  join public.profiles p on p.id = case when r.to_id = auth.uid() then r.from_id else r.to_id end
  where (r.to_id = auth.uid() and r.status = 'pending')
     or (r.from_id = auth.uid() and (r.status in ('pending', 'declined') or (r.status = 'accepted' and r.responded_at > now() - interval '14 days')))
  order by r.created_at desc
  limit 300;
$$;

revoke all on function public.send_connection_request(uuid) from public, anon;
revoke all on function public.respond_connection_request(uuid, boolean) from public, anon;
revoke all on function public.cancel_connection_request(uuid) from public, anon;
revoke all on function public.my_connection_requests() from public, anon;
grant execute on function public.send_connection_request(uuid) to authenticated;
grant execute on function public.respond_connection_request(uuid, boolean) to authenticated;
grant execute on function public.cancel_connection_request(uuid) to authenticated;
grant execute on function public.my_connection_requests() to authenticated;
