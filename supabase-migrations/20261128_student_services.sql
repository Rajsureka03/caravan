-- Already live in javznbuiujiywzavssiw (checked Dec 16, 2026: tables and functions present).
-- Caravan: Marketplace > Services — provider listings, endorsements, friend-first ranking (Nov 28, 2026).
-- Paste into Supabase > SQL Editor and Run. Safe to run more than once.
-- The onboarding network reuses public.invites (inviter_id -> accepted_by) and public.friendships.

create table if not exists public.service_listings (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  category text not null check (category in ('move','airport','study','clean','storage','setup','meals','chef','lang','translate','tax','child','tailor','events','beauty','care','legal')),
  title text not null check (char_length(title) between 3 and 90),
  pitch text check (char_length(pitch) <= 280),
  rate text check (char_length(rate) <= 40),
  langs text[] not null default '{}' check (cardinality(langs) <= 6),
  tags text[] not null default '{}' check (cardinality(tags) <= 6),
  avg_response_mins integer check (avg_response_mins between 1 and 10080),
  available boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists service_listings_cat_idx on public.service_listings (category) where active;
create index if not exists service_listings_provider_idx on public.service_listings (provider_id);

create table if not exists public.service_endorsements (
  endorser_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.service_listings(id) on delete cascade,
  category text not null,
  note text check (char_length(note) <= 140),
  created_at timestamptz not null default now(),
  primary key (endorser_id, listing_id)
);
create index if not exists service_endorsements_listing_idx on public.service_endorsements (listing_id);

alter table public.service_listings enable row level security;
alter table public.service_endorsements enable row level security;

drop policy if exists "read active listings" on public.service_listings;
drop policy if exists "providers add listings" on public.service_listings;
drop policy if exists "providers edit listings" on public.service_listings;
drop policy if exists "providers remove listings" on public.service_listings;
drop policy if exists "see own endorsements" on public.service_endorsements;
drop policy if exists "remove own endorsements" on public.service_endorsements;
create policy "read active listings" on public.service_listings for select using (active or provider_id = (select auth.uid()));
create policy "providers add listings" on public.service_listings for insert with check (provider_id = (select auth.uid()));
create policy "providers edit listings" on public.service_listings for update using (provider_id = (select auth.uid())) with check (provider_id = (select auth.uid()));
create policy "providers remove listings" on public.service_listings for delete using (provider_id = (select auth.uid()));
create policy "see own endorsements" on public.service_endorsements for select using (endorser_id = (select auth.uid()));
create policy "remove own endorsements" on public.service_endorsements for delete using (endorser_id = (select auth.uid()));

create or replace function public.svc_touch() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists service_listings_touch on public.service_listings;
create trigger service_listings_touch before update on public.service_listings for each row execute function public.svc_touch();

create or replace function public.svc_name(p uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select case when position(' ' in btrim(m.data->'account'->>'name')) > 0
                 then split_part(btrim(m.data->'account'->>'name'), ' ', 1) || ' ' || left(split_part(btrim(m.data->'account'->>'name'), ' ', 2), 1) || '.'
                 else nullif(btrim(m.data->'account'->>'name'), '') end
       from public.v2_members m where m.user_id = p),
    (select nullif(btrim(pr.first_name), '') from public.profiles pr where pr.id = p),
    'A Caravan member');
$$;
revoke execute on function public.svc_name(uuid) from public, anon, authenticated;

create or replace function public.endorse_service(p_listing uuid, p_on boolean default true, p_note text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); l public.service_listings;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into l from public.service_listings where id = p_listing and active;
  if not found then raise exception 'no_listing'; end if;
  if l.provider_id = me then raise exception 'own_listing'; end if;
  if p_on then
    insert into public.service_endorsements (endorser_id, listing_id, category, note)
    values (me, p_listing, l.category, nullif(left(btrim(coalesce(p_note, '')), 140), ''))
    on conflict (endorser_id, listing_id) do update set note = excluded.note;
  else
    delete from public.service_endorsements where endorser_id = me and listing_id = p_listing;
  end if;
  return p_on;
end $$;

