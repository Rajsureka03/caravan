-- Caravan · niche & interest filters (Dec 1, 2026)
-- Run once in the Supabase SQL Editor (project javznbuiujiywzavssiw). Safe to re-run: every step is IF NOT EXISTS / ON CONFLICT.
-- Adds: the shared taxonomy, each member's saved niches, tags + metadata on the three listing types, GIN indexes,
-- RLS, an auto-tagger that fills empty tags on insert/update, and a backfill of existing rows.

begin;

-- 1. Shared taxonomy -------------------------------------------------------------------------------------------------
create table if not exists public.niches_and_interests (
  slug         text primary key check (slug ~ '^[a-z0-9-]+$'),
  label        text not null,
  short_label  text not null,
  category     text not null check (category in ('origin-culture', 'dietary-lifestyle', 'budget-vibe', 'academic-career', 'social-activity')),
  match_pattern text,              -- case-insensitive POSIX regex used by the auto-tagger (same rules as the app)
  sort_order   int not null default 0,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);
insert into public.niches_and_interests (slug, label, short_label, category, match_pattern, sort_order) values
  ('south-asian', 'South Asian / Desi', 'Desi', 'origin-culture', '\y(desi|indian|india|pakistan\w*|bangladesh\w*|nepal\w*|sri lank\w*|tamil|telugu|punjabi|gujarati|bengali|malayal\w*|kannada|marathi|hindi|urdu|bollywood|bhangra|garba|dandiya|diwali|holi|navratri|biryani|dosa|masala|tikka|tandoori|samosa|curry|himalayan|tibetan|momo)\y', 1),
  ('east-asian', 'East Asian', 'East Asian', 'origin-culture', '\y(k-?pop|korean?|korea|chinese|china|mandarin|cantonese|taiwan\w*|hong kong|japan\w*|anime|manga|lunar new year|mid-autumn|ramen|sushi|izakaya|dim sum|dumplings?|hot ?pot|boba|bubble tea|kbbq|bibimbap|udon|szechuan|sichuan|mongolian|한국|中文|日本)\y', 2),
  ('southeast-asian', 'Southeast Asian', 'SE Asian', 'origin-culture', '\y(vietnam\w*|vsa|pho|banh mi|thai|thailand|filipin[oa]s?|philippine\w*|pinoy|malaysia\w*|indonesia\w*|singapore\w*|cambodia\w*|khmer|lao|laotian|burmese|myanmar|hmong|ube|adobo)\y', 3),
  ('middle-eastern', 'Middle Eastern & North African', 'MENA', 'origin-culture', '\y(arab|arabic|middle[- ]eastern?|lebanese|lebanon|turk\w*|türkiye|persian|iran\w*|nowruz|kurdish|egypt\w*|morocc\w*|tunisia\w*|algeria\w*|palestin\w*|syria\w*|iraq\w*|jordan\w*|yemen\w*|afghan\w*|shawarma|falafel|kebabs?|koo?bi?de|hummus|mediterranean|gyro|ramadan|iftar|eid)\y', 4),
  ('african', 'African & Caribbean', 'African', 'origin-culture', '\y(africa|african|afro\w*|afrobeats?|amapiano|ethiopia\w*|eritrea\w*|nigeria\w*|naija|ghana\w*|kenya\w*|somali\w*|senegal\w*|cameroon\w*|uganda\w*|jollof|injera|caribbean|carib\w*|jamaica\w*|haiti\w*|trinidad\w*|soca|dancehall|reggae|calypso)\y', 5),
  ('latin-american', 'Latin American', 'Latin', 'origin-culture', '\y(latin[aox]?|latine|latinx|hispanic|mexic\w*|tex-mex|tacos?|burritos?|taqueria|salsa|bachata|reggaeton|cumbia|merengue|colombia\w*|venezuel\w*|peru\w*|brazil\w*|argentin\w*|chile\w*|cuba\w*|puerto ric\w*|dominican|salvador\w*|guatemal\w*|honduras|arepas?|empanadas?|pupusas?|noche|fiesta|cafecito|d[ií]a de)\y', 6),
  ('european', 'European', 'European', 'origin-culture', '\y(europe\w*|french|fran[cç]ais\w*|france|german\w*|deutsch|italian|italy|spain|spanish|portug\w*|greek|greece|irish|ireland|british|polish|ukrain\w*|russian|dutch|swedish|nordic|oktoberfest|christmas market)\y', 7),
  ('cultural-events', 'Cultural events', 'Cultural', 'origin-culture', '\y(cultur\w*|heritage|intercultural|multicultural|diaspora|traditional|festival|celebrat\w*|diwali|holi|lunar new year|nowruz|eid|d[ií]a de)\y', 8),
  ('halal-food', 'Halal', 'Halal', 'dietary-lifestyle', '\y(halal|zabiha)\y', 9),
  ('vegetarian-vegan', 'Vegetarian & vegan', 'Veg', 'dietary-lifestyle', '\y(vegan|vegetarian|veggie|plant[- ]based|vegetarian-friendly)\y', 10),
  ('wellness-fitness', 'Wellness & fitness', 'Wellness', 'dietary-lifestyle', '\y(wellness|well-being|wellbeing|self-care|yoga|meditat\w*|mindful\w*|fitness|workout|gym|pilates|zumba|mental health|run club)\y', 11),
  ('furniture-housing', 'Furniture & housing', 'Housing', 'dietary-lifestyle', '\y(furniture|desk|chairs?|couch|sofa|dresser|mattress|bed ?frame|bedding|ikea|sublet\w*|sublease\w*|apartment|roommates?|housing|lease|kitchen|move-?in|move-?out)\y', 12),
  ('budget-friendly', 'Budget-friendly', 'Budget', 'budget-vibe', '\y(cheap|budget|affordable|cheap eats|inexpensive|happy hour|\$\d\y|under \$\d+)\y', 13),
  ('student-deals', 'Student deals', 'Deals', 'budget-vibe', '\y(student discounts?|student deals?|student tickets?|student pricing|students? get|with (your )?student id|student special)\y', 14),
  ('free-stuff', 'Free', 'Free', 'budget-vibe', '\y(free|no cost|complimentary|giveaway|free food|free admission)\y', 15),
  ('nightlife-clubs', 'Nightlife & clubs', 'Nightlife', 'budget-vibe', '\y(nightlife|night ?club|club night|dance club|dance floor|live dj|dj|rave|party|parties|lounge|bar crawl|rooftop|speakeasy|cocktails?)\y', 16),
  ('live-music', 'Music & arts', 'Music & arts', 'budget-vibe', '\y(live music|concert|jazz|band|choir|orchestra|recital|open mic|gig|art|arts|gallery|museum|exhibit\w*|theat(er|re)|film|movie|cinema|screening|poetry|perform\w*|dance class|hip hop)\y', 17),
  ('late-night', 'Late night', 'Late night', 'budget-vibe', '\y(late[- ]night|open late|after hours|midnight|24 hours|24\/7|lock ?in)\y', 18),
  ('cafe-study-spots', 'Cafés & study spots', 'Cafés', 'budget-vibe', '\y(caf[eé]s?|coffee|espresso|latte|tea house|bakery|quiet study|wi-?fi|study spot|study hall|study (session|night|room|break))\y', 19),
  ('tech-ai', 'Tech & AI', 'Tech & AI', 'academic-career', '\y(ai|a\.i\.|artificial intelligence|machine learning|ml|data science|coding|programming|python|javascript|software|developer|hackathon|robotics|startups?|tech talk|tech meetup|technology|cyber\w*|computer science|wednesdai)\y', 20),
  ('career-networking', 'Career & networking', 'Career', 'academic-career', '\y(career|networking|recruit\w*|resume|cv|interview|internships?|jobs?|employer|hiring|linkedin|professional|mentor\w*|alumni|industry|info session)\y', 21),
  ('study-academic', 'Study & academics', 'Study', 'academic-career', '\y(study|studying|finals|exam|midterm|tutor\w*|lecture|seminar|workshop|research|academic|textbooks?|calculator|mcat|sat prep|gre|gmat|lsat|course|class notes|study abroad)\y', 22),
  ('sports-pickup', 'Sports & pickup games', 'Sports', 'social-activity', '\y(sports?|soccer|football|futsal|basketball|cricket|volleyball|tennis|badminton|table tennis|ping pong|pickleball|pickup (games?|soccer|basketball|volleyball)|intramural|hockey|baseball|rugby|swim\w*|climb\w*|bouldering|martial arts|taekwondo|karate|boxing|game day|sports bar)\y', 23),
  ('language-exchange', 'Language exchange', 'Languages', 'social-activity', '\y(language exchange|conversation (exchange|table|hour|group)|tandem|language partners?|practice (your )?(english|spanish|french|korean|mandarin|japanese|hindi|arabic)|언어 ?교환|esl)\y', 24),
  ('games-social', 'Games & hangouts', 'Hangouts', 'social-activity', '\y(game night|board games?|trivia|karaoke|movie night|mixer|meet ?up|hangout|hang out|social|potluck|games|bowling|escape room|group spot|ugly sweater)\y', 25),
  ('outdoors', 'Outdoors', 'Outdoors', 'social-activity', '\y(outdoors?|hik\w*|trail|camping|kayak\w*|park|garden|picnic|beltline|bike ride|bikes?|cycling|nature)\y', 26),
  ('volunteering', 'Volunteering', 'Volunteering', 'social-activity', '\y(volunteer\w*|community service|service project|food bank|fundrais\w*|charity|donat\w*)\y', 27)
