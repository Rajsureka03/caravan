-- Caravan Threads (Nov 12, 2026): a per-school question and discussion board (Discover → Threads, caravan-threads.js).
-- New tables only; nothing existing is changed. Row-level security is on and there are NO table policies: every read and
-- write goes through the security-definer functions below, so the author of an anonymous post is never sent to other
-- students (only the post's author and the Caravan team see who wrote it).
-- Who can do what:
--   read, save, report: signed-in students whose profile school (school_unitid) is the thread's school
--   post, reply, vote:  verified students (current or incoming) of that school (verified_school_unitid = school_unitid)
--   mark resolved:      the thread's author        endorse an answer, hide, see reports: the Caravan team (caravan_team)

create table if not exists public.threads (
  id uuid primary key default gen_random_uuid(),
  school_unitid integer not null,
  author_id uuid not null references auth.users(id) on delete cascade,
  anonymous boolean not null default false,
  kind text not null check (kind in ('question', 'discussion')),
  folder text not null check (folder in ('visa', 'internships', 'tech', 'housing', 'campus', 'academics')),
  title text not null check (char_length(title) between 5 and 160),
  body text not null default '' check (char_length(body) <= 6000),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolved_reply uuid,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  last_activity timestamptz not null default now()
);
create index if not exists threads_school_activity on public.threads (school_unitid, last_activity desc);
create index if not exists threads_author on public.threads (author_id, created_at desc);

create table if not exists public.thread_replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  parent_id uuid references public.thread_replies(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  anonymous boolean not null default false,
  body text not null check (char_length(body) between 1 and 4000),
  endorsed boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists thread_replies_thread on public.thread_replies (thread_id, created_at);
create index if not exists thread_replies_author on public.thread_replies (author_id, created_at desc);

create table if not exists public.thread_votes (
  thread_id uuid not null references public.threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);
create table if not exists public.thread_reply_votes (
  reply_id uuid not null references public.thread_replies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (reply_id, user_id)
);
create table if not exists public.thread_saves (
  thread_id uuid not null references public.threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);
create table if not exists public.thread_reports (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  reply_id uuid references public.thread_replies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 500),
  created_at timestamptz not null default now()
);
create unique index if not exists thread_reports_once on public.thread_reports (user_id, thread_id, coalesce(reply_id, '00000000-0000-0000-0000-000000000000'::uuid));

alter table public.threads enable row level security;
alter table public.thread_replies enable row level security;
alter table public.thread_votes enable row level security;
alter table public.thread_reply_votes enable row level security;
alter table public.thread_saves enable row level security;
alter table public.thread_reports enable row level security;

-- ---------- helpers ----------
create or replace function public.threads_school() returns integer language sql stable security definer set search_path = public as $$
  select school_unitid from public.profiles where id = auth.uid();
$$;
create or replace function public.threads_can_post() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.segment in ('current', 'incoming')
                 and p.verified_school_unitid is not null and p.verified_school_unitid = p.school_unitid);
$$;
create or replace function public.threads_is_team() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.caravan_team where user_id = auth.uid());
$$;
create or replace function public.threads_name(p_user uuid, p_anon boolean) returns jsonb language sql stable security definer set search_path = public as $$
  select case when p_anon and p_user <> auth.uid() and not public.threads_is_team() then jsonb_build_object('anonymous', true)
    else (select jsonb_build_object('anonymous', p_anon, 'name', trim(coalesce(first_name, '') || ' ' || left(coalesce(last_name, ''), 1) || case when coalesce(last_name, '') <> '' then '.' else '' end),
                 'major', coalesce(major, ''), 'segment', coalesce(segment, ''), 'grad', coalesce(grad_year, ''))
          from public.profiles where id = p_user) end;
$$;

-- ---------- reading ----------
create or replace function public.threads_list(p_limit integer default 200) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); sch integer;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  sch := public.threads_school();
  if sch is null then return jsonb_build_object('school', null, 'can_post', false, 'threads', '[]'::jsonb); end if;
  return jsonb_build_object('school', sch, 'can_post', public.threads_can_post(), 'is_team', public.threads_is_team(), 'threads', coalesce((
    select jsonb_agg(x order by (x->>'last_activity') desc) from (
      select jsonb_build_object(
        'id', t.id, 'kind', t.kind, 'folder', t.folder, 'title', t.title, 'body', left(t.body, 600), 'tags', to_jsonb(t.tags),
        'status', t.status, 'created_at', t.created_at, 'last_activity', t.last_activity, 'anonymous', t.anonymous,
        'mine', t.author_id = me, 'author', public.threads_name(t.author_id, t.anonymous),
        'helpful', (select count(*) from public.thread_votes v where v.thread_id = t.id),
        'voted', exists (select 1 from public.thread_votes v where v.thread_id = t.id and v.user_id = me),
        'saved', exists (select 1 from public.thread_saves s where s.thread_id = t.id and s.user_id = me),
        'replies', (select count(*) from public.thread_replies r where r.thread_id = t.id and not r.hidden),
        'answer', (select jsonb_build_object('id', r.id, 'body', left(r.body, 280), 'endorsed', r.endorsed, 'resolution', r.id = t.resolved_reply, 'author', public.threads_name(r.author_id, r.anonymous))
                   from public.thread_replies r where r.thread_id = t.id and not r.hidden and (r.endorsed or r.id = t.resolved_reply)
                   order by r.endorsed desc, r.created_at limit 1)) x
      from public.threads t where t.school_unitid = sch and not t.hidden
      order by t.last_activity desc limit least(greatest(coalesce(p_limit, 200), 1), 300)) q), '[]'::jsonb));
