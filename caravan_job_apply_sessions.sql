-- Caravan · Jobs board · external apply pass-through (Pass 115, Dec 4, 2026)
-- One row per "Apply on <site>" click. The browser only ever holds a random single-use token; the table stores its
-- SHA-256 hash, so a leaked table can't be replayed and a guessed URL matches nothing. Every change goes through the
-- three security-definer functions below, all bound to auth.uid(): no one can read or move another member's session.
-- Safe to run twice.

create extension if not exists pgcrypto with schema extensions;   -- Supabase keeps it in the extensions schema

do $$ begin
  create type public.job_apply_status as enum ('CREATED', 'REDIRECTED', 'RETURNED', 'COMPLETED', 'ABANDONED', 'EXPIRED');
exception when duplicate_object then null; end $$;

create table if not exists public.job_apply_sessions (
  id             uuid primary key default gen_random_uuid(),
  token_hash     text not null unique,                       -- sha256(token), hex; the token itself is never stored
  user_id        uuid not null references auth.users(id) on delete cascade,
  job_key        text not null,                              -- Caravan's job key (company|title|url hash)
  job_title      text not null default '',
  company        text not null default '',
  dest_host      text not null default '',                   -- e.g. "wd5.myworkdayjobs.com" (analytics, no path)
  ats            text not null default '',                   -- Workday, Greenhouse, Lever, Ashby…
  status         public.job_apply_status not null default 'CREATED',
  completed_via  text check (completed_via in ('callback', 'check_in', 'late_check_in')),
  created_at     timestamptz not null default now(),
  redirected_at  timestamptz,
  returned_at    timestamptz,
  completed_at   timestamptz,
  expires_at     timestamptz not null default now() + interval '24 hours',   -- callback window
  purge_after    timestamptz not null default now() + interval '180 days'    -- "TTL": rows past this are deleted
);
create index if not exists job_apply_sessions_user_idx  on public.job_apply_sessions (user_id, created_at desc);
create index if not exists job_apply_sessions_purge_idx on public.job_apply_sessions (purge_after);
create index if not exists job_apply_sessions_open_idx  on public.job_apply_sessions (expires_at) where status in ('CREATED', 'REDIRECTED', 'RETURNED');

alter table public.job_apply_sessions enable row level security;
alter table public.job_apply_sessions force row level security;
drop policy if exists "own apply sessions" on public.job_apply_sessions;
create policy "own apply sessions" on public.job_apply_sessions for select to authenticated using (user_id = auth.uid());
revoke all on public.job_apply_sessions from anon;
revoke insert, update, delete on public.job_apply_sessions from authenticated;   -- writes only via the functions
grant select on public.job_apply_sessions to authenticated;                       -- RLS: own rows only

-- housekeeping, run lazily on every start (no cron needed): expire stale open sessions, delete rows past their TTL
create or replace function public.job_apply_housekeep() returns void language sql security definer set search_path = public as $$
  update public.job_apply_sessions set status = 'EXPIRED'
   where status in ('CREATED', 'REDIRECTED', 'RETURNED') and expires_at + interval '7 days' < now();
  delete from public.job_apply_sessions where purge_after < now();
$$;
revoke all on function public.job_apply_housekeep() from public, anon, authenticated;

-- 1 · start: mint a single-use token for the signed-in member and this job
create or replace function public.apply_session_start(p_job_key text, p_title text, p_company text, p_dest text, p_ats text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); tok text; host text; n int;
begin
  if uid is null then return jsonb_build_object('error', 'sign_in'); end if;
  if coalesce(p_job_key, '') = '' or length(p_job_key) > 300 then return jsonb_build_object('error', 'bad_job'); end if;
  if p_dest !~* '^https://[^/\s]+' then return jsonb_build_object('error', 'bad_url'); end if;
  select count(*) into n from public.job_apply_sessions where user_id = uid and created_at > now() - interval '1 hour';
  if n >= 60 then return jsonb_build_object('error', 'rate_limited'); end if;
  perform public.job_apply_housekeep();
  host := lower(substring(p_dest from '^https://([^/:?#]+)'));
  tok := encode(extensions.gen_random_bytes(32), 'hex');                                   -- 256-bit, URL-safe
  insert into public.job_apply_sessions (token_hash, user_id, job_key, job_title, company, dest_host, ats)
  values (encode(extensions.digest(tok, 'sha256'), 'hex'), uid, p_job_key, left(coalesce(p_title, ''), 200), left(coalesce(p_company, ''), 200), host, left(coalesce(p_ats, ''), 40));
  return jsonb_build_object('token', tok, 'expires_at', now() + interval '24 hours');
