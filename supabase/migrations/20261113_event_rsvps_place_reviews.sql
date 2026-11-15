-- Caravan (Nov 13, 2026): event RSVPs with a "going" count (caravan-events.js) and student reviews of restaurants, cafés,
-- bars and clubs near campus (caravan-places.js, Marketplace → Food & nightlife).
-- New tables only; nothing existing is changed. Row-level security is on and there are NO table policies: every read and
-- write goes through the security-definer functions below (same pattern as 20261112_threads.sql).
-- Who can do what:
--   RSVP / un-RSVP, see counts:      any signed-in student
--   read reviews, report a review:   signed-in students; reviews are scoped to the student's profile school (school_unitid)
--   write a review:                  verified students (current or incoming) of that school, one review per place, editable
--   delete a review:                 its author, or the Caravan team (caravan_team)
-- A review with 3 or more reports is hidden automatically until the team looks at it.

-- ---------- event RSVPs ----------
create table if not exists public.event_rsvps (
  event_id text not null check (char_length(event_id) between 1 and 200),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.event_rsvps enable row level security;

-- Going / not going. Returns the event's new count.
create or replace function public.event_rsvp_set(p_event text, p_on boolean) returns integer
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n integer;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_event is null or char_length(p_event) < 1 or char_length(p_event) > 200 then raise exception 'bad_event'; end if;
  if p_on then
    insert into public.event_rsvps (event_id, user_id) values (p_event, me) on conflict do nothing;
  else
    delete from public.event_rsvps where event_id = p_event and user_id = me;
  end if;
  select count(*) into n from public.event_rsvps where event_id = p_event;
  return n;
end $$;

-- Counts for the events on screen (max 500 ids) and which of them the caller is going to.
create or replace function public.event_rsvp_counts(p_events text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); ids text[];
begin
  if me is null then raise exception 'not_signed_in'; end if;
  ids := coalesce(p_events[1:500], '{}');
  return jsonb_build_object(
    'counts', coalesce((select jsonb_object_agg(event_id, n) from (select event_id, count(*) n from public.event_rsvps where event_id = any(ids) group by event_id) c), '{}'::jsonb),
    'mine', coalesce((select jsonb_agg(event_id) from public.event_rsvps where user_id = me), '[]'::jsonb));
end $$;

-- ---------- place reviews ----------
create table if not exists public.place_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  school_unitid integer not null,
  place_key text not null check (char_length(place_key) between 1 and 160),
  place_name text not null check (char_length(place_name) between 2 and 120),
  kind text not null check (kind in ('restaurant', 'cafe', 'bar', 'club', 'dessert', 'grocery')),
  address text not null default '' check (char_length(address) <= 200),
  rating smallint not null check (rating between 1 and 5),
  price smallint check (price between 1 and 3),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  body text not null check (char_length(body) between 20 and 1200),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, school_unitid, place_key)
);
create index if not exists place_reviews_school on public.place_reviews (school_unitid, place_key);
create table if not exists public.place_review_reports (
  review_id uuid not null references public.place_reviews(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);
alter table public.place_reviews enable row level security;
alter table public.place_review_reports enable row level security;

create or replace function public.places_school() returns integer language sql stable security definer set search_path = public as $$
  select school_unitid from public.profiles where id = auth.uid();
$$;
create or replace function public.places_can_post() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.segment in ('current', 'incoming')
                 and p.verified_school_unitid is not null and p.verified_school_unitid = p.school_unitid);
$$;
create or replace function public.places_is_team() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.caravan_team where user_id = auth.uid());
$$;

-- Reviews at the caller's school. Author shown as first name + last initial (and country, when the profile has one).
create or replace function public.place_reviews_list(p_limit integer default 1000) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); sch integer := public.places_school();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if sch is null then return jsonb_build_object('reviews', '[]'::jsonb, 'can_post', false); end if;
  return jsonb_build_object('can_post', public.places_can_post(), 'reviews', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'place_key', r.place_key, 'place_name', r.place_name, 'kind', r.kind, 'address', r.address,
      'rating', r.rating, 'price', r.price, 'tags', r.tags, 'body', r.body, 'created_at', r.created_at, 'updated_at', r.updated_at,
      'mine', r.user_id = me,
      'author', (select trim(coalesce(p.first_name, '') || ' ' || left(coalesce(p.last_name, ''), 1) || case when coalesce(p.last_name, '') <> '' then '.' else '' end) from public.profiles p where p.id = r.user_id),
      'country', (select coalesce(p.country, '') from public.profiles p where p.id = r.user_id))
      order by r.created_at desc)
    from (select * from public.place_reviews r0
          where r0.school_unitid = sch and not r0.hidden
            and (select count(*) from public.place_review_reports x where x.review_id = r0.id) < 3
          order by r0.created_at desc limit least(greatest(coalesce(p_limit, 1000), 1), 2000)) r), '[]'::jsonb));
end $$;

