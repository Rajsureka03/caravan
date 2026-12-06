-- =====================================================================================================================
-- caravan_event_rsvp.sql  ·  Pass 80 (Dec 3, 2026)
-- In-platform RSVP + registration for FREE events: Going (registration form) · Interested · Not going.
--
--   events               one row per event that has RSVPs or a host (scraped events get a row on their first RSVP)
--   event_form_fields    the host's custom questions (text, paragraph, dropdown, checkbox, checkboxes)
--   event_attendees      one row per member per event: status 'going' | 'interested', form_responses jsonb
--                        ("Not going" deletes the row). Named event_attendees because event_registrations already
--                        exists (it tracks sign-ups members made on outside sites like Meetup / Eventbrite).
--
--   RPCs (Supabase's version of the brief's REST routes; each runs in one transaction):
--     event_form(p_event, p_meta)                     ≈ GET  /api/events/:eventId/form
--     event_rsvp(p_event, p_status, p_responses, p_meta) ≈ POST /api/events/:eventId/rsvp
--     event_rsvp_states(p_events)                     counts + my status for a list of event cards
--     event_host_save(p_event, p_meta, p_capacity, p_fields)   host: capacity + questions (member-created events)
--     event_host_registrants(p_event)                 host: who registered and what they answered
--
-- No payments anywhere: ticketed events are never registered here. Safe to run more than once.
-- Run it all in the Supabase SQL Editor. The DOWN section at the bottom is commented out.
-- =====================================================================================================================
begin;

