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
