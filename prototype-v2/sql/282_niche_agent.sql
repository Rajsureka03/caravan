-- 282 — Niche content agent (Pass 282, Dec 10, 2026, Raj). Safe to run more than once.
-- 1) agent_settings.niche: the member's niche controls (source toggles, granularity, pause, pinned/hidden/renamed themes).
-- 2) niche_sources(): ONE call returning the signed-in member's own rows the niche agent reads. SECURITY INVOKER, so
--    row-level security still applies; every query is also pinned to auth.uid(). Private messages are never read.
--    Window: 180 days, capped per table. Exact addresses and coordinates are left out here (saved places come back
--    rounded to ~1 km); the agent's normalizer redacts text again before anything reaches a model.
alter table public.agent_settings add column if not exists niche jsonb not null default '{}'::jsonb;

create or replace function public.niche_sources()
returns jsonb language sql stable security invoker set search_path = public as $$
  with me as (select auth.uid() as uid), since as (select now() - interval '180 days' as ts)
  select case when (select uid from me) is null then null else jsonb_build_object(
    'feed_posts', coalesce((select jsonb_agg(x) from (select id, caption, body, tags, categories, kind, activity, place_name, neighborhood, city,
        round(lat_r::numeric, 2) as lat_r, round(lng_r::numeric, 2) as lng_r, event_key, event_title, created_at
      from feed_posts where user_id = (select uid from me) and created_at > (select ts from since) and coalesce(hidden, false) = false
      order by created_at desc limit 300) x), '[]'),
    'saved_places', coalesce((select jsonb_agg(x) from (select id, name, kind, round(lat::numeric, 2) as lat, round(lon::numeric, 2) as lon, created_at
      from saved_places where user_id = (select uid from me) order by created_at desc limit 200) x), '[]'),
    'place_reviews', coalesce((select jsonb_agg(x) from (select id, place_name, kind, tags, body, rating, created_at
      from place_reviews where user_id = (select uid from me) and coalesce(hidden, false) = false order by created_at desc limit 200) x), '[]'),
    'event_registrations', coalesce((select jsonb_agg(x) from (select event_key, title, starts_at, platform, source, external_registration_status, created_at
      from event_registrations where user_id = (select uid from me) and created_at > (select ts from since) order by created_at desc limit 300) x), '[]'),
    'threads', coalesce((select jsonb_agg(x) from (select t.id, t.title, t.body, t.tags, t.kind, t.folder, t.created_at,
        (select count(*) from thread_votes v where v.thread_id = t.id) as votes, (select count(*) from thread_replies r where r.thread_id = t.id) as replies
      from threads t where t.author_id = (select uid from me) and coalesce(t.hidden, false) = false and t.created_at > (select ts from since) order by t.created_at desc limit 200) x), '[]'),
    'thread_replies', coalesce((select jsonb_agg(x) from (select r.id, r.body, t.tags as thread_tags, t.title as thread_title, r.created_at,
        (select count(*) from thread_reply_votes v where v.reply_id = r.id) as votes
      from thread_replies r join threads t on t.id = r.thread_id where r.author_id = (select uid from me) and coalesce(r.hidden, false) = false and r.created_at > (select ts from since)
      order by r.created_at desc limit 300) x), '[]'),
    'thread_saves', coalesce((select jsonb_agg(x) from (select s.thread_id, t.title, t.tags, s.created_at
      from thread_saves s join threads t on t.id = s.thread_id where s.user_id = (select uid from me) order by s.created_at desc limit 200) x), '[]'),
    'class_posts', coalesce((select jsonb_agg(x) from (select id, title, body, course, kind, created_at
      from class_posts where author_id = (select uid from me) and coalesce(hidden, false) = false and created_at > (select ts from since) order by created_at desc limit 100) x), '[]'),
    'signals', coalesce((select jsonb_agg(x) from (select kind, entity_type, entity_id, features, created_at
      from agent_signals where user_id = (select uid from me) and entity_type in ('place', 'event', 'topic') and created_at > (select ts from since) order by created_at desc limit 500) x), '[]')
  ) end
$$;
revoke all on function public.niche_sources() from public, anon;
grant execute on function public.niche_sources() to authenticated;
