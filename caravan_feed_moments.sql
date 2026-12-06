-- Caravan Pass 98: "Real moments" community feed (BeReal-style). Backward-compatible; existing rows keep working.
-- Adds: feed_posts.prompt_tag, per-post quick reactions (wave / miss / relate / welcome),
--       author identity fields in feed_checkins, prompt_tag + selfie photo role in feed_checkin_create,
--       community_pulse() with real counts only.

-- 1) Prompt / story tag on a post (e.g. "Closest thing to home food this week")
alter table public.feed_posts add column if not exists prompt_tag text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'feed_posts_prompt_tag_ck') then
    alter table public.feed_posts add constraint feed_posts_prompt_tag_ck check (prompt_tag is null or char_length(prompt_tag) <= 80);
  end if;
end $$;

-- 2) Quick reactions instead of likes. One row per member, post and reaction kind.
create table if not exists public.feed_post_reacts (
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('wave','miss','relate','welcome')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, kind)
);
alter table public.feed_post_reacts enable row level security;
drop policy if exists "own reacts read" on public.feed_post_reacts;
create policy "own reacts read" on public.feed_post_reacts for select to authenticated using (user_id = auth.uid());
-- writes only through toggle_post_react (security definer); counts only through feed_checkins

create or replace function public.toggle_post_react(p_post uuid, p_kind text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_kind not in ('wave','miss','relate','welcome') then raise exception 'bad_kind'; end if;
  if not exists (select 1 from public.feed_posts f where f.id = p_post and f.platform = 'caravan' and not f.hidden) then raise exception 'not_found'; end if;
  if exists (select 1 from public.feed_post_reacts r where r.post_id = p_post and r.user_id = me and r.kind = p_kind) then
    delete from public.feed_post_reacts r where r.post_id = p_post and r.user_id = me and r.kind = p_kind; return false;
  end if;
  insert into public.feed_post_reacts (post_id, user_id, kind) values (p_post, me, p_kind); return true;
end $$;
revoke all on function public.toggle_post_react(uuid, text) from public, anon;
grant execute on function public.toggle_post_react(uuid, text) to authenticated;

-- 3) Feed read: add the author's home country, campus, languages, arrival status, current city,
--    the prompt tag, and reaction counts (+ which ones I gave). Return type changes, so drop first.
drop function if exists public.feed_checkins(text, numeric, numeric, numeric, integer);
create function public.feed_checkins(p_scope text default 'all', p_lat numeric default null, p_lng numeric default null, p_miles numeric default 25, p_limit integer default 80)
returns table(id uuid, user_id uuid, author text, avatar_url text, kind text, body text, activity text, media jsonb, place_name text, neighborhood text, city text,
  lat_r numeric, lng_r numeric, visibility text, event_key text, event_title text, tags text[], created_at timestamptz,
  likes integer, liked boolean, comments integer, mine boolean, following boolean,
  home_country text, school text, languages text[], arrival_status text, current_city text, prompt_tag text, reacts jsonb, my_reacts text[])
language sql stable security definer set search_path to 'public' as $function$
  select f.id, f.user_id, trim(coalesce(pr.first_name, 'Caravan member') || ' ' || coalesce(left(pr.last_name, 1) || '.', '')), pr.avatar_url,
    f.kind, f.body, f.activity, f.media, f.place_name, f.neighborhood, f.city, f.lat_r, f.lng_r, f.visibility, f.event_key, f.event_title, f.tags, f.created_at,
    (select count(*)::int from public.feed_likes l where l.post_id = f.id),
    exists (select 1 from public.feed_likes l where l.post_id = f.id and l.user_id = auth.uid()),
    (select count(*)::int from public.feed_comments c where c.post_key = 'fp:' || f.id::text),
    f.user_id = auth.uid(),
    exists (select 1 from public.user_follows u where u.follower_id = auth.uid() and u.followee_id = f.user_id),
    pr.country, pr.school, pr.languages, pr.arrival_status, pr.current_city, f.prompt_tag,
    coalesce((select jsonb_object_agg(k, n) from (select r.kind k, count(*)::int n from public.feed_post_reacts r where r.post_id = f.id group by r.kind) x), '{}'::jsonb),
    coalesce((select array_agg(r.kind) from public.feed_post_reacts r where r.post_id = f.id and r.user_id = auth.uid()), '{}')
  from public.feed_posts f left join public.profiles pr on pr.id = f.user_id
  where f.platform = 'caravan' and not f.hidden and auth.uid() is not null
    and (f.visibility = 'everyone' or f.user_id = auth.uid() or exists (select 1 from public.user_follows u where u.follower_id = auth.uid() and u.followee_id = f.user_id))
    and (p_scope <> 'following' or f.user_id = auth.uid() or exists (select 1 from public.user_follows u where u.follower_id = auth.uid() and u.followee_id = f.user_id))
    and (p_scope <> 'nearby' or (p_lat is not null and f.lat_r is not null
      and f.lat_r between p_lat - p_miles/69.0 and p_lat + p_miles/69.0
      and f.lng_r between p_lng - p_miles/(69.0*cos(radians(p_lat))) and p_lng + p_miles/(69.0*cos(radians(p_lat)))))
  order by f.created_at desc limit least(greatest(p_limit, 1), 200) $function$;
