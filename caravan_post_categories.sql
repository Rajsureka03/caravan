-- Caravan · Feed post categories and sub-topics (Dec 3, 2026)
-- Adds broader categories + specific sub-topics to Feed posts (public.feed_posts; Caravan has no separate "posts" table),
-- with GIN indexes so "posts in any of these categories" (&&) is fast. Safe for existing rows: both columns default to
-- an empty list and nothing else changes. Also creates the shared category list (read-only for members; the team edits it).
-- Run once in Supabase -> SQL Editor. Expected result: "Success. No rows returned".
begin;

alter table public.feed_posts
  add column if not exists categories text[] not null default '{}',
  add column if not exists subtopics  text[] not null default '{}';

alter table public.feed_posts drop constraint if exists feed_posts_categories_sane;
alter table public.feed_posts add constraint feed_posts_categories_sane
  check (cardinality(categories) <= 6 and cardinality(subtopics) <= 12) not valid;

create index if not exists feed_posts_categories_gin on public.feed_posts using gin (categories);
create index if not exists feed_posts_subtopics_gin  on public.feed_posts using gin (subtopics);

-- the shared list of broader categories and their sub-topics (members' own topics stay in their browser for now)
create table if not exists public.post_categories (
  slug       text primary key check (slug ~ '^[a-z0-9-]{2,40}$'),
  label      text not null,
  subtopics  jsonb not null default '[]'::jsonb,   -- [{ "slug": "opt-renewal", "label": "OPT renewal" }, ...]
  sort       int  not null default 0,
  created_at timestamptz not null default now()
);
alter table public.post_categories enable row level security;
drop policy if exists post_categories_read on public.post_categories;
create policy post_categories_read on public.post_categories for select to anon, authenticated using (true);

insert into public.post_categories (slug, label, subtopics, sort) values
  ('student-life',   'Student Life',     '[{"slug":"campus-life","label":"Campus life"},{"slug":"clubs","label":"Clubs"},{"slug":"social-events","label":"Social events"},{"slug":"orientation","label":"Orientation"},{"slug":"daily-routines","label":"Daily routines"}]', 1),
  ('gpa-academics',  'GPA & Academics',  '[{"slug":"grades","label":"Grades"},{"slug":"gpa","label":"GPA"},{"slug":"courses","label":"Courses"},{"slug":"study-tips","label":"Study tips"},{"slug":"class-registration","label":"Class registration"}]', 2),
  ('visa',           'Visa',             '[{"slug":"f-1","label":"F-1"},{"slug":"j-1","label":"J-1"},{"slug":"visa-interview","label":"Visa interview"},{"slug":"visa-stamping","label":"Visa stamping"},{"slug":"travel-signature","label":"Travel signature"}]', 3),
  ('immigration',    'Immigration',      '[{"slug":"opt","label":"OPT"},{"slug":"cpt","label":"CPT"},{"slug":"opt-renewal","label":"OPT renewal"},{"slug":"sevis","label":"SEVIS"},{"slug":"ead","label":"EAD"},{"slug":"work-authorization","label":"Work authorization"},{"slug":"status-compliance","label":"Status compliance"}]', 4),
  ('housing',        'Housing',          '[{"slug":"apartments","label":"Apartments"},{"slug":"studios","label":"Studios"},{"slug":"roommates","label":"Roommates"},{"slug":"leases","label":"Leases"},{"slug":"campus-living","label":"On / off-campus living"}]', 5),
  ('cost-budgeting', 'Cost & Budgeting', '[{"slug":"tuition","label":"Tuition"},{"slug":"rent-costs","label":"Rent costs"},{"slug":"budgeting","label":"Budgeting"},{"slug":"groceries","label":"Groceries"},{"slug":"living-expenses","label":"Living expenses"}]', 6)
on conflict (slug) do update set label = excluded.label, subtopics = excluded.subtopics, sort = excluded.sort;

commit;

-- Example: posts in Immigration OR Housing, newest first
--   select * from public.feed_posts where not hidden and categories && array['immigration','housing'] order by created_at desc limit 20;
-- To undo:
--   drop table if exists public.post_categories;
--   alter table public.feed_posts drop constraint if exists feed_posts_categories_sane, drop column if exists categories, drop column if exists subtopics;
