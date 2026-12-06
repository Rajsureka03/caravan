-- Caravan · only the owner sees and reviews Market listings awaiting review (Dec 3, 2026)
-- The owner is matched by their sign-in email. The email is NOT written in this file or in the app's code: it is copied
-- once from the account already on the Caravan team list into a private one-row table nobody can read through the API.
-- To change the owner later:  update public.caravan_owner set email = lower('new@email') where id = 1;
-- Run once in Supabase -> SQL Editor. Expected result: "Success. No rows returned".
begin;

create table if not exists public.caravan_owner (
  id    int  primary key default 1 check (id = 1),
  email text not null check (email = lower(email))
);
alter table public.caravan_owner enable row level security;      -- no policies: not readable by guests or members
revoke all on public.caravan_owner from anon, authenticated;

insert into public.caravan_owner (id, email)
select 1, lower(u.email) from public.caravan_team t join auth.users u on u.id = t.user_id
 where u.email is not null order by t.user_id limit 1
on conflict (id) do nothing;

-- true only for the signed-in owner, and only once that email address is confirmed
create or replace function public.market_is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from auth.users u join public.caravan_owner o on o.id = 1
     where u.id = auth.uid() and lower(u.email) = o.email and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.market_is_owner() from public;
grant execute on function public.market_is_owner() to anon, authenticated;

-- listings: guests see live ones; members see live ones, their own (shown to them as "In review") and deals they bought;
-- the owner also sees everything awaiting review
drop policy if exists "students see live listings and their own" on public.market_listings;
create policy "students see live listings and their own" on public.market_listings for select to authenticated
  using (status = 'live' or seller_id = (select auth.uid()) or public.market_is_owner()
         or (deal ->> 'buyer_id') = ((select auth.uid()))::text);
-- ("anyone sees live listings" for guests stays as it is: status = 'live')

-- the review queue and approve / reject: owner only, checked on the server
create or replace function public.market_queue()
returns setof public.market_listings language sql stable security definer set search_path = public as $$
  select * from public.market_listings where status = 'pending' and public.market_is_owner()
  order by coalesce((ai->>'risk')::numeric, 50) desc, created_at;
$$;
create or replace function public.review_listing(p_id uuid, p_decision text, p_note text default '')
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.market_is_owner() then raise exception 'not_owner'; end if;
  if p_decision not in ('live', 'changes', 'rejected', 'removed') then raise exception 'bad_decision'; end if;
  update public.market_listings set status = p_decision, review_note = nullif(left(p_note, 500), ''), reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  return found;
end $$;

commit;
-- Check:  select email is not null as owner_set from public.caravan_owner;   -- should be true
