-- Caravan Feed › Community (Nov 27, 2026): topic filtering on top of Caravan Threads (20261112_threads.sql).
-- APPLIED Dec 16, 2026 (founder approved). Adds, changes nothing that exists:
--   threads.topics text[]  (1-3 from the fixed list below; GIN index for && filtering; old rows/posts get one from `folder`)
--   user_feed_preferences  (pinned topics, muted topics, default sort; one row per member)
--   cf_posts / cf_counts / cf_create / cf_prefs_get / cf_prefs_set  (security definer, signed-in members only)
-- Reading: a member reads the boards of the schools on their own list (onboarding / Profile, kept in v2_members, plus
-- the older profile school), so someone applying to a school can see what its students talk about (Nov 27, 2026).
-- Posting, replying and voting stay as in Threads: verified students of that school only.
-- RLS on, no table policies: every read and write goes through the functions.

-- ---------- taxonomy ----------
create or replace function public.cf_topics() returns text[] language sql immutable as $$
  select array['h1b','immigration','jobs','academics','student','housing','food','culture','events','nightlife','market','clothing','money','health','travel']::text[];
$$;
create or replace function public.cf_topic_ok(p text[]) returns boolean language sql immutable as $$
  select coalesce(p <@ public.cf_topics(), false);
$$;
create or replace function public.cf_folder_topic(p_folder text) returns text language sql immutable as $$
  select case p_folder when 'visa' then 'h1b' when 'internships' then 'jobs' when 'tech' then 'jobs' when 'housing' then 'housing' when 'academics' then 'academics' else 'student' end;
$$;

alter table public.threads add column if not exists topics text[] not null default '{}';
update public.threads set topics = array[public.cf_folder_topic(folder)] where topics = '{}';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'threads_topics_ok') then
    alter table public.threads add constraint threads_topics_ok check (cardinality(topics) between 1 and 3 and public.cf_topic_ok(topics));
  end if;
end $$;
create index if not exists threads_topics_gin on public.threads using gin (topics);
create index if not exists threads_school_created on public.threads (school_unitid, created_at desc, id desc) where not hidden;

-- posts made by the older Threads screen (thread_create) still get a topic, so every post is filterable
create or replace function public.cf_threads_default_topic() returns trigger language plpgsql set search_path = public as $$
begin
  if new.topics is null or cardinality(new.topics) = 0 then new.topics := array[public.cf_folder_topic(new.folder)]; end if;
  return new;
end $$;
drop trigger if exists cf_threads_default_topic on public.threads;
create trigger cf_threads_default_topic before insert on public.threads for each row execute function public.cf_threads_default_topic();

-- ---------- which school's board ----------
create or replace function public.cf_member_schools() returns integer[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct s) filter (where s is not null), '{}'::integer[]) from (
    select school_unitid as s from public.profiles where id = auth.uid()
    union all
    select (u->>'id')::integer from public.v2_members m, jsonb_array_elements(case when jsonb_typeof(m.data->'profile'->'uni') = 'array' then m.data->'profile'->'uni' else '[]'::jsonb end) u
    where m.user_id = auth.uid() and (u->>'id') ~ '^[0-9]{1,9}$'
  ) x;
$$;
-- the board to show: the school asked for if it is on the member's list, else their profile school, else their first school
create or replace function public.cf_school(p_school integer) returns integer language sql stable security definer set search_path = public as $$
  select case when p_school is not null and p_school = any(public.cf_member_schools()) then p_school
              else coalesce(public.threads_school(), (public.cf_member_schools())[1]) end;
$$;
create or replace function public.cf_can_post(p_school integer) returns boolean language sql stable security definer set search_path = public as $$
  select p_school is not null and exists (select 1 from public.profiles p where p.id = auth.uid() and p.segment in ('current', 'incoming') and p.verified_school_unitid = p_school);
$$;

-- ---------- preferences ----------
create table if not exists public.user_feed_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  subscribed_topics text[] not null default '{}' check (public.cf_topic_ok(subscribed_topics)),
  muted_topics text[] not null default '{}' check (public.cf_topic_ok(muted_topics)),
  default_sort text not null default 'recent' check (default_sort in ('recent', 'top', 'discussed')),
  updated_at timestamptz not null default now(),
  check (not (subscribed_topics && muted_topics))
);
alter table public.user_feed_preferences enable row level security;