end $$;

create or replace function public.thread_get(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); t public.threads;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into t from public.threads where id = p_id;
  if not found or t.hidden or t.school_unitid is distinct from public.threads_school() then raise exception 'not_found'; end if;
  return jsonb_build_object(
    'id', t.id, 'kind', t.kind, 'folder', t.folder, 'title', t.title, 'body', t.body, 'tags', to_jsonb(t.tags), 'status', t.status,
    'resolved_reply', t.resolved_reply, 'created_at', t.created_at, 'anonymous', t.anonymous, 'mine', t.author_id = me,
    'author', public.threads_name(t.author_id, t.anonymous),
    'helpful', (select count(*) from public.thread_votes v where v.thread_id = t.id),
    'voted', exists (select 1 from public.thread_votes v where v.thread_id = t.id and v.user_id = me),
    'saved', exists (select 1 from public.thread_saves s where s.thread_id = t.id and s.user_id = me),
    'replies', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'parent_id', r.parent_id, 'body', r.body, 'created_at', r.created_at,
        'endorsed', r.endorsed, 'resolution', r.id = t.resolved_reply, 'mine', r.author_id = me, 'anonymous', r.anonymous,
        'author', public.threads_name(r.author_id, r.anonymous),
        'helpful', (select count(*) from public.thread_reply_votes v where v.reply_id = r.id),
        'voted', exists (select 1 from public.thread_reply_votes v where v.reply_id = r.id and v.user_id = me)) order by r.created_at)
      from public.thread_replies r where r.thread_id = t.id and not r.hidden), '[]'::jsonb));
end $$;