revoke all on function public.feed_checkins(text, numeric, numeric, numeric, integer) from public, anon;
grant execute on function public.feed_checkins(text, numeric, numeric, numeric, integer) to authenticated;

-- 4) Post create: same rules as before, plus prompt_tag and an optional selfie photo (media item role 'selfie').
create or replace function public.feed_checkin_create(p jsonb)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare me uuid := auth.uid(); k text := coalesce(p->>'kind','photo'); prec text := coalesce(p->>'precision','venue');
  la numeric := nullif(p->>'lat','')::numeric; lo numeric := nullif(p->>'lng','')::numeric; m jsonb := coalesce(p->'media','[]'::jsonb);
  recent int; v_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if k not in ('checkin','photo','event','tip') then raise exception 'bad_kind'; end if;
  if jsonb_typeof(m) <> 'array' or jsonb_array_length(m) > 4 then raise exception 'bad_media'; end if;
  if exists (select 1 from jsonb_array_elements(m) e where (e->>'url') !~ '^https://javznbuiujiywzavssiw\.supabase\.co/storage/v1/object/public/feed-media/') then raise exception 'bad_media'; end if;
  if exists (select 1 from jsonb_array_elements(m) e where coalesce(e->>'role','main') not in ('main','selfie')) then raise exception 'bad_media'; end if;
  if (select count(*) from jsonb_array_elements(m) e where e->>'role' = 'selfie') > 1 then raise exception 'bad_media'; end if;
  if char_length(coalesce(p->>'body','')) > 600 then raise exception 'too_long'; end if;
  if coalesce(p->>'body','') ~* '(https?://|www\.)' then raise exception 'no_links'; end if;
  if k = 'checkin' and coalesce(p->>'place_name','') = '' and coalesce(p->>'city','') = '' then raise exception 'need_place'; end if;
  if k = 'photo' and jsonb_array_length(m) = 0 then raise exception 'need_photo'; end if;
  if k <> 'checkin' and k <> 'photo' and coalesce(btrim(p->>'body'),'') = '' and coalesce(p->>'event_key','') = '' then raise exception 'empty'; end if;
  select count(*) into recent from public.feed_posts where user_id = me and created_at > now() - interval '1 day';
  if recent >= 30 then raise exception 'too_many_today'; end if;
  if prec = 'city' then la := round(la, 1); lo := round(lo, 1); end if;
  insert into public.feed_posts (user_id, url, platform, caption, tags, kind, body, activity, media, place_name, neighborhood, city, precision, lat_r, lng_r, visibility, event_key, event_title, prompt_tag)
  values (me, '', 'caravan', left(coalesce(p->>'body',''), 600),
    coalesce((select array_agg(left(t, 30)) from (select jsonb_array_elements_text(coalesce(p->'tags','[]'::jsonb)) t limit 6) x), '{}'),
    k, nullif(btrim(p->>'body'),''), nullif(p->>'activity',''), m,
    case when prec = 'city' then null else left(nullif(p->>'place_name',''), 120) end,
    case when prec = 'city' then null else left(nullif(p->>'neighborhood',''), 80) end,
    left(nullif(p->>'city',''), 80), prec, round(la, 3), round(lo, 3),
    case when p->>'visibility' = 'followers' then 'followers' else 'everyone' end,
    left(nullif(p->>'event_key',''), 200), left(nullif(p->>'event_title',''), 200),
    left(nullif(btrim(p->>'prompt_tag'),''), 80))
  returning id into v_id;
  return v_id;
end $function$;
revoke all on function public.feed_checkin_create(jsonb) from public, anon;
grant execute on function public.feed_checkin_create(jsonb) to authenticated;

-- 5) Community pulse: real numbers only, from members who chose to show in Community. No names, counts only.
create or replace function public.community_pulse()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'members',   (select count(*) from public.profiles where show_in_community),
    'countries', (select count(distinct country) from public.profiles where show_in_community and coalesce(country,'') <> ''),
    'active_today', (select count(distinct x.u) from (
        select id u from public.profiles where show_in_community and rtc_seen_at > now() - interval '1 day'
        union select user_id from public.feed_posts where platform = 'caravan' and created_at > now() - interval '1 day') x),
    'new_in_town', (select count(*) from public.profiles where show_in_community and arrival_status = 'incoming'),
    'top', coalesce((select jsonb_agg(jsonb_build_object('country', c, 'n', n) order by n desc) from (
        select country c, count(*)::int n from public.profiles where show_in_community and coalesce(country,'') <> ''
        group by country order by count(*) desc limit 24) t), '[]'::jsonb));
$$;
revoke all on function public.community_pulse() from public, anon;
grant execute on function public.community_pulse() to authenticated;
