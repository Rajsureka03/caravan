-- 241_originals.sql  (Pass 241, Dec 8, 2026, Raj): Caravan Originals in the Feed
-- Design: Claude Doc "Caravan Feed: 3D Comedy Shorts System". Run once in Supabase → SQL editor. Safe to run again.
-- An Original is an existing video post in feed_posts (posted by a Caravan team account) that the team marks with a
-- series, episode, ending and optional feature bridge. Members react ("Did this happen to you?"), ask to be reminded
-- about the next episode in a series, and the team reads per-episode numbers (originals_stats) to write the next batch.

-- 1) notification type for "a new episode is out"
alter table public.system_notifications drop constraint if exists system_notifications_type_check;
alter table public.system_notifications add constraint system_notifications_type_check check (type = any (array[
  'incoming_call','scheduled_meeting','reminder','connection_request','connection_accepted',
  'event_registered','job_applied','price_drop','bid','counter','offer_accepted','offer_declined','original_new']));

-- 1b) watch events for Originals go through the existing feed_log_interaction (feed_item_id 'og:<post id>')
alter table public.user_feed_interactions drop constraint if exists user_feed_interactions_action_check;
alter table public.user_feed_interactions add constraint user_feed_interactions_action_check check (action = any (array[
  'view','dwell','like','save','share','dismiss','mute_topic','more_like','less_like',
  'og_view','og_3s','og_complete','og_loop','og_share','og_chip','og_remind','og_next']));

-- 2) tables
create table if not exists public.originals (
  post_id    uuid primary key references public.feed_posts(id) on delete cascade,
  series     text not null check (series in ('culture_gap','vale_rants','final_boss','calling_home','other')),
  episode    int  not null check (episode between 1 and 999),
  title      text not null check (char_length(title) between 1 and 80),
  ending     text not null check (ending in ('twist','callback','bridge')),
  bridge     text check (bridge in ('deals','market','subleases','events')),
  part2_at   timestamptz,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  check ((ending = 'bridge') = (bridge is not null))
);
create unique index if not exists originals_series_ep on public.originals (series, episode);
alter table public.originals enable row level security;
drop policy if exists "originals readable" on public.originals;
create policy "originals readable" on public.originals for select using (true);

