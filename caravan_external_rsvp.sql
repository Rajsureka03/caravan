-- =====================================================================================================================
-- caravan_external_rsvp.sql  ·  Pass 82 (Dec 3, 2026)
-- External events (Meetup, Eventbrite, Campus Labs Engage, …) are registered on the host's own site. Caravan tracks
-- where the member is in that handoff, per event, in the existing event_registrations table (one row per member per
-- event, unique on user_id + event_key, so repeated taps or syncs never create duplicates):
--   external_registration_status  'pending_external' = Action needed (went to the host, not confirmed yet)
--                                 'confirmed'        = registered (member confirmed, or the Eventbrite / campus sync saw it)
--                                 'failed' | 'none'  = reserved for later (e.g. a sync that finds a cancelled order)
--   external_confirmation_id      the platform's order / RSVP id when a sync provides one
--   last_synced_at                when this row was last confirmed or synced
-- Existing rows become 'confirmed' (they were all confirmations). Safe to run more than once.
-- =====================================================================================================================
begin;

alter table public.event_registrations
  add column if not exists external_registration_status text not null default 'confirmed',
  add column if not exists external_confirmation_id text,
  add column if not exists last_synced_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'event_registrations_ext_status_chk') then
    alter table public.event_registrations add constraint event_registrations_ext_status_chk
      check (external_registration_status in ('none', 'pending_external', 'confirmed', 'failed'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'event_registrations_ext_conf_len') then
    alter table public.event_registrations add constraint event_registrations_ext_conf_len
      check (external_confirmation_id is null or char_length(external_confirmation_id) <= 200);
  end if;
end $$;
create index if not exists event_registrations_pending_idx on public.event_registrations (user_id) where external_registration_status = 'pending_external';

-- Members may move their OWN manual rows between Action needed and confirmed (the sync owns origin = 'sync' rows).
drop policy if exists "update own registrations" on public.event_registrations;
create policy "update own registrations" on public.event_registrations for update to authenticated
  using (user_id = (select auth.uid()) and origin = 'manual')
  with check (user_id = (select auth.uid()) and origin = 'manual' and external_registration_status in ('pending_external', 'confirmed'));

-- A member can't claim a platform confirmation id or sync time for themselves; only the server sets those.
create or replace function public.event_registrations_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    new.external_confirmation_id := case when tg_op = 'UPDATE' then old.external_confirmation_id else null end;
    if new.external_registration_status not in ('pending_external', 'confirmed') then new.external_registration_status := 'pending_external'; end if;
  end if;
  if tg_op = 'UPDATE' and new.external_registration_status is distinct from old.external_registration_status and new.external_registration_status = 'confirmed' then
    new.last_synced_at := now();
  end if;
  if tg_op = 'INSERT' and new.external_registration_status = 'confirmed' and new.last_synced_at is null then new.last_synced_at := now(); end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists event_registrations_guard on public.event_registrations;
create trigger event_registrations_guard before insert or update on public.event_registrations
  for each row execute function public.event_registrations_guard();

-- (BEFORE insert: runs before the unique-key conflict, so it still fires when the sync's own insert is skipped.)
-- When the Eventbrite / campus sync sees a registration the member had left as Action needed, it becomes confirmed.
create or replace function public.event_registrations_sync_confirms() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.origin = 'sync' then
    update public.event_registrations set external_registration_status = 'confirmed', last_synced_at = now()
     where user_id = new.user_id and event_key = new.event_key and external_registration_status = 'pending_external';
  end if;
  return new;
end $$;
drop trigger if exists event_registrations_sync_confirms on public.event_registrations;
create trigger event_registrations_sync_confirms before insert on public.event_registrations
  for each row execute function public.event_registrations_sync_confirms();

commit;
-- Check: select external_registration_status, count(*) from public.event_registrations group by 1;   -- all 'confirmed' at first
