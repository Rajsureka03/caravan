-- Caravan "event registrations sync" (Dec 1, 2026). Paste all of this into Supabase → SQL Editor → Run. Additive; safe to run twice.
create table if not exists public.event_registrations (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  event_key text not null check (char_length(event_key) between 3 and 300),
  source text not null check (source in ('eventbrite', 'meetup', 'campus', 'caravan', 'other')),
  origin text not null default 'manual' check (origin in ('manual', 'sync')),
  url text check (url is null or char_length(url) <= 1000),
  title text check (title is null or char_length(title) <= 300),
  starts_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, event_key));
alter table public.event_registrations enable row level security;
drop policy if exists "see own registrations" on public.event_registrations;
drop policy if exists "add own registrations" on public.event_registrations;
drop policy if exists "remove own registrations" on public.event_registrations;
create policy "see own registrations" on public.event_registrations for select to authenticated using (user_id = (select auth.uid()));
create policy "add own registrations" on public.event_registrations for insert to authenticated with check (user_id = (select auth.uid()) and origin = 'manual');
create policy "remove own registrations" on public.event_registrations for delete to authenticated using (user_id = (select auth.uid()) and origin = 'manual');
create index if not exists event_registrations_user_idx on public.event_registrations (user_id, source, origin);

-- Eventbrite sign-in token and the CampusGroups feed link: only the event-sync server function can read or write these.
create table if not exists public.event_link_accounts (
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('eventbrite', 'campus')),
  access_token text,
  feed_url text check (feed_url is null or feed_url ~ '^https://'),
  connected_at timestamptz not null default now(),
  last_sync timestamptz,
  last_error text,
  primary key (user_id, provider));
alter table public.event_link_accounts enable row level security;   -- no policies on purpose: members can't read tokens, not even their own
revoke all on public.event_link_accounts from anon, authenticated;
