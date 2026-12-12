-- Pass 364 (Dec 12, 2026, Raj): LinkedIn outreach, parts 2-4 of the spec.
-- Run once in the Supabase SQL editor. Safe to run again.

-- 1) Recruiter contact an employer can name on a job post (shown in "Reach out" on that company's jobs)
alter table public.job_posts add column if not exists recruiter_name text;
alter table public.job_posts add column if not exists recruiter_title text;
alter table public.job_posts add column if not exists recruiter_linkedin text;
alter table public.job_posts drop constraint if exists job_posts_recruiter_chk;
alter table public.job_posts add constraint job_posts_recruiter_chk check (
  (recruiter_name is null or char_length(recruiter_name) between 1 and 80)
  and (recruiter_title is null or char_length(recruiter_title) <= 120)
  and (recruiter_linkedin is null or recruiter_linkedin ~ '^https://(www\.)?linkedin\.com/in/[A-Za-z0-9_%-]{2,100}/?$'));

-- 2) Sign In with LinkedIn: only what LinkedIn's userinfo returns. No LinkedIn token is ever stored.
alter table public.profiles add column if not exists linkedin_sub text;
alter table public.profiles add column if not exists linkedin_name text;
alter table public.profiles add column if not exists linkedin_picture text;
alter table public.profiles add column if not exists linkedin_linked_at timestamptz;

-- 3) Contactable members in the same field (any company). Uses the existing opt-in, profiles.referrals_open
--    ("Open to questions about my team"), which members switch on in Profile > Where you work.
create or replace function public.space_contacts(p_title text, p_company text)
returns table(id uuid, first_name text, last_initial text, work_title text, work_company text, school text, alumni boolean, connected boolean)
language sql stable security definer set search_path = public as $$
  with me as (select p.id, p.school, p.school_unitid from profiles p where p.id = auth.uid()),
  words as (select w from unnest(regexp_split_to_array(lower(coalesce(p_title, '')), '[^a-z0-9]+')) w
            where char_length(w) > 2 and w not in ('the','and','for','intern','internship','senior','junior','associate','new','grad','lead','staff','manager','summer','fall','spring','2025','2026','2027'))
  select o.id, o.first_name, left(coalesce(o.last_name, ''), 1), o.work_title, o.work_company, o.school,
         (o.school_unitid is not null and o.school_unitid = me.school_unitid)
           or (coalesce(o.school, '') <> '' and lower(o.school) = lower(coalesce(me.school, ''))),
         exists (select 1 from friendships f where (f.user_a = me.id and f.user_b = o.id) or (f.user_b = me.id and f.user_a = o.id))
  from profiles o, me
  where auth.uid() is not null and o.id <> me.id
    and o.referrals_open and o.show_in_community and coalesce(o.work_title, '') <> ''
    and exists (select 1 from words where lower(o.work_title) like '%' || words.w || '%')
    and (public.company_key(o.work_company) is distinct from public.company_key(p_company))
    and not exists (select 1 from user_blocks b where (b.blocker = me.id and b.blocked = o.id) or (b.blocker = o.id and b.blocked = me.id))
  order by 7 desc, 8 desc, o.first_name
  limit 8;
$$;
revoke all on function public.space_contacts(text, text) from public, anon;
grant execute on function public.space_contacts(text, text) to authenticated;

-- 4) Recruiter contacts for a company, from live posts of verified employers (readable by signed-in members)
create or replace function public.job_post_recruiters(p_company text)
returns table(post_id uuid, title text, recruiter_name text, recruiter_title text, recruiter_linkedin text)
language sql stable security definer set search_path = public as $$
  select jp.id, jp.title, jp.recruiter_name, jp.recruiter_title, jp.recruiter_linkedin
  from job_posts jp join employers e on e.id = jp.employer_id
  where auth.uid() is not null and jp.status = 'live' and e.status = 'verified' and jp.recruiter_name is not null
    and public.company_key(e.name) = public.company_key(p_company)
  order by jp.published_at desc nulls last
  limit 3;
$$;
revoke all on function public.job_post_recruiters(text) from public, anon;
grant execute on function public.job_post_recruiters(text) to authenticated;
