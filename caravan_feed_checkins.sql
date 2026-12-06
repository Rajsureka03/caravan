-- caravan_feed_checkins.sql (Dec 3, 2026, Raj): Feed overhaul — check-ins, photo moments, event cards, local tips.
-- Reuses feed_posts (extended), feed_likes + toggle_feed_like, feed_comments + feed_comment_add (replies via parent_id),
-- feed_reactions kind 'save' (bookmarks). Adds follows, a feed-media bucket, and RPCs for create / list / follow.
-- Locations are rounded to 3 decimals (~100 m) and snapped to public venues or the city; never a home address.

alter table public.feed_posts
  alter column url set default '', alter column platform set default 'caravan',
  add column if not exists kind text not null default 'photo',
  add column if not exists body text,
  add column if not exists activity text,
  add column if not exists media jsonb not null default '[]'::jsonb,
  add column if not exists place_name text,
  add column if not exists neighborhood text,
  add column if not exists city text,
  add column if not exists precision text not null default 'venue',
  add column if not exists lat_r numeric(6,3),
  add column if not exists lng_r numeric(6,3),
  add column if not exists visibility text not null default 'everyone',
  add column if not exists event_key text,
  add column if not exists event_title text;
alter table public.feed_posts drop constraint if exists feed_posts_kind_ck;
alter table public.feed_posts add constraint feed_posts_kind_ck check (kind in ('checkin','photo','event','tip') or platform <> 'caravan');
alter table public.feed_posts drop constraint if exists feed_posts_fields_ck;
alter table public.feed_posts add constraint feed_posts_fields_ck check (
  (body is null or char_length(body) <= 600) and (activity is null or activity in ('exploring','networking','food','weekend','fitness','arts'))
  and precision in ('venue','city') and visibility in ('everyone','followers') and jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 4
  and (place_name is null or char_length(place_name) <= 120) and (city is null or char_length(city) <= 80) and (neighborhood is null or char_length(neighborhood) <= 80));
create index if not exists feed_posts_geo on public.feed_posts (lat_r, lng_r) where not hidden;
create index if not exists feed_posts_new on public.feed_posts (created_at desc) where not hidden;

create table if not exists public.user_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  followee_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id), check (follower_id <> followee_id));
alter table public.user_follows enable row level security;
drop policy if exists "follows readable by members" on public.user_follows;
create policy "follows readable by members" on public.user_follows for select to authenticated using (true);
drop policy if exists "follow as yourself" on public.user_follows;
create policy "follow as yourself" on public.user_follows for insert to authenticated with check (follower_id = (select auth.uid()));
drop policy if exists "unfollow as yourself" on public.user_follows;
create policy "unfollow as yourself" on public.user_follows for delete to authenticated using (follower_id = (select auth.uid()));

-- who can read a post directly: everyone-visible posts, your own, or followers-only posts of people you follow
drop policy if exists "feed posts visible" on public.feed_posts;
create policy "feed posts visible" on public.feed_posts for select to authenticated using (
  not hidden and (visibility = 'everyone' or user_id = (select auth.uid())
    or exists (select 1 from public.user_follows f where f.followee_id = feed_posts.user_id and f.follower_id = (select auth.uid()))));

