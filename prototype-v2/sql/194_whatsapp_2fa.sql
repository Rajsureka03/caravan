-- 194: WhatsApp two-step sign-in (2FA) for Caravan.  Dec 7, 2026.
-- What this adds:
--   account_2fa      one row per member: is 2FA on, hashed recovery codes
--   mfa_sessions     sign-in sessions that passed the WhatsApp code (keyed by the JWT's session_id)
--   mfa_challenges   hashed 6-digit codes, expiry, tries, rate-limit history (no plain codes, ever)
--   security_events  audit trail (2FA on/off, codes sent, failures, recovery used)
--   mfa_ok()         true unless the member has 2FA on and this session hasn't passed it yet
--   mfa_gate()       runs before EVERY database API request (tables and RPCs); refuses a signed-in member whose
--                    session still owes the code. Signed-out visitors and server jobs are never affected.
--   "2FA gate"       the same check on realtime tables and file storage, which don't go through the API gate.
-- Only members who turn 2FA on are affected. Everyone else: mfa_ok() is true, nothing changes.
-- Undo: see the bottom of this file.

create table if not exists public.account_2fa (
  user_id uuid primary key references auth.users(id) on delete cascade,
  method text not null default 'whatsapp' check (method = 'whatsapp'),
  enabled boolean not null default false,
  enabled_at timestamptz,
  recovery_hashes text[] not null default '{}',
  recovery_created_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.mfa_sessions (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  method text not null check (method in ('whatsapp', 'recovery', 'enroll')),
  passed_at timestamptz not null default now(),
  stepup_until timestamptz
);
create index if not exists mfa_sessions_user on public.mfa_sessions (user_id);

create table if not exists public.mfa_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid,
  purpose text not null check (purpose in ('enable', 'signin', 'stepup')),
  handle_hash text not null,
  ip_hash text,
  code_hash text not null,
  expires_at timestamptz not null,
  tries int not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists mfa_challenges_user on public.mfa_challenges (user_id, created_at desc);
create index if not exists mfa_challenges_handle on public.mfa_challenges (handle_hash, created_at desc);
create index if not exists mfa_challenges_ip on public.mfa_challenges (ip_hash, created_at desc);

create table if not exists public.security_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  kind text not null,
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
create index if not exists security_events_user on public.security_events (user_id, at desc);

-- Server-only tables: RLS on with no policies, and no grants for the browser roles.
alter table public.account_2fa enable row level security;
alter table public.mfa_sessions enable row level security;
alter table public.mfa_challenges enable row level security;
alter table public.security_events enable row level security;
revoke all on public.account_2fa, public.mfa_sessions, public.mfa_challenges, public.security_events from anon, authenticated;

create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is null
      or not exists (select 1 from public.account_2fa a where a.user_id = auth.uid() and a.enabled)
      or exists (select 1 from public.mfa_sessions s
                 where s.user_id = auth.uid()
                   and s.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid);
$$;
revoke all on function public.mfa_ok() from public;
grant execute on function public.mfa_ok() to anon, authenticated, service_role;

create or replace function public.mfa_gate() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.mfa_ok() then
    raise sqlstate 'PGRST' using
      message = json_build_object('code', 'mfa_required', 'message', 'Enter the WhatsApp code to finish signing in.')::text,
      detail  = json_build_object('status', 403, 'headers', json_build_object())::text;
  end if;
end $$;
revoke all on function public.mfa_gate() from public;
grant execute on function public.mfa_gate() to anon, authenticated, service_role;

-- Realtime tables and file storage don't pass through the API gate, so they get the same check as a RESTRICTIVE
-- policy (it narrows the existing policies; it never grants anything).
do $$
declare t text;
begin
  foreach t in array array['dm_calls', 'system_notifications', 'sync_requests'] loop
    execute format('drop policy if exists "2FA gate" on public.%I', t);
    execute format('create policy "2FA gate" on public.%I as restrictive for all to authenticated using ((select public.mfa_ok())) with check ((select public.mfa_ok()))', t);
  end loop;
end $$;
drop policy if exists "2FA gate" on storage.objects;
create policy "2FA gate" on storage.objects as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));

-- Turn the API gate on.
alter role authenticator set pgrst.db_pre_request = 'public.mfa_gate';
notify pgrst, 'reload config';

-- ---------------------------------------------------------------------------------------------------------------
-- UNDO (only if something goes wrong): run these lines.
--   alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';
--   drop policy if exists "2FA gate" on public.dm_calls; drop policy if exists "2FA gate" on public.system_notifications;
--   drop policy if exists "2FA gate" on public.sync_requests; drop policy if exists "2FA gate" on storage.objects;
-- Locked out of your own account? Turn 2FA off for one member:
--   update public.account_2fa set enabled = false where user_id = '<uid>';