create table if not exists public.original_reacts (
  post_id    uuid not null references public.originals(post_id) on delete cascade,
  user_id    uuid not null default auth.uid(),
  choice     text not null check (choice in ('every','once','never')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.original_reacts enable row level security;
drop policy if exists "own original reacts" on public.original_reacts;
create policy "own original reacts" on public.original_reacts for select using (user_id = auth.uid());

create table if not exists public.original_reminders (
  series     text not null,
  user_id    uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (series, user_id)
);
alter table public.original_reminders enable row level security;
drop policy if exists "own original reminders" on public.original_reminders;
create policy "own original reminders" on public.original_reminders for select using (user_id = auth.uid());

-- 3) read: every Original whose post is visible, newest first, with its video and the caller's own state
create or replace function public.originals_list()
returns table(post_id uuid, series text, episode int, title text, ending text, bridge text, part2_at timestamptz, created_at timestamptz,
              media jsonb, caption text, my_choice text, reminded boolean)
language sql stable security definer set search_path = public as $$
  select o.post_id, o.series, o.episode, o.title, o.ending, o.bridge, o.part2_at, o.created_at,
         f.media, coalesce(f.body, f.caption, ''),
         (select r.choice from original_reacts r where r.post_id = o.post_id and r.user_id = auth.uid()),
         exists (select 1 from original_reminders m where m.series = o.series and m.user_id = auth.uid())
  from originals o join feed_posts f on f.id = o.post_id
  where not f.hidden and f.visibility = 'everyone' and public.feed_media_ok(f.media)
    and f.media->0->>'type' = 'video'
  order by o.created_at desc
  limit 120;
$$;

-- 4) team: mark / update / remove an Original (only Caravan team accounts, only on their own team's video posts)
create or replace function public.original_mark(p_post uuid, p_series text, p_episode int, p_title text, p_ending text, p_bridge text default null, p_part2_at timestamptz default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not public.is_caravan_team() then raise exception 'not_team'; end if;
  if not exists (select 1 from feed_posts f where f.id = p_post and not f.hidden and f.media->0->>'type' = 'video'
                 and exists (select 1 from caravan_team t where t.user_id = f.user_id)) then raise exception 'not_team_video'; end if;
  insert into originals (post_id, series, episode, title, ending, bridge, part2_at)
  values (p_post, p_series, p_episode, left(trim(p_title), 80), p_ending, case when p_ending = 'bridge' then p_bridge end, p_part2_at)
  on conflict (post_id) do update set series = excluded.series, episode = excluded.episode, title = excluded.title,
    ending = excluded.ending, bridge = excluded.bridge, part2_at = excluded.part2_at;
end $$;

create or replace function public.original_unmark(p_post uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_caravan_team() then raise exception 'not_team'; end if;
  delete from originals where post_id = p_post;
end $$;

-- 5) members: "Did this happen to you?" → returns the split for that episode
create or replace function public.original_react(p_post uuid, p_choice text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_choice not in ('every','once','never') then raise exception 'bad_choice'; end if;
  if not exists (select 1 from originals where post_id = p_post) then raise exception 'not_found'; end if;
  insert into original_reacts (post_id, user_id, choice) values (p_post, auth.uid(), p_choice)
  on conflict (post_id, user_id) do update set choice = excluded.choice, created_at = now();
  select jsonb_build_object('every', count(*) filter (where choice = 'every'), 'once', count(*) filter (where choice = 'once'),
                            'never', count(*) filter (where choice = 'never'), 'total', count(*))
    into v from original_reacts where post_id = p_post;
  return v;
end $$;

create or replace function public.original_split(p_post uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('every', count(*) filter (where choice = 'every'), 'once', count(*) filter (where choice = 'once'),
                            'never', count(*) filter (where choice = 'never'), 'total', count(*))
  from original_reacts where post_id = p_post;
$$;

-- 6) members: remind me when the next episode of a series is out (one-shot: cleared once it fires)
create or replace function public.original_remind(p_series text, p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_series not in ('culture_gap','vale_rants','final_boss','calling_home','other') then raise exception 'bad_series'; end if;
  if p_on then
    if (select count(*) from original_reminders where user_id = auth.uid()) >= 20 then raise exception 'too_many'; end if;
    insert into original_reminders (series, user_id) values (p_series, auth.uid()) on conflict do nothing;
  else
    delete from original_reminders where series = p_series and user_id = auth.uid();
  end if;
  return p_on;
end $$;

create or replace function public.original_notify_new()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into system_notifications (user_id, sender_id, type, payload)
  select m.user_id, null, 'original_new',
         jsonb_build_object('post_id', new.post_id, 'series', new.series, 'episode', new.episode, 'title', new.title)
  from original_reminders m where m.series = new.series;
  delete from original_reminders where series = new.series;
  return new;
end $$;
drop trigger if exists originals_notify on public.originals;
create trigger originals_notify after insert on public.originals for each row execute function public.original_notify_new();

-- 7) team: per-episode numbers ('dwell' rows hold how long someone watched before leaving an episode early → median exit second)
-- per-episode numbers for the iteration playbook (from user_feed_interactions, feed_item_id = 'og:<post id>')
create or replace function public.originals_stats(p_days int default 30)
returns table(post_id uuid, series text, episode int, title text, ending text, viewers int, hold3 int, completes int, plays int,
              reacts int, every_time int, shares int, chips int, reminds int, median_exit_s numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_caravan_team() then raise exception 'not_team'; end if;
  return query
  with i as (
    select substring(feed_item_id from 4)::uuid as pid, user_id, action, dwell_ms
    from user_feed_interactions
    where feed_item_id like 'og:%' and created_at > now() - make_interval(days => least(greatest(p_days, 1), 365))
      and substring(feed_item_id from 4) ~ '^[0-9a-f-]{36}$'
  )
  select o.post_id, o.series, o.episode, o.title, o.ending,
    (select count(distinct user_id) from i where i.pid = o.post_id and action = 'og_view')::int,
    (select count(distinct user_id) from i where i.pid = o.post_id and action = 'og_3s')::int,
    (select count(distinct user_id) from i where i.pid = o.post_id and action = 'og_complete')::int,
    (select count(*) from i where i.pid = o.post_id and action in ('og_view','og_loop'))::int,
    (select count(*) from original_reacts r where r.post_id = o.post_id)::int,
    (select count(*) from original_reacts r where r.post_id = o.post_id and r.choice = 'every')::int,
    (select count(*) from i where i.pid = o.post_id and action = 'og_share')::int,
    (select count(*) from i where i.pid = o.post_id and action = 'og_chip')::int,
    (select count(*) from i where i.pid = o.post_id and action = 'og_remind')::int,
    (select round((percentile_cont(0.5) within group (order by dwell_ms) / 1000.0)::numeric, 1) from i where i.pid = o.post_id and action = 'dwell' and dwell_ms is not null)
  from originals o
  order by o.created_at desc;
end $$;

grant execute on function public.originals_list(), public.original_split(uuid) to anon, authenticated;
grant execute on function public.original_mark(uuid,text,int,text,text,text,timestamptz), public.original_unmark(uuid),
  public.original_react(uuid,text), public.original_remind(text,boolean), public.originals_stats(int) to authenticated;
revoke execute on function public.original_notify_new() from public, anon, authenticated;
