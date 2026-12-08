-- 223_confirmations.sql  (Pass 223, Dec 8, 2026, Raj): durable confirmations for event registration and job applications.
-- Run once in Supabase → SQL editor. Safe to run again.
--  1. Event registrations get a confirmation code (CV-XXXXXX).
--  2. Jobs from the Jobs page that members apply to on the employer's own site, then mark "Applied" in Caravan, get a
--     durable per-member record (job_tracked_applications) with a reference (JT-XXXXXX), via job_track_apply().
--  3. Employer jobs posted on Caravan: required screening questions are now enforced on the server too.
--  4. Every confirmation writes ONE in-app notification (system_notifications, de-duplicated) and ONE receipt email in
--     an outbox (email_outbox, de-duplicated). The send-receipts function sends the outbox; without an email provider
--     configured it marks receipts 'skipped' (never pretends they were sent).

-- ---------- 1. event confirmation codes ----------
create or replace function public.cv_code(prefix text) returns text language sql volatile as $$
  select prefix || '-' || upper(substr(translate(encode(extensions.gen_random_bytes(6), 'base64'), '+/=0O1Il', 'XYZ23456'), 1, 6)) $$;
alter table public.event_attendees add column if not exists confirmation_code text;
update public.event_attendees set confirmation_code = public.cv_code('CV') where confirmation_code is null;
alter table public.event_attendees alter column confirmation_code set default public.cv_code('CV');

-- ---------- 2. jobs applied to on the employer's site, tracked in Caravan ----------
create table if not exists public.job_tracked_applications (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  job_key           text not null check (char_length(job_key) between 1 and 300),
  title             text not null check (char_length(title) between 1 and 300),
  company           text check (char_length(company) <= 200),
  url               text check (url is null or url ~ '^https://'),
  status            text not null default 'applied' check (status in ('applied', 'withdrawn')),
  confirmation_code text not null default public.cv_code('JT'),
  applied_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (user_id, job_key)
);
alter table public.job_tracked_applications enable row level security;
drop policy if exists "own tracked applications" on public.job_tracked_applications;
create policy "own tracked applications" on public.job_tracked_applications for select to authenticated using (user_id = (select auth.uid()));

-- idempotent: a second tap, a retry or back/forward never makes a second record; 'applied' keeps the first applied_at
create or replace function public.job_track_apply(p_key text, p_title text, p_company text, p_url text, p_status text default 'applied')
returns public.job_tracked_applications language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.job_tracked_applications;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_status not in ('applied', 'withdrawn') then raise exception 'bad_status'; end if;
  if coalesce(btrim(p_key), '') = '' or coalesce(btrim(p_title), '') = '' then raise exception 'bad_job'; end if;
  insert into public.job_tracked_applications (user_id, job_key, title, company, url, status)
  values (me, left(p_key, 300), left(p_title, 300), left(nullif(btrim(p_company), ''), 200), case when p_url ~ '^https://' then left(p_url, 2000) end, p_status)
  on conflict (user_id, job_key) do update set status = excluded.status,
    applied_at = case when public.job_tracked_applications.status = 'withdrawn' and excluded.status = 'applied' then now() else public.job_tracked_applications.applied_at end,
    updated_at = now()
  returning * into r;
  return r;
end $$;
revoke all on function public.job_track_apply(text, text, text, text, text) from public, anon;
grant execute on function public.job_track_apply(text, text, text, text, text) to authenticated;

