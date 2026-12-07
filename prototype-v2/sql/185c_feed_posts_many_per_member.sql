-- Pass 185c (Dec 6, 2026): fix — a member can only ever make ONE Feed post.
-- feed_posts has UNIQUE (user_id, url) for imported Instagram/YouTube links, but Caravan posts all store url = '',
-- so a member's second post fails with a duplicate key ("Couldn't post right now"). Keep the rule for imported
-- links only. Found while testing (rolled back, nothing saved). APPLIED Dec 6, 2026 (Raj; verified).
alter table public.feed_posts drop constraint feed_posts_user_id_url_key;
create unique index if not exists feed_posts_user_id_url_key on public.feed_posts (user_id, url) where platform <> 'caravan';
