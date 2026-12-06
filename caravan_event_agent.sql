-- =====================================================================================================================
-- caravan_event_agent.sql  ·  Pass 83 (Dec 3, 2026)
-- In-app registration agent for outside events (Edge Function event-agent).
--
--   1. event_registrations gains the agent's bookkeeping. The registration states map onto the existing column:
--        PENDING / AUTHENTICATING / IN_PROGRESS  -> shown live in the app while the agent runs (not stored)
--        ACTION_REQUIRED                         -> external_registration_status = 'pending_external' + action_type + handoff_url
--        REGISTERED                              -> 'confirmed' (+ external_confirmation_id when the platform returns one)
--        FAILED                                  -> 'failed' + error_reason
--      plus platform (CAMPUS_LABS | EVENTBRITE | MEETUP | OTHER) and external_event_id.
--   2. engage_tenants: one row per school that gives Caravan a Campus Labs Engage API key with RSVP permission. The key
--      itself lives encrypted in Supabase Vault; only the Edge Function (service role) can read it. Empty until a campus
--      signs on: add one with  select public.engage_tenant_set(139755, 'https://engage-api.campuslabs.com', '<key>', true, true);
--   3. Eventbrite OAuth tokens move out of plain text (event_link_accounts.access_token) into Vault.
--
-- Safe to run more than once. Run AFTER caravan_external_rsvp.sql.
-- =====================================================================================================================
begin;

-- 1. Agent bookkeeping on registrations ------------------------------------------------------------------------------
alter table public.event_registrations
  add column if not exists platform text,
  add column if not exists external_event_id text,
  add column if not exists action_type text,
  add column if not exists handoff_url text,
  add column if not exists error_reason text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'event_registrations_platform_chk') then
    alter table public.event_registrations add constraint event_registrations_platform_chk
      check (platform is null or platform in ('CAMPUS_LABS', 'EVENTBRITE', 'MEETUP', 'OTHER'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'event_registrations_action_chk') then
    alter table public.event_registrations add constraint event_registrations_action_chk
      check (action_type is null or action_type in ('CONNECT_EVENTBRITE', 'COMPLETE_ON_PLATFORM', 'MANUAL_CONFIRMATION', 'MFA_CHALLENGE'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'event_registrations_agent_len') then
    alter table public.event_registrations add constraint event_registrations_agent_len
      check (coalesce(char_length(external_event_id), 0) <= 100 and coalesce(char_length(handoff_url), 0) <= 1000 and coalesce(char_length(error_reason), 0) <= 300);
  end if;
end $$;

-- 2. Campus Labs Engage keys per school (Vault) ----------------------------------------------------------------------
create table if not exists public.engage_tenants (
  school_unitid integer primary key references public.schools (unitid) on delete cascade,
  base_url      text not null check (base_url ~ '^https://[a-z0-9.-]+(/.*)?$'),
  rsvp_path     text not null default '/api/v3.0/events/event/{eventId}/rsvp',   -- confirm against the campus's own API docs
  key_secret_id uuid,
  can_rsvp      boolean not null default false,
  enabled       boolean not null default false,
  notes         text,
  updated_at    timestamptz not null default now()
);
alter table public.engage_tenants enable row level security;   -- no policies: members and visitors can't read it at all
revoke all on public.engage_tenants from anon, authenticated;

create or replace function public.engage_tenant_set(p_unitid integer, p_base_url text, p_api_key text, p_can_rsvp boolean,
                                                    p_enabled boolean, p_rsvp_path text default null) returns void
language plpgsql security definer set search_path = public, vault as $$
declare cur public.engage_tenants; sid uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'supabase_admin') then raise exception 'not_allowed'; end if;
  select * into cur from public.engage_tenants where school_unitid = p_unitid;
  if p_api_key is not null and p_api_key <> '' then
    if cur.key_secret_id is not null then perform vault.update_secret(cur.key_secret_id, p_api_key); sid := cur.key_secret_id;
    else sid := vault.create_secret(p_api_key, 'engage:' || p_unitid, 'Campus Labs Engage API key for school ' || p_unitid); end if;
  else sid := cur.key_secret_id; end if;
  insert into public.engage_tenants (school_unitid, base_url, rsvp_path, key_secret_id, can_rsvp, enabled, updated_at)
  values (p_unitid, rtrim(p_base_url, '/'), coalesce(p_rsvp_path, '/api/v3.0/events/event/{eventId}/rsvp'), sid, p_can_rsvp, p_enabled, now())
  on conflict (school_unitid) do update set base_url = excluded.base_url, rsvp_path = coalesce(p_rsvp_path, engage_tenants.rsvp_path),
    key_secret_id = excluded.key_secret_id, can_rsvp = excluded.can_rsvp, enabled = excluded.enabled, updated_at = now();
end $$;
revoke all on function public.engage_tenant_set(integer, text, text, boolean, boolean, text) from public, anon, authenticated;

create or replace function public.engage_tenant_for(p_unitid integer) returns jsonb
language plpgsql stable security definer set search_path = public, vault as $$
declare t public.engage_tenants; k text;
begin
  select * into t from public.engage_tenants where school_unitid = p_unitid and enabled and can_rsvp;
  if not found or t.key_secret_id is null then return null; end if;
  select decrypted_secret into k from vault.decrypted_secrets where id = t.key_secret_id;
  if k is null then return null; end if;
  return jsonb_build_object('base_url', t.base_url, 'rsvp_path', t.rsvp_path, 'api_key', k);
end $$;
revoke all on function public.engage_tenant_for(integer) from public, anon, authenticated;
grant execute on function public.engage_tenant_for(integer) to service_role;

-- 3. Eventbrite (and any future OAuth) tokens in Vault ---------------------------------------------------------------
alter table public.event_link_accounts add column if not exists token_secret_id uuid;

create or replace function public.link_token_put(p_uid uuid, p_provider text, p_token text) returns void
language plpgsql security definer set search_path = public, vault as $$
declare sid uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'supabase_admin') then raise exception 'not_allowed'; end if;
  select token_secret_id into sid from public.event_link_accounts where user_id = p_uid and provider = p_provider;
  if sid is not null then perform vault.update_secret(sid, p_token);
  else sid := vault.create_secret(p_token, 'link:' || p_provider || ':' || p_uid, 'OAuth token'); end if;
  update public.event_link_accounts set token_secret_id = sid, access_token = null where user_id = p_uid and provider = p_provider;
