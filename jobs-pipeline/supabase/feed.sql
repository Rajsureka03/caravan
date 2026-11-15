-- Caravan Feed (run in the Supabase SQL Editor; safe to run again). Needs schema.sql (profiles) first.
-- 1. Student picks: students share Instagram posts/reels and YouTube Shorts links; others like them; popular rises.
-- 2. feed_sources: Instagram business/creator accounts and hashtags the Caravan team chooses (read by the feed function).
-- 3. feed_cache: server-side cache for the feed function (YouTube / Instagram API results), never read by browsers.

-- ---------- 1. student picks ----------
create table if not exists public.feed_posts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  url         text not null check (char_length(url) <= 300),
  platform    text not null check (platform in ('instagram', 'youtube')),
  caption     text not null default '' check (char_length(caption) <= 300),
  tags        text[] not null default '{}',
  country     text,            -- the sharer's home country at the time (for "from your community")
  school      text,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now(),
  unique (user_id, url)
);
create index if not exists feed_posts_recent on public.feed_posts (created_at desc) where not hidden;
create table if not exists public.feed_likes (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create table if not exists public.feed_reports (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason  text not null default '' check (char_length(reason) <= 100),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.feed_posts enable row level security;
alter table public.feed_likes enable row level security;
alter table public.feed_reports enable row level security;
-- No table policies: browsers use only the functions below.

-- Share a link. Only incoming and current students can share (prospective students may be minors).
-- Links must be a public Instagram post/reel or a YouTube Short/video; the page embeds them with the platforms' own players.
create or replace function public.share_feed_post(p_url text, p_caption text, p_tags text[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  p public.profiles;
  u text := btrim(coalesce(p_url, ''));
  plat text;
  new_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into p from public.profiles where id = me;
  if p.id is null or p.segment not in ('incoming', 'current') then raise exception 'not_allowed'; end if;
  if u ~ '^https://(www\.)?instagram\.com/(p|reel|reels|tv)/[A-Za-z0-9_-]{5,40}/?$' then plat := 'instagram';
  elsif u ~ '^https://(www\.|m\.)?youtube\.com/shorts/[A-Za-z0-9_-]{11}$' or u ~ '^https://(www\.|m\.)?youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$' or u ~ '^https://youtu\.be/[A-Za-z0-9_-]{11}$' then plat := 'youtube';
  else raise exception 'bad_link'; end if;
  if (select count(*) from public.feed_posts where user_id = me and created_at > now() - interval '1 day') >= 10 then raise exception 'too_many'; end if;
  insert into public.feed_posts (user_id, url, platform, caption, tags, country, school)
  values (me, u, plat, left(btrim(coalesce(p_caption, '')), 300),
          coalesce((select array_agg(left(t, 40)) from unnest(coalesce(p_tags, '{}')) as t where btrim(t) <> '' limit 8), '{}'),
          p.country, p.school)
  on conflict (user_id, url) do update set caption = excluded.caption, tags = excluded.tags
  returning id into new_id;
  return new_id;
end $$;

-- Recent student picks (last 60 days) with like counts. Sharer shown as first name + last initial + school.
create or replace function public.feed_posts_list(p_limit int default 80)
returns table (id uuid, url text, platform text, caption text, tags text[], country text, school text,
               author text, created_at timestamptz, likes int, liked boolean, mine boolean)
language sql security definer set search_path = public stable as $$
  select f.id, f.url, f.platform, f.caption, f.tags, f.country, f.school,
         trim(coalesce(pr.first_name, 'A Caravan student') || ' ' || coalesce(left(pr.last_name, 1) || '.', '')),
         f.created_at,
         (select count(*)::int from public.feed_likes l where l.post_id = f.id),
         exists (select 1 from public.feed_likes l where l.post_id = f.id and l.user_id = auth.uid()),
         f.user_id = auth.uid()
  from public.feed_posts f
  left join public.profiles pr on pr.id = f.user_id
  where not f.hidden and f.created_at > now() - interval '60 days'
  order by f.created_at desc
  limit least(greatest(p_limit, 1), 200);
$$;

create or replace function public.toggle_feed_like(p_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.feed_likes where post_id = p_id and user_id = me) then
    delete from public.feed_likes where post_id = p_id and user_id = me;
  elsif exists (select 1 from public.feed_posts where id = p_id and not hidden) then
    insert into public.feed_likes (post_id, user_id) values (p_id, me);
  end if;
  return (select count(*)::int from public.feed_likes where post_id = p_id);
end $$;

-- Report a post; three reports hide it until the Caravan team reviews it (set hidden = false to restore).
create or replace function public.report_feed_post(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  insert into public.feed_reports (post_id, user_id, reason) values (p_id, me, left(coalesce(p_reason, ''), 100)) on conflict do nothing;
  if (select count(*) from public.feed_reports where post_id = p_id) >= 3 then update public.feed_posts set hidden = true where id = p_id; end if;
end $$;

create or replace function public.delete_feed_post(p_id uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.feed_posts where id = p_id and user_id = auth.uid();
$$;

revoke all on function public.share_feed_post(text, text, text[]) from public, anon;
revoke all on function public.feed_posts_list(int) from public, anon;
revoke all on function public.toggle_feed_like(uuid) from public, anon;
revoke all on function public.report_feed_post(uuid, text) from public, anon;
revoke all on function public.delete_feed_post(uuid) from public, anon;
grant execute on function public.share_feed_post(text, text, text[]) to authenticated;
grant execute on function public.feed_posts_list(int) to authenticated;
grant execute on function public.toggle_feed_like(uuid) to authenticated;
grant execute on function public.report_feed_post(uuid, text) to authenticated;
grant execute on function public.delete_feed_post(uuid) to authenticated;

-- ---------- 2. Instagram sources chosen by the Caravan team ----------
-- kind 'ig_account': a public Instagram Business or Creator username (e.g. a university, a cultural association).
-- kind 'ig_hashtag': a hashtag without '#'. Meta allows 30 different hashtags per 7 days, so keep this list short.
-- countries / schools / interests: who it's for (empty = everyone). Add rows in Table Editor.
create table if not exists public.feed_sources (
  id         bigint generated always as identity primary key,
  kind       text not null check (kind in ('ig_account', 'ig_hashtag')),
  value      text not null check (value ~ '^[A-Za-z0-9._]{1,60}$'),
  label      text not null default '',
  countries  text[] not null default '{}',
  schools    text[] not null default '{}',
  interests  text[] not null default '{}',
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  unique (kind, value)
);
alter table public.feed_sources enable row level security;   -- read only by the feed function (service role)

-- Featured posts (no Meta app needed): kind 'ig_post' with url = a public post/reel link, e.g.
--   insert into public.feed_sources (kind, url, label, countries) values ('ig_post', 'https://www.instagram.com/p/XXXXXXXXXXX/', 'Georgia Tech ISSS', '{India}');
-- The page shows it with Instagram's official embed. value is filled in from the link automatically.
alter table public.feed_sources add column if not exists url text;
alter table public.feed_sources drop constraint if exists feed_sources_value_check;
alter table public.feed_sources add constraint feed_sources_value_check check (value ~ '^[A-Za-z0-9._-]{1,60}$');
alter table public.feed_sources drop constraint if exists feed_sources_kind_check;
alter table public.feed_sources add constraint feed_sources_kind_check check (kind in ('ig_account', 'ig_hashtag', 'ig_post'));
alter table public.feed_sources drop constraint if exists feed_sources_url_check;
alter table public.feed_sources add constraint feed_sources_url_check
  check (kind <> 'ig_post' or url ~ '^https://(www\.)?instagram\.com/(p|reel|tv)/[A-Za-z0-9_-]{5,40}/?$');
create or replace function public.feed_sources_fill() returns trigger language plpgsql as $$
begin
  if new.kind = 'ig_post' then
    new.url := regexp_replace(btrim(coalesce(new.url, '')), '\?.*$', '');
    new.value := coalesce(substring(new.url from 'instagram\.com/(?:p|reel|tv)/([A-Za-z0-9_-]+)'), coalesce(new.value, ''));
  end if;
  return new;
end $$;
drop trigger if exists feed_sources_fill on public.feed_sources;
create trigger feed_sources_fill before insert or update on public.feed_sources for each row execute function public.feed_sources_fill();

-- ---------- 3. cache for the feed function ----------
create table if not exists public.feed_cache (
  key        text primary key,
  body       jsonb not null,
  fetched_at timestamptz not null default now()
);
alter table public.feed_cache enable row level security;      -- service role only
