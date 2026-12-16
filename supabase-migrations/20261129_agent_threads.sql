-- APPLIED Dec 16, 2026 (founder approved) to javznbuiujiywzavssiw.
-- Caravan agent history (Nov 29, 2026): threads + messages for /api/caravan-agent, shared by web and mobile.
-- The Worker writes with the member's own JWT, so these RLS policies are the only access rule (no service key).
-- Stored: the member's own words, the agent's final reply, tool NAMES + status. Never tool inputs/outputs or documents.
create table if not exists public.agent_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 80),
  platform text not null default 'web' check (platform in ('web', 'mobile')),
  status text not null default 'running' check (status in ('running', 'awaiting_tools', 'done', 'cancelled', 'error')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.agent_messages (
  seq bigint generated always as identity primary key,          -- monotonic: clients resync with ?after=<seq>
  thread_id uuid not null references public.agent_threads(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'event')),
  body jsonb not null default '{}'::jsonb check (pg_column_size(body) <= 16384),
  created_at timestamptz not null default now()
);
create index if not exists agent_threads_user_updated on public.agent_threads (user_id, updated_at desc);
create index if not exists agent_messages_thread_seq on public.agent_messages (thread_id, seq);
create index if not exists agent_messages_user_day on public.agent_messages (user_id, created_at) where role = 'user';

alter table public.agent_threads enable row level security;
alter table public.agent_messages enable row level security;

drop policy if exists agent_threads_own on public.agent_threads;
create policy agent_threads_own on public.agent_threads for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists agent_messages_own on public.agent_messages;
create policy agent_messages_own on public.agent_messages for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.agent_threads t where t.id = thread_id and t.user_id = (select auth.uid())));

revoke all on public.agent_threads, public.agent_messages from anon;
grant select, insert, update, delete on public.agent_threads to authenticated;
grant select, insert, delete on public.agent_messages to authenticated;