on conflict (slug) do update set label = excluded.label, short_label = excluded.short_label, category = excluded.category,
  match_pattern = excluded.match_pattern, sort_order = excluded.sort_order;

alter table public.niches_and_interests enable row level security;
drop policy if exists "niches readable by everyone" on public.niches_and_interests;
create policy "niches readable by everyone" on public.niches_and_interests for select to anon, authenticated using (active);

-- 2. Each member's niches --------------------------------------------------------------------------------------------
create table if not exists public.user_interests (
  user_id    uuid not null references auth.users(id) on delete cascade,
  tag_slug   text not null references public.niches_and_interests(slug) on update cascade on delete cascade,
  weight     smallint not null default 1 check (weight between 1 and 5),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, tag_slug)
);
create index if not exists user_interests_tag_idx on public.user_interests (tag_slug);

alter table public.user_interests enable row level security;
drop policy if exists "read own interests" on public.user_interests;
drop policy if exists "add own interests" on public.user_interests;
drop policy if exists "change own interests" on public.user_interests;
drop policy if exists "remove own interests" on public.user_interests;
create policy "read own interests"   on public.user_interests for select to authenticated using (user_id = auth.uid());
create policy "add own interests"    on public.user_interests for insert to authenticated with check (user_id = auth.uid());
create policy "change own interests" on public.user_interests for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "remove own interests" on public.user_interests for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.user_interests to authenticated;
grant select on public.niches_and_interests to anon, authenticated;