-- create a post (any signed-in member; no school-email check)
create or replace function public.feed_checkin_create(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k text := coalesce(p->>'kind','photo'); prec text := coalesce(p->>'precision','venue');
  la numeric := nullif(p->>'lat','')::numeric; lo numeric := nullif(p->>'lng','')::numeric; m jsonb := coalesce(p->'media','[]'::jsonb);
  recent int; v_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if k not in ('checkin','photo','event','tip') then raise exception 'bad_kind'; end if;
  if jsonb_typeof(m) <> 'array' or jsonb_array_length(m) > 4 then raise exception 'bad_media'; end if;
  if exists (select 1 from jsonb_array_elements(m) e where (e->>'url') !~ '^https://javznbuiujiywzavssiw\.supabase\.co/storage/v1/object/public/feed-media/') then raise exception 'bad_media'; end if;
  if char_length(coalesce(p->>'body','')) > 600 then raise exception 'too_long'; end if;
  if coalesce(p->>'body','') ~* '(https?://|www\.)' then raise exception 'no_links'; end if;
  if k = 'checkin' and coalesce(p->>'place_name','') = '' and coalesce(p->>'city','') = '' then raise exception 'need_place'; end if;
  if k = 'photo' and jsonb_array_length(m) = 0 then raise exception 'need_photo'; end if;
  if k <> 'checkin' and k <> 'photo' and coalesce(btrim(p->>'body'),'') = '' and coalesce(p->>'event_key','') = '' then raise exception 'empty'; end if;
  select count(*) into recent from public.feed_posts where user_id = me and created_at > now() - interval '1 day';
  if recent >= 30 then raise exception 'too_many_today'; end if;
  if prec = 'city' then la := round(la, 1); lo := round(lo, 1); end if;   -- city only: ~7 mi grid
  insert into public.feed_posts (user_id, url, platform, caption, tags, kind, body, activity, media, place_name, neighborhood, city, precision, lat_r, lng_r, visibility, event_key, event_title)
  values (me, '', 'caravan', left(coalesce(p->>'body',''), 600),
    coalesce((select array_agg(left(t, 30)) from (select jsonb_array_elements_text(coalesce(p->'tags','[]'::jsonb)) t limit 6) x), '{}'),
    k, nullif(btrim(p->>'body'),''), nullif(p->>'activity',''), m,
    case when prec = 'city' then null else left(nullif(p->>'place_name',''), 120) end,
    case when prec = 'city' then null else left(nullif(p->>'neighborhood',''), 80) end,
    left(nullif(p->>'city',''), 80), prec, round(la, 3), round(lo, 3),
    case when p->>'visibility' = 'followers' then 'followers' else 'everyone' end,
    left(nullif(p->>'event_key',''), 200), left(nullif(p->>'event_title',''), 200))
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.feed_checkin_create(jsonb) from public, anon;
grant execute on function public.feed_checkin_create(jsonb) to authenticated;

-- list posts: scope 'all' | 'following' | 'nearby' (within p_miles of p_lat/p_lng); visibility enforced here
create or replace function public.feed_checkins(p_scope text default 'all', p_lat numeric default null, p_lng numeric default null, p_miles numeric default 25, p_limit int default 80)
returns table (id uuid, user_id uuid, author text, avatar_url text, kind text, body text, activity text, media jsonb, place_name text, neighborhood text, city text,
  lat_r numeric, lng_r numeric, visibility text, event_key text, event_title text, tags text[], created_at timestamptz,
  likes int, liked boolean, comments int, mine boolean, following boolean)
language sql stable security definer set search_path = public as $$
  select f.id, f.user_id, trim(coalesce(pr.first_name, 'Caravan member') || ' ' || coalesce(left(pr.last_name, 1) || '.', '')), pr.avatar_url,
    f.kind, f.body, f.activity, f.media, f.place_name, f.neighborhood, f.city, f.lat_r, f.lng_r, f.visibility, f.event_key, f.event_title, f.tags, f.created_at,
    (select count(*)::int from public.feed_likes l where l.post_id = f.id),
    exists (select 1 from public.feed_likes l where l.post_id = f.id and l.user_id = auth.uid()),
    (select count(*)::int from public.feed_comments c where c.post_key = 'fp:' || f.id::text),
    f.user_id = auth.uid(),
    exists (select 1 from public.user_follows u where u.follower_id = auth.uid() and u.followee_id = f.user_id)
  from public.feed_posts f left join public.profiles pr on pr.id = f.user_id
  where f.platform = 'caravan' and not f.hidden and auth.uid() is not null
    and (f.visibility = 'everyone' or f.user_id = auth.uid() or exists (select 1 from public.user_follows u where u.follower_id = auth.uid() and u.followee_id = f.user_id))
    and (p_scope <> 'following' or f.user_id = auth.uid() or exists (select 1 from public.user_follows u where u.follower_id = auth.uid() and u.followee_id = f.user_id))
    and (p_scope <> 'nearby' or (p_lat is not null and f.lat_r is not null
      and f.lat_r between p_lat - p_miles/69.0 and p_lat + p_miles/69.0
      and f.lng_r between p_lng - p_miles/(69.0*cos(radians(p_lat))) and p_lng + p_miles/(69.0*cos(radians(p_lat)))))
  order by f.created_at desc limit least(greatest(p_limit, 1), 200) $$;
revoke all on function public.feed_checkins(text, numeric, numeric, numeric, int) from public, anon;
grant execute on function public.feed_checkins(text, numeric, numeric, numeric, int) to authenticated;

create or replace function public.toggle_follow(p_user uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_user is null or p_user = me then raise exception 'bad_user'; end if;
  if exists (select 1 from public.user_follows where follower_id = me and followee_id = p_user) then
    delete from public.user_follows where follower_id = me and followee_id = p_user; return false; end if;
  insert into public.user_follows (follower_id, followee_id) values (me, p_user) on conflict do nothing; return true;
end $$;
revoke all on function public.toggle_follow(uuid) from public, anon;
grant execute on function public.toggle_follow(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feed-media', 'feed-media', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists "feed media upload own folder" on storage.objects;
create policy "feed media upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'feed-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "feed media delete own" on storage.objects;
create policy "feed media delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'feed-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
