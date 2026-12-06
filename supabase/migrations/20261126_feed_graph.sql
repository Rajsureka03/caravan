-- Nov 26, 2026: "Connect your world" + taste graph for the Feed (Profile-to-Feed engine).
-- APPLIED Nov 26, 2026 (founder approved) to project javznbuiujiywzavssiw as migration 20261126_feed_graph.
--
-- Four new tables, nothing existing changes. Project pattern: RLS on with NO table policies; the page and the Worker
-- reach these tables only through the security-definer functions below, which always act on auth.uid() (the member's
-- own Supabase session token is sent with every call, so no service-role key is needed anywhere).
--
-- OAuth tokens (YouTube, Reddit, LinkedIn; X later) are stored ENCRYPTED by the Worker (AES-GCM, key = Worker secret
-- FEED_TOKEN_KEY). The database never sees a plain token, and the browser only ever holds the sealed form.

create table if not exists public.user_social_connections (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  uuid not null references auth.users(id) on delete cascade,
  platform                 text not null check (platform in ('youtube','instagram','snapchat','tiktok','reddit','x','linkedin')),
  connection_type          text not null check (connection_type in ('oauth','public_handle')),
  external_handle          text check (char_length(external_handle) <= 120),
  access_token_encrypted   text check (char_length(access_token_encrypted) <= 8000),
  refresh_token_encrypted  text check (char_length(refresh_token_encrypted) <= 8000),
  token_expires_at         timestamptz,
  last_synced_at           timestamptz,
  status                   text not null default 'active' check (status in ('active','expired','revoked','error')),
  created_at               timestamptz not null default now(),
  unique (user_id, platform)
);

create table if not exists public.user_interest_profiles (
  user_id              uuid primary key references auth.users(id) on delete cascade,
  interest_graph_json  jsonb not null default '{}'::jsonb,
  embedding_vector     real[],          -- optional; pgvector can replace this later without changing the functions
  updated_at           timestamptz not null default now(),
  constraint uip_size check (pg_column_size(interest_graph_json) < 60000)
);

create table if not exists public.feed_items_cache (
  id                 uuid primary key default gen_random_uuid(),
  platform           text not null check (platform in ('youtube','instagram','snapchat','tiktok','reddit','x','linkedin')),
  external_post_id   text not null check (char_length(external_post_id) <= 200),
  author_handle      text,
  author_avatar_url  text,
  media_type         text not null check (media_type in ('short_video','long_video','carousel','text_post','thread','article')),
  title_or_caption   text check (char_length(title_or_caption) <= 2000),
  media_url          text,
  thumbnail_url      text,
  deep_link_url      text not null,
  published_at       timestamptz,
  raw_metrics_json   jsonb not null default '{}'::jsonb,
  content_hash       text,             -- same clip posted on several platforms -> same hash (cross-platform dedupe)
  fetched_at         timestamptz not null default now(),
  unique (platform, external_post_id)
);
create index if not exists feed_items_cache_hash on public.feed_items_cache (content_hash);
create index if not exists feed_items_cache_fetched on public.feed_items_cache (fetched_at);

create table if not exists public.user_feed_interactions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  feed_item_id  text not null check (char_length(feed_item_id) <= 240),   -- "<platform>:<external id>" (also covers Caravan's own curated posts)
  action        text not null check (action in ('view','dwell','like','save','share','dismiss','mute_topic','more_like','less_like')),
  dwell_ms      integer check (dwell_ms between 0 and 3600000),
  topic         text check (char_length(topic) <= 80),
  created_at    timestamptz not null default now()
);
create index if not exists user_feed_interactions_user on public.user_feed_interactions (user_id, created_at desc);

alter table public.user_social_connections enable row level security;
alter table public.user_interest_profiles  enable row level security;
alter table public.feed_items_cache        enable row level security;
alter table public.user_feed_interactions  enable row level security;
revoke all on public.user_social_connections, public.user_interest_profiles, public.feed_items_cache, public.user_feed_interactions from anon, authenticated;

