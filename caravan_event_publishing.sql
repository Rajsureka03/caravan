-- =====================================================================================================================
-- caravan_event_publishing.sql  ·  Pass 81 (Dec 3, 2026)
-- Events members create on Caravan can be published to everyone, after review.
--
--   Who can publish:  members whose sign-in email belongs to a supported school (resolve_school_from_email), or whose
--                     profile school is verified. Everyone else can still create events just for themselves.
--   Review:           new / edited events are "pending" (only the host sees them, marked In review) until the owner
--                     approves them in the app or from the email sent to yourcaravan01@gmail.com (Edge Function
--                     event-review). Approved = visible to everyone; rejected = only the host sees it, with the reason.
--
--   Uses the existing student_events table (+ its withdraw function) and the events table from caravan_event_rsvp.sql,
--   so the host of a published event is also its RSVP host (capacity, questions, registrations).
--
--   RPCs: event_can_publish(), community_event_publish(p_event), community_events(),
--         community_events_queue(), community_event_review(p_id, p_ok, p_reason)
--
-- Run AFTER caravan_event_rsvp.sql (and caravan_student_id_deals.sql, already run). Safe to run more than once.
-- =====================================================================================================================
begin;

alter table public.student_events add column if not exists metadata jsonb not null default '{}'::jsonb;
create index if not exists student_events_event_id_idx on public.student_events ((event->>'id'));
create index if not exists student_events_status_idx on public.student_events (status, created_at);

-- 1. Who may publish -------------------------------------------------------------------------------------------------
create or replace function public.event_can_publish() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    coalesce(public.places_can_post(), false)
    or exists (select 1 from auth.users u where u.id = auth.uid() and public.resolve_school_from_email(u.email) is not null)
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_verified_via = 'email_domain' and p.school_unitid is not null));
$$;
grant execute on function public.event_can_publish() to authenticated;

-- 2. Publish (or re-submit after an edit / rejection) ----------------------------------------------------------------
create or replace function public.community_event_publish(p_event jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_id text := p_event->>'id'; t text := trim(coalesce(p_event->>'title', ''));
        st timestamptz := public.ev_ts(p_event->>'start'); en timestamptz := public.ev_ts(p_event->>'end');
        clean jsonb; cur public.student_events; sid uuid; ev public.events; sch integer;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.event_can_publish() then raise exception 'not_school_email'; end if;
  if v_id is null or v_id !~ '^sp[0-9a-z]{6,16}$' then raise exception 'bad_event'; end if;
  if char_length(t) not between 3 and 90 then raise exception 'bad_title'; end if;
  if st is null or st < now() - interval '1 hour' or st > now() + interval '400 days' then raise exception 'bad_start'; end if;
  if en is not null and en <= st then en := null; end if;
  select public.resolve_school_from_email(u.email) into sch from auth.users u where u.id = me;
  sch := coalesce(sch, public.places_school());
  clean := jsonb_strip_nulls(jsonb_build_object('id', v_id, 'title', t, 'start', st, 'end', en,
             'venue', nullif(left(trim(coalesce(p_event->>'venue', '')), 200), ''),
             'desc', nullif(left(trim(coalesce(p_event->>'desc', '')), 1500), ''), 'free', true));

  -- the RSVP host row: whoever publishes an id first owns it, and nobody else can take it over
  insert into public.events (id, host_id, title, starts_at, venue, source, is_free)
  values (v_id, me, t, st, clean->>'venue', 'caravan', true) on conflict (id) do nothing;
  select * into ev from public.events where events.id = v_id for update;
  if ev.host_id is distinct from me then raise exception 'id_taken'; end if;
  update public.events set title = t, starts_at = st, venue = clean->>'venue', updated_at = now() where events.id = v_id;

  select * into cur from public.student_events s where s.user_id = me and s.event->>'id' = v_id and s.status <> 'withdrawn'
   order by s.created_at desc limit 1 for update;
  if found then   -- an edit or a re-submit goes back to review and gets a fresh team email
    update public.student_events set event = clean, status = 'pending', reason = '', reviewed_by = null, reviewed_at = null,
           metadata = coalesce(metadata, '{}'::jsonb) - 'team_mail_at', school_unitid = coalesce(sch, school_unitid)
     where student_events.id = cur.id;
    sid := cur.id;
  else
    if (select count(*) from public.student_events s where s.user_id = me and s.status = 'pending') >= 5 then raise exception 'too_many_pending'; end if;
    insert into public.student_events (user_id, school_unitid, event, flags, status) values (me, sch, clean, '{}', 'pending') returning student_events.id into sid;
  end if;
  return jsonb_build_object('sid', sid, 'status', 'pending');
end $$;
grant execute on function public.community_event_publish(jsonb) to authenticated;

-- 3. What everyone sees: approved upcoming events, plus the caller's own pending / rejected ones ----------------------
create or replace function public.community_events() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.j order by x.st), '[]'::jsonb) from (
    select public.ev_ts(e.event->>'start') st, jsonb_build_object('sid', e.id, 'event', e.event, 'status', e.status,
             'reason', case when e.user_id = auth.uid() then e.reason else '' end, 'mine', e.user_id = auth.uid(),
             'host', coalesce(nullif(trim(p.first_name), ''), 'A Caravan member'),
             'school', coalesce(sc.name, p.school, ''), 'school_short', coalesce(sc.short_name, '')) j
      from public.student_events e
      left join public.profiles p on p.id = e.user_id
      left join public.schools sc on sc.unitid = e.school_unitid
     where (e.status = 'approved' or (e.user_id = auth.uid() and e.status in ('pending', 'rejected')))
       and e.event ? 'id'
       and coalesce(public.ev_ts(e.event->>'end'), public.ev_ts(e.event->>'start')) > now() - interval '6 hours'
     order by e.created_at desc limit 500) x;
$$;
grant execute on function public.community_events() to anon, authenticated;

-- 4. Owner review in the app (the email links go through the event-review Edge Function instead) ----------------------
create or replace function public.community_events_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.market_is_owner(), false) then raise exception 'not_owner'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('sid', e.id, 'event', e.event, 'created_at', e.created_at,
      'host', trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), 'email', u.email,
      'school', coalesce(sc.name, p.school, '')) order by e.created_at)
    from public.student_events e left join public.profiles p on p.id = e.user_id left join auth.users u on u.id = e.user_id
    left join public.schools sc on sc.unitid = e.school_unitid
   where e.status = 'pending' and e.event ? 'id'), '[]'::jsonb);
end $$;
grant execute on function public.community_events_queue() to authenticated;

create or replace function public.community_event_review(p_id uuid, p_ok boolean, p_reason text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.market_is_owner(), false) then raise exception 'not_owner'; end if;
  update public.student_events set status = case when p_ok then 'approved' else 'rejected' end,
         reason = left(coalesce(p_reason, ''), 500), reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_id and status = 'pending';
  if not found then raise exception 'already_reviewed'; end if;
  return jsonb_build_object('ok', true, 'status', case when p_ok then 'approved' else 'rejected' end);
end $$;
grant execute on function public.community_event_review(uuid, boolean, text) to authenticated;

commit;

-- Checks (run after) ----------------------------------------------------------------------------------------------------
-- select public.community_events();          -- [] until someone publishes
-- DOWN: drop function if exists public.community_event_review(uuid, boolean, text), public.community_events_queue(),
--       public.community_events(), public.community_event_publish(jsonb), public.event_can_publish();
