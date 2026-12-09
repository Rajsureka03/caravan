-- 248_warm_leads.sql  (Pass 248, Dec 9, 2026, Raj): Jobs › Reach out — warm leads at a company
-- Run once in Supabase → SQL editor. Safe to run again.
-- Members can add where they work and opt in to "open to questions about my team". Only opted-in members who also
-- show in the community are ever returned, to signed-in members, never to someone they blocked or who blocked them.
-- Alumni = same school as the person asking; Connection = already connected on Caravan.

alter table public.profiles add column if not exists work_company text;
alter table public.profiles add column if not exists work_title text;
alter table public.profiles add column if not exists referrals_open boolean not null default false;
alter table public.profiles drop constraint if exists profiles_work_len;
alter table public.profiles add constraint profiles_work_len check (coalesce(char_length(work_company), 0) <= 80 and coalesce(char_length(work_title), 0) <= 80);

-- "Acme, Inc." / "ACME Inc" / "acme.ai" all compare as "acme"
create or replace function public.company_key(c text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select nullif(trim(regexp_replace(regexp_replace(lower(coalesce(c, '')), '[^a-z0-9 ]+', ' ', 'g'),
    '\m(inc|llc|ltd|limited|corp|corporation|co|company|plc|gmbh|the|ai|io|labs?|technologies|technology|tech|group|holdings)\M', ' ', 'g')), '')
$$;
create index if not exists profiles_work_company_key on public.profiles (public.company_key(work_company)) where referrals_open;

create or replace function public.job_warm_leads(p_company text)
returns table(id uuid, first_name text, last_initial text, work_title text, school text, alumni boolean, connected boolean)
language sql stable security definer set search_path = public as $$
  with me as (select p.id, p.school, p.school_unitid from profiles p where p.id = auth.uid())
  select o.id, o.first_name, left(coalesce(o.last_name, ''), 1), o.work_title, o.school,
         (o.school_unitid is not null and o.school_unitid = me.school_unitid)
           or (coalesce(o.school, '') <> '' and lower(o.school) = lower(coalesce(me.school, ''))),
         exists (select 1 from friendships f where (f.user_a = me.id and f.user_b = o.id) or (f.user_b = me.id and f.user_a = o.id))
  from profiles o, me
  where auth.uid() is not null and o.id <> me.id
    and o.referrals_open and o.show_in_community
    and public.company_key(o.work_company) is not null
    and public.company_key(o.work_company) = public.company_key(p_company)
    and not exists (select 1 from user_blocks b where (b.blocker = me.id and b.blocked = o.id) or (b.blocker = o.id and b.blocked = me.id))
  order by 6 desc, 7 desc, o.first_name
  limit 12;
$$;
revoke execute on function public.job_warm_leads(text) from public, anon;
grant execute on function public.job_warm_leads(text) to authenticated;