-- ---------- connections ----------
create or replace function public.feed_save_connection(p_platform text, p_type text, p_handle text,
  p_access text default null, p_refresh text default null, p_expires timestamptz default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into user_social_connections (user_id, platform, connection_type, external_handle, access_token_encrypted, refresh_token_encrypted, token_expires_at, status)
  values (auth.uid(), p_platform, p_type, nullif(trim(p_handle), ''), p_access, p_refresh, p_expires, 'active')
  on conflict (user_id, platform) do update set connection_type = excluded.connection_type, external_handle = excluded.external_handle,
    access_token_encrypted = excluded.access_token_encrypted,
    refresh_token_encrypted = coalesce(excluded.refresh_token_encrypted, user_social_connections.refresh_token_encrypted),
    token_expires_at = excluded.token_expires_at, status = 'active';
end $$;

-- the Worker reads the sealed tokens back (they're useless without FEED_TOKEN_KEY)
create or replace function public.feed_my_connections()
returns table (platform text, connection_type text, external_handle text, access_token_encrypted text, refresh_token_encrypted text, token_expires_at timestamptz, last_synced_at timestamptz, status text)
language sql security definer set search_path = public stable as $$
  select platform, connection_type, external_handle, access_token_encrypted, refresh_token_encrypted, token_expires_at, last_synced_at, status
  from user_social_connections where user_id = auth.uid();
$$;

create or replace function public.feed_mark_synced(p_platform text, p_status text default 'active', p_access text default null, p_expires timestamptz default null)
returns void language sql security definer set search_path = public as $$
  update user_social_connections set last_synced_at = now(), status = p_status,
    access_token_encrypted = coalesce(p_access, access_token_encrypted), token_expires_at = coalesce(p_expires, token_expires_at)
  where user_id = auth.uid() and platform = p_platform;
$$;

create or replace function public.feed_remove_connection(p_platform text)
returns void language sql security definer set search_path = public as $$
  delete from user_social_connections where user_id = auth.uid() and platform = p_platform;
$$;

-- ---------- taste graph ----------
create or replace function public.feed_save_profile(p_graph jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into user_interest_profiles (user_id, interest_graph_json, updated_at) values (auth.uid(), p_graph, now())
  on conflict (user_id) do update set interest_graph_json = excluded.interest_graph_json, updated_at = now();
end $$;

create or replace function public.feed_my_profile()
returns jsonb language sql security definer set search_path = public stable as $$
  select interest_graph_json from user_interest_profiles where user_id = auth.uid();
$$;

-- ---------- shared item cache (public posts only; any signed-in member's sync can add to it) ----------
create or replace function public.feed_cache_items(p_items jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if jsonb_array_length(p_items) > 200 then raise exception 'too_many'; end if;
  insert into feed_items_cache (platform, external_post_id, author_handle, author_avatar_url, media_type, title_or_caption, media_url, thumbnail_url, deep_link_url, published_at, raw_metrics_json, content_hash)
  select i->>'platform', i->>'external_post_id', i->>'author_handle', i->>'author_avatar_url', i->>'media_type', left(i->>'title_or_caption', 2000),
         i->>'media_url', i->>'thumbnail_url', i->>'deep_link_url', (i->>'published_at')::timestamptz, coalesce(i->'raw_metrics_json', '{}'::jsonb), i->>'content_hash'
  from jsonb_array_elements(p_items) i
  on conflict (platform, external_post_id) do update set raw_metrics_json = excluded.raw_metrics_json, fetched_at = now();
  get diagnostics n = row_count; return n;
end $$;

-- ---------- interactions ----------
create or replace function public.feed_log_interaction(p_item text, p_action text, p_dwell integer default null, p_topic text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if (select count(*) from user_feed_interactions where user_id = auth.uid() and created_at > now() - interval '1 day') >= 2000 then return; end if;
  insert into user_feed_interactions (user_id, feed_item_id, action, dwell_ms, topic) values (auth.uid(), p_item, p_action, p_dwell, p_topic);
end $$;

create or replace function public.feed_my_signals(p_days integer default 30)
returns table (feed_item_id text, action text, topic text, dwell_ms integer, created_at timestamptz)
language sql security definer set search_path = public stable as $$
  select feed_item_id, action, topic, dwell_ms, created_at from user_feed_interactions
  where user_id = auth.uid() and created_at > now() - make_interval(days => least(greatest(p_days, 1), 90))
  order by created_at desc limit 500;
$$;

revoke all on function public.feed_save_connection(text, text, text, text, text, timestamptz), public.feed_my_connections(), public.feed_mark_synced(text, text, text, timestamptz),
  public.feed_remove_connection(text), public.feed_save_profile(jsonb), public.feed_my_profile(), public.feed_cache_items(jsonb),
  public.feed_log_interaction(text, text, integer, text), public.feed_my_signals(integer) from public, anon;
grant execute on function public.feed_save_connection(text, text, text, text, text, timestamptz), public.feed_my_connections(), public.feed_mark_synced(text, text, text, timestamptz),
  public.feed_remove_connection(text), public.feed_save_profile(jsonb), public.feed_my_profile(), public.feed_cache_items(jsonb),
  public.feed_log_interaction(text, text, integer, text), public.feed_my_signals(integer) to authenticated;