-- ---------- 3. employer jobs: required screening questions enforced server-side ----------
create or replace function public.job_apply_required_check() returns trigger language plpgsql security definer set search_path = public as $$
declare q jsonb;
begin
  if new.status = 'withdrawn' then return new; end if;
  if tg_op = 'UPDATE' and new.answers is not distinct from old.answers and not (old.status = 'withdrawn' and new.status = 'submitted') then return new; end if;   -- employer status changes pass
  select questions into q from public.job_posts where id = new.job_id;
  if exists (select 1 from jsonb_array_elements(coalesce(q, '[]'::jsonb)) x
             where coalesce((x->>'required')::boolean, false)
               and not exists (select 1 from jsonb_array_elements(coalesce(new.answers, '[]'::jsonb)) a
                               where a->>'q' = left(x->>'label', 300) and coalesce(btrim(a->>'a'), '') <> '')) then
    raise exception 'answer_required';
  end if;
  return new;
end $$;
drop trigger if exists job_apply_required on public.job_applications;
create trigger job_apply_required before insert or update of answers, status on public.job_applications for each row execute function public.job_apply_required_check();

-- ---------- 4. notifications + receipt outbox ----------
create unique index if not exists system_notifications_ref_uq on public.system_notifications (user_id, type, (payload->>'ref')) where payload ? 'ref';

create table if not exists public.email_outbox (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users(id) on delete cascade,
  kind        text not null,
  ref         text not null,
  to_email    text not null,
  subject     text not null,
  body_text   text not null,
  status      text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'skipped')),
  attempts    int not null default 0,
  next_at     timestamptz not null default now(),
  last_error  text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  unique (user_id, kind, ref)
);
alter table public.email_outbox enable row level security;   -- no policies: the send-receipts function only
create index if not exists email_outbox_due_idx on public.email_outbox (status, next_at);

