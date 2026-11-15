-- Caravan 1:1 calls: "Ping First" sync requests + availability (Nov 10, 2026). APPLIED Nov 10, 2026. (Originally: run in the
-- Supabase SQL editor (or `supabase db push`). Until it runs, the website's Call button says calls aren't set up yet.
--
-- Rules enforced here (not just in the page):
--   - 1:1 only, and only between connected students (friendships).
--   - No emergency override: allow_emergency_override is always false (check constraint); there is no "urgent" field.
--   - Recipient in Focus Mode / Do Not Disturb -> the request is refused ('focus_mode'); offline -> refused ('offline').
--   - A request lives 45 seconds; after that only 'expired' is possible. Responding is the recipient's job; cancelling the caller's.
--   - At most 1 open request per pair and 30 per caller per hour.
-- WebRTC signaling (offer / answer / ice-candidate / bye) goes over a Supabase Realtime broadcast channel named
-- 'rtc:<request id>'; only the two people can read the request row (RLS), so only they learn the channel name.

-- availability: the caller's view of the recipient is limited to these four words, and only for friends
alter table public.profiles add column if not exists rtc_status text not null default 'available'
  check (rtc_status in ('available', 'meeting', 'focus'));
alter table public.profiles add column if not exists rtc_seen_at timestamptz;

create or replace function public.rtc_are_friends(p_a uuid, p_b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.friendships f where (f.user_a = least(p_a, p_b) and f.user_b = greatest(p_a, p_b)));
$$;

-- every ~30 s while Caravan is open: "I'm here, and this is my status"
create or replace function public.rtc_heartbeat(p_status text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  update public.profiles set rtc_seen_at = now(), rtc_status = coalesce(nullif(p_status, ''), rtc_status) where id = auth.uid();
end $$;

-- a friend's status: 'available' | 'meeting' | 'focus' | 'offline' (no heartbeat for 75 s)
create or replace function public.rtc_peer_status(p_with uuid) returns text language plpgsql stable security definer set search_path = public as $$
declare s text; seen timestamptz;
begin
  if not public.rtc_are_friends(auth.uid(), p_with) then raise exception 'not_friends'; end if;
  select rtc_status, rtc_seen_at into s, seen from public.profiles where id = p_with;
  if seen is null or seen < now() - interval '75 seconds' then return 'offline'; end if;
  return s;
end $$;

create table if not exists public.sync_requests (
  id                        uuid primary key default gen_random_uuid(),
  scope                     text not null default 'ONE_TO_ONE' check (scope = 'ONE_TO_ONE'),
  caller_id                 uuid not null,
  recipient_id              uuid not null,
  topic                     text check (topic is null or (char_length(topic) <= 80 and array_length(regexp_split_to_array(trim(topic), '\s+'), 1) < 10)),
  media                     text not null default 'audio' check (media in ('audio', 'video')),
  ttl_seconds               int not null default 45 check (ttl_seconds = 45),
  allow_emergency_override  boolean not null default false check (allow_emergency_override = false),
  status                    text not null default 'pending'
                            check (status in ('pending', 'accepted', 'delayed', 'texted', 'declined', 'expired', 'cancelled', 'ended')),
  follow_up_at              timestamptz,     -- "Give me 2 mins": when the caller may ping again
  created_at                timestamptz not null default now(),
  expires_at                timestamptz not null default now() + interval '45 seconds',
  responded_at              timestamptz,
  ended_at                  timestamptz,
  check (caller_id <> recipient_id)
);
create index if not exists sync_requests_recipient_idx on public.sync_requests (recipient_id, created_at desc);
create index if not exists sync_requests_caller_idx on public.sync_requests (caller_id, created_at desc);
alter table public.sync_requests enable row level security;
create policy "sync requests: the two people read" on public.sync_requests for select to authenticated
  using (caller_id = auth.uid() or recipient_id = auth.uid());
-- no insert/update/delete policies: every change goes through the functions below

create or replace function public.create_sync_request(p_with uuid, p_topic text default null, p_media text default 'audio')
returns public.sync_requests language plpgsql security definer set search_path = public as $$
declare r public.sync_requests; st text;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_with is null or p_with = auth.uid() then raise exception 'bad_recipient'; end if;
  if not public.rtc_are_friends(auth.uid(), p_with) then raise exception 'not_friends'; end if;
  st := public.rtc_peer_status(p_with);
  if st = 'focus' then raise exception 'focus_mode'; end if;
  if st = 'offline' then raise exception 'offline'; end if;
  update public.sync_requests set status = 'expired' where status = 'pending' and expires_at < now() and (caller_id = auth.uid() or recipient_id = auth.uid());
  if exists (select 1 from public.sync_requests where caller_id = auth.uid() and recipient_id = p_with and status = 'pending') then raise exception 'already_pending'; end if;
  if (select count(*) from public.sync_requests where caller_id = auth.uid() and created_at > now() - interval '1 hour') >= 30 then raise exception 'too_many'; end if;
  insert into public.sync_requests (caller_id, recipient_id, topic, media)
  values (auth.uid(), p_with, nullif(left(trim(coalesce(p_topic, '')), 80), ''), case when p_media = 'video' then 'video' else 'audio' end)
  returning * into r;
  return r;
end $$;

-- recipient: ACCEPT_CALL | DELAY_CALL | OPEN_TEXT | DECLINE_CALL (only while pending and not expired)
create or replace function public.respond_sync_request(p_id uuid, p_action text) returns public.sync_requests
language plpgsql security definer set search_path = public as $$
declare r public.sync_requests;
begin
  select * into r from public.sync_requests where id = p_id for update;
  if r.id is null or r.recipient_id <> auth.uid() then raise exception 'not_found'; end if;
  if r.status <> 'pending' then raise exception 'not_pending'; end if;
  if r.expires_at < now() then update public.sync_requests set status = 'expired' where id = p_id; raise exception 'expired'; end if;
  update public.sync_requests set
    status = case p_action when 'ACCEPT_CALL' then 'accepted' when 'DELAY_CALL' then 'delayed' when 'OPEN_TEXT' then 'texted' when 'DECLINE_CALL' then 'declined' else null end,
    follow_up_at = case when p_action = 'DELAY_CALL' then now() + interval '120 seconds' else null end,
    responded_at = now()
  where id = p_id returning * into r;
  if r.status is null then raise exception 'bad_action'; end if;
  return r;
end $$;

-- either person: 'expired' (timer ran out), caller: 'cancelled', either after accepting: 'ended'
create or replace function public.close_sync_request(p_id uuid, p_status text) returns void language plpgsql security definer set search_path = public as $$
declare r public.sync_requests;
begin
  select * into r from public.sync_requests where id = p_id for update;
  if r.id is null or auth.uid() not in (r.caller_id, r.recipient_id) then raise exception 'not_found'; end if;
  if p_status = 'expired' and r.status = 'pending' and r.expires_at <= now() + interval '2 seconds' then update public.sync_requests set status = 'expired' where id = p_id;
  elsif p_status = 'cancelled' and r.status = 'pending' and r.caller_id = auth.uid() then update public.sync_requests set status = 'cancelled' where id = p_id;
  elsif p_status = 'ended' and r.status = 'accepted' then update public.sync_requests set status = 'ended', ended_at = now() where id = p_id;
  end if;
end $$;

grant execute on function public.rtc_heartbeat(text), public.rtc_peer_status(uuid), public.create_sync_request(uuid, text, text),
  public.respond_sync_request(uuid, text), public.close_sync_request(uuid, text) to authenticated;
revoke execute on function public.rtc_are_friends(uuid, uuid) from public, anon;

alter publication supabase_realtime add table public.sync_requests;
