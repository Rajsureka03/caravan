-- 218_passkeys.sql  (Pass 218, Dec 8, 2026, Raj): sign in with a passkey (Face ID / Touch ID / device PIN).
-- Run once in Supabase → SQL editor. Safe to run again.
-- The passkey server function (supabase/functions/passkey) is the only thing that writes these tables (service role).
-- Members can see and remove their own passkeys; nobody can read or write the one-time challenges from the browser.

-- 1) One row per passkey (a member can have one per device). Only the PUBLIC key is stored: the private key never
--    leaves the member's phone or computer, and no biometric data ever reaches Caravan.
create table if not exists public.passkeys (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  credential_id text not null unique,                 -- base64url credential ID from the authenticator
  public_key    text not null,                        -- base64url COSE public key
  sign_count    bigint not null default 0,            -- signature counter (a step backwards = a cloned key: refused)
  transports    text[] not null default '{}',
  device_type   text,                                 -- 'singleDevice' | 'multiDevice' (synced, e.g. iCloud Keychain)
  backed_up     boolean not null default false,
  label         text,                                 -- e.g. "iPhone · Safari"
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index if not exists passkeys_user_idx on public.passkeys (user_id);
alter table public.passkeys enable row level security;
drop policy if exists "own passkeys readable" on public.passkeys;
create policy "own passkeys readable" on public.passkeys for select to authenticated using (auth.uid() = user_id);
drop policy if exists "own passkeys removable" on public.passkeys;
create policy "own passkeys removable" on public.passkeys for delete to authenticated using (auth.uid() = user_id);
-- no insert / update policies: only the passkey function (service role) adds keys or updates counters

-- 2) Single-use challenges, 5 minutes. No policies at all: service role only.
create table if not exists public.passkey_challenges (
  id         uuid primary key default gen_random_uuid(),
  challenge  text not null unique,
  kind       text not null check (kind in ('register', 'login')),
  user_id    uuid references auth.users(id) on delete cascade,   -- set for 'register'
  ip_hash    text,                                                -- for rate limits (hashed, never the raw IP)
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '5 minutes'),
  used_at    timestamptz
);
create index if not exists passkey_challenges_ip_idx on public.passkey_challenges (ip_hash, created_at);
alter table public.passkey_challenges enable row level security;

-- 3) A passkey sign-in already proves the device AND the person (biometric / PIN), so it counts as two-step sign-in
--    for that session (msg-2fa reads mfa_sessions). Adds 'passkey' to the allowed methods.
alter table public.mfa_sessions drop constraint if exists mfa_sessions_method_check;
alter table public.mfa_sessions add constraint mfa_sessions_method_check check (method = any (array['whatsapp', 'recovery', 'enroll', 'passkey']));

-- 4) Hourly clean-up of old challenges.
select cron.unschedule('passkey-challenges-cleanup') where exists (select 1 from cron.job where jobname = 'passkey-challenges-cleanup');
select cron.schedule('passkey-challenges-cleanup', '41 * * * *', $$delete from public.passkey_challenges where created_at < now() - interval '1 day'$$);
