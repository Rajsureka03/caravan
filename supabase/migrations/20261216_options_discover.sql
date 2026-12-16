-- Options marketplace + personalized Discover (Dec 16, 2026). Additive only: new tables, two new nullable profile columns,
-- and security-definer functions. Project pattern (CLAUDE.md §4): RLS on, NO table policies, every read and write goes
-- through a function with `set search_path = public` and an explicit grant. Safe to run twice.
-- Seed rows (all labelled sample) are in 20261216_options_discover_seed.sql.

-- ---------------------------------------------------------------- profile signals Discover reads
alter table public.profiles add column if not exists budget_range text;
alter table public.profiles add column if not exists move_in_month date;
do $$ begin
  alter table public.profiles add constraint profiles_budget_range_chk
    check (budget_range is null or budget_range in ('under-1000', '1000-1500', '1500-2000', '2000-plus'));
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- catalog
create table if not exists public.option_categories (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,30}$'),
  label text not null check (length(label) between 2 and 40),
  sort smallint not null default 100,
  active boolean not null default true
);

create table if not exists public.market_options (
  id text primary key check (length(id) between 1 and 60),
  category text not null references public.option_categories(id),
  provider text not null check (length(provider) between 2 and 80),
  summary text not null check (length(summary) <= 200),
  -- {upfront, monthly, deposit: number|null, fees: [{label, amount, recurring}]} in USD
  cost jsonb not null default '{"upfront":null,"monthly":null,"deposit":null,"fees":[]}',
  -- {ssn: not-required|itin-ok|required, credit_history: bool, guarantor: none|optional|required, visa_notes}
  eligibility jsonb not null,
  documents text[] not null default '{}',
  tags text[] not null default '{}',
  -- {relationship: none|partner|sponsored, note}. Shown on every card; never used for ordering.
  disclosure jsonb not null default '{"relationship":"none"}',
  sample boolean not null default false,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint market_options_rel_chk check (disclosure->>'relationship' in ('none', 'partner', 'sponsored')),
  constraint market_options_ssn_chk check (eligibility->>'ssn' in ('not-required', 'itin-ok', 'required'))
);
create index if not exists market_options_category_idx on public.market_options (category) where active;

-- Reviews: members write them (pending until the team approves); verified = the reviewer's school email is confirmed.
create table if not exists public.option_reviews (
  id uuid primary key default gen_random_uuid(),
  option_id text not null references public.market_options(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text not null check (length(body) between 10 and 600),
  major text, home_country text, term text,
  verified boolean not null default false,
  sample boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'live', 'rejected')),
  created_at timestamptz not null default now()
);
create index if not exists option_reviews_option_idx on public.option_reviews (option_id) where status = 'live';
create unique index if not exists option_reviews_one_per_member on public.option_reviews (option_id, user_id) where user_id is not null;

-- ---------------------------------------------------------------- Discover
create table if not exists public.discover_events (
  id text primary key,
  title text not null check (length(title) between 3 and 140),
  kind text not null check (kind in ('orientation', 'cultural', 'housing-mixer', 'workshop', 'social')),
  metro text,                                  -- lower-case metro ("new york"); null = online
  place text not null default 'Online',
  starts_at timestamptz not null,
  going integer not null default 0,
  stages text[] not null default '{}',         -- pre-arrival | just-arrived | settled; empty = everyone
  countries text[] not null default '{}',
  interests text[] not null default '{}',
  url text,
  sample boolean not null default false,
  active boolean not null default true
);
create index if not exists discover_events_starts_idx on public.discover_events (starts_at) where active;

create table if not exists public.discover_groups (
  id text primary key,
  name text not null check (length(name) between 3 and 80),
  blurb text not null check (length(blurb) <= 160),
  members integer not null default 0,
  metro text,
  countries text[] not null default '{}',
  interests text[] not null default '{}',
  stages text[] not null default '{}',
  sample boolean not null default false,
  active boolean not null default true
);

-- A member's own Going / Joined choices.
create table if not exists public.discover_picks (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('event', 'group', 'wave')),
  item_id text not null check (length(item_id) <= 80),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);

alter table public.option_categories enable row level security;
alter table public.market_options   enable row level security;
alter table public.option_reviews   enable row level security;
alter table public.discover_events  enable row level security;
alter table public.discover_groups  enable row level security;
alter table public.discover_picks   enable row level security;
revoke all on public.option_categories, public.market_options, public.option_reviews,
              public.discover_events, public.discover_groups, public.discover_picks from anon, authenticated;