create or replace function public.recommended_services(p_category text default null, p_limit integer default 12)
returns table (
  listing_id uuid, provider_id uuid, display_name text, category text, title text, pitch text, rate text, langs text[], tags text[],
  verified boolean, avg_response_mins integer, available boolean, endorse_total integer,
  circle_names text[], circle_count integer, onboarded_count integer, second_count integer, score numeric, tier text)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id),
  onboarded as (
    select i.accepted_by as id from public.invites i, me where i.inviter_id = me.id and i.accepted_by is not null
    union select i.inviter_id from public.invites i, me where i.accepted_by = me.id),
  friends as (
    select case when f.user_a = me.id then f.user_b else f.user_a end as id from public.friendships f, me where me.id in (f.user_a, f.user_b)),
  first_deg as (select id from onboarded union select id from friends),
  second_deg as (
    select distinct x.id from (
      select case when f.user_a = d.id then f.user_b else f.user_a end as id from public.friendships f join first_deg d on d.id in (f.user_a, f.user_b)
      union select i.accepted_by from public.invites i join first_deg d on d.id = i.inviter_id where i.accepted_by is not null
      union select i.inviter_id from public.invites i join first_deg d on d.id = i.accepted_by
      union select p2.id from public.profiles p1, public.profiles p2, me
        where p1.id = me.id and p1.verified_school_unitid is not null and p2.verified_school_unitid = p1.verified_school_unitid and p2.id <> me.id
    ) x, me where x.id is not null and x.id is distinct from me.id and x.id not in (select id from first_deg)),
  l as (
    select sl.* from public.service_listings sl, me
    where sl.active and (p_category is null or sl.category = p_category) and (me.id is null or sl.provider_id <> me.id)),
  e as (
    select se.listing_id,
      count(*)::int as total,
      count(*) filter (where se.endorser_id in (select id from onboarded))::int as onb,
      count(*) filter (where se.endorser_id in (select id from first_deg))::int as first,
      count(*) filter (where se.endorser_id in (select id from second_deg))::int as second,
      (array_agg(public.svc_name(se.endorser_id) order by (se.endorser_id in (select id from onboarded)) desc, se.created_at desc)
         filter (where se.endorser_id in (select id from first_deg)))[1:3] as names
    from public.service_endorsements se join l on l.id = se.listing_id
    where se.endorser_id <> l.provider_id
    group by se.listing_id)
  select l.id, l.provider_id, l.display_name, l.category, l.title, l.pitch, l.rate, l.langs, l.tags,
    exists (select 1 from public.profiles p where p.id = l.provider_id and p.verified_school_unitid is not null),
    l.avg_response_mins, l.available, coalesce(e.total, 0), coalesce(e.names, '{}'), coalesce(e.first, 0), coalesce(e.onb, 0), coalesce(e.second, 0),
    round((
        3.0 * coalesce(e.onb, 0) + 2.0 * (coalesce(e.first, 0) - coalesce(e.onb, 0)) + least(2.4, 0.8 * coalesce(e.second, 0))
      + case when exists (select 1 from public.profiles p where p.id = l.provider_id and p.verified_school_unitid is not null) then 0.5 else 0 end
      + case when l.avg_response_mins is null then 0 when l.avg_response_mins <= 60 then 0.4 when l.avg_response_mins <= 240 then 0.2 else 0 end
      + case when l.available then 0.3 else 0 end
      + 0.15 * ln(1 + coalesce(e.total, 0))
    )::numeric, 3),
    case when coalesce(e.first, 0) > 0 then 'circle' when coalesce(e.second, 0) > 0 then 'second' else 'base' end
  from l left join e on e.listing_id = l.id
  order by 18 desc, l.created_at desc
  limit greatest(1, least(coalesce(p_limit, 12), 50));
$$;

grant select on public.service_listings to anon, authenticated;
grant insert, update, delete on public.service_listings to authenticated;
grant select, delete on public.service_endorsements to authenticated;
grant execute on function public.endorse_service(uuid, boolean, text) to authenticated;
grant execute on function public.recommended_services(text, integer) to anon, authenticated;
