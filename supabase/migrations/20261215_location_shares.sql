-- Share my location with my circle (Dec 15, 2026; approved by Raj).
-- Opt-in only: a row exists only while the member has the setting on; switching it off deletes the row.
-- Coordinates are rounded to 3 decimals (about a block) before they are stored. Only accepted connections
-- (public.friendships) can read them, and locations older than 7 days are never returned.
-- RLS on with no policies: all access goes through the security-definer functions below.

create table if not exists public.location_shares (
  user_id uuid primary key references auth.users(id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  label text check (label is null or char_length(label) <= 80),
  updated_at timestamptz not null default now()
);
alter table public.location_shares enable row level security;
revoke all on public.location_shares from anon, authenticated;

-- Turn sharing on (or update the spot) / off.
create or replace function public.set_location_share(p_share boolean, p_lat double precision default null, p_lng double precision default null, p_label text default null)
returns table(share_location boolean, lat double precision, lng double precision, label text, updated_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not p_share then
    delete from public.location_shares where user_id = auth.uid();
    return query select false, null::double precision, null::double precision, null::text, null::timestamptz;
    return;
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'bad_location';
  end if;
  insert into public.location_shares as s (user_id, lat, lng, label, updated_at)
  values (auth.uid(), round(p_lat::numeric, 3), round(p_lng::numeric, 3), nullif(left(trim(coalesce(p_label, '')), 80), ''), now())
  on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng, label = excluded.label, updated_at = now();
  return query select true, s.lat, s.lng, s.label, s.updated_at from public.location_shares s where s.user_id = auth.uid();
end $$;

-- The member's own setting.
create or replace function public.my_location_share()
returns table(share_location boolean, lat double precision, lng double precision, label text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select true, s.lat, s.lng, s.label, s.updated_at from public.location_shares s where s.user_id = auth.uid();
$$;

-- Connections' shared spots: accepted connections only, fresh within 7 days.
create or replace function public.circle_locations()
returns table(id uuid, lat double precision, lng double precision, label text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.user_id, s.lat, s.lng, s.label, s.updated_at
  from public.location_shares s
  join public.friendships f on f.user_a = least(auth.uid(), s.user_id) and f.user_b = greatest(auth.uid(), s.user_id)
  where auth.uid() is not null and s.user_id <> auth.uid() and s.updated_at > now() - interval '7 days';
$$;

revoke all on function public.set_location_share(boolean, double precision, double precision, text) from public, anon;
revoke all on function public.my_location_share() from public, anon;
revoke all on function public.circle_locations() from public, anon;
grant execute on function public.set_location_share(boolean, double precision, double precision, text) to authenticated;
grant execute on function public.my_location_share() to authenticated;
grant execute on function public.circle_locations() to authenticated;
