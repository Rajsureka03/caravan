-- Caravan: share an event to DM (Nov 9, 2026) — APPLIED Nov 10, 2026
-- Additive only: existing messages stay message_type = 'text'; existing RPCs (send_message, conversation,
-- my_conversations, mark_read) are unchanged and keep working.
--
-- 1. messages.message_type ('text' | 'event_invite') + messages.metadata (jsonb event payload).
-- 2. share_event_dm(p_to uuid[], p_event jsonb, p_note text): one call sends the event to up to 20 connections.
--    Security definer; validates and trims every field server-side, only https links, friends only (others are
--    skipped and not returned), same 300 messages/day limit as send_message.
--    body keeps the '[[caravan-event]]{json}' form that every Caravan client already renders as a card, so
--    older tabs and the conversation()/my_conversations() RPCs need no change; metadata is the structured copy.

alter table public.messages
  add column if not exists message_type text not null default 'text',
  add column if not exists metadata jsonb;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'messages_type_chk') then
    alter table public.messages add constraint messages_type_chk check (message_type in ('text', 'event_invite'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'messages_metadata_chk') then
    alter table public.messages add constraint messages_metadata_chk check (
      (message_type = 'text' and metadata is null)
      or (message_type = 'event_invite' and jsonb_typeof(metadata) = 'object' and pg_column_size(metadata) < 4096));
  end if;
end $$;

create or replace function public.share_event_dm(p_to uuid[], p_event jsonb, p_note text default '')
returns table (message_id uuid, recipient_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  t text := left(btrim(coalesce(p_event->>'title', '')), 200);
  u text := left(btrim(coalesce(p_event->>'url', '')), 500);
  n text := left(btrim(coalesce(p_note, '')), 300);
  ev jsonb;
  meta jsonb;
  b text;
  r uuid;
  new_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_event is null or jsonb_typeof(p_event) <> 'object' or t = '' then raise exception 'bad_event'; end if;
  if coalesce(array_length(p_to, 1), 0) = 0 then raise exception 'no_recipients'; end if;
  if array_length(p_to, 1) > 20 then raise exception 'too_many_recipients'; end if;
  if u <> '' and u !~* '^https://[^\s<>"]+$' then u := ''; end if;
  if (select count(*) from public.messages m where m.sender_id = me and m.created_at > now() - interval '1 day') + array_length(p_to, 1) > 300 then
    raise exception 'too_many';
  end if;

  ev := jsonb_build_object(
    'id',     left(coalesce(p_event->>'id', ''), 80),
    'title',  t,
    'start',  left(coalesce(p_event->>'start', ''), 40),
    'end',    left(coalesce(p_event->>'end', ''), 40),
    'tz',     left(coalesce(p_event->>'tz', ''), 60),
    'venue',  left(coalesce(p_event->>'venue', ''), 150),
    'city',   left(coalesce(p_event->>'city', ''), 80),
    'online', coalesce((p_event->>'online')::boolean, false),
    'host',   left(coalesce(p_event->>'host', ''), 150),
    'url',    u);
  meta := jsonb_build_object(
    'event_id', ev->>'id', 'event_title', t, 'event_date', ev->>'start', 'event_end', ev->>'end', 'tz', ev->>'tz',
    'location', case when (ev->>'online')::boolean then 'Online' else concat_ws(', ', nullif(ev->>'venue', ''), nullif(ev->>'city', '')) end,
    'host', ev->>'host', 'invite_link', u, 'note', n);
  b := '[[caravan-event]]' || jsonb_build_object('v', 1, 'ev', ev, 'note', n)::text;

  foreach r in array (select array_agg(distinct x) from unnest(p_to) x where x is not null and x <> me) loop
    if exists (select 1 from public.friendships f where f.user_a = least(me, r) and f.user_b = greatest(me, r)) then
      insert into public.messages (sender_id, recipient_id, body, message_type, metadata)
      values (me, r, b, 'event_invite', meta)
      returning id into new_id;
      message_id := new_id; recipient_id := r;
      return next;
    end if;
  end loop;
end $$;

revoke all on function public.share_event_dm(uuid[], jsonb, text) from public, anon;
grant execute on function public.share_event_dm(uuid[], jsonb, text) to authenticated;
