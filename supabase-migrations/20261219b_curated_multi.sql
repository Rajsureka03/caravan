-- Curated Feed, agent v4 (Dec 19, 2026, Raj approved): the feed agent may write 1-4 cards from one article and
-- general "Caravan team tips" (post_type 'evergreen') with no source link. Drafts still need the owner to publish them.
-- One row per (kind, source link, title) instead of one per source link.

alter table public.curated_posts
  add column if not exists post_type text not null default 'source' check (post_type in ('source', 'evergreen'));

alter table public.curated_posts drop constraint if exists curated_posts_source_url_key;
alter table public.curated_posts alter column source_url drop not null;
alter table public.curated_posts alter column source_name drop not null;

-- a source post links its source; a tip has none and always carries a note
alter table public.curated_posts drop constraint if exists curated_source_shape;
alter table public.curated_posts add constraint curated_source_shape check (
  (post_type = 'source' and coalesce(source_url, '') <> '')
  or (post_type = 'evergreen' and source_url is null and coalesce(disclaimer, '') <> ''));

alter table public.curated_posts
  add column if not exists dedupe_key text generated always as
    (post_type || '|' || coalesce(source_url, '') || '|' || lower(regexp_replace(title, '\s+', ' ', 'g'))) stored;
create unique index if not exists curated_posts_dedupe_key on public.curated_posts (dedupe_key);
create index if not exists curated_posts_source_url_idx on public.curated_posts (source_url);

-- Published posts now also say what kind they are (return type changes, so drop and recreate).
drop function if exists public.curated_published(text);
create function public.curated_published(p_city text default null)
returns table (id uuid, category text, city_scope text[], title text, body text, image_url text, image_alt text,
               image_credit text, image_credit_url text, source_url text, source_name text, disclaimer text, reviewed_at timestamptz,
               post_type text)
language sql stable security definer set search_path = public as $$
  select id, category, city_scope, title, body, image_url, image_alt, image_credit, image_credit_url,
         source_url, source_name, disclaimer, reviewed_at, post_type
  from public.curated_posts
  where status = 'published' and (p_city is null or 'all' = any(city_scope) or p_city = any(city_scope))
  order by reviewed_at desc nulls last limit 100;
$$;
revoke all on function public.curated_published(text) from public;
grant execute on function public.curated_published(text) to anon, authenticated;
