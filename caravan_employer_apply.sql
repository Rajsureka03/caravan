-- Caravan Pass 102: "Apply with Caravan". Employers post roles on Caravan; students apply in one tap with their
-- Caravan profile, resume and visa answers; applications land in Caravan for the employer (dashboard; email and ATS
-- delivery come later). New tables only; nothing existing changes. Safe to run more than once.
--
-- Privacy and safety
--   * An employer account starts "pending". Only the Caravan team (caravan_team) can verify it; until then it can draft
--     roles but nothing is public and it can't see any student.
--   * Employers see a student only through an application that student sent to one of their roles: the snapshot the
--     student agreed to share, plus their resume file. Never the directory, never other applications.
--   * Voluntary demographic questions (gender, race, veteran, disability) are not collected.
--   * Students can withdraw an application; the employer then no longer sees the resume.

-- 1) employers ---------------------------------------------------------------------------------------------------
create table if not exists public.employers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  website text check (website is null or website ~* '^https://[^\s]{3,200}$'),
  about text check (about is null or char_length(about) <= 1200),
  logo_url text check (logo_url is null or char_length(logo_url) <= 400),
  hq_city text check (hq_city is null or char_length(hq_city) <= 80),
  sponsors_h1b boolean not null default false,
  hires_opt_cpt boolean not null default false,
  contact_email text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' and char_length(contact_email) <= 200),
  notify_email text check (notify_email is null or (notify_email ~* '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' and char_length(notify_email) <= 200)),
  status text not null default 'pending' check (status in ('pending','verified','rejected','suspended')),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);
create table if not exists public.employer_members (
  employer_id uuid not null references public.employers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'recruiter' check (role in ('owner','recruiter')),
  added_at timestamptz not null default now(),
  primary key (employer_id, user_id)
);
create or replace function public.is_employer_member(p_employer uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.employer_members m where m.employer_id = p_employer and m.user_id = auth.uid());
$$;
create or replace function public.is_caravan_team() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.caravan_team t where t.user_id = auth.uid());
$$;

-- 2) roles employers post ----------------------------------------------------------------------------------------
create table if not exists public.job_posts (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.employers(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 140),
  job_type text not null default 'Full-time' check (job_type in ('Internship','Full-time','Part-time','Co-op')),
  workplace text not null default 'On-site' check (workplace in ('On-site','Hybrid','Remote')),
  location text check (location is null or char_length(location) <= 120),
  description text not null check (char_length(description) between 40 and 8000),
  pay_min integer check (pay_min is null or pay_min >= 0),
  pay_max integer check (pay_max is null or pay_max >= 0),
  pay_unit text check (pay_unit is null or pay_unit in ('hour','year')),
  sponsorship text not null default 'h1b' check (sponsorship in ('h1b','opt_cpt','h1b_and_opt')),
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 8),
  deadline date,
  status text not null default 'draft' check (status in ('draft','live','closed')),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists job_posts_live_idx on public.job_posts (status, published_at desc);
create index if not exists job_posts_employer_idx on public.job_posts (employer_id);

-- 3) applications ------------------------------------------------------------------------------------------------
create table if not exists public.job_applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.job_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'submitted' check (status in ('submitted','viewed','shortlisted','interviewing','offer','not_selected','withdrawn')),
  profile jsonb not null check (jsonb_typeof(profile) = 'object'),      -- what the student agreed to share (name, email, phone, school, links, visa answers)
  answers jsonb not null default '[]'::jsonb check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) <= 8),
  cover_note text check (cover_note is null or char_length(cover_note) <= 2000),
  resume_path text check (resume_path is null or char_length(resume_path) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_id, user_id)
);
-- the employer's private notes live in their own table, so the student never sees them
create table if not exists public.job_application_notes (
  application_id uuid primary key references public.job_applications(id) on delete cascade,
  note text not null check (char_length(note) <= 2000),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index if not exists job_applications_user_idx on public.job_applications (user_id, created_at desc);
create index if not exists job_applications_job_idx on public.job_applications (job_id, created_at desc);

-- 4) row level security -------------------------------------------------------------------------------------------
alter table public.employers enable row level security;
alter table public.employer_members enable row level security;
alter table public.job_posts enable row level security;
alter table public.job_applications enable row level security;
alter table public.job_application_notes enable row level security;
drop policy if exists "application notes employer" on public.job_application_notes;
create policy "application notes employer" on public.job_application_notes for select to authenticated using (exists (
  select 1 from public.job_applications a join public.job_posts j on j.id = a.job_id where a.id = application_id and public.is_employer_member(j.employer_id)));

