-- 259_curated_and_clubs.sql  (Pass 259, Dec 10, 2026, Raj): Feed streams 3 and 4
-- Run once in Supabase › SQL editor. Safe to run again.
-- * external_items: YouTube videos/Shorts found by the curate-external Edge Function (official YouTube Data API,
--   embeddable videos only, safe search strict). Read by signed-in members; written only by the function (service role).
-- * external_sources: the search topics the function uses. The Caravan team edits these.
-- * Club accounts: a member can ask to post as a club; the Caravan team verifies it. Verified club posts show as
--   "From campus clubs" in the Feed.

create table if not exists public.external_items (
  id text primary key check (char_length(id) <= 80),            -- 'yt:<videoId>'
  platform text not null check (platform in ('youtube', 'instagram')),
  kind text not null check (kind in ('video', 'short_video', 'post')),
  title text not null check (char_length(title) <= 300),
  channel text check (char_length(channel) <= 200),
  channel_id text check (char_length(channel_id) <= 120),
  url text not null check (url ~ '^https://'),
  thumb text check (thumb is null or thumb ~ '^https://'),
  topic text check (char_length(topic) <= 60),
  published_at timestamptz,
  fetched_at timestamptz not null default now(),
  hidden boolean not null default false
);
create index if not exists external_items_recent on public.external_items (published_at desc) where not hidden;
alter table public.external_items enable row level security;
drop policy if exists external_items_read on public.external_items;
create policy external_items_read on public.external_items for select to authenticated using (not hidden);
grant select on public.external_items to authenticated;

create table if not exists public.external_sources (
  id bigint generated always as identity primary key,
  platform text not null default 'youtube' check (platform in ('youtube')),
  query text not null check (char_length(query) between 3 and 120),
  topic text not null check (char_length(topic) <= 60),
  active boolean not null default true,
  last_run timestamptz
);
alter table public.external_sources enable row level security;   -- no policies: only the function (service role) reads it
insert into public.external_sources (query, topic)
select q, t from (values
  ('international student life USA tips', 'Student life'),
  ('F-1 OPT CPT explained', 'Visas & work'),
  ('college study tips', 'Study'),
  ('internship interview tips for students', 'Careers'),
  ('cheap healthy meals for college students', 'Food')) v(q, t)
where not exists (select 1 from public.external_sources);

-- club accounts
alter table public.profiles add column if not exists org_name text check (org_name is null or char_length(org_name) <= 80);
alter table public.profiles add column if not exists org_status text not null default 'none' check (org_status in ('none', 'requested', 'verified'));

-- members can edit their own profile row, so org_name / org_status may only change inside the two functions below
create or replace function public.org_status_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if (new.org_status is distinct from old.org_status or new.org_name is distinct from old.org_name) and coalesce(current_setting('caravan.org_ok', true), '') <> '1' then
    raise exception 'org_status_locked';
  end if;
  return new;
end $$;
drop trigger if exists org_status_guard on public.profiles;
create trigger org_status_guard before update of org_status, org_name on public.profiles for each row execute function public.org_status_guard();

create or replace function public.org_request(p_name text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  perform set_config('caravan.org_ok', '1', true);
  if p_name is null or char_length(trim(p_name)) < 2 then
    update profiles set org_name = null, org_status = 'none' where id = auth.uid(); return 'none';
  end if;
  update profiles set org_name = left(trim(p_name), 80), org_status = case when org_status = 'verified' and org_name = left(trim(p_name), 80) then 'verified' else 'requested' end
   where id = auth.uid();
  return (select org_status from profiles where id = auth.uid());
end $$;
revoke all on function public.org_request(text) from public, anon;
grant execute on function public.org_request(text) to authenticated;

create or replace function public.org_verify(p_user uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_caravan_team() then raise exception 'not_allowed'; end if;
  perform set_config('caravan.org_ok', '1', true);
  update profiles set org_status = case when p_ok then 'verified' else 'none' end where id = p_user and org_name is not null;
end $$;
revoke all on function public.org_verify(uuid, boolean) from public, anon;
grant execute on function public.org_verify(uuid, boolean) to authenticated;

create or replace function public.clubs_verified() returns table (id uuid, org_name text)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.org_name from profiles p where p.org_status = 'verified' and p.org_name is not null;
$$;
revoke all on function public.clubs_verified() from public, anon;
grant execute on function public.clubs_verified() to authenticated;

create or replace function public.org_requests() returns table (id uuid, first_name text, org_name text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_caravan_team() then raise exception 'not_allowed'; end if;
  return query select p.id, p.first_name, p.org_name from profiles p where p.org_status = 'requested';
end $$;
revoke all on function public.org_requests() from public, anon;
grant execute on function public.org_requests() to authenticated;
