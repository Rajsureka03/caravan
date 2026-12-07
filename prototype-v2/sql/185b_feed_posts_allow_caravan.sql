-- Pass 185b (Dec 6, 2026): fix — members can't post to the Feed at all.
-- feed_checkin_create inserts platform = 'caravan', but feed_posts_platform_check still only allows
-- 'instagram' and 'youtube' (caravan_feed_checkins.sql set the default to 'caravan' but never widened the check),
-- so every Feed post fails with "Couldn't post right now". Found while testing video posts (rolled back, nothing saved).
-- APPLIED Dec 6, 2026 (Raj, SQL editor; verified).
alter table public.feed_posts drop constraint feed_posts_platform_check;
alter table public.feed_posts add constraint feed_posts_platform_check check (platform = any (array['instagram','youtube','caravan']));
