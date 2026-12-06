-- Pass 182 (Dec 6, 2026, Raj): Messages › swipe → Block / Report, enforced on the server.
-- APPLIED Dec 6, 2026 (Raj ran it in the Supabase SQL editor; verified by Claude).
-- 1) user_blocks: who blocked whom. Only the blocker can see their own rows.
create table if not exists public.user_blocks (
  blocker uuid not null references auth.users(id) on delete cascade,
  blocked uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table public.user_blocks enable row level security;
drop policy if exists "own blocks" on public.user_blocks;
create policy "own blocks" on public.user_blocks for select using (blocker = auth.uid());

-- 2) user_reports: reports go to the Caravan team (no member can read them).
create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references auth.users(id) on delete cascade,
  reported uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 120),
  context text not null default 'messages',
  created_at timestamptz not null default now()
);
alter table public.user_reports enable row level security;   -- no policies: readable only with the service role

-- 3) RPCs the app calls (block_user / unblock_user / report_user)
create or replace function public.block_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_user = auth.uid() then raise exception 'self'; end if;
  insert into public.user_blocks (blocker, blocked) values (auth.uid(), p_user) on conflict do nothing;
end $$;
create or replace function public.unblock_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.user_blocks where blocker = auth.uid() and blocked = p_user;
end $$;
create or replace function public.report_user(p_user uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if (select count(*) from public.user_reports where reporter = auth.uid() and created_at > now() - interval '1 day') >= 20 then raise exception 'too_many'; end if;
  insert into public.user_reports (reporter, reported, reason) values (auth.uid(), p_user, left(coalesce(nullif(btrim(p_reason), ''), 'other'), 120));
end $$;
revoke all on function public.block_user(uuid), public.unblock_user(uuid), public.report_user(uuid, text) from public, anon;
grant execute on function public.block_user(uuid), public.unblock_user(uuid), public.report_user(uuid, text) to authenticated;

-- 4) send_message: same as today, plus a block check in either direction (raises 'blocked').
create or replace function public.send_message(p_to uuid, p_body text)
 returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare
  me uuid := auth.uid();
  b text := btrim(coalesce(p_body, ''));
  new_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if b = '' then raise exception 'empty'; end if;
  if char_length(b) > 2000 then raise exception 'too_long'; end if;
  if p_to = me then raise exception 'not_friends'; end if;
  if exists (select 1 from public.user_blocks where (blocker = p_to and blocked = me) or (blocker = me and blocked = p_to)) then raise exception 'blocked'; end if;
  if not exists (select 1 from public.friendships where user_a = least(me, p_to) and user_b = greatest(me, p_to))
     and not exists (select 1 from public.market_listings where seller_id = p_to and status = 'live')
     and not exists (select 1 from public.messages where sender_id = p_to and recipient_id = me)
     and not exists (select 1 from public.market_listings where seller_id = p_to and (deal->>'buyer_id') = me::text)
  then raise exception 'not_friends'; end if;
  if (select count(*) from public.messages where sender_id = me and created_at > now() - interval '1 day') >= 300 then raise exception 'too_many'; end if;
  insert into public.messages (sender_id, recipient_id, body) values (me, p_to, b) returning id into new_id;
  return new_id;
end $function$;
