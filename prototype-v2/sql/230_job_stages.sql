-- 230_job_stages.sql  (Pass 230, Dec 8, 2026, Raj): job application stages.
-- Run once in Supabase → SQL editor. Safe to run again.
-- Outside roles (applied on the company's own site): the student moves their own stage
--   Applied → Interviewing → Offer Extended → Hired / Not Selected, with an optional note and interview date.
-- Roles posted on Caravan: employers can now also mark an applicant Hired.

-- 1. outside roles: more stages, a note and an interview date
alter table public.job_tracked_applications drop constraint if exists job_tracked_applications_status_check;
alter table public.job_tracked_applications add constraint job_tracked_applications_status_check
  check (status in ('applied', 'interviewing', 'offer', 'hired', 'rejected', 'withdrawn'));
alter table public.job_tracked_applications add column if not exists note text check (note is null or char_length(note) <= 1000);
alter table public.job_tracked_applications add column if not exists interview_at timestamptz;

-- "Mark as applied" again never moves a later stage back to Applied
create or replace function public.job_track_apply(p_key text, p_title text, p_company text, p_url text, p_status text default 'applied')
returns public.job_tracked_applications language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.job_tracked_applications;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_status not in ('applied', 'withdrawn') then raise exception 'bad_status'; end if;
  if coalesce(btrim(p_key), '') = '' or coalesce(btrim(p_title), '') = '' then raise exception 'bad_job'; end if;
  insert into public.job_tracked_applications (user_id, job_key, title, company, url, status)
  values (me, left(p_key, 300), left(p_title, 300), left(nullif(btrim(p_company), ''), 200), case when p_url ~ '^https://' then left(p_url, 2000) end, p_status)
  on conflict (user_id, job_key) do update set
    status = case when excluded.status = 'applied' and public.job_tracked_applications.status not in ('withdrawn', 'applied') then public.job_tracked_applications.status else excluded.status end,
    applied_at = case when public.job_tracked_applications.status = 'withdrawn' and excluded.status = 'applied' then now() else public.job_tracked_applications.applied_at end,
    updated_at = now()
  returning * into r;
  return r;
end $$;
revoke all on function public.job_track_apply(text, text, text, text, text) from public, anon;
grant execute on function public.job_track_apply(text, text, text, text, text) to authenticated;

-- move a stage (the Jobs page pill, or Ask Caravan after the student confirms)
create or replace function public.job_track_stage(p_key text, p_status text, p_title text default null, p_company text default null,
  p_url text default null, p_note text default null, p_interview_at timestamptz default null)
returns public.job_tracked_applications language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.job_tracked_applications;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_status not in ('applied', 'interviewing', 'offer', 'hired', 'rejected', 'withdrawn') then raise exception 'bad_status'; end if;
  if coalesce(btrim(p_key), '') = '' then raise exception 'bad_job'; end if;
  update public.job_tracked_applications t set status = p_status, updated_at = now(),
         note = case when p_note is null then t.note else nullif(left(btrim(p_note), 1000), '') end,
         interview_at = case when p_status = 'interviewing' then coalesce(p_interview_at, t.interview_at) else t.interview_at end,
         applied_at = case when t.status = 'withdrawn' and p_status <> 'withdrawn' then now() else t.applied_at end
   where t.user_id = me and t.job_key = left(p_key, 300) returning * into r;
  if not found then
    if coalesce(btrim(p_title), '') = '' then raise exception 'bad_job'; end if;
    insert into public.job_tracked_applications (user_id, job_key, title, company, url, status, note, interview_at)
    values (me, left(p_key, 300), left(p_title, 300), left(nullif(btrim(p_company), ''), 200), case when p_url ~ '^https://' then left(p_url, 2000) end,
            p_status, nullif(left(btrim(coalesce(p_note, '')), 1000), ''), case when p_status = 'interviewing' then p_interview_at end)
    returning * into r;
  end if;
  return r;
end $$;
revoke all on function public.job_track_stage(text, text, text, text, text, text, timestamptz) from public, anon;
grant execute on function public.job_track_stage(text, text, text, text, text, text, timestamptz) to authenticated;

-- 2. roles posted on Caravan: employers can mark an applicant Hired
alter table public.job_applications drop constraint if exists job_applications_status_check;
alter table public.job_applications add constraint job_applications_status_check
  check (status in ('submitted', 'viewed', 'shortlisted', 'interviewing', 'offer', 'hired', 'not_selected', 'withdrawn'));
create or replace function public.application_set_status(p_app uuid, p_status text, p_note text default null)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  if p_status not in ('viewed','shortlisted','interviewing','offer','hired','not_selected') then raise exception 'bad_status'; end if;
  update public.job_applications a set status = p_status, updated_at = now()
    where a.id = p_app and a.status <> 'withdrawn'
      and exists (select 1 from public.job_posts j where j.id = a.job_id and public.is_employer_member(j.employer_id));
  if not found then raise exception 'not_found'; end if;
  if p_note is not null then
    insert into public.job_application_notes (application_id, note, updated_by) values (p_app, left(p_note, 2000), auth.uid())
    on conflict (application_id) do update set note = excluded.note, updated_by = excluded.updated_by, updated_at = now();
  end if;
end $function$;