create or replace function public.cf_prefs_get() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('subscribed_topics', to_jsonb(subscribed_topics), 'muted_topics', to_jsonb(muted_topics), 'default_sort', default_sort)
                   from public.user_feed_preferences where user_id = auth.uid()),
                  jsonb_build_object('subscribed_topics', '[]'::jsonb, 'muted_topics', '[]'::jsonb, 'default_sort', 'recent'));
$$;
create or replace function public.cf_prefs_set(p_subscribed text[], p_muted text[], p_sort text) returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  insert into public.user_feed_preferences (user_id, subscribed_topics, muted_topics, default_sort, updated_at)
  values (me, coalesce(p_subscribed, '{}'), coalesce(p_muted, '{}'), coalesce(p_sort, 'recent'), now())
  on conflict (user_id) do update set subscribed_topics = excluded.subscribed_topics, muted_topics = excluded.muted_topics, default_sort = excluded.default_sort, updated_at = now();
  return true;
end $$;

-- ---------- reading: filter, search, sort and page in the database ----------
-- p_topics empty = "All" (minus the member's muted topics); otherwise posts sharing ANY picked topic (&&).
-- p_cursor = the last row's {"n": sort value, "t": created_at, "id": id}; next_cursor is null on the last page.
drop function if exists public.cf_posts(text[], text, text, jsonb, integer);
create or replace function public.cf_posts(p_topics text[] default '{}', p_q text default null, p_sort text default 'recent', p_cursor jsonb default null, p_limit integer default 20, p_school integer default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); sch integer := public.cf_school(p_school); lim integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  muted text[]; q text := nullif(left(trim(coalesce(p_q, '')), 80), ''); srt text := coalesce(nullif(p_sort, ''), 'recent');
  c_n bigint := (p_cursor->>'n')::bigint; c_t timestamptz := (p_cursor->>'t')::timestamptz; c_id uuid := (p_cursor->>'id')::uuid; rows jsonb; last jsonb;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.cf_topic_ok(coalesce(p_topics, '{}')) or srt not in ('recent', 'top', 'discussed') then raise exception 'bad_filter'; end if;
  if sch is null then return jsonb_build_object('school', null, 'can_post', false, 'posts', '[]'::jsonb, 'next_cursor', null); end if;
  select coalesce(muted_topics, '{}') into muted from public.user_feed_preferences where user_id = me;
  muted := coalesce(muted, '{}');
  with base as (
    select t.*, (select count(*) from public.thread_votes v where v.thread_id = t.id) as helpful,
           (select count(*) from public.thread_replies r where r.thread_id = t.id and not r.hidden) as nrep
    from public.threads t
    where t.school_unitid = sch and not t.hidden
      and (case when cardinality(coalesce(p_topics, '{}')) > 0 then t.topics && p_topics else not (t.topics && muted) end)
      and (q is null or t.title ilike '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
                     or t.body  ilike '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%')
  ), keyed as (
    select b.*, case srt when 'top' then b.helpful when 'discussed' then b.nrep else 0 end as sk from base b
  ), page as (
    select * from keyed k
    where p_cursor is null or (k.sk, k.created_at, k.id) < (coalesce(c_n, 0), c_t, c_id)
    order by k.sk desc, k.created_at desc, k.id desc limit lim
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'kind', p.kind, 'topics', to_jsonb(p.topics), 'title', p.title, 'body', left(p.body, 600), 'created_at', p.created_at,
      'anonymous', p.anonymous, 'mine', p.author_id = me, 'author', public.threads_name(p.author_id, p.anonymous),
      'helpful', p.helpful, 'replies', p.nrep, 'voted', exists (select 1 from public.thread_votes v where v.thread_id = p.id and v.user_id = me),
      '_k', jsonb_build_object('n', p.sk, 't', p.created_at, 'id', p.id)) order by p.sk desc, p.created_at desc, p.id desc), '[]'::jsonb)
  into rows from page p;
  last := case when jsonb_array_length(rows) = lim then rows->(lim - 1)->'_k' else null end;
  return jsonb_build_object('school', sch, 'can_post', public.cf_can_post(sch), 'posts', rows, 'next_cursor', last);
end $$;