end $$;

-- 2 · move a session forward (internal). Idempotent: a finished session answers 'already' and never changes again.
--     p_event: 'redirected' | 'returned' | 'complete' (callback) | 'check_in' (the two-tab window: "I submitted it") | 'abandon'
create or replace function public.job_apply_move(p_id uuid, p_uid uuid, p_event text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.job_apply_sessions; late boolean;
begin
  select * into s from public.job_apply_sessions where id = p_id for update;
  if not found or s.user_id <> p_uid then return jsonb_build_object('result', 'not_found'); end if;   -- same answer for both: no probing
  if s.status = 'COMPLETED' then
    return jsonb_build_object('result', 'already', 'id', s.id, 'job_key', s.job_key, 'title', s.job_title, 'company', s.company, 'completed_at', s.completed_at);
  end if;
  late := now() > s.expires_at;
  if p_event in ('complete', 'check_in') then
    if now() > s.expires_at + interval '7 days' then                            -- far too late: the session is dead
      update public.job_apply_sessions set status = 'EXPIRED' where id = s.id;
      return jsonb_build_object('result', 'expired', 'id', s.id, 'job_key', s.job_key, 'title', s.job_title, 'company', s.company);
    end if;
    update public.job_apply_sessions set status = 'COMPLETED', completed_at = now(),
      returned_at = coalesce(returned_at, case when p_event = 'complete' then now() end),
      completed_via = case when late then 'late_check_in' when p_event = 'complete' then 'callback' else 'check_in' end
     where id = s.id;
    return jsonb_build_object('result', 'completed', 'late', late, 'id', s.id, 'job_key', s.job_key, 'title', s.job_title, 'company', s.company, 'completed_at', now());
  elsif p_event = 'redirected' and s.status = 'CREATED' then
    update public.job_apply_sessions set status = 'REDIRECTED', redirected_at = now() where id = s.id;
  elsif p_event = 'returned' and s.status in ('CREATED', 'REDIRECTED') then
    update public.job_apply_sessions set status = 'RETURNED', returned_at = now() where id = s.id;
  elsif p_event = 'abandon' and s.status <> 'EXPIRED' then
    update public.job_apply_sessions set status = 'ABANDONED' where id = s.id;
  end if;
  select * into s from public.job_apply_sessions where id = s.id;
  return jsonb_build_object('result', lower(s.status::text), 'id', s.id, 'job_key', s.job_key, 'title', s.job_title, 'company', s.company);
end $$;
revoke all on function public.job_apply_move(uuid, uuid, text) from public, anon, authenticated;

-- 2a · by token: the /apply/callback page and the two-tab window
create or replace function public.apply_session_mark(p_token text, p_event text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if auth.uid() is null then return jsonb_build_object('result', 'sign_in'); end if;
  select id into sid from public.job_apply_sessions where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if sid is null then return jsonb_build_object('result', 'not_found'); end if;
  return public.job_apply_move(sid, auth.uid(), p_event);
end $$;

-- 2b · by session id: "Did you submit?" on a job card days later (the browser no longer has the token)
create or replace function public.apply_session_mark_id(p_id uuid, p_event text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return jsonb_build_object('result', 'sign_in'); end if;
  if p_event not in ('check_in', 'abandon') then return jsonb_build_object('result', 'bad_event'); end if;
  return public.job_apply_move(p_id, auth.uid(), p_event);
end $$;

-- 3 · status: the two-tab modal polls this (cheap; reads one row by token hash)
create or replace function public.apply_session_status(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('status', s.status, 'completed_at', s.completed_at, 'expired', now() > s.expires_at)
    from public.job_apply_sessions s where s.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') and s.user_id = auth.uid()),
    jsonb_build_object('status', 'NOT_FOUND'));
$$;

revoke all on function public.apply_session_start(text, text, text, text, text), public.apply_session_mark(text, text), public.apply_session_mark_id(uuid, text), public.apply_session_status(text) from public, anon;
grant execute on function public.apply_session_start(text, text, text, text, text), public.apply_session_mark(text, text), public.apply_session_mark_id(uuid, text), public.apply_session_status(text) to authenticated;