-- 1. Tables -----------------------------------------------------------------------------------------------------------
create table if not exists public.events (
  id          text primary key check (char_length(id) between 1 and 200),
  host_id     uuid references auth.users (id) on delete set null,   -- set only for events members create on Caravan
  title       text check (title is null or char_length(title) <= 200),
  starts_at   timestamptz,
  venue       text check (venue is null or char_length(venue) <= 300),
  source      text check (source is null or char_length(source) <= 40),
  is_free     boolean not null default true,
  capacity    integer check (capacity is null or capacity between 1 and 100000),   -- null = no limit
  going_count integer not null default 0 check (going_count >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists events_host_idx on public.events (host_id) where host_id is not null;

create table if not exists public.event_form_fields (
  id         uuid primary key default gen_random_uuid(),
  event_id   text not null references public.events (id) on delete cascade,
  position   smallint not null default 0,
  label      text not null check (char_length(label) between 1 and 200),
  kind       text not null check (kind in ('text', 'textarea', 'select', 'checkbox', 'checkboxes')),
  options    jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  required   boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists event_form_fields_event_idx on public.event_form_fields (event_id, position);

create table if not exists public.event_attendees (
  event_id       text not null references public.events (id) on delete cascade,
  user_id        uuid not null references auth.users (id) on delete cascade,
  status         text not null check (status in ('going', 'interested')),
  form_responses jsonb not null default '{}'::jsonb check (jsonb_typeof(form_responses) = 'object'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists event_attendees_user_idx on public.event_attendees (user_id);
create index if not exists event_attendees_going_idx on public.event_attendees (event_id) where status = 'going';

-- 2. Row-level security: everything is read through the RPCs below; writes only happen inside them -------------------
alter table public.events            enable row level security;
alter table public.event_form_fields enable row level security;
alter table public.event_attendees   enable row level security;
drop policy if exists "events are public" on public.events;
create policy "events are public" on public.events for select to anon, authenticated using (true);
drop policy if exists "event questions are public" on public.event_form_fields;
create policy "event questions are public" on public.event_form_fields for select to anon, authenticated using (true);
drop policy if exists "own rsvps" on public.event_attendees;
create policy "own rsvps" on public.event_attendees for select to authenticated using (user_id = (select auth.uid()));
grant select on public.events, public.event_form_fields to anon, authenticated;
grant select on public.event_attendees to authenticated;
-- No insert / update / delete policies: members change RSVPs only through event_rsvp, hosts only through event_host_save.

-- 3. Helpers ----------------------------------------------------------------------------------------------------------
create or replace function public.ev_ts(p text) returns timestamptz
language plpgsql immutable as $$
begin return p::timestamptz; exception when others then return null; end $$;

-- Make sure an events row exists (scraped events get one on their first RSVP); returns it locked for this transaction.
create or replace function public.ev_ensure(p_event text, p_meta jsonb) returns public.events
language plpgsql security definer set search_path = public as $$
declare ev public.events; m jsonb := coalesce(p_meta, '{}'::jsonb);
begin
  if p_event is null or char_length(p_event) not between 1 and 200 then raise exception 'bad_event'; end if;
  insert into public.events (id, title, starts_at, venue, source, is_free)
  values (p_event, left(m->>'title', 200), public.ev_ts(m->>'start'), left(m->>'venue', 300), left(m->>'source', 40),
          coalesce((m->>'free')::boolean, true))
  on conflict (id) do nothing;
  select * into ev from public.events where id = p_event for update;
  return ev;
end $$;
revoke all on function public.ev_ensure(text, jsonb) from public, anon, authenticated;

create or replace function public.ev_fields_json(p_event text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'label', f.label, 'kind', f.kind, 'options', f.options, 'required', f.required)
                            order by f.position, f.created_at), '[]'::jsonb)
    from public.event_form_fields f where f.event_id = p_event;
$$;

-- 4. GET the form (≈ GET /api/events/:eventId/form) ------------------------------------------------------------------
create or replace function public.event_form(p_event text, p_meta jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); ev public.events; a public.event_attendees; pf public.profiles; em text;
begin
  select * into ev from public.events where id = p_event;
  if me is not null then
    select * into a from public.event_attendees where event_id = p_event and user_id = me;
    select * into pf from public.profiles where id = me;
    select email into em from auth.users where id = me;
  end if;
  return jsonb_build_object(
    'event', jsonb_build_object('id', p_event, 'capacity', ev.capacity, 'going_count', coalesce(ev.going_count, 0),
              'full', ev.capacity is not null and ev.going_count >= ev.capacity, 'is_free', coalesce(ev.is_free, true),
              'is_host', me is not null and ev.host_id = me),
    'fields', public.ev_fields_json(p_event),
    'mine', case when a.user_id is null then null else jsonb_build_object('status', a.status, 'form_responses', a.form_responses) end,
    'prefill', case when me is null then null else jsonb_build_object(
                 'full_name', nullif(trim(concat_ws(' ', pf.first_name, pf.last_name)), ''), 'email', em) end);
end $$;
grant execute on function public.event_form(text, jsonb) to anon, authenticated;

-- 5. POST an RSVP (≈ POST /api/events/:eventId/rsvp) — one transaction, row locked, count kept exact -----------------
create or replace function public.event_rsvp(p_event text, p_status text, p_responses jsonb default '{}'::jsonb,
                                             p_meta jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); ev public.events; cur public.event_attendees; f record; v jsonb; s text;
        r jsonb := coalesce(p_responses, '{}'::jsonb); clean jsonb := '{}'::jsonb; was_going boolean;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_status not in ('going', 'interested', 'not_going') then raise exception 'bad_status'; end if;
  if jsonb_typeof(r) <> 'object' then raise exception 'bad_responses'; end if;
  ev := public.ev_ensure(p_event, p_meta);
  select * into cur from public.event_attendees where event_id = p_event and user_id = me for update;
  was_going := found and cur.status = 'going';

  if p_status = 'not_going' then
    delete from public.event_attendees where event_id = p_event and user_id = me;

  elsif p_status = 'interested' then
    insert into public.event_attendees (event_id, user_id, status) values (p_event, me, 'interested')
    on conflict (event_id, user_id) do update set status = 'interested', updated_at = now();   -- answers kept for later

  else   -- going: validate the form on the server, then register
    if not ev.is_free then raise exception 'not_free'; end if;
    s := trim(coalesce(r->>'full_name', ''));
    if s = '' then raise exception 'field_required:full_name'; end if;
    if char_length(s) > 120 then raise exception 'field_invalid:full_name'; end if;
    clean := clean || jsonb_build_object('full_name', s);
    s := lower(trim(coalesce(r->>'email', '')));
    if s = '' then raise exception 'field_required:email'; end if;
    if char_length(s) > 200 or s !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'field_invalid:email'; end if;
    clean := clean || jsonb_build_object('email', s);
    for f in select * from public.event_form_fields where event_id = p_event order by position loop
      v := r->(f.id::text);
      if f.kind in ('text', 'textarea') then
        s := case when jsonb_typeof(v) = 'string' then trim(v #>> '{}') else '' end;
        if s = '' then if f.required then raise exception 'field_required:%', f.id; end if; continue; end if;
        if char_length(s) > (case f.kind when 'text' then 500 else 2000 end) then raise exception 'field_invalid:%', f.id; end if;
        clean := clean || jsonb_build_object(f.id::text, s);
      elsif f.kind = 'select' then
        s := case when jsonb_typeof(v) = 'string' then v #>> '{}' else '' end;
        if s = '' then if f.required then raise exception 'field_required:%', f.id; end if; continue; end if;
        if not (f.options ? s) then raise exception 'field_invalid:%', f.id; end if;
        clean := clean || jsonb_build_object(f.id::text, s);
      elsif f.kind = 'checkbox' then
        if v is not null and jsonb_typeof(v) <> 'boolean' then raise exception 'field_invalid:%', f.id; end if;
        if f.required and coalesce(v = 'true'::jsonb, false) = false then raise exception 'field_required:%', f.id; end if;
        clean := clean || jsonb_build_object(f.id::text, coalesce(v = 'true'::jsonb, false));
      else   -- checkboxes: a list of the host's options
        if v is null or v = 'null'::jsonb then v := '[]'::jsonb; end if;
        if jsonb_typeof(v) <> 'array' or exists (select 1 from jsonb_array_elements(v) x
             where jsonb_typeof(x) <> 'string' or not (f.options ? (x #>> '{}'))) then raise exception 'field_invalid:%', f.id; end if;
        if f.required and jsonb_array_length(v) = 0 then raise exception 'field_required:%', f.id; end if;
        clean := clean || jsonb_build_object(f.id::text, v);
      end if;
    end loop;
    if not was_going and ev.capacity is not null and ev.going_count >= ev.capacity then raise exception 'event_full'; end if;
    insert into public.event_attendees (event_id, user_id, status, form_responses) values (p_event, me, 'going', clean)
    on conflict (event_id, user_id) do update set status = 'going', form_responses = excluded.form_responses, updated_at = now();
  end if;

  update public.events
     set going_count = greatest(0, going_count + case when p_status = 'going' and not was_going then 1
                                                       when p_status <> 'going' and was_going then -1 else 0 end),
         updated_at = now()
   where id = p_event
  returning * into ev;
  return jsonb_build_object('status', case when p_status = 'not_going' then null else p_status end,
    'going_count', ev.going_count, 'capacity', ev.capacity, 'full', ev.capacity is not null and ev.going_count >= ev.capacity);
end $$;
grant execute on function public.event_rsvp(text, text, jsonb, jsonb) to authenticated;

-- 6. Counts + my status for the cards on screen ----------------------------------------------------------------------
create or replace function public.event_rsvp_states(p_events text[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'events', coalesce((select jsonb_object_agg(e.id, jsonb_build_object('going', e.going_count, 'capacity', e.capacity,
                 'fields', (select count(*) from public.event_form_fields f where f.event_id = e.id)))
               from public.events e where e.id = any (coalesce(p_events[1:500], '{}'))), '{}'::jsonb),
    'mine', coalesce((select jsonb_object_agg(a.event_id, a.status) from public.event_attendees a
               where a.user_id = auth.uid() and a.event_id = any (coalesce(p_events[1:500], '{}'))), '{}'::jsonb));
$$;
grant execute on function public.event_rsvp_states(text[]) to anon, authenticated;

-- 7. Host tools (events members create on Caravan; their ids look like "sp…") ----------------------------------------
create or replace function public.event_host_save(p_event text, p_meta jsonb, p_capacity integer, p_fields jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); ev public.events; f jsonb; i int := 0; keep uuid[] := '{}'; fid uuid; k text; opts jsonb;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_event !~ '^sp[0-9a-z]{6,16}$' then raise exception 'not_host'; end if;   -- scraped events can never be claimed
  if p_fields is null or jsonb_typeof(p_fields) <> 'array' or jsonb_array_length(p_fields) > 12 then raise exception 'bad_fields'; end if;
  if p_capacity is not null and p_capacity not between 1 and 100000 then raise exception 'bad_capacity'; end if;
  insert into public.events (id, host_id, title, starts_at, venue, source, is_free)
  values (p_event, me, left(p_meta->>'title', 200), public.ev_ts(p_meta->>'start'), left(p_meta->>'venue', 300), 'caravan', true)
  on conflict (id) do nothing;
  select * into ev from public.events where id = p_event for update;
  if ev.host_id is distinct from me then raise exception 'not_host'; end if;
  if p_capacity is not null and p_capacity < ev.going_count then raise exception 'capacity_below_going'; end if;
  update public.events set capacity = p_capacity, title = coalesce(left(p_meta->>'title', 200), title),
         starts_at = coalesce(public.ev_ts(p_meta->>'start'), starts_at), venue = coalesce(left(p_meta->>'venue', 300), venue), updated_at = now()
   where id = p_event;
  for f in select * from jsonb_array_elements(p_fields) loop
    i := i + 1; k := f->>'kind'; opts := coalesce(f->'options', '[]'::jsonb);
    if k not in ('text', 'textarea', 'select', 'checkbox', 'checkboxes') or char_length(trim(coalesce(f->>'label', ''))) not between 1 and 200 then raise exception 'bad_fields'; end if;
    if jsonb_typeof(opts) <> 'array' or jsonb_array_length(opts) > 20
       or exists (select 1 from jsonb_array_elements(opts) o where jsonb_typeof(o) <> 'string' or char_length(o #>> '{}') not between 1 and 80) then raise exception 'bad_fields'; end if;
    if k in ('select', 'checkboxes') and jsonb_array_length(opts) < 1 then raise exception 'bad_fields'; end if;
    if k not in ('select', 'checkboxes') then opts := '[]'::jsonb; end if;
    fid := case when (f->>'id') ~ '^[0-9a-f-]{36}$' then (f->>'id')::uuid end;
    if fid is not null and exists (select 1 from public.event_form_fields where id = fid and event_id = p_event) then
      update public.event_form_fields set position = i, label = trim(f->>'label'), kind = k, options = opts,
             required = coalesce((f->>'required')::boolean, false) where id = fid;
    else
      insert into public.event_form_fields (event_id, position, label, kind, options, required)
      values (p_event, i, trim(f->>'label'), k, opts, coalesce((f->>'required')::boolean, false)) returning id into fid;
    end if;
    keep := keep || fid;
  end loop;
  delete from public.event_form_fields where event_id = p_event and not (id = any (keep));   -- removed questions
  return public.event_form(p_event, '{}'::jsonb);
end $$;
grant execute on function public.event_host_save(text, jsonb, integer, jsonb) to authenticated;

create or replace function public.event_host_registrants(p_event text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.events where id = p_event and host_id = me) then raise exception 'not_host'; end if;
  return jsonb_build_object('fields', public.ev_fields_json(p_event),
    'people', coalesce((select jsonb_agg(jsonb_build_object('status', a.status, 'responses', a.form_responses, 'at', a.updated_at)
                         order by a.status, a.updated_at) from public.event_attendees a where a.event_id = p_event), '[]'::jsonb));
end $$;
grant execute on function public.event_host_registrants(text) to authenticated;

commit;

-- Checks (run after) ----------------------------------------------------------------------------------------------------
-- select public.event_form('test-event');                -- {"event":{...,"going_count":0},"fields":[],"mine":null,...}
-- select count(*) from public.events;                    -- grows as members RSVP

-- DOWN (undo) -----------------------------------------------------------------------------------------------------------
-- begin;
-- drop function if exists public.event_host_registrants(text), public.event_host_save(text, jsonb, integer, jsonb),
--   public.event_rsvp_states(text[]), public.event_rsvp(text, text, jsonb, jsonb), public.event_form(text, jsonb),
--   public.ev_fields_json(text), public.ev_ensure(text, jsonb), public.ev_ts(text);
-- drop table if exists public.event_attendees, public.event_form_fields, public.events;
-- commit;
