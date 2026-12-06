-- Caravan · Marketplace sharing (Dec 1, 2026)
-- Any signed-in member can submit a listing; it stays "pending" (seller sees "In review") until the Caravan team approves it.
-- Changes: no school-email verification needed to submit, free items allowed, shorter minimum title/description,
-- and signed-out visitors can see approved (live) listings. Safe to re-run.

create or replace function public.submit_listing(p jsonb)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare me uuid := auth.uid(); pr public.profiles; k text := coalesce(p->>'kind', 'item'); m jsonb := coalesce(p->'media', '[]'::jsonb); new_id uuid; n int;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into pr from public.profiles where id = me;
  if k not in ('sublease', 'item') then raise exception 'bad_kind'; end if;
  if jsonb_typeof(m) <> 'array' or jsonb_array_length(m) > 8 then raise exception 'bad_media'; end if;
  if exists (select 1 from jsonb_array_elements(m) e where (e->>'id') is null or split_part(e->>'id', '/', 1) <> me::text) then raise exception 'bad_media'; end if;
  if k = 'sublease' and not exists (select 1 from jsonb_array_elements(m) e where e->>'type' = 'video') then raise exception 'video_required'; end if;
  if k = 'item' and not exists (select 1 from jsonb_array_elements(m) e where e->>'type' = 'image') then raise exception 'photo_required'; end if;
  select count(*) into n from public.market_listings where seller_id = me and created_at > now() - interval '1 day';
  if n >= 10 then raise exception 'too_many_today'; end if;
  insert into public.market_listings (seller_id, seller_first, kind, school, school_unitid, title, description, price_cents, details, media, ai)
  values (me, left(coalesce(p->>'seller_first', pr.first_name, ''), 40), k, coalesce(pr.school, ''), pr.school_unitid::text, p->>'title', p->>'description',
          greatest(0, coalesce((p->>'price_cents')::int, 0)), coalesce(p->'details', '{}'::jsonb), m, p->'ai')
  returning id into new_id;
  return new_id;
end $function$;

alter table public.market_listings drop constraint if exists market_listings_price_cents_check;
alter table public.market_listings add constraint market_listings_price_cents_check check (price_cents >= 0 and price_cents <= 2000000);
alter table public.market_listings drop constraint if exists market_listings_title_check;
alter table public.market_listings add constraint market_listings_title_check check (char_length(title) between 3 and 90);
alter table public.market_listings drop constraint if exists market_listings_description_check;
alter table public.market_listings add constraint market_listings_description_check check (char_length(description) between 15 and 3000);

drop policy if exists "anyone sees live listings" on public.market_listings;
create policy "anyone sees live listings" on public.market_listings for select to anon using (status = 'live');
grant select on public.market_listings to anon;

-- Check: select pg_get_functiondef('public.submit_listing(jsonb)'::regprocedure);