create or replace function public.cv_confirm(p_user uuid, p_type text, p_ref text, p_payload jsonb, p_email text, p_subject text, p_body text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.system_notifications (user_id, type, payload, read)
  values (p_user, p_type, p_payload || jsonb_build_object('ref', p_ref), false)
  on conflict (user_id, type, (payload->>'ref')) where payload ? 'ref' do nothing;
  if coalesce(p_email, '') ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    insert into public.email_outbox (user_id, kind, ref, to_email, subject, body_text)
    values (p_user, p_type, p_ref, lower(p_email), left(p_subject, 200), left(p_body, 4000))
    on conflict (user_id, kind, ref) do nothing;
  end if;
end $$;
revoke all on function public.cv_confirm(uuid, text, text, jsonb, text, text, text) from public, anon, authenticated;

-- event: when a member becomes 'going'
create or replace function public.cv_on_event_going() returns trigger language plpgsql security definer set search_path = public as $$
declare ev record; em text; t text; w text;
begin
  if new.status <> 'going' or (tg_op = 'UPDATE' and old.status = 'going') then return new; end if;
  select * into ev from public.events where id = new.event_id;
  t := coalesce(ev.title, 'your event');
  w := case when ev.starts_at is not null then to_char(ev.starts_at at time zone 'America/New_York', 'Dy, Mon FMDD · FMHH12:MI AM') || ' ET' else '' end;
  em := coalesce(new.form_responses->>'email', (select email from auth.users where id = new.user_id));
  perform public.cv_confirm(new.user_id, 'event_registered', 'ev:' || new.event_id || ':' || new.confirmation_code,
    jsonb_build_object('event_id', new.event_id, 'title', t, 'starts_at', ev.starts_at, 'code', new.confirmation_code),
    em, 'You’re registered: ' || t,
    'You’re registered for ' || t || '.' || chr(10) || chr(10) ||
    case when w <> '' then 'When: ' || w || chr(10) else '' end ||
    case when coalesce(ev.venue, '') <> '' then 'Where: ' || ev.venue || chr(10) else '' end ||
    'Confirmation: ' || new.confirmation_code || chr(10) || chr(10) ||
    'See it in Caravan: https://caravan.rajsureka03.workers.dev/?ev=' || new.event_id || '#events' || chr(10) ||
    'Can’t make it? Change your RSVP to Not going in Caravan so someone else can have your spot.');
  return new;
end $$;
drop trigger if exists cv_event_going on public.event_attendees;
create trigger cv_event_going after insert or update of status on public.event_attendees for each row execute function public.cv_on_event_going();

-- employer job on Caravan: first submission (and a re-submission after withdrawing)
create or replace function public.cv_on_job_applied() returns trigger language plpgsql security definer set search_path = public as $$
declare j record; ref text;
begin
  if new.status <> 'submitted' or (tg_op = 'UPDATE' and old.status = 'submitted') then return new; end if;
  select jp.title, e.name as employer into j from public.job_posts jp join public.employers e on e.id = jp.employer_id where jp.id = new.job_id;
  ref := 'JA-' || upper(substr(replace(new.id::text, '-', ''), 1, 6));
  perform public.cv_confirm(new.user_id, 'job_applied', 'ja:' || new.id || ':' || extract(epoch from new.updated_at)::bigint,
    jsonb_build_object('app_id', new.id, 'job_id', new.job_id, 'title', j.title, 'company', j.employer, 'code', ref, 'via', 'caravan'),
    coalesce(new.profile->>'email', (select email from auth.users where id = new.user_id)),
    'Application sent: ' || coalesce(j.title, 'your application'),
    'Your application for ' || coalesce(j.title, 'the role') || ' at ' || coalesce(j.employer, 'the employer') || ' was sent through Caravan.' || chr(10) || chr(10) ||
    'Reference: ' || ref || chr(10) || 'Sent: ' || to_char(now() at time zone 'America/New_York', 'Mon FMDD, YYYY · FMHH12:MI AM') || ' ET' || chr(10) || chr(10) ||
    'Track or withdraw it in Caravan: https://caravan.rajsureka03.workers.dev/#jobs');
  return new;
end $$;
drop trigger if exists cv_job_applied on public.job_applications;
create trigger cv_job_applied after insert or update of status on public.job_applications for each row execute function public.cv_on_job_applied();

-- jobs applied to on the employer's site, marked Applied in Caravan
create or replace function public.cv_on_job_tracked() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'applied' or (tg_op = 'UPDATE' and old.status = 'applied') then return new; end if;
  perform public.cv_confirm(new.user_id, 'job_applied', 'jt:' || new.id || ':' || extract(epoch from new.applied_at)::bigint,
    jsonb_build_object('job_key', new.job_key, 'title', new.title, 'company', new.company, 'url', new.url, 'code', new.confirmation_code, 'via', 'employer_site'),
    (select email from auth.users where id = new.user_id),
    'Saved in Caravan: you applied to ' || new.title,
    'You marked your application for ' || new.title || coalesce(' at ' || new.company, '') || ' as applied in Caravan.' || chr(10) || chr(10) ||
    'Reference: ' || new.confirmation_code || chr(10) || 'Marked: ' || to_char(new.applied_at at time zone 'America/New_York', 'Mon FMDD, YYYY · FMHH12:MI AM') || ' ET' || chr(10) ||
    coalesce('Posting: ' || new.url || chr(10), '') || chr(10) ||
    'This is Caravan’s record for you. The employer sends its own confirmation for the application itself.' || chr(10) ||
    'Your applications in Caravan: https://caravan.rajsureka03.workers.dev/#jobs');
  return new;
end $$;
drop trigger if exists cv_job_tracked on public.job_tracked_applications;
create trigger cv_job_tracked after insert or update of status on public.job_tracked_applications for each row execute function public.cv_on_job_tracked();

-- receipts: the send-receipts function runs every 5 minutes (it marks receipts 'skipped' when no email provider is set)
select cron.unschedule('send-receipts') where exists (select 1 from cron.job where jobname = 'send-receipts');
select cron.schedule('send-receipts', '*/5 * * * *', $$select net.http_post(url := 'https://javznbuiujiywzavssiw.supabase.co/functions/v1/send-receipts', headers := '{"content-type":"application/json"}'::jsonb, body := '{"action":"send_due"}'::jsonb)$$);
