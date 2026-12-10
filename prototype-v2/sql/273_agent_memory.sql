-- 273 — Caravan Agent memory: signals, reminders, recommendations, outreach drafts and a send log (Dec 10, 2026, Raj)
-- Backs the Caravan MCP server (mcp-server/). Reuses what already exists:
--   user_interests (explicit tags) · user_interest_profiles (learned graph) · job_outreach (outreach items, follow_up_at)
--   event_reminders · job_tracked_applications · connection_requests · system_notifications (where nudges land)
-- Everything here is private to the member (RLS: user_id = auth.uid()). The MCP server runs with the member's own
-- Supabase session, never the service key, so it can only ever read and write that member's rows.
-- Nothing in this file sends anything to LinkedIn or anyone else. Safe to run more than once.

-- 1. Behaviour signals (append-only; the member can view, delete one, or wipe them all)
create table if not exists public.agent_signals (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('view','dwell','save','unsave','dismiss','apply','rsvp','attend','skip','draft','send','ignore','reply','follow','goal')),
  entity_type text not null check (entity_type in ('job','event','person','company','place','listing','topic')),
  entity_id text not null check (char_length(entity_id) between 1 and 200),
  features jsonb not null default '{}'::jsonb,       -- {tags:[], company, role, cat, format, city, archetype}
  created_at timestamptz not null default now());
create index if not exists agent_signals_user_time on public.agent_signals (user_id, created_at desc);
alter table public.agent_signals enable row level security;
drop policy if exists "signals own" on public.agent_signals;
create policy "signals own" on public.agent_signals for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 2. Member controls: mute nudges, pause learning, daily caps
create table if not exists public.agent_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  nudges_muted boolean not null default false,
  mute_until timestamptz,
  learning_paused boolean not null default false,
  max_nudges_per_day smallint not null default 3 check (max_nudges_per_day between 0 and 10),
  linkedin_daily_cap smallint not null default 10 check (linkedin_daily_cap between 0 and 25),
  quiet_start smallint not null default 22 check (quiet_start between 0 and 23),   -- local hour
  quiet_end smallint not null default 8 check (quiet_end between 0 and 23),
  tz text not null default 'America/New_York',
  updated_at timestamptz not null default now());
alter table public.agent_settings enable row level security;
drop policy if exists "settings own" on public.agent_settings;
create policy "settings own" on public.agent_settings for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 3. Reminders (job deadlines / interviews, events, outreach follow-ups)
create table if not exists public.agent_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('job','event','outreach')),
  ref_id text not null check (char_length(ref_id) between 1 and 200),
  title text not null check (char_length(title) between 1 and 200),
  due_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','sent','snoozed','done','dismissed')),
  payload jsonb not null default '{}'::jsonb,
  created_by text not null default 'member' check (created_by in ('member','agent')),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, ref_id, due_at));
create index if not exists agent_reminders_due on public.agent_reminders (status, due_at);
alter table public.agent_reminders enable row level security;
drop policy if exists "reminders own" on public.agent_reminders;
create policy "reminders own" on public.agent_reminders for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 4. Recommendations the agent surfaced, with its reason and the member's feedback
create table if not exists public.agent_recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entity_type text not null check (entity_type in ('job','event','person')),
  entity_id text not null,
  score real not null,
  rationale text not null check (char_length(rationale) <= 400),
  features jsonb not null default '{}'::jsonb,
  surfaced_at timestamptz not null default now(),
  feedback text check (feedback in ('up','down','dismissed','acted')),
  feedback_at timestamptz);
create index if not exists agent_recs_user on public.agent_recommendations (user_id, surfaced_at desc);
create index if not exists agent_recs_entity on public.agent_recommendations (user_id, entity_type, entity_id);
alter table public.agent_recommendations enable row level security;
drop policy if exists "recs own" on public.agent_recommendations;
create policy "recs own" on public.agent_recommendations for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 5. Outreach items = the existing job_outreach table, widened for any target (person, job, event).
--    job_key stays the per-member unique key: the job's key for jobs, '<type>:<id>' for a person or event, so preparing
--    outreach to the same target again updates the one row. Statuses stay the existing set:
--    draft_ready → opened (member opened LinkedIn / copied the note) → sent (member confirmed) → follow_up_due → done.
alter table public.job_outreach add column if not exists entity_type text not null default 'job';
alter table public.job_outreach add column if not exists entity_id text;
alter table public.job_outreach add column if not exists target_url text;          -- e.g. their LinkedIn profile, opened by the member
alter table public.job_outreach add column if not exists channel text not null default 'linkedin';
alter table public.job_outreach add column if not exists context jsonb not null default '{}'::jsonb;
alter table public.job_outreach add column if not exists draft text;
alter table public.job_outreach add column if not exists approved_at timestamptz;
alter table public.job_outreach add column if not exists sent_at timestamptz;
do $$ begin
  alter table public.job_outreach add constraint job_outreach_channel_ck check (channel in ('linkedin','caravan','email'));
