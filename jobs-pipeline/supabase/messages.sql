-- Caravan: direct messages between connected friends (run in the Supabase SQL Editor; safe to run again).
-- Needs invites.sql (friendships + profiles) to have been run first.
-- Privacy: only friends can message each other; only the two people in a conversation can read it.
-- Messages are plain text (max 2,000 characters). No attachments, links are shown as text.

create table if not exists public.messages (
  id            uuid primary key default gen_random_uuid(),
  sender_id     uuid not null references auth.users (id) on delete cascade,
  recipient_id  uuid not null references auth.users (id) on delete cascade,
  body          text not null check (char_length(body) between 1 and 2000),
  created_at    timestamptz not null default now(),
  read_at       timestamptz,
  check (sender_id <> recipient_id)
);
create index if not exists messages_pair on public.messages (least(sender_id, recipient_id), greatest(sender_id, recipient_id), created_at desc);
create index if not exists messages_unread on public.messages (recipient_id) where read_at is null;
alter table public.messages enable row level security;
drop policy if exists "see own messages" on public.messages;
create policy "see own messages" on public.messages for select using (auth.uid() in (sender_id, recipient_id));
-- No insert/update/delete policies: messages are sent and marked read only through the functions below.

-- Send a message to a friend. Returns the new message id. Max 300 messages a day per student.
create or replace function public.send_message(p_to uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  b text := btrim(coalesce(p_body, ''));
  new_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if b = '' then raise exception 'empty'; end if;
  if char_length(b) > 2000 then raise exception 'too_long'; end if;
  if not exists (select 1 from public.friendships where user_a = least(me, p_to) and user_b = greatest(me, p_to)) then raise exception 'not_friends'; end if;
  if (select count(*) from public.messages where sender_id = me and created_at > now() - interval '1 day') >= 300 then raise exception 'too_many'; end if;
  insert into public.messages (sender_id, recipient_id, body) values (me, p_to, b) returning id into new_id;
  return new_id;
end $$;

-- Every friend, with the last message and how many unread messages they sent you (friends with no messages too).
create or replace function public.my_conversations()
returns table (friend_id uuid, first_name text, last_name text, school text, last_body text, last_at timestamptz,
               last_from_me boolean, unread int)
language sql security definer set search_path = public stable as $$
  with fr as (
    select case when f.user_a = auth.uid() then f.user_b else f.user_a end as fid
    from public.friendships f where auth.uid() in (f.user_a, f.user_b)
  ), last as (
    select distinct on (fr.fid) fr.fid, m.body, m.created_at, (m.sender_id = auth.uid()) as mine
    from fr join public.messages m
      on (m.sender_id = auth.uid() and m.recipient_id = fr.fid) or (m.sender_id = fr.fid and m.recipient_id = auth.uid())
    order by fr.fid, m.created_at desc
  )
  select p.id, p.first_name, p.last_name, p.school, left(l.body, 140), l.created_at, coalesce(l.mine, false),
         (select count(*)::int from public.messages u where u.sender_id = fr.fid and u.recipient_id = auth.uid() and u.read_at is null)
  from fr join public.profiles p on p.id = fr.fid
  left join last l on l.fid = fr.fid
  order by l.created_at desc nulls last, p.first_name;
$$;

-- The latest messages with one friend (oldest first), up to 200.
create or replace function public.conversation(p_with uuid)
returns table (id uuid, from_me boolean, body text, created_at timestamptz, read_at timestamptz)
language sql security definer set search_path = public stable as $$
  select * from (
    select m.id, (m.sender_id = auth.uid()) as from_me, m.body, m.created_at, m.read_at
    from public.messages m
    where (m.sender_id = auth.uid() and m.recipient_id = p_with) or (m.sender_id = p_with and m.recipient_id = auth.uid())
    order by m.created_at desc limit 200
  ) x order by created_at;
$$;

-- Mark a friend's messages to you as read.
create or replace function public.mark_read(p_with uuid)
returns void language sql security definer set search_path = public as $$
  update public.messages set read_at = now() where sender_id = p_with and recipient_id = auth.uid() and read_at is null;
$$;

revoke all on function public.send_message(uuid, text) from public, anon;
revoke all on function public.my_conversations() from public, anon;
revoke all on function public.conversation(uuid) from public, anon;
revoke all on function public.mark_read(uuid) from public, anon;
grant execute on function public.send_message(uuid, text) to authenticated;
grant execute on function public.my_conversations() to authenticated;
grant execute on function public.conversation(uuid) to authenticated;
grant execute on function public.mark_read(uuid) to authenticated;