-- live counts per topic for the current search (and "all" = what the All view shows, muted topics left out)
drop function if exists public.cf_counts(text);
create or replace function public.cf_counts(p_q text default null, p_school integer default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); sch integer := public.cf_school(p_school); muted text[]; q text := nullif(left(trim(coalesce(p_q, '')), 80), ''); res jsonb;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if sch is null then return '{}'::jsonb; end if;
  select coalesce(muted_topics, '{}') into muted from public.user_feed_preferences where user_id = me; muted := coalesce(muted, '{}');
  with base as (
    select t.topics from public.threads t
    where t.school_unitid = sch and not t.hidden
      and (q is null or t.title ilike '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
                     or t.body  ilike '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%')
  )
  select jsonb_build_object('all', (select count(*) from base where not (topics && muted)))
         || coalesce((select jsonb_object_agg(k, (select count(*) from base where k = any(base.topics))) from unnest(public.cf_topics()) k), '{}'::jsonb)
  into res;
  return res;
end $$;

-- ---------- writing: every post needs 1-3 topics ----------
drop function if exists public.cf_create(text, text[], text, text, boolean);
create or replace function public.cf_create(p_kind text, p_topics text[], p_title text, p_body text, p_anonymous boolean, p_school integer default null) returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sch integer := public.cf_school(p_school); new_id uuid;
  tp text[] := (select array_agg(x order by o) from (select x, min(o) as o from unnest(coalesce(p_topics, '{}')) with ordinality u(x, o) group by x) d);
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if tp is null or cardinality(tp) not between 1 and 3 or not public.cf_topic_ok(tp) then raise exception 'bad_topics'; end if;
  if not public.cf_can_post(sch) then raise exception 'not_verified'; end if;
  if (select count(*) from public.threads where author_id = me and created_at > now() - interval '1 day') >= 10 then raise exception 'too_many_today'; end if;
  insert into public.threads (school_unitid, author_id, anonymous, kind, folder, title, body, tags, topics)
  values (sch, me, coalesce(p_anonymous, false), p_kind,
          case tp[1] when 'h1b' then 'visa' when 'immigration' then 'visa' when 'jobs' then 'internships' when 'housing' then 'housing' when 'academics' then 'academics' else 'campus' end,
          trim(p_title), coalesce(trim(p_body), ''), '{}', tp)
  returning id into new_id;
  return new_id;
end $$;

-- one post with its replies, from any board on the member's list (thread_get only allows the profile school)
create or replace function public.cf_get(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); t public.threads;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into t from public.threads where id = p_id;
  if not found or t.hidden or not (t.school_unitid = any(public.cf_member_schools())) then raise exception 'not_found'; end if;
  return jsonb_build_object(
    'id', t.id, 'kind', t.kind, 'topics', to_jsonb(t.topics), 'title', t.title, 'body', t.body, 'created_at', t.created_at, 'anonymous', t.anonymous, 'mine', t.author_id = me,
    'author', public.threads_name(t.author_id, t.anonymous),
    'helpful', (select count(*) from public.thread_votes v where v.thread_id = t.id),
    'voted', exists (select 1 from public.thread_votes v where v.thread_id = t.id and v.user_id = me),
    'replies', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'body', r.body, 'created_at', r.created_at, 'mine', r.author_id = me, 'author', public.threads_name(r.author_id, r.anonymous)) order by r.created_at)
      from public.thread_replies r where r.thread_id = t.id and not r.hidden), '[]'::jsonb));
end $$;

-- ---------- grants ----------
revoke all on function public.cf_prefs_get(), public.cf_prefs_set(text[], text[], text), public.cf_posts(text[], text, text, jsonb, integer, integer), public.cf_counts(text, integer),
  public.cf_create(text, text[], text, text, boolean, integer), public.cf_get(uuid), public.cf_member_schools(), public.cf_school(integer), public.cf_can_post(integer),
  public.cf_threads_default_topic() from public, anon;
grant execute on function public.cf_prefs_get(), public.cf_prefs_set(text[], text[], text), public.cf_posts(text[], text, text, jsonb, integer, integer), public.cf_counts(text, integer),
  public.cf_create(text, text[], text, text, boolean, integer), public.cf_get(uuid) to authenticated;

-- Applied with it (Dec 16, 2026): pin search_path on the three topic helpers; internal helpers not callable directly.
alter function public.cf_topics() set search_path = public;
alter function public.cf_topic_ok(text[]) set search_path = public;
alter function public.cf_folder_topic(text) set search_path = public;
revoke execute on function public.cf_member_schools(), public.cf_school(integer), public.cf_can_post(integer), public.cf_threads_default_topic() from authenticated;
revoke all on public.user_feed_preferences from anon, authenticated;