exception when duplicate_object then null; end $$;

-- 6. Send log: every hand-off to LinkedIn is the member's own click; this records it and enforces the daily cap
create table if not exists public.outreach_dispatch_log (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  outreach_id uuid references public.job_outreach(id) on delete set null,
  channel text not null check (channel in ('linkedin','caravan','email')),
  action text not null check (action in ('staged','opened','copied','confirmed_sent','replied','no_reply')),
  at timestamptz not null default now());
create index if not exists outreach_dispatch_user_day on public.outreach_dispatch_log (user_id, channel, at desc);
alter table public.outreach_dispatch_log enable row level security;
drop policy if exists "dispatch own read" on public.outreach_dispatch_log;
create policy "dispatch own read" on public.outreach_dispatch_log for select using (user_id = auth.uid());
-- inserts only through outreach_stage_dispatch (below), so the cap can't be skipped

-- 7. Learned interest profile: explicit tags + decayed signal weights (half-life 21 days)
create or replace function public.agent_interest_profile()
returns jsonb language sql stable security invoker set search_path = public as $$
  with s as (
    select kind, entity_type, features, created_at,
      (case kind when 'apply' then 3 when 'rsvp' then 2.5 when 'attend' then 3 when 'send' then 2 when 'reply' then 3
                 when 'save' then 2 when 'follow' then 1.5 when 'draft' then 1 when 'dwell' then 0.6 when 'view' then 0.25
                 when 'goal' then 3 when 'unsave' then -1 when 'skip' then -1 when 'ignore' then -0.5 when 'dismiss' then -2 else 0 end)
      * power(0.5, extract(epoch from (now() - created_at)) / (21 * 86400.0)) as w
    from agent_signals where user_id = auth.uid() and created_at > now() - interval '180 days'),
  f as (
    select 'tag:' || lower(t) k, w from s, jsonb_array_elements_text(coalesce(features->'tags','[]'::jsonb)) t
    union all select 'company:' || lower(features->>'company'), w from s where features ? 'company'
    union all select 'cat:' || lower(features->>'cat'), w from s where features ? 'cat'
    union all select 'format:' || lower(features->>'format'), w from s where features ? 'format'
    union all select 'archetype:' || lower(features->>'archetype'), w from s where features ? 'archetype'),
  learned as (select k, round(sum(w)::numeric, 3) w from f where k is not null group by k having abs(sum(w)) >= 0.05)
  select jsonb_build_object(
    'explicit', coalesce((select jsonb_agg(jsonb_build_object('tag', tag_slug, 'weight', weight, 'primary', is_primary)) from user_interests where user_id = auth.uid()), '[]'::jsonb),
    'learned', coalesce((select jsonb_object_agg(k, w) from (select * from learned order by abs(w) desc limit 60) x), '{}'::jsonb),
    'signals_90d', (select count(*) from agent_signals where user_id = auth.uid() and created_at > now() - interval '90 days'),
    'settings', coalesce((select to_jsonb(a) - 'user_id' from agent_settings a where user_id = auth.uid()), '{}'::jsonb),
    'half_life_days', 21);
$$;
grant execute on function public.agent_interest_profile() to authenticated;

-- 8. Reset what the agent learned (signals and/or recommendations); explicit tags stay unless asked
create or replace function public.agent_reset_learning(p_scope text default 'signals')
returns jsonb language plpgsql security invoker set search_path = public as $$
declare n1 int := 0; n2 int := 0; n3 int := 0;
begin
  if auth.uid() is null then raise exception 'sign_in'; end if;
  if p_scope not in ('signals','recommendations','all') then raise exception 'bad_scope'; end if;
  if p_scope in ('signals','all') then delete from agent_signals where user_id = auth.uid(); get diagnostics n1 = row_count; end if;
  if p_scope in ('recommendations','all') then delete from agent_recommendations where user_id = auth.uid(); get diagnostics n2 = row_count; end if;
  if p_scope = 'all' then update user_interest_profiles set interest_graph_json = '{}'::jsonb, embedding_vector = null, updated_at = now() where user_id = auth.uid(); get diagnostics n3 = row_count; end if;
  return jsonb_build_object('signals_deleted', n1, 'recommendations_deleted', n2, 'profile_cleared', n3 > 0);
end $$;
grant execute on function public.agent_reset_learning(text) to authenticated;

