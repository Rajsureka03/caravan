-- 227_event_fields.sql  (Pass 227, Dec 8, 2026, Raj): "Post an event" keeps every field from the new form.
-- Run once in Supabase → SQL editor. Safe to run again. Same rules as before (signed in, school email, title 3–90,
-- start within ~400 days, 5 pending max, the team reviews every event), plus: category, format (in person / online /
-- hybrid), address, online link (https), free or price ($1–500, paid events need an https registration link),
-- capacity (1–5000, also used by Caravan RSVPs), registration link (https), host organization.
create or replace function public.community_event_publish(p_event jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare me uuid := auth.uid(); v_id text := p_event->>'id'; t text := trim(coalesce(p_event->>'title', ''));
        st timestamptz := public.ev_ts(p_event->>'start'); en timestamptz := public.ev_ts(p_event->>'end');
        clean jsonb; cur public.student_events; sid uuid; ev public.events; sch integer;
        fmt text := coalesce(nullif(p_event->>'fmt', ''), 'in'); cat text := nullif(p_event->>'cat', '');
        is_free boolean := coalesce((p_event->>'free')::boolean, true); price numeric; cap int; online text; reg text;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.event_can_publish() then raise exception 'not_school_email'; end if;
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
  if not is_free then
    price := round(coalesce((p_event->>'price')::numeric, 0), 2);
    if price < 1 or price > 500 then raise exception 'bad_price'; end if;
    if reg is null then raise exception 'paid_needs_link'; end if;
  end if;
  if coalesce(p_event->>'capacity', '') ~ '^\d{1,5}$' then cap := (p_event->>'capacity')::int; if cap < 1 or cap > 5000 then cap := null; end if; end if;
  select public.resolve_school_from_email(u.email) into sch from auth.users u where u.id = me;
  sch := coalesce(sch, public.places_school());
  clean := jsonb_strip_nulls(jsonb_build_object('id', v_id, 'title', t, 'start', st, 'end', en,
             'venue', case when fmt = 'virtual' then 'Online' else nullif(left(trim(coalesce(p_event->>'venue', '')), 200), '') end,
             'desc', nullif(left(trim(coalesce(p_event->>'desc', '')), 1500), ''), 'free', is_free, 'price', price, 'capacity', cap,
             'cat', cat, 'fmt', fmt, 'address', nullif(left(trim(coalesce(p_event->>'address', '')), 160), ''), 'online_url', online,
             'reg_url', reg, 'host_org', nullif(left(trim(coalesce(p_event->>'host_org', '')), 100), '')));

  -- the RSVP host row: whoever publishes an id first owns it, and nobody else can take it over
  insert into public.events (id, host_id, title, starts_at, venue, source, is_free, capacity)
  values (v_id, me, t, st, clean->>'venue', 'caravan', is_free, cap) on conflict (id) do nothing;
  select * into ev from public.events where events.id = v_id for update;
  if ev.host_id is distinct from me then raise exception 'id_taken'; end if;
  update public.events set title = t, starts_at = st, venue = clean->>'venue', is_free = is_free, capacity = cap, updated_at = now() where events.id = v_id;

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
end $function$;
