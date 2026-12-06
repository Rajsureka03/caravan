-- Caravan: arrival checklist, saved places and arrival alerts (push notifications). Dec 2, 2026.
-- Run once in Supabase -> SQL Editor (paste everything, click Run). Safe to run again.
-- Creates 4 tables (each member sees and changes only their own rows), one column on event_reminders,
-- two triggers that ask the push-send function to notify the recipient, and a 10-minute schedule for
-- event and checklist reminders. The push signing keys are created by the push-send function itself and
-- stored in push_config, which only the server can read: no keys are ever typed or pasted.
-- Undo (removes everything this file adds):
--   select cron.unschedule('caravan-push-tick');
--   drop trigger if exists messages_push on public.messages; drop trigger if exists connection_requests_push on public.connection_requests;
--   drop function if exists public.push_notify(); alter table public.event_reminders drop column if exists push_sent_at;
--   drop table if exists public.push_subscriptions, public.push_config, public.saved_places, public.arrival_checklist;

-- 1. Arrival checklist --------------------------------------------------------------------------------
create table if not exists public.arrival_checklist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  due_on date,
  done_at timestamptz,
  source text not null default 'me' check (source in ('me', 'ask', 'guide')),
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists arrival_checklist_user on public.arrival_checklist (user_id);
create index if not exists arrival_checklist_due on public.arrival_checklist (due_on) where done_at is null and notified_at is null;
alter table public.arrival_checklist enable row level security;
drop policy if exists "own checklist" on public.arrival_checklist;
create policy "own checklist" on public.arrival_checklist for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.arrival_checklist to authenticated;

-- 2. Saved places ---------------------------------------------------------------------------------------
create table if not exists public.saved_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_key text not null check (char_length(place_key) between 1 and 200),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  address text check (address is null or char_length(address) <= 300),
  lat double precision, lon double precision,
  kind text check (kind is null or char_length(kind) <= 60),
  created_at timestamptz not null default now(),
  unique (user_id, place_key)
);
alter table public.saved_places enable row level security;
drop policy if exists "own saved places" on public.saved_places;
create policy "own saved places" on public.saved_places for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.saved_places to authenticated;

-- caps, so one account can't fill the database
create or replace function public.caravan_row_cap() returns trigger language plpgsql security definer set search_path = public as $$
declare n int; lim int := tg_argv[0]::int;
begin
  execute format('select count(*) from %I.%I where user_id = $1', tg_table_schema, tg_table_name) into n using new.user_id;
  if n >= lim then raise exception 'too_many' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke execute on function public.caravan_row_cap() from public, anon, authenticated;
drop trigger if exists arrival_checklist_cap on public.arrival_checklist;
create trigger arrival_checklist_cap before insert on public.arrival_checklist for each row execute function public.caravan_row_cap('200');
drop trigger if exists saved_places_cap on public.saved_places;
create trigger saved_places_cap before insert on public.saved_places for each row execute function public.caravan_row_cap('300');

-- 3. Arrival alerts: each device a member turns them on for ------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  ua text check (ua is null or char_length(ua) <= 300),
  prefs jsonb not null default '{"messages": true, "requests": true, "events": true, "checklist": true}'::jsonb,
  fail_count int not null default 0,
  last_ok_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "own devices" on public.push_subscriptions;
create policy "own devices" on public.push_subscriptions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;
drop trigger if exists push_subscriptions_cap on public.push_subscriptions;
create trigger push_subscriptions_cap before insert on public.push_subscriptions for each row execute function public.caravan_row_cap('10');

-- server-only settings: the trigger/cron key and the push signing keys (no policies = no app access)
create table if not exists public.push_config (
  id int primary key check (id = 1),
  token text not null,
  vapid_public text,
  vapid_private text,
  updated_at timestamptz not null default now()
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;
insert into public.push_config (id, token) values (1, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (id) do nothing;

alter table public.event_reminders add column if not exists push_sent_at timestamptz;

-- 4. New message / connection request -> ask push-send to notify the recipient ----------------------------
create or replace function public.push_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare k text;
begin
  select token into k from public.push_config where id = 1;
  if k is null then return new; end if;
  perform net.http_post(
    url := 'https://javznbuiujiywzavssiw.supabase.co/functions/v1/push-send',
    headers := '{"content-type": "application/json"}'::jsonb,
    body := jsonb_build_object('key', k, 'kind', tg_argv[0], 'id', new.id),
    timeout_milliseconds := 5000);
  return new;
exception when others then
  return new;   -- a notification problem never blocks sending the message itself
end $$;
revoke execute on function public.push_notify() from public, anon, authenticated;
drop trigger if exists messages_push on public.messages;
create trigger messages_push after insert on public.messages for each row execute function public.push_notify('message');
drop trigger if exists connection_requests_push on public.connection_requests;
create trigger connection_requests_push after insert on public.connection_requests for each row when (new.status = 'pending') execute function public.push_notify('request');

-- 5. Every 10 minutes: event reminders (2 h before) and checklist items due today ---------------------------
select cron.unschedule('caravan-push-tick') where exists (select 1 from cron.job where jobname = 'caravan-push-tick');
select cron.schedule('caravan-push-tick', '*/10 * * * *', $job$
  select net.http_post(
    url := 'https://javznbuiujiywzavssiw.supabase.co/functions/v1/push-send',
    headers := '{"content-type": "application/json"}'::jsonb,
    body := jsonb_build_object('key', (select token from public.push_config where id = 1), 'kind', 'tick'),
    timeout_milliseconds := 30000)
$job$);

-- Check (expect: 4 tables with rls_on = true, 2 triggers, 1 job)
select c.relname as table_name, c.relrowsecurity as rls_on
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('arrival_checklist', 'saved_places', 'push_subscriptions', 'push_config') order by 1;
select tgname from pg_trigger where tgname in ('messages_push', 'connection_requests_push');
select jobname, schedule from cron.job where jobname = 'caravan-push-tick';
