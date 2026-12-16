-- Already live in javznbuiujiywzavssiw (checked Dec 16, 2026: tables and functions present).
-- Caravan: Feed comments and replies shared with every member (Nov 28, 2026). Paste into Supabase > SQL Editor and Run. Safe to run again.
create table if not exists public.feed_comments (
  id uuid primary key default gen_random_uuid(),
  post_key text not null check (char_length(post_key) between 1 and 300),
  parent_id uuid references public.feed_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author text not null,
  body text not null check (char_length(body) between 1 and 400),
  created_at timestamptz not null default now()
);
create index if not exists feed_comments_post_idx on public.feed_comments (post_key, created_at);
alter table public.feed_comments enable row level security;
drop policy if exists "members read feed comments" on public.feed_comments;
drop policy if exists "members delete own feed comments" on public.feed_comments;
create policy "members read feed comments" on public.feed_comments for select to authenticated using (true);
create policy "members delete own feed comments" on public.feed_comments for delete to authenticated using (user_id = (select auth.uid()));
grant select, delete on public.feed_comments to authenticated;

create or replace function public.feed_comment_add(p_post text, p_parent uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); b text := btrim(coalesce(p_body, '')); par public.feed_comments; new_id uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if coalesce(p_post, '') = '' or char_length(p_post) > 300 then raise exception 'bad_post'; end if;
  if char_length(b) < 1 or char_length(b) > 400 then raise exception 'bad_body'; end if;
  if b ~* '(https?://|www\.)' then raise exception 'no_links'; end if;
  if (select count(*) from public.feed_comments where user_id = me and created_at > now() - interval '1 hour') >= 30 then raise exception 'too_many'; end if;
  if p_parent is not null then
    select * into par from public.feed_comments where id = p_parent;
    if not found or par.post_key <> p_post then raise exception 'bad_parent'; end if;
    if par.parent_id is not null then p_parent := par.parent_id; end if;
  end if;
  insert into public.feed_comments (post_key, parent_id, user_id, author, body)
  values (p_post, p_parent, me, public.svc_name(me), b) returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.feed_comment_add(text, uuid, text) from public, anon;
grant execute on function public.feed_comment_add(text, uuid, text) to authenticated;
