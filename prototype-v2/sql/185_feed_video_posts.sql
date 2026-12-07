-- Pass 185 (Dec 6, 2026): video posts in the Feed. APPLIED Dec 6, 2026 (Raj, SQL editor; verified).
-- A post is exactly one media type: photos (1-4 images, optional selfie) OR one video. Nothing else changes:
-- feed_checkin_create already checks every media url is in the feed-media bucket and stores media as sent.

-- 1) feed-media bucket: also accept MP4 / WebM / MOV, up to 50 MB (videos are capped at 60 s in the app).
update storage.buckets
   set allowed_mime_types = array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime'],
       file_size_limit = 52428800
 where id = 'feed-media';

-- 2) the one-media-type rule, enforced by the database.
create or replace function public.feed_media_ok(m jsonb) returns boolean
language sql immutable as $$
  select case
    when m is null or jsonb_typeof(m) <> 'array' then false
    when jsonb_array_length(m) = 0 then true
    -- every item is an image (type missing or 'image') or a video
    when exists (select 1 from jsonb_array_elements(m) e where coalesce(e->>'type','image') not in ('image','video')) then false
    -- photo post: no video anywhere
    when not exists (select 1 from jsonb_array_elements(m) e where e->>'type' = 'video') then true
    -- video post: exactly one item, it is the video, its poster (if any) is in feed-media, 0 < duration <= 61 s
    else jsonb_array_length(m) = 1
     and m->0->>'type' = 'video'
     and coalesce(m->0->>'role','main') = 'main'
     and (coalesce(m->0->>'poster','') = '' or (m->0->>'poster') ~ '^https://javznbuiujiywzavssiw\.supabase\.co/storage/v1/object/public/feed-media/')
     and coalesce(m->0->>'duration','') ~ '^[0-9]+(\.[0-9]+)?$'
     and (m->0->>'duration')::numeric > 0 and (m->0->>'duration')::numeric <= 61
  end
$$;

alter table public.feed_posts
  add constraint feed_posts_media_one_type check (public.feed_media_ok(coalesce(media, '[]'::jsonb)));

-- check after running:
-- select public.feed_media_ok('[{"url":"x"},{"url":"y"}]');                                  -- true  (photos)
-- select public.feed_media_ok('[{"type":"video","url":"x","duration":12}]');                 -- true  (one video)
-- select public.feed_media_ok('[{"type":"video","url":"x","duration":12},{"url":"y"}]');     -- false (mixed)
