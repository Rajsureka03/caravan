-- Caravan Feed: creator channels (2026-10-29). Run in Supabase -> SQL Editor. Safe to run again.
-- 1) Let feed_sources hold YouTube creator channels, with a topic chip and optional "must mention" words.
alter table public.feed_sources add column if not exists topic text not null default '';
alter table public.feed_sources add column if not exists must text[] not null default '{}';
alter table public.feed_sources drop constraint if exists feed_sources_kind_check;
alter table public.feed_sources add constraint feed_sources_kind_check check (kind in ('ig_account', 'ig_hashtag', 'ig_post', 'yt_channel'));

-- 2) The creators from Raj's list that were verified on YouTube (real channel, active, on-topic).
--    must = for study-abroad companies, only show their videos whose TITLE mentions the U.S. (they also cover UK/Europe/Australia).
insert into public.feed_sources (kind, value, label, topic, must) values
  ('yt_channel', 'UCu6WUWDl9tx7bn2e8jy7sNw', 'Yudi J', 'Visa', '{}'),
  ('yt_channel', 'UCQEkgUtOXa-1PSzg4fC_H8g', 'Parth Vijayvergiya', 'Careers', '{}'),
  ('yt_channel', 'UChYs-_zjKRYhdMddjx-NPLw', 'Singh in USA', 'Careers', '{}'),
  ('yt_channel', 'UC5eQRbF73v1wSpIfbD4zExQ', 'Crazy Medusa', 'Admissions', '{}'),
  ('yt_channel', 'UCh3V2VU1UcZEDr6E3ztsFkA', 'College Essay Guy', 'Admissions', '{}'),
  ('yt_channel', 'UCnj05A7-L71QjMPnGabcLJw', 'Murrad on Run', 'Visa', '{usa,us,america,american,f-1,opt,cpt,h-1b,h1b,ivy,harvard,stanford}'),
  ('yt_channel', 'UC-cDK8t9TBFWEnCyoTYIR-Q', 'Yocket', 'Admissions', '{usa,us,america,american,f-1,opt,cpt,h-1b,h1b,ivy,harvard,stanford}'),
  ('yt_channel', 'UCz3dFKn8ne4HfcHMtiRShHw', 'Leap Scholar', 'Admissions', '{usa,us,america,american,f-1,opt,cpt,h-1b,h1b,ivy,harvard,stanford}'),
  ('yt_channel', 'UCGn54Lhkb_CjGMwA8HEzgTg', 'Leverage Edu', 'Admissions', '{usa,us,america,american,f-1,opt,cpt,h-1b,h1b,ivy,harvard,stanford}'),
  ('yt_channel', 'UCiWfw9XSLawu-Ytlh4A_3Hg', 'WeMakeScholars', 'Scholarships', '{usa,us,america,american,f-1,opt,cpt,h-1b,h1b,ivy,harvard,stanford}'),
  ('yt_channel', 'UCkQzz3GFU3hT5pboIsdXJ5A', 'Edwise International', 'Admissions', '{usa,us,america,american,f-1,opt,cpt,h-1b,h1b,ivy,harvard,stanford}')
on conflict (kind, value) do update set label = excluded.label, topic = excluded.topic, must = excluded.must, active = true;

-- 3) Remove the @instagram test account.
delete from public.feed_sources where kind = 'ig_account' and value = 'instagram';
