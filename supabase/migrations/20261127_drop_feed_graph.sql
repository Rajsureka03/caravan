-- Remove member social-account feed curation (Nov 27, 2026, founder decision): undoes 20261126_feed_graph.sql.
-- APPLIED Dec 16, 2026 (founder approved). 2 sealed sign-ins (1 YouTube, 1 LinkedIn) were dropped and the Worker secrets
-- FEED_TOKEN_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET deleted, so the tokens can no longer be decrypted. Checklist as written:
--   1. The caravan Worker no longer serves /api/feed/* (deploy caravan-site first, so nothing calls these functions).
--   2. Revoke the stored sign-ins (3 rows at time of writing: 2 YouTube, 1 LinkedIn): each account owner removes
--      "Caravan" at myaccount.google.com/permissions and linkedin.com/mypreferences/d/permitted-services, or a founder
--      deletes the Google OAuth client / LinkedIn app. Dropping the rows alone does not revoke tokens at the provider.
-- Safe for accounts: nothing references these tables (they only point to auth.users), so no user or profile row changes.
-- Leaves alone: feed_posts_list / feed_reaction_counts / feed_sources_fill (the older site's curated Feed) and the
-- new topic feed (threads.topics, user_feed_preferences in 20261127_curated_topics.sql).

drop function if exists public.feed_cache_items(jsonb);
drop function if exists public.feed_log_interaction(text, text, integer, text);
drop function if exists public.feed_mark_synced(text, text, text, timestamptz);
drop function if exists public.feed_my_connections();
drop function if exists public.feed_my_profile();
drop function if exists public.feed_my_signals(integer);
drop function if exists public.feed_remove_connection(text);
drop function if exists public.feed_save_connection(text, text, text, text, text, timestamptz);
drop function if exists public.feed_save_profile(jsonb);

drop table if exists public.user_feed_interactions;
drop table if exists public.feed_items_cache;
drop table if exists public.user_interest_profiles;
drop table if exists public.user_social_connections;   -- held the sealed OAuth tokens