-- 3. Tags + metadata on listings -------------------------------------------------------------------------------------
-- Events: member-posted events live in student_events (bundled feed events are tagged in the app with the same rules).
alter table public.student_events  add column if not exists tags text[] not null default '{}', add column if not exists metadata jsonb not null default '{}';
alter table public.market_listings add column if not exists tags text[] not null default '{}', add column if not exists metadata jsonb not null default '{}';
alter table public.deals           add column if not exists tags text[] not null default '{}', add column if not exists metadata jsonb not null default '{}';

-- Food & Nightlife: the curated picks ship inside the app today; this table is where they move when they're managed in Supabase.
create table if not exists public.food_nightlife_spots (
  id         uuid primary key default gen_random_uuid(),
  city_key   text not null,                         -- e.g. 'Atlanta, GA'
  section    text not null check (section in ('food', 'night')),
  name       text not null,
  area       text,
  category   text,                                  -- Casual Eats, Coffee & Bakery, Cocktail Bar, Dance Club …
  price_tier text check (price_tier in ('$', '$$', '$$$')),
  description text,
  tags       text[] not null default '{}',
  metadata   jsonb not null default '{}',           -- { "dietary": ["halal"], "late_night": true, "must_order": "…" }
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  unique (city_key, name)
);
alter table public.food_nightlife_spots enable row level security;
drop policy if exists "spots readable by everyone" on public.food_nightlife_spots;
create policy "spots readable by everyone" on public.food_nightlife_spots for select to anon, authenticated using (active);
grant select on public.food_nightlife_spots to anon, authenticated;

