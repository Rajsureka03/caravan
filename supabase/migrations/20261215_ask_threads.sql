-- Dec 15, 2026: Ask Caravan conversation history, synced across a member's devices (caravan-next lib/archive.ts).
-- One row per conversation; a new topic starts a new conversation. Own rows only (RLS): nobody else can read them,
-- and anon has no access. turns = the conversation as shown (questions, answers, search results), capped in size.
create table if not exists public.ask_threads (
  id          text not null check (char_length(id) between 1 and 64),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  topic       text check (topic is null or char_length(topic) <= 40),
  questions   integer not null default 0 check (questions between 0 and 500),
  turns       jsonb not null default '[]'::jsonb check (jsonb_typeof(turns) = 'array' and pg_column_size(turns) <= 400000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists ask_threads_user_updated on public.ask_threads (user_id, updated_at desc);

alter table public.ask_threads enable row level security;

drop policy if exists ask_threads_select_own on public.ask_threads;
drop policy if exists ask_threads_insert_own on public.ask_threads;
drop policy if exists ask_threads_update_own on public.ask_threads;
drop policy if exists ask_threads_delete_own on public.ask_threads;
create policy ask_threads_select_own on public.ask_threads for select to authenticated using (user_id = (select auth.uid()));
create policy ask_threads_insert_own on public.ask_threads for insert to authenticated with check (user_id = (select auth.uid()));
create policy ask_threads_update_own on public.ask_threads for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy ask_threads_delete_own on public.ask_threads for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.ask_threads from anon, public;
grant select, insert, update, delete on public.ask_threads to authenticated;
