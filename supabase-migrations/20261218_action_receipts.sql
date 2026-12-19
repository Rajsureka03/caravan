-- Caravan Search Agent (Dec 18, 2026): opt-in preferences, action receipts, Tsenta handoff log, intro requests with consent
-- tiers, block / mute, per-community privacy, and agent metrics. APPLIED Dec 18, 2026 (founder approved) as migration "action_receipts".
--
-- Project rule: RLS on, NO table policies; members reach these tables only through the security-definer functions below
-- (set search_path = public, explicit grants). Nothing existing is changed except four new user_prefs columns; blocks use the existing user_blocks table.
--
-- Contract (client: caravan-next/apps/web/lib/agentApi.ts):
--   agent_prefs_get() -> jsonb                         agent_prefs_set(p jsonb) -> jsonb
--   receipt_log(kind, ref, meta, status) -> uuid       receipts_mine(p_limit) -> setof action_receipts
--   receipt_set_status(p_id, p_status) -> void         agent_metric(p_name, p_ref) -> void
--   request_intro(p_to, p_community, p_auto) -> uuid   respond_intro(p_id, p_accept) -> text
--   revoke_intro(p_id) -> void                         intros_mine() -> setof intro_requests
--   member_block_set(p_who, p_on) / member_mute_set(p_who, p_on) -> void      my_blocks_mutes() -> jsonb
--   community_privacy_set(p_community, p_visible, p_tier) -> void             agent_metrics_summary(p_days) -> jsonb (team)

