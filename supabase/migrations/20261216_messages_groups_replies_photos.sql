-- Messages: replies, photo attachments and group chats (Dec 16, 2026). caravan-next /next/messages.
-- APPLIED Dec 16, 2026 (founder approved) as migrations messages_groups_replies_photos + messages_groups_internal_helpers.
-- ADDITIVE ONLY: public.messages, send_message, conversation, my_conversations and mark_read are NOT changed,
-- so the older Caravan app keeps working exactly as before.
--  * 1:1 replies + photos ride in messages.metadata ({reply_to, attachment}); message_type 'photo' for photo messages.
--    send_message_v2 calls the existing send_message first, so every rule there (friends / marketplace contact,
--    blocks, 2,000 chars, 300 a day) still applies. A photo-only message stores the body "Photo" so older screens show it.
--  * Photos live in the existing private bucket dm-photos (images only, 2 MB): 1:1 at <sender>/<recipient>/<file>
--    (existing policies), groups at g/<group>/<sender>/<file> (new policies below: members only).
--  * Groups: dm_groups, dm_group_members, dm_group_messages. RLS on, no table policies: everything goes through
--    the security-definer functions below, which check membership on every call.

-- ---------------------------------------------------------------- tables
create table if not exists public.dm_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.dm_group_members (
  group_id uuid not null references public.dm_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  added_by uuid references auth.users(id) on delete set null,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists dm_group_members_user on public.dm_group_members (user_id);
create table if not exists public.dm_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.dm_groups(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  body text not null check (char_length(body) <= 2000),
  reply_to uuid references public.dm_group_messages(id) on delete set null,
  attachment jsonb,
  kind text not null default 'text' check (kind in ('text', 'photo', 'system')),
  created_at timestamptz not null default now()
);
create index if not exists dm_group_messages_group_time on public.dm_group_messages (group_id, created_at desc);
create index if not exists dm_group_messages_sender_time on public.dm_group_messages (sender_id, created_at desc);

alter table public.dm_groups enable row level security;
alter table public.dm_group_members enable row level security;
alter table public.dm_group_messages enable row level security;
revoke all on public.dm_groups, public.dm_group_members, public.dm_group_messages from anon, authenticated, public;

-- ---------------------------------------------------------------- helpers
create or replace function public.dm_group_member(p_group text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.dm_group_members m
    where p_group ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and m.group_id = p_group::uuid and m.user_id = (select auth.uid()));
$$;

-- A photo the member uploaded under `prefix`; returns {path, mime, w, h} or raises bad_attachment.
create or replace function public.dm_photo_check(p_att jsonb, p_prefix text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p text := p_att->>'path'; mt text; w int; h int;
begin
  if p is null or position(p_prefix in p) <> 1 or p !~ '^[0-9a-zA-Z/_.-]{10,200}$' or p like '%..%' then raise exception 'bad_attachment'; end if;
  select o.metadata->>'mimetype' into mt from storage.objects o where o.bucket_id = 'dm-photos' and o.name = p;
  if mt is null or mt not in ('image/jpeg', 'image/png', 'image/webp') then raise exception 'bad_attachment'; end if;
  w := least(greatest(coalesce((p_att->>'w')::int, 0), 0), 10000); h := least(greatest(coalesce((p_att->>'h')::int, 0), 0), 10000);
  return jsonb_build_object('path', p, 'mime', mt, 'w', w, 'h', h);
end $$;

-- Combined daily limit across 1:1 and group messages (the same 300 as send_message).
create or replace function public.dm_sent_today(p_me uuid)
returns int language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.messages where sender_id = p_me and created_at > now() - interval '1 day')::int
       + (select count(*) from public.dm_group_messages where sender_id = p_me and created_at > now() - interval '1 day')::int;
$$;

-- ---------------------------------------------------------------- 1:1: replies + photos
create or replace function public.send_message_v2(p_to uuid, p_body text default '', p_reply_to uuid default null, p_attachment jsonb default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  b text := btrim(coalesce(p_body, ''));
  att jsonb; meta jsonb := '{}'::jsonb; new_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_attachment is not null then att := public.dm_photo_check(p_attachment, me::text || '/' || p_to::text || '/'); end if;
  if b = '' and att is null then raise exception 'empty'; end if;
  if p_reply_to is not null and not exists (
    select 1 from public.messages r where r.id = p_reply_to
      and ((r.sender_id = me and r.recipient_id = p_to) or (r.sender_id = p_to and r.recipient_id = me))
  ) then raise exception 'bad_reply'; end if;
  if dm_sent_today(me) >= 300 then raise exception 'too_many'; end if;
  new_id := public.send_message(p_to, case when b = '' then 'Photo' else b end); -- every existing rule applies here
  if p_reply_to is not null then meta := meta || jsonb_build_object('reply_to', p_reply_to); end if;
  if att is not null then meta := meta || jsonb_build_object('attachment', att, 'photo_only', b = ''); end if;
  if meta <> '{}'::jsonb then
    update public.messages set metadata = meta, message_type = case when att is not null then 'photo' else message_type end where id = new_id;
  end if;
  return new_id;
end $$;

create or replace function public.conversation_v2(p_with uuid)
returns table(id uuid, from_me boolean, body text, created_at timestamptz, read_at timestamptz, kind text,
              reply_to uuid, reply_body text, reply_from_me boolean, attachment jsonb)
language sql stable security definer set search_path = public as $$
  select * from (
    select m.id, (m.sender_id = auth.uid()), case when (m.metadata->>'photo_only')::boolean then '' else m.body end, m.created_at, m.read_at, m.message_type,
           r.id, left(case when (r.metadata->>'photo_only')::boolean then 'Photo' else r.body end, 140), (r.sender_id = auth.uid()), m.metadata->'attachment'
    from public.messages m
    left join public.messages r on r.id = (m.metadata->>'reply_to')::uuid
      and ((r.sender_id = auth.uid() and r.recipient_id = p_with) or (r.sender_id = p_with and r.recipient_id = auth.uid()))
    where auth.uid() is not null
      and ((m.sender_id = auth.uid() and m.recipient_id = p_with) or (m.sender_id = p_with and m.recipient_id = auth.uid()))
    order by m.created_at desc limit 200
  ) x order by 4;
$$;

-- ---------------------------------------------------------------- groups
create or replace function public.create_group(p_name text, p_members uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n text := btrim(coalesce(p_name, '')); others uuid[]; gid uuid; u uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if char_length(n) < 1 or char_length(n) > 60 then raise exception 'bad_name'; end if;
  select coalesce(array_agg(distinct x), '{}') into others from unnest(coalesce(p_members, '{}')) x where x <> me;
  if cardinality(others) < 2 then raise exception 'too_few'; end if;   -- a group is you + at least 2 others
  if cardinality(others) > 31 then raise exception 'too_many_members'; end if;
  foreach u in array others loop
    if not exists (select 1 from friendships where user_a = least(me, u) and user_b = greatest(me, u)) then raise exception 'not_friends'; end if;
    if exists (select 1 from user_blocks where (blocker = u and blocked = me) or (blocker = me and blocked = u)) then raise exception 'blocked'; end if;
  end loop;
  if (select count(*) from dm_groups where created_by = me and created_at > now() - interval '1 day') >= 10 then raise exception 'too_many'; end if;
  insert into dm_groups (name, created_by) values (n, me) returning id into gid;
  insert into dm_group_members (group_id, user_id, role, added_by) values (gid, me, 'owner', me);
  insert into dm_group_members (group_id, user_id, added_by) select gid, x, me from unnest(others) x;
  insert into dm_group_messages (group_id, sender_id, body, kind) values (gid, me, 'created the group', 'system');
  return gid;
end $$;

create or replace function public.my_groups()
returns table(group_id uuid, name text, members int, last_body text, last_at timestamptz, last_from_me boolean, last_sender text, unread int)
language sql stable security definer set search_path = public as $$
  select g.id, g.name,
         (select count(*)::int from dm_group_members x where x.group_id = g.id),
         case when l.kind = 'photo' and l.body = '' then 'Photo' else l.body end, coalesce(l.created_at, g.created_at), (l.sender_id = auth.uid()),
         case when l.kind = 'system' then null else p.first_name end,
         (select count(*)::int from dm_group_messages u where u.group_id = g.id and u.created_at > m.last_read_at and u.sender_id is distinct from auth.uid() and u.kind <> 'system')
  from dm_group_members m
  join dm_groups g on g.id = m.group_id
  left join lateral (select * from dm_group_messages z where z.group_id = g.id order by z.created_at desc limit 1) l on true
  left join profiles p on p.id = l.sender_id
  where m.user_id = auth.uid()
  order by 5 desc;
$$;

create or replace function public.group_members(p_group uuid)
returns table(user_id uuid, first_name text, last_name text, school text, role text, is_me boolean)
language sql stable security definer set search_path = public as $$
  select m.user_id, p.first_name, left(p.last_name, 1), p.school, m.role, m.user_id = auth.uid()
  from dm_group_members m left join profiles p on p.id = m.user_id
  where m.group_id = p_group and public.dm_group_member(p_group::text)
  order by (m.role = 'owner') desc, p.first_name;
$$;

create or replace function public.group_messages(p_group uuid)
returns table(id uuid, from_me boolean, sender_id uuid, sender_name text, body text, created_at timestamptz, kind text,
              reply_to uuid, reply_body text, reply_sender text, attachment jsonb)
language sql stable security definer set search_path = public as $$
  select * from (
    select m.id, m.sender_id = auth.uid(), m.sender_id, p.first_name, m.body, m.created_at, m.kind,
           r.id, left(case when r.kind = 'photo' and r.body = '' then 'Photo' else r.body end, 140), rp.first_name, m.attachment
    from dm_group_messages m
    left join profiles p on p.id = m.sender_id
    left join dm_group_messages r on r.id = m.reply_to and r.group_id = m.group_id
    left join profiles rp on rp.id = r.sender_id
    where m.group_id = p_group and public.dm_group_member(p_group::text)
    order by m.created_at desc limit 200
  ) x order by 6;
$$;

create or replace function public.send_group_message(p_group uuid, p_body text default '', p_reply_to uuid default null, p_attachment jsonb default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); b text := btrim(coalesce(p_body, '')); att jsonb; new_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.dm_group_member(p_group::text) then raise exception 'not_member'; end if;
  if char_length(b) > 2000 then raise exception 'too_long'; end if;
  if p_attachment is not null then att := public.dm_photo_check(p_attachment, 'g/' || p_group::text || '/' || me::text || '/'); end if;
  if b = '' and att is null then raise exception 'empty'; end if;
  if p_reply_to is not null and not exists (select 1 from dm_group_messages r where r.id = p_reply_to and r.group_id = p_group and r.kind <> 'system') then raise exception 'bad_reply'; end if;
  if public.dm_sent_today(me) >= 300 then raise exception 'too_many'; end if;
  insert into dm_group_messages (group_id, sender_id, body, reply_to, attachment, kind)
  values (p_group, me, b, p_reply_to, att, case when att is not null then 'photo' else 'text' end) returning id into new_id;
  update dm_group_members set last_read_at = now() where group_id = p_group and user_id = me;
  return new_id;
end $$;

create or replace function public.mark_group_read(p_group uuid)
returns void language sql security definer set search_path = public as $$
  update dm_group_members set last_read_at = now() where group_id = p_group and user_id = auth.uid();
$$;

-- Any member can add their own connections (up to 32 people in a group).
create or replace function public.add_group_members(p_group uuid, p_members uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); u uuid; added int := 0;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.dm_group_member(p_group::text) then raise exception 'not_member'; end if;
  foreach u in array coalesce(p_members, '{}') loop
    continue when u = me or exists (select 1 from dm_group_members where group_id = p_group and user_id = u);
    if not exists (select 1 from friendships where user_a = least(me, u) and user_b = greatest(me, u)) then raise exception 'not_friends'; end if;
    if (select count(*) from dm_group_members where group_id = p_group) >= 32 then raise exception 'too_many_members'; end if;
    insert into dm_group_members (group_id, user_id, added_by) values (p_group, u, me);
    insert into dm_group_messages (group_id, sender_id, body, kind)
      values (p_group, me, 'added ' || coalesce((select first_name from profiles where id = u), 'someone'), 'system');
    added := added + 1;
  end loop;
  return added;
end $$;

create or replace function public.rename_group(p_group uuid, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(p_name, ''));
begin
  if not public.dm_group_member(p_group::text) then raise exception 'not_member'; end if;
  if char_length(n) < 1 or char_length(n) > 60 then raise exception 'bad_name'; end if;
  update dm_groups set name = n where id = p_group;
  insert into dm_group_messages (group_id, sender_id, body, kind) values (p_group, auth.uid(), 'renamed the group to ' || n, 'system');
end $$;

-- Leaving: the last member out deletes the group (and its messages). The owner role passes to the longest-standing member.
create or replace function public.leave_group(p_group uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); was text;
begin
  select role into was from dm_group_members where group_id = p_group and user_id = me;
  if was is null then raise exception 'not_member'; end if;
  delete from dm_group_members where group_id = p_group and user_id = me;
  if not exists (select 1 from dm_group_members where group_id = p_group) then delete from dm_groups where id = p_group; return; end if;
  insert into dm_group_messages (group_id, sender_id, body, kind) values (p_group, me, 'left the group', 'system');
  if was = 'owner' then
    update dm_group_members set role = 'owner' where group_id = p_group
      and user_id = (select user_id from dm_group_members where group_id = p_group order by joined_at limit 1);
  end if;
end $$;

-- ---------------------------------------------------------------- grants
revoke all on function public.dm_group_member(text), public.dm_photo_check(jsonb, text), public.dm_sent_today(uuid),
  public.send_message_v2(uuid, text, uuid, jsonb), public.conversation_v2(uuid), public.create_group(text, uuid[]), public.my_groups(),
  public.group_members(uuid), public.group_messages(uuid), public.send_group_message(uuid, text, uuid, jsonb), public.mark_group_read(uuid),
  public.add_group_members(uuid, uuid[]), public.rename_group(uuid, text), public.leave_group(uuid) from public, anon;
grant execute on function public.dm_group_member(text),
  public.send_message_v2(uuid, text, uuid, jsonb), public.conversation_v2(uuid), public.create_group(text, uuid[]), public.my_groups(),
  public.group_members(uuid), public.group_messages(uuid), public.send_group_message(uuid, text, uuid, jsonb), public.mark_group_read(uuid),
  public.add_group_members(uuid, uuid[]), public.rename_group(uuid, text), public.leave_group(uuid) to authenticated;
-- dm_photo_check and dm_sent_today stay internal (called only from the functions above). Supabase grants new functions to
-- authenticated by default, so revoke that too (applied as messages_groups_internal_helpers).
revoke execute on function public.dm_photo_check(jsonb, text), public.dm_sent_today(uuid) from authenticated, anon, public;

-- ---------------------------------------------------------------- storage: group photos (members only)
drop policy if exists "dm-photos: group members upload" on storage.objects;
create policy "dm-photos: group members upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'dm-photos' and (storage.foldername(name))[1] = 'g'
              and public.dm_group_member((storage.foldername(name))[2])
              and (storage.foldername(name))[3] = (select auth.uid())::text);
drop policy if exists "dm-photos: group members read" on storage.objects;
create policy "dm-photos: group members read" on storage.objects for select to authenticated
  using (bucket_id = 'dm-photos' and (storage.foldername(name))[1] = 'g' and public.dm_group_member((storage.foldername(name))[2]));
drop policy if exists "dm-photos: group sender deletes" on storage.objects;
create policy "dm-photos: group sender deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'dm-photos' and (storage.foldername(name))[1] = 'g' and (storage.foldername(name))[3] = (select auth.uid())::text);

-- ---------------------------------------------------------------- undo
-- drop policy "dm-photos: group members upload" on storage.objects; drop policy "dm-photos: group members read" on storage.objects;
-- drop policy "dm-photos: group sender deletes" on storage.objects;
-- drop function public.leave_group(uuid), public.rename_group(uuid, text), public.add_group_members(uuid, uuid[]), public.mark_group_read(uuid),
--   public.send_group_message(uuid, text, uuid, jsonb), public.group_messages(uuid), public.group_members(uuid), public.my_groups(),
--   public.create_group(text, uuid[]), public.conversation_v2(uuid), public.send_message_v2(uuid, text, uuid, jsonb),
--   public.dm_sent_today(uuid), public.dm_photo_check(jsonb, text), public.dm_group_member(text);
-- drop table public.dm_group_messages, public.dm_group_members, public.dm_groups;
-- (1:1 messages sent with photos/replies keep working in the old app: their body is plain text.)
