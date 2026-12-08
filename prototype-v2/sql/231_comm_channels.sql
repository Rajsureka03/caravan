-- 231_comm_channels.sql  (Pass 231, Dec 8, 2026, Raj): Profile › Settings › Communication.
-- Run once in Supabase → SQL editor. Safe to run again.
-- Each member keeps their update channels side by side: Email, Mobile number (SMS) and WhatsApp. Turning one on or
-- saving one never touches the others. Members read and write only their own row.
create table if not exists public.comm_channels (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  email_on    boolean not null default false,
  email       text check (email is null or (char_length(email) <= 254 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$')),
  sms_on      boolean not null default false,
  sms_phone   text check (sms_phone is null or sms_phone ~ '^\+[1-9][0-9]{7,14}$'),
  wa_on       boolean not null default false,
  wa_phone    text check (wa_phone is null or wa_phone ~ '^\+[1-9][0-9]{7,14}$'),
  updated_at  timestamptz not null default now(),
  check (not email_on or email is not null),
  check (not sms_on or sms_phone is not null),
  check (not wa_on or wa_phone is not null)
);
alter table public.comm_channels enable row level security;
drop policy if exists "own channels read" on public.comm_channels;
create policy "own channels read" on public.comm_channels for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own channels add" on public.comm_channels;
create policy "own channels add" on public.comm_channels for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "own channels change" on public.comm_channels;
create policy "own channels change" on public.comm_channels for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.comm_channels to authenticated;
create or replace function public.comm_channels_touch() returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists comm_channels_touch on public.comm_channels;
create trigger comm_channels_touch before update on public.comm_channels for each row execute function public.comm_channels_touch();
