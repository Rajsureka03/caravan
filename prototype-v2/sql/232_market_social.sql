-- 232_market_social.sql  (Pass 232, Dec 8, 2026, Raj): likes and comments on Market listings.
-- Run once in Supabase → SQL editor. Safe to run again.
-- listing_key = the listing's id on Caravan (market_listings.id, or the id of a listing Raj posted). Signed-in members
-- can see likes and comments, like once per listing, comment, and delete their own comments.
create table if not exists public.market_likes (
  listing_key text not null check (char_length(listing_key) between 1 and 80),
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at  timestamptz not null default now(),
  primary key (listing_key, user_id)
);
create table if not exists public.market_comments (
  id          uuid primary key default gen_random_uuid(),
  listing_key text not null check (char_length(listing_key) between 1 and 80),
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  author_name text not null check (char_length(author_name) between 1 and 80),
  body        text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at  timestamptz not null default now()
);
create index if not exists market_comments_listing on public.market_comments (listing_key, created_at);
alter table public.market_likes enable row level security;
alter table public.market_comments enable row level security;
drop policy if exists "members read likes" on public.market_likes;
create policy "members read likes" on public.market_likes for select to authenticated using (true);
drop policy if exists "like as yourself" on public.market_likes;
create policy "like as yourself" on public.market_likes for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "unlike your own" on public.market_likes;
create policy "unlike your own" on public.market_likes for delete to authenticated using (user_id = (select auth.uid()));
drop policy if exists "members read comments" on public.market_comments;
create policy "members read comments" on public.market_comments for select to authenticated using (true);
drop policy if exists "comment as yourself" on public.market_comments;
create policy "comment as yourself" on public.market_comments for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "delete your own comment" on public.market_comments;
create policy "delete your own comment" on public.market_comments for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, delete on public.market_likes, public.market_comments to authenticated;
