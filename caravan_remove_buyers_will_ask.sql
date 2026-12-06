-- Caravan · remove "Buyers will ask" from stored listings (Dec 3, 2026)
-- The prompts were never a column: they lived inside the market_listings.ai JSON as the key "missing_critical_info".
-- This strips only that key; title, price, photos, description, pills, tagline, seller and every other field stay as they are.
-- Run once in Supabase -> SQL Editor. Expected result: "Success. No rows returned" (today it changes 1 listing).
update public.market_listings
   set ai = ai - 'missing_critical_info'
 where ai ? 'missing_critical_info';
-- Check (should return 0):
--   select count(*) from public.market_listings where ai ? 'missing_critical_info';
