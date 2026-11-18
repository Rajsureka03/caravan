-- Nov 18, 2026: accounts for the standalone Caravan website (caravan-site, https://caravan.rajsureka03.workers.dev).
-- Sign-up and log-in use Supabase Auth (auth.users). Each member's Caravan details (name, languages, about, where
-- they're from and live, school) are kept here as one JSON row, so they can log in from any device.
-- Only the member can read or change their own row. No passwords are stored here.
-- New table only: nothing existing (profiles, the old site's tables, the sign-up trigger) is changed.

create table if not exists public.v2_members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint v2_members_data_size check (pg_column_size(data) < 100000)
);

alter table public.v2_members enable row level security;

create policy "v2_members: read own row"   on public.v2_members for select to authenticated using ((select auth.uid()) = user_id);
create policy "v2_members: insert own row" on public.v2_members for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "v2_members: update own row" on public.v2_members for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "v2_members: delete own row" on public.v2_members for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.v2_members from anon;
grant select, insert, update, delete on public.v2_members to authenticated;
