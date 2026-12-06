-- Caravan database for Supabase (run once in the SQL Editor of your Supabase project).
-- Passwords live only in Supabase Auth (hashed by Supabase). Nothing here stores a password.

-- 1. Official U.S. schools (NCES IPEDS HD2023). Load schools_seed.csv into this table with
--    Table Editor -> schools -> Insert -> Import data from CSV.
create table if not exists public.schools (
  unitid   integer primary key,
  name     text not null,
  city     text,
  state    text,
  domain   text,          -- official web domain, used for the school-email check
  level    smallint       -- 4 = four-year, 2 = two-year
);
alter table public.schools enable row level security;
create policy "schools are public" on public.schools for select using (true);

-- 2. One private profile per account. Only the owner can read or change it.
create table if not exists public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  segment            text check (segment in ('prospective', 'incoming', 'current')),
  first_name         text,
  last_name          text,
  country            text,
  school             text,           -- Caravan school name as picked in the app
  school_unitid      integer references public.schools (unitid),
  degree             text,
  grad_year          text,
  major              text,
  field              text,
  hobbies            text[] default '{}',
  orgs               text[] default '{}',
  skills             text[] default '{}',
  interests          text[] default '{}',
  ethnicity          text,           -- private; never copied to members
  show_in_community  boolean not null default false,
  -- Set only by the server-side school-email check. Students cannot write these.
  verified_school_unitid integer,
  verified_at        timestamptz,
  updated_at         timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "read own profile"   on public.profiles for select using (auth.uid() = id);
create policy "insert own profile" on public.profiles for insert with check (auth.uid() = id);
create policy "update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Students can't grant themselves the badge: the verified columns are reset unless the server writes them.
create or replace function public.protect_verified() returns trigger language plpgsql as $$
begin
  -- auth.role() is 'service_role' for the server function; the SQL Editor runs as postgres.
  if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    if tg_op = 'INSERT' then
      new.verified_school_unitid := null; new.verified_at := null;
    else
      new.verified_school_unitid := old.verified_school_unitid; new.verified_at := old.verified_at;
      -- changing school removes the badge
      if new.school_unitid is distinct from old.school_unitid then
        new.verified_school_unitid := null; new.verified_at := null;
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists profiles_protect_verified on public.profiles;
create trigger profiles_protect_verified before insert or update on public.profiles
  for each row execute function public.protect_verified();

-- 3. What other signed-in students see in Community: opt-in only, no email, no ethnicity.
create or replace view public.members with (security_invoker = false) as
  select p.id, p.first_name, p.last_name, p.segment, p.school, p.country, p.major, p.field,
         p.degree, p.grad_year, p.hobbies, p.orgs,
         (p.verified_school_unitid is not null and p.verified_school_unitid = p.school_unitid) as verified
  from public.profiles p
  where p.show_in_community and p.segment in ('incoming', 'current');
revoke all on public.members from anon;
grant select on public.members to authenticated;

-- 4. Pending school-email confirmations (written and read only by the server function).
create table if not exists public.school_email_tokens (
  token_hash   text primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  school_unitid integer not null references public.schools (unitid),
  email        text not null,
  expires_at   timestamptz not null,
  used_at      timestamptz
);
alter table public.school_email_tokens enable row level security;  -- no policies: clients can't touch it
-- Caravan: create the profile row the moment someone signs up (run once in the Supabase SQL Editor).
-- The sign-up form sends its fields with the new account; this copies them into public.profiles.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  uid integer := case when (m->>'school_unitid') ~ '^[0-9]+$' then (m->>'school_unitid')::integer end;
begin
  insert into public.profiles (id, segment, first_name, last_name, country, school, school_unitid, degree, grad_year, major, field)
  values (
    new.id,
    case when m->>'segment' in ('prospective', 'incoming', 'current') then m->>'segment' end,
    left(m->>'first_name', 100), left(m->>'last_name', 100), left(m->>'country', 100), left(m->>'school', 200),
    (select s.unitid from public.schools s where s.unitid = uid),
    left(m->>'degree', 50), left(m->>'grad_year', 10), left(m->>'major', 200), left(m->>'field', 200)
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
-- Caravan: per-student daily counter for the ask-claude function (run once in the SQL Editor).
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  count   integer not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;  -- no policies: only the server function reads or writes it
-- Caravan: invite friends and friendships (run once in the Supabase SQL Editor).
-- A student invites a friend by email or text. The invite goes out from the student's own email or phone,
-- carrying a link with a one-time code. When the friend signs up through that link, they become friends.
-- Caravan never stores the friend's full email or phone number: only a masked version (for the inviter's list)
-- and a one-way fingerprint (to spot duplicate invites).

