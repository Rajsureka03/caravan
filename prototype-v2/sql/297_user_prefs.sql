-- Pass 297 (Dec 11, 2026): settings that follow a member to every device (language, saved Discover items, job view,
-- hidden deals, sound on/off, the location filter, ...). One row per member; only that member can read or change it.
-- Safe to run more than once.
create table if not exists public.user_prefs (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  prefs      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint user_prefs_small check (pg_column_size(prefs) <= 65536)
);
alter table public.user_prefs enable row level security;

drop policy if exists user_prefs_own_select on public.user_prefs;
drop policy if exists user_prefs_own_insert on public.user_prefs;
drop policy if exists user_prefs_own_update on public.user_prefs;
create policy user_prefs_own_select on public.user_prefs for select to authenticated using (user_id = (select auth.uid()));
create policy user_prefs_own_insert on public.user_prefs for insert to authenticated with check (user_id = (select auth.uid()));
create policy user_prefs_own_update on public.user_prefs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.user_prefs from anon;
grant select, insert, update on public.user_prefs to authenticated;

-- Merge a few changed settings into the member's row (runs as the member, so the rules above apply).
create or replace function public.user_prefs_merge(p_patch jsonb)
returns void language sql security invoker set search_path = public as $$
  insert into public.user_prefs (user_id, prefs) values (auth.uid(), coalesce(p_patch, '{}'::jsonb))
  on conflict (user_id) do update set prefs = public.user_prefs.prefs || excluded.prefs, updated_at = now();
$$;
revoke execute on function public.user_prefs_merge(jsonb) from public, anon;
grant execute on function public.user_prefs_merge(jsonb) to authenticated;

-- Check: should show the table with row security on and 3 rules.
select c.relname, c.relrowsecurity, (select count(*) from pg_policies p where p.tablename = 'user_prefs') as rules
  from pg_class c where c.relname = 'user_prefs';