drop policy if exists "employers public verified" on public.employers;
create policy "employers public verified" on public.employers for select using (status = 'verified' or public.is_employer_member(id) or public.is_caravan_team());
drop policy if exists "employers members edit" on public.employers;
create policy "employers members edit" on public.employers for update to authenticated using (public.is_employer_member(id)) with check (public.is_employer_member(id));
-- (status / verified_at changes are blocked for members by the trigger below)

drop policy if exists "employer members read" on public.employer_members;
create policy "employer members read" on public.employer_members for select to authenticated using (user_id = auth.uid() or public.is_employer_member(employer_id));

drop policy if exists "job posts public live" on public.job_posts;
create policy "job posts public live" on public.job_posts for select using (
  (status = 'live' and exists (select 1 from public.employers e where e.id = employer_id and e.status = 'verified'))
  or public.is_employer_member(employer_id) or public.is_caravan_team());
drop policy if exists "job posts members insert" on public.job_posts;
create policy "job posts members insert" on public.job_posts for insert to authenticated with check (public.is_employer_member(employer_id) and created_by = auth.uid());
drop policy if exists "job posts members update" on public.job_posts;
create policy "job posts members update" on public.job_posts for update to authenticated using (public.is_employer_member(employer_id)) with check (public.is_employer_member(employer_id));

drop policy if exists "applications student read" on public.job_applications;
create policy "applications student read" on public.job_applications for select to authenticated using (user_id = auth.uid());
drop policy if exists "applications employer read" on public.job_applications;
create policy "applications employer read" on public.job_applications for select to authenticated using (
  status <> 'withdrawn' and exists (select 1 from public.job_posts j where j.id = job_id and public.is_employer_member(j.employer_id)));
-- inserts and updates only through the functions below

-- employer members can't verify themselves; going live needs a verified employer
create or replace function public.employers_guard() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_caravan_team() and (new.status is distinct from old.status or new.verified_at is distinct from old.verified_at or new.created_by is distinct from old.created_by) then
    raise exception 'not_allowed';
  end if;
  return new;
end $$;
drop trigger if exists employers_guard on public.employers;
create trigger employers_guard before update on public.employers for each row execute function public.employers_guard();

create or replace function public.job_posts_guard() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.status = 'live' and not exists (select 1 from public.employers e where e.id = new.employer_id and e.status = 'verified') then raise exception 'employer_not_verified'; end if;
  if new.status = 'live' and (tg_op = 'INSERT' or old.status <> 'live') then new.published_at := now(); end if;
  if tg_op = 'UPDATE' and new.employer_id <> old.employer_id then raise exception 'not_allowed'; end if;
  if new.pay_min is not null and new.pay_max is not null and new.pay_max < new.pay_min then raise exception 'bad_pay'; end if;
  new.updated_at := now(); return new;
end $$;
drop trigger if exists job_posts_guard on public.job_posts;
create trigger job_posts_guard before insert or update on public.job_posts for each row execute function public.job_posts_guard();

