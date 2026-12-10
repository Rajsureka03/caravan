-- 266_mail_confirms.sql  (Pass 266, Dec 10, 2026, Raj): confirmation emails for event registrations and job applications
-- Run once in Supabase › SQL editor. Safe to run again.
-- One row per (member, event or job) the event-mail function has already confirmed by email, so a member never gets the
-- same confirmation twice. Only the function (service role) reads or writes it.
create table if not exists public.mail_confirms (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('event', 'job')),
  item_key text not null check (char_length(item_key) <= 220),
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, item_key)
);
alter table public.mail_confirms enable row level security;   -- no policies: members can't read or write it
