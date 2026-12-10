-- 252_linkedin_outreach.sql  (Pass 252, Dec 9, 2026, Raj): post-application LinkedIn outreach
-- Run once in Supabase › SQL editor. Safe to run again.
-- * The "connect LinkedIn" prompt shows once ever, right after a member's first application: has_seen_first_apply_linkedin_prompt.
-- * linkedin_connected_at: when they last uploaded their LinkedIn connections. The list itself stays on their device (it is
--   other people's contact data), so no connections table here.
-- * job_outreach: one row per (member, job): who they chose, status, optional follow-up reminder.

alter table public.profiles add column if not exists has_seen_first_apply_linkedin_prompt boolean not null default false;
alter table public.profiles add column if not exists linkedin_connected_at timestamptz;

create table if not exists public.job_outreach (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  job_key text not null check (char_length(job_key) <= 300),
  company text check (char_length(company) <= 200),
  role_title text check (char_length(role_title) <= 300),
  target_name text check (char_length(target_name) <= 120),
  target_position text check (char_length(target_position) <= 200),
  status text not null default 'draft_ready' check (status in ('draft_ready', 'opened', 'sent', 'follow_up_due', 'done')),
  follow_up_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, job_key)
);
alter table public.job_outreach enable row level security;
drop policy if exists job_outreach_own on public.job_outreach;
create policy job_outreach_own on public.job_outreach for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create index if not exists job_outreach_due on public.job_outreach (user_id, follow_up_at) where status = 'sent';
grant select, insert, update, delete on public.job_outreach to authenticated;
