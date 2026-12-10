-- 270 — Handoff sessions (Dec 10, 2026, Raj)
-- One private record per piece of work a member started in one part of Caravan (Ask Caravan, the application box, …)
-- and continues somewhere else (the employer's online form, the sell / sublease / event forms, deals, onboarding).
-- * Idempotent: one row per (member, idem_key). Saving the same handoff again updates it and bumps the version; it never
--   creates a second row, so refreshes, double taps and two tabs can't duplicate anything.
-- * Private: only the member can see or change their rows (RLS). Nothing here is ever shown to anyone else.
-- * Short-lived: expires_at (job handoffs 14 days, everything else 2 days); a daily job deletes expired rows.
-- Safe to run more than once.
create table if not exists public.handoff_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('job','listing','sublease','event','deals','onboarding')),
  target_key text not null check (char_length(target_key) between 1 and 200),
  idem_key text not null check (char_length(idem_key) between 1 and 240),
  version int not null default 1,
  source text not null default 'ask' check (source in ('ask','apply_box','easy_apply','form','other')),
  duplicated_state jsonb not null default '{}'::jsonb,
  ui_directives jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open','consumed','submitted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  consumed_at timestamptz,
  expires_at timestamptz not null default now() + interval '2 days',
  unique (user_id, idem_key));
create index if not exists handoff_sessions_user_kind on public.handoff_sessions (user_id, kind, updated_at desc);
alter table public.handoff_sessions enable row level security;
drop policy if exists "handoff own read" on public.handoff_sessions;
create policy "handoff own read" on public.handoff_sessions for select using (user_id = auth.uid() and expires_at > now());
drop policy if exists "handoff own delete" on public.handoff_sessions;
create policy "handoff own delete" on public.handoff_sessions for delete using (user_id = auth.uid());
revoke insert, update on public.handoff_sessions from anon, authenticated;   -- writes only through handoff_put / handoff_mark

-- Save (create or update) a handoff. Same idem_key → same row, version + 1. Returns id and version.
create or replace function public.handoff_put(p_kind text, p_target text, p_idem text, p_state jsonb, p_ui jsonb, p_source text default 'ask')
returns table (id uuid, version int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare me uuid := auth.uid(); ttl interval; n int;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if jsonb_typeof(coalesce(p_state,'null')) <> 'object' or jsonb_typeof(coalesce(p_ui,'{}'::jsonb)) <> 'object' then raise exception 'bad_payload'; end if;
  if pg_column_size(p_state) + pg_column_size(coalesce(p_ui,'{}'::jsonb)) > 60000 then raise exception 'too_big'; end if;
  select count(*) into n from public.handoff_sessions h where h.user_id = me and h.updated_at > now() - interval '1 hour';
  if n >= 120 then raise exception 'too_many'; end if;
  ttl := case when p_kind = 'job' then interval '14 days' else interval '2 days' end;
  return query
  insert into public.handoff_sessions as h (user_id, kind, target_key, idem_key, source, duplicated_state, ui_directives, expires_at)
  values (me, p_kind, left(p_target, 200), left(p_idem, 240), coalesce(nullif(p_source,''),'ask'), p_state, coalesce(p_ui,'{}'::jsonb), now() + ttl)
  on conflict (user_id, idem_key) do update set
    version = h.version + 1, kind = excluded.kind, target_key = excluded.target_key, source = excluded.source,
    duplicated_state = excluded.duplicated_state, ui_directives = excluded.ui_directives,
    status = case when h.status = 'submitted' then 'submitted' else 'open' end,
    updated_at = now(), expires_at = now() + ttl
  returning h.id, h.version;
end $$;

-- Mark a handoff consumed (the target screen opened it) or submitted (the work was finished). Idempotent.
create or replace function public.handoff_mark(p_idem text, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_status not in ('consumed','submitted') then raise exception 'bad_status'; end if;
  update public.handoff_sessions set status = case when status = 'submitted' then 'submitted' else p_status end,
    consumed_at = coalesce(consumed_at, now()), updated_at = now()
  where user_id = auth.uid() and idem_key = p_idem;
end $$;
revoke all on function public.handoff_put(text,text,text,jsonb,jsonb,text) from public, anon;
grant execute on function public.handoff_put(text,text,text,jsonb,jsonb,text) to authenticated;
revoke all on function public.handoff_mark(text,text) from public, anon;
grant execute on function public.handoff_mark(text,text) to authenticated;

-- daily cleanup of expired handoffs
select cron.unschedule('caravan-handoff-cleanup') where exists (select 1 from cron.job where jobname = 'caravan-handoff-cleanup');
select cron.schedule('caravan-handoff-cleanup', '29 4 * * *', $c$delete from public.handoff_sessions where expires_at < now()$c$);
