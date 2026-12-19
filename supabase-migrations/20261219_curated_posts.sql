-- Curated Feed drafts (Dec 19, 2026, Raj).
-- A daily Edge Function (feed-curator) reads official sources, has Claude write short "Caravan team" drafts with the
-- source linked, pairs a Pexels photo, and saves them here as status 'draft'. Nothing is shown in the app until a team
-- member approves and publishes it. Separate from public.feed_posts (members' own posts in the older app).
-- Project pattern: RLS on, no table policies; access only through security-definer functions.

create table if not exists public.curated_sources (
  id            bigint generated always as identity primary key,
  kind          text not null check (kind in ('rss', 'page')),
  url           text not null unique,
  label         text not null,
  city_scope    text[] not null default '{all}',
  category_hint text,
  active        boolean not null default true,
  last_read_at  timestamptz,
  last_error    text,
  created_at    timestamptz not null default now()
);
alter table public.curated_sources enable row level security;

create table if not exists public.curated_posts (
  id                  uuid primary key default gen_random_uuid(),
  category            text not null check (category in ('visa_work', 'arrival', 'housing', 'money', 'campus_life', 'events', 'safety')),
  city_scope          text[] not null default '{all}'
                      check (city_scope <@ array['all', 'atl', 'nyc', 'bos', 'bay', 'aus']::text[] and cardinality(city_scope) >= 1),
  title               text not null check (char_length(title) between 3 and 90),
  body                text not null check (char_length(body) between 20 and 400),
  image_url           text,
  image_alt           text,
  image_credit        text,
  image_credit_url    text,
  image_search_query  text,
  source_url          text not null unique,
  source_name         text not null,
  source_published_at timestamptz,
  disclaimer          text,
  status              text not null default 'draft' check (status in ('draft', 'approved', 'rejected', 'published')),
  model               text,
  created_at          timestamptz not null default now(),
  reviewed_at         timestamptz,
  reviewed_by         uuid,
  -- visa_work posts always carry the DSO disclaimer
  constraint curated_visa_disclaimer check (category <> 'visa_work' or coalesce(disclaimer, '') <> '')
);
alter table public.curated_posts enable row level security;
create index if not exists curated_posts_status_idx on public.curated_posts (status, created_at desc);

-- Team review (same owner check as the Marketplace review queue).
create or replace function public.curated_drafts()
returns setof public.curated_posts language sql stable security definer set search_path = public as $$
  select * from public.curated_posts
  where status in ('draft', 'approved') and public.market_is_owner()
  order by created_at desc limit 200;
$$;

create or replace function public.curated_review(p_id uuid, p_status text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.market_is_owner() then raise exception 'not_owner'; end if;
  if p_status not in ('approved', 'rejected', 'published', 'draft') then raise exception 'bad_status'; end if;
  update public.curated_posts set status = p_status, reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  return found;
end $$;

-- For the Feed later: published posts only, for one hub (or everything).
create or replace function public.curated_published(p_city text default null)
returns table (id uuid, category text, city_scope text[], title text, body text, image_url text, image_alt text,
               image_credit text, image_credit_url text, source_url text, source_name text, disclaimer text, reviewed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select id, category, city_scope, title, body, image_url, image_alt, image_credit, image_credit_url,
         source_url, source_name, disclaimer, reviewed_at
  from public.curated_posts
  where status = 'published' and (p_city is null or 'all' = any(city_scope) or p_city = any(city_scope))
  order by reviewed_at desc nulls last limit 100;
$$;

revoke all on function public.curated_drafts() from public, anon;
revoke all on function public.curated_review(uuid, text) from public, anon;
revoke all on function public.curated_published(text) from public;
grant execute on function public.curated_drafts() to authenticated;
grant execute on function public.curated_review(uuid, text) to authenticated;
grant execute on function public.curated_published(text) to anon, authenticated;

-- Sources: official and school international-office pages whose robots.txt allows reading (checked Dec 19, 2026).
-- No New York source yet: Columbia ISSO and MIT ISO refuse automated reads, NYU serves a bot challenge.
insert into public.curated_sources (kind, url, label, city_scope, category_hint) values
  ('rss',  'https://studyinthestates.dhs.gov/rss.xml',                              'Study in the States (DHS)',           '{all}', 'visa_work'),
  ('rss',  'https://www.uscis.gov/news/rss-feed/22984',                             'USCIS alerts',                        '{all}', 'visa_work'),
  ('page', 'https://isss.oie.gatech.edu/immigration-news-updates',                  'Georgia Tech ISSS',                   '{atl}', 'visa_work'),
  ('rss',  'https://international.northeastern.edu/ogs/feed/',                      'Northeastern Office of Global Services', '{bos}', null),
  ('page', 'https://internationaloffice.berkeley.edu/immigration/policy-updates',   'Berkeley International Office',       '{bay}', 'visa_work'),
  ('page', 'https://global.utexas.edu/isss/immigration/immigration-updates',        'UT Austin ISSS',                      '{aus}', 'visa_work')
on conflict (url) do nothing;