-- 9. Stage a LinkedIn hand-off: checks the member's daily cap, logs it. Sending itself is the member's click on LinkedIn.
create or replace function public.outreach_stage_dispatch(p_outreach uuid, p_action text default 'opened')
returns jsonb language plpgsql security definer set search_path = public as $$
declare o job_outreach; cap int; used int;
begin
  if auth.uid() is null then raise exception 'sign_in'; end if;
  if p_action not in ('staged','opened','copied','confirmed_sent','replied','no_reply') then raise exception 'bad_action'; end if;
  select * into o from job_outreach where id = p_outreach and user_id = auth.uid();
  if not found then raise exception 'not_found'; end if;
  select coalesce((select linkedin_daily_cap from agent_settings where user_id = auth.uid()), 10) into cap;
  select count(*) into used from outreach_dispatch_log
    where user_id = auth.uid() and channel = o.channel and action = 'confirmed_sent' and at > now() - interval '24 hours';
  if p_action = 'confirmed_sent' and o.channel = 'linkedin' and used >= cap then
    return jsonb_build_object('ok', false, 'reason', 'daily_cap', 'cap', cap, 'used', used);
  end if;
  insert into outreach_dispatch_log (user_id, outreach_id, channel, action) values (auth.uid(), o.id, o.channel, p_action);
  update job_outreach set
    status = case p_action when 'confirmed_sent' then 'sent' when 'replied' then 'done' when 'no_reply' then 'follow_up_due'
                           when 'opened' then case when status = 'draft_ready' then 'opened' else status end else status end,
    approved_at = case when p_action in ('opened','copied') then coalesce(approved_at, now()) else approved_at end,
    sent_at = case when p_action = 'confirmed_sent' then now() else sent_at end,
    follow_up_at = case when p_action = 'confirmed_sent' then coalesce(follow_up_at, now() + interval '5 days') else follow_up_at end,
    updated_at = now()
  where id = o.id;
  if p_action = 'confirmed_sent' then
    insert into agent_reminders (user_id, kind, ref_id, title, due_at, payload, created_by)
    values (auth.uid(), 'outreach', o.id::text, 'Follow up with ' || coalesce(o.target_name, 'your contact'), coalesce(o.follow_up_at, now() + interval '5 days'),
            jsonb_build_object('company', o.company, 'target_url', o.target_url), 'agent')
    on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'cap', cap, 'used', used + case when p_action = 'confirmed_sent' then 1 else 0 end);
end $$;
revoke all on function public.outreach_stage_dispatch(uuid, text) from public;
grant execute on function public.outreach_stage_dispatch(uuid, text) to authenticated;

-- 10. Due-reminder sweep (cron, every 5 minutes): due reminders → in-app notification, respecting mute and quiet hours
create or replace function public.agent_due_sweep()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; st agent_settings; lh int;
begin
  for r in select * from agent_reminders where status in ('pending','snoozed') and due_at <= now() order by due_at limit 500 loop
    select * into st from agent_settings where user_id = r.user_id;
    if found then
      if st.nudges_muted or (st.mute_until is not null and st.mute_until > now()) then continue; end if;
      lh := extract(hour from now() at time zone st.tz);
      if (st.quiet_start > st.quiet_end and (lh >= st.quiet_start or lh < st.quiet_end))
         or (st.quiet_start < st.quiet_end and lh >= st.quiet_start and lh < st.quiet_end) then continue; end if;
    end if;
    insert into system_notifications (user_id, type, payload)
    values (r.user_id, 'agent_reminder', jsonb_build_object('reminder_id', r.id, 'kind', r.kind, 'ref_id', r.ref_id, 'title', r.title, 'due_at', r.due_at) || r.payload);
    update agent_reminders set status = 'sent', sent_at = now(), updated_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.agent_due_sweep() from public, anon, authenticated;

-- 11. Mirror existing deadlines into reminders (idempotent): interviews from tracked applications, outreach follow-ups
create or replace function public.agent_mirror_deadlines()
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; m int;
begin
  insert into agent_reminders (user_id, kind, ref_id, title, due_at, payload, created_by)
  select j.user_id, 'job', j.job_key, 'Interview: ' || coalesce(title, 'role') || coalesce(' at ' || company, ''), interview_at - interval '1 day',
         jsonb_build_object('company', company, 'url', url), 'agent'
  from job_tracked_applications j where interview_at > now() + interval '1 day'
    and not exists (select 1 from agent_reminders r where r.user_id = j.user_id and r.kind = 'job' and r.ref_id = j.job_key)
  on conflict do nothing;
  get diagnostics m = row_count; n := n + m;
  insert into agent_reminders (user_id, kind, ref_id, title, due_at, payload, created_by)
  select o.user_id, 'outreach', o.id::text, 'Follow up with ' || coalesce(target_name, 'your contact') || coalesce(' (' || company || ')', ''), follow_up_at,
         jsonb_build_object('company', company, 'target_url', target_url), 'agent'
  from job_outreach o where follow_up_at > now() and status <> 'done'
    and not exists (select 1 from agent_reminders r where r.user_id = o.user_id and r.kind = 'outreach' and r.ref_id = o.id::text)
  on conflict do nothing;
  get diagnostics m = row_count; n := n + m;
  return n;
end $$;
revoke all on function public.agent_mirror_deadlines() from public, anon, authenticated;

do $$ begin perform cron.unschedule('caravan-agent-sweep'); exception when others then null; end $$;
select cron.schedule('caravan-agent-sweep', '*/5 * * * *', $c$select public.agent_mirror_deadlines(); select public.agent_due_sweep();$c$);