-- ---------- writing ----------
create or replace function public.thread_create(p_kind text, p_folder text, p_title text, p_body text, p_tags text[], p_anonymous boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); new_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.threads_can_post() then raise exception 'not_verified'; end if;
  if (select count(*) from public.threads where author_id = me and created_at > now() - interval '1 day') >= 10 then raise exception 'too_many_today'; end if;
  insert into public.threads (school_unitid, author_id, anonymous, kind, folder, title, body, tags)
  values (public.threads_school(), me, coalesce(p_anonymous, false), p_kind, p_folder, trim(p_title), coalesce(trim(p_body), ''),
          coalesce((select array_agg(distinct left(trim(x), 32)) from unnest(coalesce(p_tags, '{}')) x where trim(x) <> ''), '{}'))
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.thread_reply(p_thread uuid, p_parent uuid, p_body text, p_anonymous boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t public.threads; new_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.threads_can_post() then raise exception 'not_verified'; end if;
  select * into t from public.threads where id = p_thread;
  if not found or t.hidden or t.school_unitid is distinct from public.threads_school() then raise exception 'not_found'; end if;
  if p_parent is not null and not exists (select 1 from public.thread_replies where id = p_parent and thread_id = p_thread) then raise exception 'bad_parent'; end if;
  if (select count(*) from public.thread_replies where author_id = me and created_at > now() - interval '1 day') >= 100 then raise exception 'too_many_today'; end if;
  insert into public.thread_replies (thread_id, parent_id, author_id, anonymous, body) values (p_thread, p_parent, me, coalesce(p_anonymous, false), trim(p_body)) returning id into new_id;
  update public.threads set last_activity = now() where id = p_thread;
  return new_id;
end $$;

create or replace function public.thread_vote(p_thread uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.threads_can_post() then raise exception 'not_verified'; end if;
  if not exists (select 1 from public.threads where id = p_thread and not hidden and school_unitid = public.threads_school()) then raise exception 'not_found'; end if;
  if exists (select 1 from public.thread_votes where thread_id = p_thread and user_id = me) then delete from public.thread_votes where thread_id = p_thread and user_id = me; return false; end if;
  insert into public.thread_votes (thread_id, user_id) values (p_thread, me); return true;
end $$;

create or replace function public.thread_reply_vote(p_reply uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.threads_can_post() then raise exception 'not_verified'; end if;
  if not exists (select 1 from public.thread_replies r join public.threads t on t.id = r.thread_id where r.id = p_reply and not r.hidden and not t.hidden and t.school_unitid = public.threads_school()) then raise exception 'not_found'; end if;
  if exists (select 1 from public.thread_reply_votes where reply_id = p_reply and user_id = me) then delete from public.thread_reply_votes where reply_id = p_reply and user_id = me; return false; end if;
  insert into public.thread_reply_votes (reply_id, user_id) values (p_reply, me); return true;
end $$;

create or replace function public.thread_save(p_thread uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public.threads where id = p_thread and not hidden and school_unitid = public.threads_school()) then raise exception 'not_found'; end if;
  if exists (select 1 from public.thread_saves where thread_id = p_thread and user_id = me) then delete from public.thread_saves where thread_id = p_thread and user_id = me; return false; end if;
  insert into public.thread_saves (thread_id, user_id) values (p_thread, me); return true;
end $$;

create or replace function public.thread_resolve(p_thread uuid, p_reply uuid) returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public.threads where id = p_thread and author_id = me and kind = 'question') then raise exception 'not_allowed'; end if;
  if p_reply is not null and not exists (select 1 from public.thread_replies where id = p_reply and thread_id = p_thread and not hidden) then raise exception 'bad_reply'; end if;
  update public.threads set status = case when p_reply is null and status = 'resolved' then 'open' else 'resolved' end,
    resolved_reply = case when p_reply is null and status = 'resolved' then null else coalesce(p_reply, resolved_reply) end, last_activity = now()
  where id = p_thread;
  return (select status from public.threads where id = p_thread);
end $$;

create or replace function public.thread_endorse(p_reply uuid, p_on boolean) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.threads_is_team() then raise exception 'not_allowed'; end if;
  update public.thread_replies set endorsed = coalesce(p_on, true) where id = p_reply;
  return coalesce(p_on, true);
end $$;

create or replace function public.thread_report(p_thread uuid, p_reply uuid, p_reason text) returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public.threads where id = p_thread and school_unitid = public.threads_school()) then raise exception 'not_found'; end if;
  insert into public.thread_reports (thread_id, reply_id, user_id, reason) values (p_thread, p_reply, me, left(coalesce(p_reason, ''), 500)) on conflict do nothing;
  return true;
end $$;

create or replace function public.thread_hide(p_thread uuid, p_reply uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_reply is null then
    if not exists (select 1 from public.threads where id = p_thread and (author_id = me or public.threads_is_team())) then raise exception 'not_allowed'; end if;
    update public.threads set hidden = true where id = p_thread;
  else
    if not exists (select 1 from public.thread_replies where id = p_reply and thread_id = p_thread and (author_id = me or public.threads_is_team())) then raise exception 'not_allowed'; end if;
    update public.thread_replies set hidden = true where id = p_reply;
  end if;
  return true;
end $$;

create or replace function public.threads_reports_queue() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.threads_is_team() then raise exception 'not_allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('report', r.id, 'reason', r.reason, 'at', r.created_at, 'thread', r.thread_id, 'reply', r.reply_id,
      'title', t.title, 'text', coalesce(rp.body, t.body), 'author_id', coalesce(rp.author_id, t.author_id), 'reporter_id', r.user_id) order by r.created_at desc)
    from public.thread_reports r join public.threads t on t.id = r.thread_id left join public.thread_replies rp on rp.id = r.reply_id), '[]'::jsonb);
end $$;

revoke all on function public.threads_school(), public.threads_can_post(), public.threads_is_team(), public.threads_name(uuid, boolean),
  public.threads_list(integer), public.thread_get(uuid), public.thread_create(text, text, text, text, text[], boolean), public.thread_reply(uuid, uuid, text, boolean),
  public.thread_vote(uuid), public.thread_reply_vote(uuid), public.thread_save(uuid), public.thread_resolve(uuid, uuid), public.thread_endorse(uuid, boolean),
  public.thread_report(uuid, uuid, text), public.thread_hide(uuid, uuid), public.threads_reports_queue() from public, anon;
grant execute on function public.threads_list(integer), public.thread_get(uuid), public.thread_create(text, text, text, text, text[], boolean), public.thread_reply(uuid, uuid, text, boolean),
  public.thread_vote(uuid), public.thread_reply_vote(uuid), public.thread_save(uuid), public.thread_resolve(uuid, uuid), public.thread_endorse(uuid, boolean),
  public.thread_report(uuid, uuid, text), public.thread_hide(uuid, uuid), public.threads_reports_queue() to authenticated;
