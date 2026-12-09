-- 243_originals_mateo_polls.sql  (Pass 243, Dec 9, 2026, Raj): Mateo series, "Say hi" bridge, per-episode polls
-- Design: Claude Doc "Caravan Originals: Mateo, Batch 1". Needs 241_originals.sql first. Run once in Supabase → SQL editor.
-- Safe to run again. Existing Originals keep the default poll ("Did this happen to you?" Every time / Once / Never).

-- 1) new series + new bridge
alter table public.originals drop constraint if exists originals_series_check;
alter table public.originals add constraint originals_series_check check (series in ('mateo','culture_gap','vale_rants','final_boss','calling_home','other'));
alter table public.originals drop constraint if exists originals_bridge_check;
alter table public.originals add constraint originals_bridge_check check (bridge in ('deals','market','subleases','events','connect'));

-- 2) per-episode poll: a question + 2–4 short options; empty = the default poll
alter table public.originals add column if not exists poll_q text;
alter table public.originals add column if not exists poll_opts text[];
create or replace function public.original_poll_ok(q text, opts text[]) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select (q is null and opts is null) or
         (char_length(q) between 3 and 90 and cardinality(opts) between 2 and 4
          and not exists (select 1 from unnest(opts) o where char_length(o) not between 1 and 40))
$$;
alter table public.originals drop constraint if exists originals_poll_check;
alter table public.originals add constraint originals_poll_check check (public.original_poll_ok(poll_q, poll_opts));
-- answers to a custom poll are stored as o0..o3 (the option's position)
alter table public.original_reacts drop constraint if exists original_reacts_choice_check;
alter table public.original_reacts add constraint original_reacts_choice_check check (choice in ('every','once','never','o0','o1','o2','o3'));

-- 3) read: same as before + the poll
drop function if exists public.originals_list();
create function public.originals_list()
returns table(post_id uuid, series text, episode int, title text, ending text, bridge text, part2_at timestamptz, created_at timestamptz,
              media jsonb, caption text, my_choice text, reminded boolean, poll_q text, poll_opts text[])
language sql stable security definer set search_path = public as $$
  select o.post_id, o.series, o.episode, o.title, o.ending, o.bridge, o.part2_at, o.created_at,
         f.media, coalesce(f.body, f.caption, ''),
         (select r.choice from original_reacts r where r.post_id = o.post_id and r.user_id = auth.uid()),
         exists (select 1 from original_reminders m where m.series = o.series and m.user_id = auth.uid()),
         o.poll_q, o.poll_opts
  from originals o join feed_posts f on f.id = o.post_id
  where not f.hidden and f.visibility = 'everyone' and public.feed_media_ok(f.media)
    and f.media->0->>'type' = 'video'
  order by o.created_at desc
  limit 120;
$$;

-- 4) team: mark with an optional poll (the old 7-argument version is replaced)
drop function if exists public.original_mark(uuid,text,int,text,text,text,timestamptz);
create or replace function public.original_mark(p_post uuid, p_series text, p_episode int, p_title text, p_ending text, p_bridge text default null,
                                                 p_part2_at timestamptz default null, p_poll_q text default null, p_poll_opts text[] default null)
returns void language plpgsql security definer set search_path = public as $$
declare q text := nullif(trim(coalesce(p_poll_q, '')), '');
        opts text[] := (select array_agg(left(trim(x), 40)) from unnest(coalesce(p_poll_opts, '{}')) x where trim(x) <> '');
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not public.is_caravan_team() then raise exception 'not_team'; end if;
  if not exists (select 1 from feed_posts f where f.id = p_post and not f.hidden and f.media->0->>'type' = 'video'
                 and exists (select 1 from caravan_team t where t.user_id = f.user_id)) then raise exception 'not_team_video'; end if;
  if q is null or coalesce(cardinality(opts), 0) < 2 then q := null; opts := null; end if;
  if q is not null and cardinality(opts) > 4 then raise exception 'too_many_options'; end if;
  insert into originals (post_id, series, episode, title, ending, bridge, part2_at, poll_q, poll_opts)
  values (p_post, p_series, p_episode, left(trim(p_title), 80), p_ending, case when p_ending = 'bridge' then p_bridge end, p_part2_at, left(q, 90), opts)
  on conflict (post_id) do update set series = excluded.series, episode = excluded.episode, title = excluded.title,
    ending = excluded.ending, bridge = excluded.bridge, part2_at = excluded.part2_at, poll_q = excluded.poll_q, poll_opts = excluded.poll_opts;
  -- a changed poll starts fresh: answers to the old options no longer mean the same thing
  delete from original_reacts r where r.post_id = p_post and (
    (q is null and r.choice like 'o%') or (q is not null and r.choice <> all (array(select 'o' || g from generate_series(0, cardinality(opts) - 1) g))));
end $$;

-- 5) members: answer the episode's poll → the split, one count per answer
create or replace function public.original_react(p_post uuid, p_choice text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select cardinality(poll_opts) into n from originals where post_id = p_post;
  if not found then raise exception 'not_found'; end if;
  if n is null and p_choice not in ('every','once','never') then raise exception 'bad_choice'; end if;
  if n is not null and p_choice <> all (array(select 'o' || g from generate_series(0, n - 1) g)) then raise exception 'bad_choice'; end if;
  insert into original_reacts (post_id, user_id, choice) values (p_post, auth.uid(), p_choice)
  on conflict (post_id, user_id) do update set choice = excluded.choice, created_at = now();
  return public.original_split(p_post);
end $$;

create or replace function public.original_split(p_post uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(choice, c), '{}'::jsonb) || jsonb_build_object('total', coalesce(sum(c), 0))
  from (select choice, count(*)::int c from original_reacts where post_id = p_post group by choice) t;
$$;

-- 6) reminders accept the new series
create or replace function public.original_remind(p_series text, p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_series not in ('mateo','culture_gap','vale_rants','final_boss','calling_home','other') then raise exception 'bad_series'; end if;
  if p_on then
    if (select count(*) from original_reminders where user_id = auth.uid()) >= 20 then raise exception 'too_many'; end if;
    insert into original_reminders (series, user_id) values (p_series, auth.uid()) on conflict do nothing;
  else
    delete from original_reminders where series = p_series and user_id = auth.uid();
  end if;
  return p_on;
end $$;

grant execute on function public.originals_list(), public.original_split(uuid) to anon, authenticated;
grant execute on function public.original_mark(uuid,text,int,text,text,text,timestamptz,text,text[]), public.original_react(uuid,text),
  public.original_remind(text,boolean) to authenticated;
