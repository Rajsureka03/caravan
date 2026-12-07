-- Pass 186 (Dec 6, 2026): the author of a Feed post can remove one of its category pills (feed_posts.tags).
-- APPLIED Dec 6, 2026 (Raj, SQL editor; verified). Adds one function; no table changes.
-- Only the post's author, only Caravan posts; returns the post's remaining tags. Never re-runs the AI tagging.
create or replace function public.feed_post_remove_tag(p_post uuid, p_tag text)
returns text[] language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); out text[];
begin
  if me is null then raise exception 'not_signed_in'; end if;
  update public.feed_posts set tags = array_remove(coalesce(tags, '{}'), p_tag)
   where id = p_post and user_id = me and platform = 'caravan'
   returning tags into out;
  if not found then raise exception 'not_found'; end if;   -- not your post (or no such post)
  return coalesce(out, '{}');
end $$;
revoke all on function public.feed_post_remove_tag(uuid, text) from public, anon;
grant execute on function public.feed_post_remove_tag(uuid, text) to authenticated;
