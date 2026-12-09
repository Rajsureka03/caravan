-- 233_feed_network.sql  (Pass 233, Dec 8, 2026, Raj): the Feed ranks your network first.
-- Run once in Supabase → SQL editor. Safe to run again.
-- feed_network_graph(authors) tells the signed-in member, for each author in their Feed: mutual connection, follow,
-- 2nd- or 3rd-degree (through which of their connections), how close they are, and whether either side blocked the
-- other. It also lists posts that one of the member's connections reacted to (the 3rd-degree gate).
-- Only connections (friendships) count as graph distance; follows never do. Walks at most 300 connections per hop.
create or replace function public.feed_network_graph(p_authors uuid[])
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); res jsonb;
begin
  if me is null then return jsonb_build_object('authors', '[]'::jsonb, 'engaged', '[]'::jsonb); end if;
  with cand as (select distinct unnest(coalesce(p_authors, '{}'::uuid[])) as a limit 500),
  fr as (select user_a as u, user_b as v from public.friendships union all select user_b, user_a from public.friendships),
  d1 as (select v as u from fr where u = me limit 300),
  d2 as (select distinct on (f.v) f.v as u, f.u as bridge from fr f join d1 on d1.u = f.u
         where f.v <> me and f.v not in (select u from d1) limit 3000),
  d3 as (select distinct on (f.v) f.v as u, d2.bridge from fr f join d2 on d2.u = f.u
         where f.v in (select a from cand) and f.v <> me and f.v not in (select u from d1) and f.v not in (select u from d2)),
  act as (   -- two-way activity in the last 60 days, for closeness
    select x.who, count(*) n from (
      select p.user_id who from public.feed_post_reacts r join public.feed_posts p on p.id = r.post_id where r.user_id = me and r.created_at > now() - interval '60 days'
      union all
      select r.user_id from public.feed_post_reacts r join public.feed_posts p on p.id = r.post_id where p.user_id = me and r.created_at > now() - interval '60 days'
    ) x group by x.who),
  rw as (
    select c.a as author,
      case when c.a = me then 'self'
           when exists (select 1 from d1 where d1.u = c.a) then 'mutual'
           when exists (select 1 from public.user_follows f where f.follower_id = me and f.followee_id = c.a) then 'follow'
           when exists (select 1 from d2 where d2.u = c.a) then 'second'
           when exists (select 1 from d3 where d3.u = c.a) then 'third' else 'none' end as tier,
      coalesce((select bridge from d2 where d2.u = c.a), (select bridge from d3 where d3.u = c.a)) as bridge,
      least(1.6, 0.8 + 0.1 * coalesce((select n from act where act.who = c.a), 0)) as closeness,
      exists (select 1 from public.user_blocks b where (b.blocker = me and b.blocked = c.a) or (b.blocker = c.a and b.blocked = me))
        or exists (select 1 from public.connection_hidden h where h.user_id = me and h.hidden_id = c.a) as blocked
    from cand c)
  select jsonb_build_object(
    'authors', coalesce((select jsonb_agg(jsonb_build_object('author', r.author, 'tier', r.tier, 'closeness', r.closeness, 'blocked', r.blocked,
                 'bridge', case when r.bridge is null then null else trim(coalesce(pr.first_name, 'a connection') || ' ' || coalesce(left(pr.last_name, 1) || '.', '')) end))
               from rw r left join public.profiles pr on pr.id = r.bridge), '[]'::jsonb),
    'engaged', coalesce((select jsonb_agg(distinct r.post_id) from public.feed_post_reacts r
               where r.user_id in (select u from d1) and r.created_at > now() - interval '14 days'), '[]'::jsonb))
  into res;
  return res;
end $$;
revoke all on function public.feed_network_graph(uuid[]) from public, anon;
grant execute on function public.feed_network_graph(uuid[]) to authenticated;