-- GIN indexes for fast tags @> (match all) and tags && (match any)
create index if not exists student_events_tags_gin   on public.student_events       using gin (tags);
create index if not exists market_listings_tags_gin  on public.market_listings      using gin (tags);
create index if not exists deals_tags_gin            on public.deals                using gin (tags);
create index if not exists food_spots_tags_gin       on public.food_nightlife_spots using gin (tags);
create index if not exists user_interests_user_idx   on public.user_interests (user_id);

-- 4. Auto-tagger -----------------------------------------------------------------------------------------------------
create or replace function public.niche_autotag(p_text text)
returns text[] language sql stable set search_path = public as $$
  select coalesce(array_agg(n.slug order by n.sort_order), '{}')
  from public.niches_and_interests n
  where n.active and n.match_pattern is not null and coalesce(p_text, '') ~* n.match_pattern;
$$;

-- How many of a member's niches an item matches (top niches count double); used for "For You" ranking server-side.
create or replace function public.niche_overlap(p_tags text[], p_user uuid default auth.uid())
returns int language sql stable set search_path = public as $$
  select coalesce(sum(case when ui.is_primary then 2 else 1 end), 0)::int
  from public.user_interests ui where ui.user_id = p_user and ui.tag_slug = any (coalesce(p_tags, '{}'));
$$;

create or replace function public.niche_fill_tags()
returns trigger language plpgsql set search_path = public as $$
declare t text;
begin
  if new.tags is not null and cardinality(new.tags) > 0 then return new; end if;   -- tags set by the app win
  if tg_table_name = 'market_listings' then t := concat_ws(' ', new.title, new.description, new.kind);
  elsif tg_table_name = 'student_events' then t := concat_ws(' ', new.event->>'title', new.event->>'desc', new.event->>'venue', new.event->>'host');
  elsif tg_table_name = 'deals' then t := concat_ws(' ', new.restaurant, new.title, new.details, array_to_string(new.cats, ' '));
  elsif tg_table_name = 'food_nightlife_spots' then t := concat_ws(' ', new.name, new.category, new.description);
  end if;
  new.tags := public.niche_autotag(t);
  return new;
end $$;

drop trigger if exists niche_tags_market on public.market_listings;
create trigger niche_tags_market before insert or update of title, description, tags on public.market_listings for each row execute function public.niche_fill_tags();
drop trigger if exists niche_tags_events on public.student_events;
create trigger niche_tags_events before insert or update of event, tags on public.student_events for each row execute function public.niche_fill_tags();
drop trigger if exists niche_tags_deals on public.deals;
create trigger niche_tags_deals before insert or update of title, details, tags on public.deals for each row execute function public.niche_fill_tags();
drop trigger if exists niche_tags_spots on public.food_nightlife_spots;
create trigger niche_tags_spots before insert or update of name, description, tags on public.food_nightlife_spots for each row execute function public.niche_fill_tags();

-- 5. Backfill existing rows (fires the trigger, which only fills empty tags) -------------------------------------------
update public.market_listings set tags = '{}' where cardinality(tags) = 0;
update public.student_events  set tags = '{}' where cardinality(tags) = 0;
update public.deals           set tags = '{}' where cardinality(tags) = 0;

commit;

-- Check: select slug, category from public.niches_and_interests order by sort_order;
--        select count(*) filter (where cardinality(tags) > 0) as tagged, count(*) from public.deals;
-- Example queries the app pattern maps to:
--   match any:  select * from market_listings where status = 'live' and tags && array['halal-food','south-asian'];
--   match all:  select * from market_listings where status = 'live' and tags @> array['halal-food','south-asian'];
--   For You:    select *, niche_overlap(tags) as score from market_listings where status = 'live' order by score desc, created_at desc;