end $$;
create or replace function public.link_token_get(p_uid uuid, p_provider text) returns text
language plpgsql stable security definer set search_path = public, vault as $$
declare sid uuid; tok text; plain text;
begin
  select token_secret_id, access_token into sid, plain from public.event_link_accounts where user_id = p_uid and provider = p_provider;
  if sid is not null then select decrypted_secret into tok from vault.decrypted_secrets where id = sid; return tok; end if;
  return plain;   -- not moved yet
end $$;
create or replace function public.link_token_forget(p_uid uuid, p_provider text) returns void
language plpgsql security definer set search_path = public, vault as $$
declare sid uuid;
begin
  select token_secret_id into sid from public.event_link_accounts where user_id = p_uid and provider = p_provider;
  if sid is not null then delete from vault.secrets where id = sid; end if;
end $$;
revoke all on function public.link_token_put(uuid, text, text), public.link_token_get(uuid, text), public.link_token_forget(uuid, text) from public, anon, authenticated;
grant execute on function public.link_token_put(uuid, text, text), public.link_token_get(uuid, text), public.link_token_forget(uuid, text) to service_role;

-- move any tokens that are still in plain text
do $$ declare r record; begin
  for r in select user_id, provider, access_token from public.event_link_accounts where access_token is not null and token_secret_id is null loop
    perform public.link_token_put(r.user_id, r.provider, r.access_token);
  end loop;
end $$;

commit;
-- Checks: select count(*) from public.event_link_accounts where access_token is not null;   -- 0
--         select * from public.engage_tenants;                                              -- empty until a campus signs on
