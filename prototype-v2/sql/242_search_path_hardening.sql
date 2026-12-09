-- 242_search_path_hardening.sql  (Dec 8, 2026, overnight check, Raj): optional, low risk. Run once in Supabase → SQL editor.
-- Supabase's security advisor flags 4 functions without a fixed search_path ("function_search_path_mutable").
-- None of them is SECURITY DEFINER and each only uses built-ins or schema-qualified names (cv_code calls
-- extensions.gen_random_bytes by its full name), so pinning the path changes no behaviour; it just clears the warning.
alter function public.ev_ts(text)              set search_path = public, pg_temp;
alter function public.feed_media_ok(jsonb)     set search_path = public, pg_temp;
alter function public.cv_code(text)            set search_path = public, pg_temp;
alter function public.comm_channels_touch()    set search_path = public, pg_temp;