-- 5) functions --------------------------------------------------------------------------------------------------
-- an employer signs up: pending until the Caravan team verifies it
create or replace function public.employer_create(p jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if (select count(*) from public.employers where created_by = me) >= 3 then raise exception 'too_many'; end if;
  insert into public.employers (name, website, about, hq_city, sponsors_h1b, hires_opt_cpt, contact_email, notify_email, created_by)
  values (btrim(p->>'name'), nullif(btrim(p->>'website'),''), nullif(btrim(p->>'about'),''), nullif(btrim(p->>'hq_city'),''),
    coalesce((p->>'sponsors_h1b')::boolean, false), coalesce((p->>'hires_opt_cpt')::boolean, false), btrim(p->>'contact_email'), nullif(btrim(p->>'notify_email'),''), me)
  returning id into v;
  insert into public.employer_members (employer_id, user_id, role) values (v, me, 'owner');
  return v;
end $$;

-- the Caravan team verifies or rejects an employer
create or replace function public.employer_review(p_employer uuid, p_status text) returns text
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_caravan_team() then raise exception 'not_allowed'; end if;
  if p_status not in ('verified','rejected','suspended','pending') then raise exception 'bad_status'; end if;
  update public.employers set status = p_status, verified_at = case when p_status = 'verified' then now() else verified_at end where id = p_employer;
  if p_status <> 'verified' then update public.job_posts set status = 'closed' where employer_id = p_employer and status = 'live'; end if;
  return p_status;
end $$;

-- a student applies in one tap; the snapshot is what they chose to share
create or replace function public.job_apply(p_job uuid, p_profile jsonb, p_answers jsonb, p_cover text, p_resume text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v uuid; q jsonb; recent int;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select j.questions into q from public.job_posts j join public.employers e on e.id = j.employer_id
    where j.id = p_job and j.status = 'live' and e.status = 'verified' and (j.deadline is null or j.deadline >= current_date);
  if not found then raise exception 'not_open'; end if;
  if exists (select 1 from public.job_posts j where j.id = p_job and public.is_employer_member(j.employer_id)) then raise exception 'own_job'; end if;
  if jsonb_typeof(coalesce(p_profile,'null'::jsonb)) <> 'object' or coalesce(btrim(p_profile->>'name'),'') = '' or coalesce(p_profile->>'email','') !~* '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then raise exception 'bad_profile'; end if;
  if pg_column_size(p_profile) > 20000 then raise exception 'bad_profile'; end if;
  if p_resume is not null and p_resume !~ ('^' || me::text || '/[\w.-]{1,120}$') then raise exception 'bad_resume'; end if;
  select count(*) into recent from public.job_applications where user_id = me and created_at > now() - interval '1 day';
  if recent >= 25 then raise exception 'too_many_today'; end if;
  insert into public.job_applications (job_id, user_id, profile, answers, cover_note, resume_path)
  values (p_job, me, p_profile - 'gender' - 'race' - 'ethnicity' - 'veteran' - 'disability',
    coalesce((select jsonb_agg(jsonb_build_object('q', left(x->>'q', 300), 'a', left(x->>'a', 2000))) from jsonb_array_elements(coalesce(p_answers,'[]'::jsonb)) x limit 8), '[]'::jsonb),
    left(nullif(btrim(p_cover),''), 2000), p_resume)
  on conflict (job_id, user_id) do update set
    status = case when public.job_applications.status = 'withdrawn' then 'submitted' else public.job_applications.status end,
    profile = excluded.profile, answers = excluded.answers, cover_note = excluded.cover_note, resume_path = coalesce(excluded.resume_path, public.job_applications.resume_path), updated_at = now()
  returning id into v;
  return v;
end $$;

create or replace function public.job_withdraw(p_app uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.job_applications set status = 'withdrawn', updated_at = now() where id = p_app and user_id = auth.uid();
  if not found then raise exception 'not_found'; end if;
end $$;

-- an employer moves an application along (the student sees the status) and keeps a private note
create or replace function public.application_set_status(p_app uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if p_status not in ('viewed','shortlisted','interviewing','offer','not_selected') then raise exception 'bad_status'; end if;
  update public.job_applications a set status = p_status, updated_at = now()
    where a.id = p_app and a.status <> 'withdrawn'
      and exists (select 1 from public.job_posts j where j.id = a.job_id and public.is_employer_member(j.employer_id));
  if not found then raise exception 'not_found'; end if;
  if p_note is not null then
    insert into public.job_application_notes (application_id, note, updated_by) values (p_app, left(p_note, 2000), auth.uid())
    on conflict (application_id) do update set note = excluded.note, updated_by = excluded.updated_by, updated_at = now();
  end if;
end $$;

-- the student's own list, with each role's title and employer
create or replace function public.my_job_applications() returns table (id uuid, job_id uuid, title text, employer text, status text, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select a.id, a.job_id, j.title, e.name, a.status, a.created_at, a.updated_at
  from public.job_applications a join public.job_posts j on j.id = a.job_id join public.employers e on e.id = j.employer_id
  where a.user_id = auth.uid() order by a.created_at desc limit 200;
$$;

revoke all on function public.employer_create(jsonb), public.employer_review(uuid, text), public.job_apply(uuid, jsonb, jsonb, text, text),
  public.job_withdraw(uuid), public.application_set_status(uuid, text, text), public.my_job_applications() from public, anon;
grant execute on function public.employer_create(jsonb), public.employer_review(uuid, text), public.job_apply(uuid, jsonb, jsonb, text, text),
  public.job_withdraw(uuid), public.application_set_status(uuid, text, text), public.my_job_applications() to authenticated;
grant execute on function public.is_employer_member(uuid), public.is_caravan_team() to authenticated, anon;

-- 6) resumes: a private bucket; students upload into their own folder; an employer can read a file only through a
--    live (not withdrawn) application to one of its roles --------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 10485760, array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "resumes own upload" on storage.objects;
create policy "resumes own upload" on storage.objects for insert to authenticated with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "resumes own read" on storage.objects;
create policy "resumes own read" on storage.objects for select to authenticated using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "resumes own delete" on storage.objects;
create policy "resumes own delete" on storage.objects for delete to authenticated using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "resumes employer read" on storage.objects;
create policy "resumes employer read" on storage.objects for select to authenticated using (bucket_id = 'resumes' and exists (
  select 1 from public.job_applications a join public.job_posts j on j.id = a.job_id
  where a.resume_path = storage.objects.name and a.status <> 'withdrawn' and public.is_employer_member(j.employer_id)));