-- Write or update the caller's review of a place.
create or replace function public.place_review_upsert(p_place_name text, p_kind text, p_address text, p_rating integer, p_price integer, p_tags text[], p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sch integer := public.places_school(); k text; rid uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.places_can_post() then raise exception 'not_verified'; end if;
  k := trim(both '-' from regexp_replace(lower(trim(coalesce(p_place_name, ''))), '[^a-z0-9]+', '-', 'g'));
  if char_length(k) < 1 then raise exception 'bad_place'; end if;
  insert into public.place_reviews (user_id, school_unitid, place_key, place_name, kind, address, rating, price, tags, body)
  values (me, sch, left(k, 160), left(trim(p_place_name), 120), p_kind, left(coalesce(trim(p_address), ''), 200), p_rating, p_price,
          coalesce((select array_agg(left(t, 40)) from unnest((coalesce(p_tags, '{}'::text[]))[1:10]) t), '{}'), trim(p_body))
  on conflict (user_id, school_unitid, place_key) do update set
    place_name = excluded.place_name, kind = excluded.kind, address = excluded.address, rating = excluded.rating,
    price = excluded.price, tags = excluded.tags, body = excluded.body, updated_at = now()
  returning id into rid;
  return rid;
end $$;

create or replace function public.place_review_delete(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  delete from public.place_reviews where id = p_id and (user_id = auth.uid() or public.places_is_team());
  return found;
end $$;

create or replace function public.place_review_report(p_id uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public.place_reviews where id = p_id and school_unitid = public.places_school()) then raise exception 'not_found'; end if;
  insert into public.place_review_reports (review_id, user_id, reason) values (p_id, auth.uid(), left(coalesce(p_reason, ''), 500)) on conflict do nothing;
  return true;
end $$;

revoke all on function public.event_rsvp_set(text, boolean), public.event_rsvp_counts(text[]), public.place_reviews_list(integer),
  public.place_review_upsert(text, text, text, integer, integer, text[], text), public.place_review_delete(uuid), public.place_review_report(uuid, text) from public, anon;
grant execute on function public.event_rsvp_set(text, boolean), public.event_rsvp_counts(text[]), public.place_reviews_list(integer),
  public.place_review_upsert(text, text, text, integer, integer, text[], text), public.place_review_delete(uuid), public.place_review_report(uuid, text) to authenticated;

-- ---------- student-posted events: Caravan team approval (Nov 13, 2026) ----------
-- Verified students submit; nothing is listed until someone on caravan_team approves it. Each submission carries automatic
-- flags (alcohol, money, phone numbers, off-platform contact, private homes, no organizer link) to help the team review.
-- Students see approved events plus the status of their own submissions; max 3 waiting at once per student.
create table if not exists public.student_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  school_unitid integer not null,
  event jsonb not null check (pg_column_size(event) < 8000),
  flags text[] not null default '{}' check (cardinality(flags) <= 12),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  reason text not null default '' check (char_length(reason) <= 500),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists student_events_status on public.student_events (status, created_at);
alter table public.student_events enable row level security;

create or replace function public.student_event_submit(p_event jsonb, p_flags text[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); rid uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.places_can_post() then raise exception 'not_verified'; end if;
  if (select count(*) from public.student_events where user_id = me and status = 'pending') >= 3 then raise exception 'too_many_pending'; end if;
  if jsonb_typeof(p_event) <> 'object' or coalesce(char_length(p_event->>'title'), 0) < 3 then raise exception 'bad_event'; end if;
  insert into public.student_events (user_id, school_unitid, event, flags)
  values (me, public.places_school(), p_event - 'owner' - 'status', coalesce(p_flags[1:12], '{}')) returning id into rid;
  return rid;
end $$;

create or replace function public.student_events_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'event', event, 'status', status, 'reason', case when user_id = me then reason else '' end, 'mine', user_id = me))
    from public.student_events where (status = 'approved' or (user_id = me and status in ('pending', 'rejected')))
      and coalesce((event->>'end')::timestamptz, (event->>'start')::timestamptz) > now() - interval '1 day'), '[]'::jsonb);
end $$;

create or replace function public.student_event_withdraw(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.student_events set status = 'withdrawn' where id = p_id and user_id = auth.uid();
  return found;
end $$;

create or replace function public.student_events_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.places_is_team() then raise exception 'not_team'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'event', e.event, 'flags', e.flags, 'created_at', e.created_at,
      'by', trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), 'school', coalesce(p.school, ''), 'verified', p.verified_school_unitid is not null)
      order by e.created_at)
    from public.student_events e left join public.profiles p on p.id = e.user_id where e.status = 'pending'), '[]'::jsonb);
end $$;

create or replace function public.student_event_review(p_id uuid, p_ok boolean, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.places_is_team() then raise exception 'not_team'; end if;
  update public.student_events set status = case when p_ok then 'approved' else 'rejected' end, reason = left(coalesce(p_reason, ''), 500),
    reviewed_by = auth.uid(), reviewed_at = now() where id = p_id and status in ('pending', 'approved');
  return found;
end $$;

revoke all on function public.student_event_submit(jsonb, text[]), public.student_events_list(), public.student_event_withdraw(uuid),
  public.student_events_queue(), public.student_event_review(uuid, boolean, text), public.places_is_team() from public, anon;
grant execute on function public.student_event_submit(jsonb, text[]), public.student_events_list(), public.student_event_withdraw(uuid),
  public.student_events_queue(), public.student_event_review(uuid, boolean, text), public.places_is_team() to authenticated;
revoke all on function public.places_school(), public.places_can_post() from public, anon;
grant execute on function public.places_school(), public.places_can_post() to authenticated;