-- ---------------------------------------------------------------- preferences (auto-RSVP is off by default)
alter table public.user_prefs add column if not exists auto_rsvp_enabled boolean not null default false;
alter table public.user_prefs add column if not exists auto_rsvp_tags text[] not null default '{}';
alter table public.user_prefs add column if not exists auto_rsvp_daily_cap smallint not null default 2;
alter table public.user_prefs add column if not exists intro_tier text not null default 'shortlist';
do $$ begin
  alter table public.user_prefs add constraint user_prefs_auto_rsvp_cap check (auto_rsvp_daily_cap between 0 and 5);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.user_prefs add constraint user_prefs_intro_tier check (intro_tier in ('shortlist','double_opt_in','auto_request'));
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- tables
create table if not exists public.action_receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('tsenta_handoff','auto_rsvp','rsvp_confirmed','intro_request','auto_intro')),
  ref text not null check (char_length(ref) between 1 and 300),
  meta jsonb not null default '{}'::jsonb check (pg_column_size(meta) < 8000),
  status text not null check (status in ('sent','applied','not_applied','undone','done','cancelled','pending','accepted','declined','revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists action_receipts_user_idx on public.action_receipts (user_id, created_at desc);
alter table public.action_receipts enable row level security;

create table if not exists public.intro_requests (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references auth.users(id) on delete cascade,
  to_id uuid not null references auth.users(id) on delete cascade,
  community text,
  auto boolean not null default false,
  status text not null default 'pending' check (status in ('pending','accepted','declined','revoked')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (from_id <> to_id)
);
create unique index if not exists intro_requests_open_pair on public.intro_requests (least(from_id, to_id), greatest(from_id, to_id)) where status in ('pending','accepted');
create index if not exists intro_requests_from_idx on public.intro_requests (from_id, created_at desc);
alter table public.intro_requests enable row level security;

-- Blocks reuse the existing public.user_blocks (blocker, blocked), which send_message, block_user and others already read.

create table if not exists public.user_mutes (
  user_id uuid not null references auth.users(id) on delete cascade,
  muted_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, muted_id)
);
alter table public.user_mutes enable row level security;

create table if not exists public.user_community_privacy (
  user_id uuid not null references auth.users(id) on delete cascade,
  community text not null check (char_length(community) between 1 and 120),
  visible boolean not null default true,
  tier text check (tier in ('shortlist','double_opt_in','auto_request')),
  primary key (user_id, community)
);
alter table public.user_community_privacy enable row level security;

create table if not exists public.agent_metrics (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (name in ('card_shown','gated_shown','gate_confirmed','not_a_match','tsenta_click')),
  ref text,
  created_at timestamptz not null default now()
);
create index if not exists agent_metrics_name_idx on public.agent_metrics (name, created_at);
alter table public.agent_metrics enable row level security;

-- ---------------------------------------------------------------- preferences
create or replace function public.agent_prefs_get() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.user_prefs;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into r from public.user_prefs where user_id = me;
  return jsonb_build_object(
    'autoRsvpEnabled', coalesce(r.auto_rsvp_enabled, false),
    'autoRsvpTags', to_jsonb(coalesce(r.auto_rsvp_tags, '{}')),
    'autoRsvpDailyCap', coalesce(r.auto_rsvp_daily_cap, 2),
    'introTier', coalesce(r.intro_tier, 'shortlist'),
    'communities', coalesce((select jsonb_agg(jsonb_build_object('community', community, 'visible', visible, 'tier', tier))
                             from public.user_community_privacy where user_id = me), '[]'::jsonb));
end $$;

create or replace function public.agent_prefs_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tags text[];
begin
  if me is null then raise exception 'not_signed_in'; end if;
  tags := coalesce((select array_agg(t) from (select distinct lower(left(trim(x), 40)) t from jsonb_array_elements_text(coalesce(p->'autoRsvpTags', '[]')) x
                     where trim(x) <> '' limit 30) s), '{}');
  insert into public.user_prefs (user_id) values (me) on conflict (user_id) do nothing;
  update public.user_prefs set
    auto_rsvp_enabled = coalesce((p->>'autoRsvpEnabled')::boolean, auto_rsvp_enabled),
    auto_rsvp_tags = case when p ? 'autoRsvpTags' then tags else auto_rsvp_tags end,
    auto_rsvp_daily_cap = coalesce(least(greatest((p->>'autoRsvpDailyCap')::int, 0), 5), auto_rsvp_daily_cap),
    intro_tier = coalesce(p->>'introTier', intro_tier)
  where user_id = me;
  return public.agent_prefs_get();
end $$;

create or replace function public.community_privacy_set(p_community text, p_visible boolean, p_tier text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  insert into public.user_community_privacy (user_id, community, visible, tier) values (me, lower(trim(p_community)), coalesce(p_visible, true), p_tier)
  on conflict (user_id, community) do update set visible = excluded.visible, tier = excluded.tier;
end $$;

-- ---------------------------------------------------------------- receipts
create or replace function public.receipt_log(p_kind text, p_ref text, p_meta jsonb, p_status text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if (select count(*) from public.action_receipts where user_id = me and created_at > now() - interval '1 day') >= 200 then raise exception 'rate_limited'; end if;
  insert into public.action_receipts (user_id, kind, ref, meta, status) values (me, p_kind, p_ref, coalesce(p_meta, '{}'), p_status) returning action_receipts.id into v_id;
  return v_id;
end $$;

create or replace function public.receipts_mine(p_limit int default 50) returns setof public.action_receipts
language sql stable security definer set search_path = public as $$
  select * from public.action_receipts where user_id = auth.uid() order by created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

-- Status changes the member may make: a Tsenta handoff's outcome, or undoing / cancelling their own action.
create or replace function public.receipt_set_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.action_receipts;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into r from public.action_receipts where id = p_id and user_id = me;
  if not found then raise exception 'not_found'; end if;
  if r.kind = 'tsenta_handoff' and p_status not in ('sent','applied','not_applied','undone') then raise exception 'bad_status'; end if;
  if r.kind in ('auto_rsvp','rsvp_confirmed') and p_status not in ('done','cancelled') then raise exception 'bad_status'; end if;
  if r.kind in ('intro_request','auto_intro') and p_status <> 'revoked' then raise exception 'bad_status'; end if;
  update public.action_receipts set status = p_status, updated_at = now() where id = p_id;
end $$;

create or replace function public.agent_metric(p_name text, p_ref text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return; end if;
  if (select count(*) from public.agent_metrics where user_id = me and created_at > now() - interval '1 hour') >= 300 then return; end if;
  insert into public.agent_metrics (user_id, name, ref) values (me, p_name, left(p_ref, 300));
end $$;

-- ---------------------------------------------------------------- block / mute
create or replace function public.member_block_set(p_who uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_who = me then raise exception 'bad_member'; end if;
  if p_on then
    insert into public.user_blocks (blocker, blocked) values (me, p_who) on conflict do nothing;
    update public.intro_requests set status = 'revoked', decided_at = now()
      where status = 'pending' and ((from_id = me and to_id = p_who) or (from_id = p_who and to_id = me));
  else delete from public.user_blocks where blocker = me and blocked = p_who; end if;
end $$;

create or replace function public.member_mute_set(p_who uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_who = me then raise exception 'bad_member'; end if;
  if p_on then insert into public.user_mutes values (me, p_who, now()) on conflict do nothing;
  else delete from public.user_mutes where user_id = me and muted_id = p_who; end if;
end $$;

create or replace function public.my_blocks_mutes() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'blocked', coalesce((select jsonb_agg(blocked) from public.user_blocks where blocker = auth.uid()), '[]'::jsonb),
    'muted', coalesce((select jsonb_agg(muted_id) from public.user_mutes where user_id = auth.uid()), '[]'::jsonb));
$$;

-- ---------------------------------------------------------------- intros (the server re-checks every rule)
create or replace function public.request_intro(p_to uuid, p_community text default null, p_auto boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); my_tier text; their_tier text; their_visible boolean; my_country text; their_country text; v_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_to is null or p_to = me then raise exception 'bad_member'; end if;
  if exists (select 1 from public.user_blocks where (blocker = me and blocked = p_to) or (blocker = p_to and blocked = me)) then raise exception 'blocked'; end if;
  select coalesce(c.tier, u.intro_tier, 'shortlist') into my_tier from (select 1) x
    left join public.user_prefs u on u.user_id = me left join public.user_community_privacy c on c.user_id = me and c.community = lower(p_community);
  select coalesce(c.tier, u.intro_tier, 'shortlist'), coalesce(c.visible, true) into their_tier, their_visible from (select 1) x
    left join public.user_prefs u on u.user_id = p_to left join public.user_community_privacy c on c.user_id = p_to and c.community = lower(p_community);
  if not their_visible then raise exception 'hidden_in_community'; end if;
  if their_tier = 'shortlist' then raise exception 'peer_not_taking_intros'; end if;
  if my_tier = 'shortlist' then raise exception 'my_tier_shortlist'; end if;
  if (select count(*) from public.intro_requests where from_id = me and created_at > now() - interval '1 day') >= 5
     or (select count(*) from public.intro_requests where from_id = me and created_at > now() - interval '7 days') >= 20 then raise exception 'rate_limited'; end if;
  if p_auto then
    if my_tier <> 'auto_request' then raise exception 'my_tier_shortlist'; end if;
    select lower(country) into my_country from public.profiles where id = me;
    select lower(country) into their_country from public.profiles where id = p_to;
    if my_country is not null and their_country is not null and my_country <> their_country then raise exception 'cross_border_needs_both'; end if;
    if (select count(*) from public.intro_requests where from_id = me and auto and created_at > now() - interval '1 day') >= 3 then raise exception 'rate_limited'; end if;
  end if;
  begin
    insert into public.intro_requests (from_id, to_id, community, auto) values (me, p_to, lower(p_community), coalesce(p_auto, false)) returning intro_requests.id into v_id;
  exception when unique_violation then raise exception 'already_linked'; end;
  insert into public.action_receipts (user_id, kind, ref, meta, status)
    values (me, case when p_auto then 'auto_intro' else 'intro_request' end, v_id::text, jsonb_build_object('to', p_to, 'community', p_community), 'pending');
  return v_id;
end $$;

create or replace function public.respond_intro(p_id uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.intro_requests; s text := case when p_accept then 'accepted' else 'declined' end;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into r from public.intro_requests where id = p_id and to_id = me and status = 'pending';
  if not found then raise exception 'not_found'; end if;
  update public.intro_requests set status = s, decided_at = now() where id = p_id;
  update public.action_receipts set status = s, updated_at = now() where user_id = r.from_id and ref = p_id::text;
  return s;
end $$;

create or replace function public.revoke_intro(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  update public.intro_requests set status = 'revoked', decided_at = now() where id = p_id and from_id = me and status = 'pending';
  if not found then raise exception 'not_pending'; end if;
  update public.action_receipts set status = 'revoked', updated_at = now() where user_id = me and ref = p_id::text;
end $$;

create or replace function public.intros_mine() returns setof public.intro_requests
language sql stable security definer set search_path = public as $$
  select * from public.intro_requests where from_id = auth.uid() or to_id = auth.uid() order by created_at desc limit 200;
$$;

-- ---------------------------------------------------------------- team-only metrics
create or replace function public.agent_metrics_summary(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365)); active bigint;
begin
  if not exists (select 1 from public.caravan_team where user_id = auth.uid()) then raise exception 'not_team'; end if;
  select count(distinct user_id) into active from public.agent_metrics where created_at > since;
  return jsonb_build_object(
    'activeMembers', active,
    'optedIn', (select count(*) from public.user_prefs where auto_rsvp_enabled or intro_tier <> 'shortlist'),
    'gatedShown', (select count(*) from public.agent_metrics where name = 'gated_shown' and created_at > since),
    'gateConfirmed', (select count(*) from public.agent_metrics where name = 'gate_confirmed' and created_at > since),
    'cardsShown', (select count(*) from public.agent_metrics where name = 'card_shown' and created_at > since),
    'notAMatch', (select count(*) from public.agent_metrics where name = 'not_a_match' and created_at > since));
end $$;

-- ---------------------------------------------------------------- grants
revoke all on function public.agent_prefs_get(), public.agent_prefs_set(jsonb), public.community_privacy_set(text, boolean, text),
  public.receipt_log(text, text, jsonb, text), public.receipts_mine(int), public.receipt_set_status(uuid, text), public.agent_metric(text, text),
  public.member_block_set(uuid, boolean), public.member_mute_set(uuid, boolean), public.my_blocks_mutes(),
  public.request_intro(uuid, text, boolean), public.respond_intro(uuid, boolean), public.revoke_intro(uuid), public.intros_mine(),
  public.agent_metrics_summary(int) from public, anon;
grant execute on function public.agent_prefs_get(), public.agent_prefs_set(jsonb), public.community_privacy_set(text, boolean, text),
  public.receipt_log(text, text, jsonb, text), public.receipts_mine(int), public.receipt_set_status(uuid, text), public.agent_metric(text, text),
  public.member_block_set(uuid, boolean), public.member_mute_set(uuid, boolean), public.my_blocks_mutes(),
  public.request_intro(uuid, text, boolean), public.respond_intro(uuid, boolean), public.revoke_intro(uuid), public.intros_mine(),
  public.agent_metrics_summary(int) to authenticated;