create table if not exists public.invites (
  code           text primary key,
  inviter_id     uuid not null references auth.users (id) on delete cascade,
  channel        text not null check (channel in ('email', 'sms', 'link')),
  contact_masked text,
  contact_hash   text,
  created_at     timestamptz not null default now(),
  accepted_by    uuid references auth.users (id) on delete set null,
  accepted_at    timestamptz
);
create index if not exists invites_inviter on public.invites (inviter_id, created_at desc);
alter table public.invites enable row level security;
create policy "inviters see their own invites" on public.invites for select using (auth.uid() = inviter_id);

create table if not exists public.friendships (
  user_a     uuid not null references auth.users (id) on delete cascade,
  user_b     uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
alter table public.friendships enable row level security;
create policy "see own friendships"    on public.friendships for select using (auth.uid() in (user_a, user_b));
create policy "remove own friendships" on public.friendships for delete using (auth.uid() in (user_a, user_b));

-- Create an invite and return its code. At most 50 a day per student.
create or replace function public.create_invite(p_channel text, p_contact text)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  n integer;
  raw text := coalesce(p_contact, '');
  norm text;
  masked text;
  c text;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_channel not in ('email', 'sms', 'link') then raise exception 'bad_channel'; end if;
  select count(*) into n from public.invites where inviter_id = me and created_at > now() - interval '1 day';
  if n >= 50 then raise exception 'too_many_invites'; end if;

  if p_channel = 'email' then
    norm := lower(btrim(raw));
    if norm !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'bad_email'; end if;
    masked := left(norm, 1) || '•••@' || split_part(norm, '@', 2);
  elsif p_channel = 'sms' then
    norm := regexp_replace(raw, '[^0-9+]', '', 'g');
    if length(regexp_replace(norm, '[^0-9]', '', 'g')) < 7 then raise exception 'bad_phone'; end if;
    masked := '•••• ' || right(norm, 4);
  else
    norm := null; masked := 'Shared link';
  end if;

  c := substr(md5(random()::text || clock_timestamp()::text || me::text), 1, 12);
  insert into public.invites (code, inviter_id, channel, contact_masked, contact_hash)
  values (c, me, p_channel, masked, case when norm is null then null else encode(sha256(convert_to(norm, 'UTF8')), 'hex') end);
  return c;
end $$;

-- Called after the friend signs up through the link: marks the invite used and makes them friends.
create or replace function public.accept_invite(p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  inv public.invites;
begin
  if me is null then return false; end if;
  select * into inv from public.invites where code = p_code;
  if not found or inv.inviter_id = me then return false; end if;
  if inv.accepted_by is null then
    update public.invites set accepted_by = me, accepted_at = now() where code = p_code;
  end if;
  insert into public.friendships (user_a, user_b) values (least(me, inv.inviter_id), greatest(me, inv.inviter_id))
  on conflict do nothing;
  return true;
end $$;

-- A student's friends, with the basics friends can see about each other (never email, phone or ethnicity).
create or replace function public.my_friends()
returns table (id uuid, first_name text, last_name text, segment text, school text, country text, major text, since timestamptz)
language sql security definer set search_path = public stable as $$
  select p.id, p.first_name, p.last_name, p.segment, p.school, p.country, p.major, f.created_at
  from public.friendships f
  join public.profiles p on p.id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
  where auth.uid() in (f.user_a, f.user_b)
  order by f.created_at desc;
$$;

revoke all on function public.create_invite(text, text) from public, anon;
revoke all on function public.accept_invite(text) from public, anon;
revoke all on function public.my_friends() from public, anon;
grant execute on function public.create_invite(text, text) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.my_friends() to authenticated;
-- Caravan: people who asked not to get invites (run once in the SQL Editor). Only a one-way fingerprint is kept.
create table if not exists public.invite_optouts (
  contact_hash text primary key,
  created_at   timestamptz not null default now()
);
alter table public.invite_optouts enable row level security;  -- no policies: only the send-invite function uses it
create index if not exists invites_contact_hash on public.invites (contact_hash, created_at desc);
-- Caravan: invites go to university email addresses only (run once in the SQL Editor, after invites.sql).
-- Create an invite and return its code. At most 50 a day per student.
create or replace function public.create_invite(p_channel text, p_contact text)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  n integer;
  raw text := coalesce(p_contact, '');
  norm text;
  masked text;
  dom text;
  c text;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_channel not in ('email', 'sms', 'link') then raise exception 'bad_channel'; end if;
  select count(*) into n from public.invites where inviter_id = me and created_at > now() - interval '1 day';
  if n >= 50 then raise exception 'too_many_invites'; end if;

  if p_channel = 'email' then
    norm := lower(btrim(raw));
    if norm !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'bad_email'; end if;
    -- University addresses only: .edu, or a school's official domain (or a subdomain of it).
    dom := split_part(norm, '@', 2);
    if not (dom like '%.edu' or exists (
      select 1 from public.schools s where coalesce(s.domain, '') <> '' and (dom = lower(s.domain) or dom like '%.' || lower(s.domain))
    )) then raise exception 'not_university_email'; end if;
    masked := left(norm, 1) || '•••@' || dom;
  elsif p_channel = 'sms' then
    raise exception 'sms_not_allowed';  -- invites go to university emails only
  else
    norm := null; masked := 'Shared link';
  end if;

  c := substr(md5(random()::text || clock_timestamp()::text || me::text), 1, 12);
  insert into public.invites (code, inviter_id, channel, contact_masked, contact_hash)
  values (c, me, p_channel, masked, case when norm is null then null else encode(sha256(convert_to(norm, 'UTF8')), 'hex') end);
  return c;
end $$;

revoke all on function public.create_invite(text, text) from public, anon;
grant execute on function public.create_invite(text, text) to authenticated;
-- Caravan: arrival checklist status (run once in the Supabase SQL Editor).
-- Stores only which steps a student ticked and a few dates they entered. No documents or ID numbers.
alter table public.profiles add column if not exists checklist jsonb not null default '{}'::jsonb;
-- Caravan: invite friends to a specific event (run in the Supabase SQL Editor; safe to run again).
-- Needs invites.sql (friendships + profiles) to have been run first.
-- Privacy: only friends can invite each other; only the sender and the friend can see an invite;
-- the event is saved as a small copy (title, time, place, link) so the invite still makes sense if the event changes.

create table if not exists public.event_invites (
  id            uuid primary key default gen_random_uuid(),
  sender_id     uuid not null references auth.users (id) on delete cascade,
  recipient_id  uuid not null references auth.users (id) on delete cascade,
  event_id      text not null,
  event         jsonb not null,
  note          text,
  status        text not null default 'pending' check (status in ('pending', 'going', 'not_going')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  unique (sender_id, recipient_id, event_id),
  check (sender_id <> recipient_id)
);
create index if not exists event_invites_recipient on public.event_invites (recipient_id, created_at desc);
create index if not exists event_invites_sender on public.event_invites (sender_id, created_at desc);
alter table public.event_invites enable row level security;
drop policy if exists "see own event invites" on public.event_invites;
drop policy if exists "remove own event invites" on public.event_invites;
create policy "see own event invites"    on public.event_invites for select using (auth.uid() in (sender_id, recipient_id));
create policy "remove own event invites" on public.event_invites for delete using (auth.uid() in (sender_id, recipient_id));
-- No insert/update policies: invites are only created and answered through the functions below.

-- Invite friends to one event. Returns how many invites were sent. Max 100 a day per student.
create or replace function public.send_event_invite(p_friend_ids uuid[], p_event jsonb, p_note text)
returns int language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  ev jsonb;
  link text := coalesce(p_event->>'url', '');
  n int := 0;
  f uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if coalesce(p_event->>'id', '') = '' or coalesce(p_event->>'title', '') = '' or coalesce(p_event->>'start', '') = '' then raise exception 'bad_event'; end if;
  if link <> '' and link !~* '^https://' then link := ''; end if;
  if (select count(*) from public.event_invites where sender_id = me and created_at > now() - interval '1 day')
     + coalesce(array_length(p_friend_ids, 1), 0) > 100 then raise exception 'too_many'; end if;
  ev := jsonb_build_object(
    'title', left(p_event->>'title', 140), 'start', p_event->>'start', 'end', p_event->>'end',
    'tz', left(coalesce(p_event->>'tz', ''), 60), 'venue', left(coalesce(p_event->>'venue', ''), 140),
    'city', left(coalesce(p_event->>'city', ''), 80), 'online', coalesce((p_event->>'online')::boolean, false),
    'host', left(coalesce(p_event->>'host', ''), 140), 'url', left(link, 500));
  foreach f in array coalesce(p_friend_ids, '{}') loop
    if exists (select 1 from public.friendships where user_a = least(me, f) and user_b = greatest(me, f)) then
      insert into public.event_invites (sender_id, recipient_id, event_id, event, note)
      values (me, f, left(p_event->>'id', 200), ev, nullif(left(coalesce(p_note, ''), 200), ''))
      on conflict (sender_id, recipient_id, event_id) do nothing;
      if found then n := n + 1; end if;
    end if;
  end loop;
  return n;
end $$;

-- The friend answers: 'going' or 'not_going'.
create or replace function public.respond_event_invite(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('going', 'not_going') then raise exception 'bad_status'; end if;
  update public.event_invites set status = p_status, responded_at = now()
  where id = p_id and recipient_id = auth.uid();
end $$;

-- Invites a student received and sent, with the friend's name (never email, phone or anything else).
create or replace function public.my_event_invites()
returns table (id uuid, direction text, friend_id uuid, first_name text, last_name text, event_id text, event jsonb,
               note text, status text, created_at timestamptz, responded_at timestamptz)
language sql security definer set search_path = public stable as $$
  select i.id, case when i.recipient_id = auth.uid() then 'received' else 'sent' end,
         p.id, p.first_name, p.last_name, i.event_id, i.event, i.note, i.status, i.created_at, i.responded_at
  from public.event_invites i
  join public.profiles p on p.id = case when i.recipient_id = auth.uid() then i.sender_id else i.recipient_id end
  where auth.uid() in (i.sender_id, i.recipient_id)
  order by i.created_at desc
  limit 200;
$$;

revoke all on function public.send_event_invite(uuid[], jsonb, text) from public, anon;
revoke all on function public.respond_event_invite(uuid, text) from public, anon;
revoke all on function public.my_event_invites() from public, anon;
grant execute on function public.send_event_invite(uuid[], jsonb, text) to authenticated;
grant execute on function public.respond_event_invite(uuid, text) to authenticated;
grant execute on function public.my_event_invites() to authenticated;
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
-- Caravan: new incoming and current students are visible in Community from the moment they sign up
-- (run in the Supabase SQL Editor; safe to run again). Replaces the sign-up trigger from profile_on_signup.sql.
-- Visible = name, school, country, major, field, degree, class year, hobbies and clubs (the members view). Never email.
-- Students can hide their profile any time in My profile. Prospective students are never listed in Community.

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  uid integer := case when (m->>'school_unitid') ~ '^[0-9]+$' then (m->>'school_unitid')::integer end;
  seg text := case when m->>'segment' in ('prospective', 'incoming', 'current') then m->>'segment' end;
begin
  insert into public.profiles (id, segment, first_name, last_name, country, school, school_unitid, degree, grad_year, major, field, show_in_community)
  values (
    new.id, seg,
    left(m->>'first_name', 100), left(m->>'last_name', 100), left(m->>'country', 100), left(m->>'school', 200),
    (select s.unitid from public.schools s where s.unitid = uid),
    left(m->>'degree', 50), left(m->>'grad_year', 10), left(m->>'major', 200), left(m->>'field', 200),
    -- public by default for incoming and current students, unless the sign-up form says otherwise
    coalesce(seg in ('incoming', 'current'), false) and coalesce(m->>'show_in_community', 'true') <> 'false'   -- never NULL (Nov 29, 2026 fix)
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- New rows default to visible as well (covers profiles created any other way).
alter table public.profiles alter column show_in_community set default true;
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
