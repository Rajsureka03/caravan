-- Pass 317 (Dec 11, 2026, Raj): (1) anyone signed in can post an event for review (students verify with .edu; everyone else
-- can use any email), (2) Post an event gains: who it's for (everyone / students / a community), languages spoken, ages.
-- Every event still goes to the Caravan team's review queue before anyone sees it. Run once in the Supabase SQL editor.

create or replace function public.event_can_publish()
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select auth.uid() is not null
     and exists (select 1 from auth.users u where u.id = auth.uid() and u.email is not null and (u.email_confirmed_at is not null or u.confirmed_at is not null));
$function$;

create or replace function public.community_event_publish(p_event jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare me uuid := auth.uid(); v_id text := p_event->>'id'; t text := trim(coalesce(p_event->>'title', ''));
        st timestamptz := public.ev_ts(p_event->>'start'); en timestamptz := public.ev_ts(p_event->>'end');
        clean jsonb; cur public.student_events; sid uuid; ev public.events; sch integer;
        fmt text := coalesce(nullif(p_event->>'fmt', ''), 'in'); cat text := nullif(p_event->>'cat', '');
        v_free boolean := coalesce((p_event->>'free')::boolean, true); price numeric; cap int; online text; reg text;
        aud text := coalesce(nullif(p_event->>'audience', ''), 'everyone'); comm text; ages text := coalesce(nullif(p_event->>'ages', ''), 'all'); langs jsonb;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.event_can_publish() then raise exception 'not_signed_in'; end if;
  if v_id is null or v_id !~ '^sp[0-9a-z]{6,16}$' then raise exception 'bad_event'; end if;
  if char_length(t) not between 3 and 90 then raise exception 'bad_title'; end if;
  if st is null or st < now() - interval '1 hour' or st > now() + interval '400 days' then raise exception 'bad_start'; end if;
  if en is not null and (en <= st or en > st + interval '24 hours') then en := null; end if;
  if fmt not in ('in', 'virtual', 'hybrid') then fmt := 'in'; end if;
  if cat is not null and cat not in ('social','culture','career','study','sports','arts','food','night','faith','other') then cat := 'other'; end if;
  online := nullif(left(trim(coalesce(p_event->>'online_url', '')), 400), '');
  if online is not null and online !~ '^https://[^\s]+\.[^\s]+' then raise exception 'bad_link'; end if;
  if fmt <> 'in' and online is null then raise exception 'bad_link'; end if;
  reg := nullif(left(trim(coalesce(p_event->>'reg_url', '')), 500), '');
  if reg is not null and reg !~ '^https://[^\s]+\.[^\s]+' then raise exception 'bad_link'; end if;
  if not v_free then
    price := round(coalesce((p_event->>'price')::numeric, 0), 2);
    if price < 1 or price > 500 then raise exception 'bad_price'; end if;
    if reg is null then raise exception 'paid_needs_link'; end if;
  end if;
  if coalesce(p_event->>'capacity', '') ~ '^\d{1,5}$' then cap := (p_event->>'capacity')::int; if cap < 1 or cap > 5000 then cap := null; end if; end if;
  if aud not in ('everyone', 'students', 'community') then aud := 'everyone'; end if;
  comm := case when aud = 'community' then nullif(left(trim(coalesce(p_event->>'community', '')), 60), '') end;
  if ages not in ('all', '18', '21') then ages := 'all'; end if;
  if cat = 'night' then ages := '21'; end if;
  select coalesce(jsonb_agg(left(trim(x), 30)) filter (where trim(x) <> ''), '[]'::jsonb) into langs
    from (select jsonb_array_elements_text(case when jsonb_typeof(p_event->'langs') = 'array' then p_event->'langs' else '[]'::jsonb end) x limit 5) q;
  select public.resolve_school_from_email(u.email) into sch from auth.users u where u.id = me;
  sch := coalesce(sch, public.places_school());
  clean := jsonb_strip_nulls(jsonb_build_object('id', v_id, 'title', t, 'start', st, 'end', en,
             'venue', case when fmt = 'virtual' then 'Online' else nullif(left(trim(coalesce(p_event->>'venue', '')), 200), '') end,
             'desc', nullif(left(trim(coalesce(p_event->>'desc', '')), 1500), ''), 'free', v_free, 'price', price, 'capacity', cap,
             'cat', cat, 'fmt', fmt, 'address', nullif(left(trim(coalesce(p_event->>'address', '')), 160), ''), 'online_url', online,
             'reg_url', reg, 'host_org', nullif(left(trim(coalesce(p_event->>'host_org', '')), 100), ''),
             'audience', aud, 'community', comm, 'ages', ages, 'langs', case when jsonb_array_length(langs) > 0 then langs end));

  insert into public.events (id, host_id, title, starts_at, venue, source, is_free, capacity)
  values (v_id, me, t, st, clean->>'venue', 'caravan', v_free, cap) on conflict (id) do nothing;
  select * into ev from public.events where events.id = v_id for update;
  if ev.host_id is distinct from me then raise exception 'id_taken'; end if;
  update public.events set title = t, starts_at = st, venue = clean->>'venue', is_free = v_free, capacity = cap, updated_at = now() where events.id = v_id;

  select * into cur from public.student_events s where s.user_id = me and s.event->>'id' = v_id and s.status <> 'withdrawn'
   order by s.created_at desc limit 1 for update;
  if found then
    update public.student_events set event = clean, status = 'pending', reason = '', reviewed_by = null, reviewed_at = null,
           metadata = coalesce(metadata, '{}'::jsonb) - 'team_mail_at', school_unitid = coalesce(sch, school_unitid)
     where student_events.id = cur.id;
    sid := cur.id;
  else
    if (select count(*) from public.student_events s where s.user_id = me and s.status = 'pending') >= 5 then raise exception 'too_many_pending'; end if;
    insert into public.student_events (user_id, school_unitid, event, flags, status) values (me, sch, clean, '{}', 'pending') returning student_events.id into sid;
  end if;
  return jsonb_build_object('sid', sid, 'status', 'pending');
end $function$;
