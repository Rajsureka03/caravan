-- 268 — Apply through Caravan (Dec 10, 2026, Raj)
-- 1. Employers hear about every new Caravan application by email (to the company's notify email).
-- 2. Hiring-system link: an employer can connect its own Greenhouse, Lever or Ashby account with ITS OWN API key.
--    Caravan then submits each Caravan application for a linked role straight into that system, using the
--    vendor's official application endpoint. The key is stored only in Supabase Vault; nobody can read it back
--    (not the employer, not the app) — only the ats-submit Edge Function, through ats_secret(), with the service role.
-- 3. The student gets a second email once the employer's hiring system has accepted the application.
-- Safe to run more than once.

-- ---------- 1. new-applicant email to the employer ----------
create or replace function public.ej_notify_employer() returns trigger
language plpgsql security definer set search_path = public as $$
declare j record;
begin
  if new.status <> 'submitted' or (tg_op = 'UPDATE' and old.status = 'submitted') then return new; end if;
  select jp.title, e.name, e.created_by, coalesce(nullif(e.notify_email,''), e.contact_email) as mail
    into j from public.job_posts jp join public.employers e on e.id = jp.employer_id where jp.id = new.job_id;
  if j.mail is null or j.mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return new; end if;
  insert into public.email_outbox (user_id, kind, ref, to_email, subject, body_text)
  values (j.created_by, 'employer_new_app', 'emp:' || new.id || ':' || extract(epoch from new.updated_at)::bigint, lower(j.mail),
    left('New applicant for ' || coalesce(j.title, 'your role') || ': ' || coalesce(new.profile->>'name', 'a candidate'), 200),
    left(coalesce(new.profile->>'name', 'A candidate') || ' applied to ' || coalesce(j.title, 'your role') || ' at ' || coalesce(j.name, 'your company') || ' through Caravan.' || chr(10) || chr(10) ||
      'Open their profile, answers and resume in Caravan: https://caravan.rajsureka03.workers.dev/#jobs (Post a role → Applicants).' || chr(10) || chr(10) ||
      'You get this email because this address is your company''s notification email on Caravan.', 4000))
  on conflict (user_id, kind, ref) do nothing;
  return new;
end $$;
drop trigger if exists ej_notify_employer on public.job_applications;
create trigger ej_notify_employer after insert or update of status on public.job_applications
  for each row execute function public.ej_notify_employer();

-- ---------- 2. hiring-system link ----------
alter table public.job_posts add column if not exists ats_job_id text;
alter table public.job_posts drop constraint if exists job_posts_ats_job_id_chk;
alter table public.job_posts add constraint job_posts_ats_job_id_chk check (ats_job_id is null or ats_job_id ~ '^[A-Za-z0-9-]{1,64}$');

alter table public.job_applications
  add column if not exists ats_status text,           -- null (role not linked) | pending | sent | failed
  add column if not exists ats_provider text,
  add column if not exists ats_ref text,
  add column if not exists ats_error text,
  add column if not exists ats_attempts int not null default 0,
  add column if not exists ats_next_at timestamptz,
  add column if not exists ats_sent_at timestamptz;
alter table public.job_applications drop constraint if exists job_applications_ats_status_chk;
alter table public.job_applications add constraint job_applications_ats_status_chk check (ats_status is null or ats_status in ('pending','sent','failed'));

create table if not exists public.employer_ats (
  employer_id uuid primary key references public.employers(id) on delete cascade,
  provider text not null check (provider in ('greenhouse','lever','ashby')),
  board text check (board is null or board ~ '^[A-Za-z0-9_-]{1,80}$'),   -- Greenhouse board token / Lever site name
  eu boolean not null default false,                                     -- Lever EU accounts
  secret_id uuid not null,                                               -- vault.secrets.id
  connected_by uuid references auth.users(id) on delete set null,
  connected_at timestamptz not null default now(),
  last_ok_at timestamptz, last_error text);
alter table public.employer_ats enable row level security;   -- no policies: only the RPCs below and the service role
revoke all on public.employer_ats from anon, authenticated;

create table if not exists public.ats_config (id int primary key default 1 check (id = 1), token text not null default encode(extensions.gen_random_bytes(24), 'hex'));
alter table public.ats_config enable row level security;
revoke all on public.ats_config from anon, authenticated;
insert into public.ats_config (id) values (1) on conflict (id) do nothing;

create or replace function public.employer_ats_connect(p_employer uuid, p_provider text, p_board text, p_key text, p_eu boolean default false)
returns void language plpgsql security definer set search_path = public, vault as $$
declare cur record; sid uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not public.is_employer_member(p_employer) then raise exception 'not_allowed'; end if;
  if p_provider not in ('greenhouse','lever','ashby') then raise exception 'bad_provider'; end if;
  if p_provider in ('greenhouse','lever') and coalesce(p_board,'') !~ '^[A-Za-z0-9_-]{1,80}$' then raise exception 'bad_board'; end if;
  if p_key is null or length(btrim(p_key)) not between 8 and 400 or btrim(p_key) ~ '\s' then raise exception 'bad_key'; end if;
  select * into cur from public.employer_ats where employer_id = p_employer;
  if found then
    perform vault.update_secret(cur.secret_id, btrim(p_key));
    update public.employer_ats set provider = p_provider, board = case when p_provider = 'ashby' then null else p_board end, eu = coalesce(p_eu,false),
      connected_by = auth.uid(), connected_at = now(), last_ok_at = null, last_error = null where employer_id = p_employer;
  else
    sid := vault.create_secret(btrim(p_key), 'caravan_ats_' || p_employer::text, 'Hiring-system key for a Caravan employer');
    insert into public.employer_ats (employer_id, provider, board, eu, secret_id, connected_by)
    values (p_employer, p_provider, case when p_provider = 'ashby' then null else p_board end, coalesce(p_eu,false), sid, auth.uid());
  end if;
end $$;

create or replace function public.employer_ats_disconnect(p_employer uuid) returns void
language plpgsql security definer set search_path = public, vault as $$
declare sid uuid;
begin
  if not public.is_employer_member(p_employer) then raise exception 'not_allowed'; end if;
  delete from public.employer_ats where employer_id = p_employer returning secret_id into sid;
  if sid is not null then delete from vault.secrets where id = sid; end if;
end $$;

-- what the employer screen shows: never the key
create or replace function public.employer_ats_status(p_employer uuid)
returns table (provider text, board text, eu boolean, connected_at timestamptz, last_ok_at timestamptz, last_error text)
language sql stable security definer set search_path = public as $$
  select a.provider, a.board, a.eu, a.connected_at, a.last_ok_at, a.last_error from public.employer_ats a
  where a.employer_id = p_employer and public.is_employer_member(p_employer);
$$;

-- service role only: the key, for the ats-submit Edge Function
create or replace function public.ats_secret(p_employer uuid)
returns table (provider text, board text, eu boolean, api_key text)
language sql stable security definer set search_path = public, vault as $$
  select a.provider, a.board, a.eu, s.decrypted_secret from public.employer_ats a join vault.decrypted_secrets s on s.id = a.secret_id
  where a.employer_id = p_employer;
$$;
revoke all on function public.ats_secret(uuid) from public, anon, authenticated;
grant execute on function public.ats_secret(uuid) to service_role;
revoke all on function public.employer_ats_connect(uuid,text,text,text,boolean) from public, anon;
grant execute on function public.employer_ats_connect(uuid,text,text,text,boolean) to authenticated;
revoke all on function public.employer_ats_disconnect(uuid) from public, anon;
grant execute on function public.employer_ats_disconnect(uuid) to authenticated;
revoke all on function public.employer_ats_status(uuid) from public, anon;
grant execute on function public.employer_ats_status(uuid) to authenticated;

-- a new or re-sent application for a linked role is queued for the hiring system
create or replace function public.ats_queue() returns trigger
language plpgsql security definer set search_path = public as $$
declare j record;
begin
  if new.status <> 'submitted' or (tg_op = 'UPDATE' and old.status = 'submitted') then return new; end if;
  select jp.ats_job_id, a.provider into j from public.job_posts jp join public.employer_ats a on a.employer_id = jp.employer_id where jp.id = new.job_id;
  if found and j.ats_job_id is not null and coalesce(new.ats_status, '') <> 'sent' then
    new.ats_status := 'pending'; new.ats_provider := j.provider; new.ats_error := null; new.ats_attempts := 0; new.ats_next_at := now();
  end if;
  return new;
end $$;
drop trigger if exists ats_queue on public.job_applications;
create trigger ats_queue before insert or update of status on public.job_applications for each row execute function public.ats_queue();

-- every 5 minutes: send anything pending (the app also asks right after Send application, so this is the safety net)
select cron.unschedule('caravan-ats-submit') where exists (select 1 from cron.job where jobname = 'caravan-ats-submit');
select cron.schedule('caravan-ats-submit', '*/5 * * * *', $c$select net.http_post(url := 'https://javznbuiujiywzavssiw.supabase.co/functions/v1/ats-submit', headers := '{"content-type":"application/json"}'::jsonb, body := jsonb_build_object('action','sweep','key',(select token from public.ats_config where id = 1)), timeout_milliseconds := 120000)$c$);