-- ---------------------------------------------------------------- read functions (public catalog)
-- Every active option with its live-review summary and the newest live review as a highlight. Order is left to the
-- client, which sorts by first-year cost; nothing here ranks by commercial relationship.
create or replace function public.options_catalog()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'label', c.label) order by c.sort, c.label)
                            from option_categories c where c.active
                              and exists (select 1 from market_options o where o.category = c.id and o.active)), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(jsonb_build_object(
        'id', o.id, 'category', o.category, 'provider', o.provider, 'summary', o.summary, 'cost', o.cost,
        'eligibility', o.eligibility, 'documents', o.documents, 'tags', o.tags, 'disclosure', o.disclosure, 'sample', o.sample,
        'reviews', jsonb_build_object(
          'rating', (select round(avg(r.rating)::numeric, 1) from option_reviews r where r.option_id = o.id and r.status = 'live'),
          'count', (select count(*) from option_reviews r where r.option_id = o.id and r.status = 'live'),
          'highlights', coalesce((select jsonb_agg(jsonb_build_object('text', h.body, 'major', coalesce(h.major, ''), 'home_country', coalesce(h.home_country, ''), 'term', coalesce(h.term, '')))
                                  from (select * from option_reviews r where r.option_id = o.id and r.status = 'live' order by r.verified desc, r.created_at desc limit 3) h), '[]'::jsonb))
      ) order by o.provider) from market_options o where o.active), '[]'::jsonb));
$$;

-- Upcoming events and active groups. Personal ranking happens on the device from the member's own profile.
create or replace function public.discover_catalog()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'events', coalesce((select jsonb_agg(to_jsonb(e) - 'active' order by e.starts_at)
                        from (select * from discover_events where active and starts_at > now() order by starts_at limit 200) e), '[]'::jsonb),
    'groups', coalesce((select jsonb_agg(to_jsonb(g) - 'active' order by g.members desc)
                        from (select * from discover_groups where active limit 200) g), '[]'::jsonb));
$$;

-- ---------------------------------------------------------------- member functions (signed in only)
create or replace function public.discover_my_picks()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'item_id', item_id)), '[]'::jsonb)
  from discover_picks where user_id = auth.uid();
$$;

create or replace function public.discover_pick_toggle(p_kind text, p_item text)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if p_kind not in ('event', 'group', 'wave') or p_item is null or length(p_item) > 80 then raise exception 'bad_input'; end if;
  delete from discover_picks where user_id = uid and kind = p_kind and item_id = p_item;
  if found then return false; end if;
  if (select count(*) from discover_picks where user_id = uid and created_at > now() - interval '1 day') >= 200 then raise exception 'too_many_today'; end if;
  insert into discover_picks (user_id, kind, item_id) values (uid, p_kind, p_item);
  return true;
end $$;

-- A member's review goes in as pending; major and home country come from their own profile, verified from their school email.
create or replace function public.option_review_add(p_option text, p_rating int, p_body text, p_term text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pr record; rid uuid;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from market_options where id = p_option and active) then raise exception 'not_found'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'bad_rating'; end if;
  if p_body is null or length(btrim(p_body)) < 10 then raise exception 'too_short'; end if;
  if length(p_body) > 600 then raise exception 'too_long'; end if;
  if p_body ~* '(https?://|www\.)' then raise exception 'no_links'; end if;
  if (select count(*) from option_reviews where user_id = uid and created_at > now() - interval '1 day') >= 5 then raise exception 'too_many_today'; end if;
  select major, country, verified_school_unitid into pr from profiles where id = uid;
  insert into option_reviews (option_id, user_id, rating, body, major, home_country, term, verified, status)
  values (p_option, uid, p_rating, btrim(p_body), pr.major, pr.country, nullif(btrim(coalesce(p_term, '')), ''), pr.verified_school_unitid is not null, 'pending')
  on conflict (option_id, user_id) where user_id is not null
    do update set rating = excluded.rating, body = excluded.body, term = excluded.term, status = 'pending', created_at = now()
  returning id into rid;
  return rid;
end $$;

-- Saves budget and move-in for Discover and Options (own row only).
create or replace function public.profile_set_plans(p_budget_range text, p_move_in_month date)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  update profiles set budget_range = p_budget_range, move_in_month = p_move_in_month, updated_at = now() where id = auth.uid();
end $$;

revoke all on function public.options_catalog(), public.discover_catalog(), public.discover_my_picks(),
  public.discover_pick_toggle(text, text), public.option_review_add(text, int, text, text), public.profile_set_plans(text, date) from public;
grant execute on function public.options_catalog(), public.discover_catalog() to anon, authenticated;
grant execute on function public.discover_my_picks(), public.discover_pick_toggle(text, text),
  public.option_review_add(text, int, text, text), public.profile_set_plans(text, date) to authenticated;
