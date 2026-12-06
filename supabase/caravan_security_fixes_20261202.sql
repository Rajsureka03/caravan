-- Caravan security fixes (audit of Dec 2, 2026). REVIEW BEFORE RUNNING.
-- Run each block on its own in Supabase -> SQL Editor. Nothing here runs unless you paste it.
-- Each block lists what it changes, why, how to check it worked, and how to undo it.

---------------------------------------------------------------------------------------------
-- BLOCK 1. Replace the 11-character "deals feed key" with a 64-character random one.
-- Why: that one key unlocks deals-instagram and deals-pages (both spend Anthropic credit; deals-instagram
--      runs Sonnet web search), event-mail's ?mailcheck= (Brevo delivery history for any email address),
--      and publish_listed_deals. It is short and has no lockout after wrong guesses.
-- What it touches: deal_feed_config.token and the 2 pg_cron jobs whose command contains the old key.
--      The new key is never printed. If you use ?mailcheck= by hand, read the new key afterwards with:
--      select token from deal_feed_config where id = 1;
-- Undo: not needed. Nothing outside the database uses the key; if a cron job ever fails, run this block again.
---------------------------------------------------------------------------------------------
do $$
declare
  old_key text;
  new_key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  j record;
begin
  select token into old_key from public.deal_feed_config where id = 1 for update;
  if old_key is null or length(old_key) < 8 then raise exception 'no current key found; nothing changed'; end if;
  update public.deal_feed_config set token = new_key where id = 1;
  for j in select jobid, command from cron.job where position(old_key in command) > 0 loop
    perform cron.alter_job(job_id := j.jobid, command := replace(j.command, old_key, new_key));
  end loop;
end $$;

-- Check (expect: len 64, and the same 2 jobs, both now using the new key):
select length(token) as len from public.deal_feed_config where id = 1;
select jobid, jobname, schedule,
       position((select token from public.deal_feed_config where id = 1) in command) > 0 as uses_new_key
from cron.job where command ilike '%deal%';

---------------------------------------------------------------------------------------------
-- BLOCK 2. Stop signed-out visitors from calling endorse_service (it already refuses them inside; this
-- removes it from the public API surface). Signature checked against the live database on Dec 2, 2026.
-- Undo: grant execute on function public.endorse_service(uuid, boolean, text) to anon;
---------------------------------------------------------------------------------------------
revoke execute on function public.endorse_service(uuid, boolean, text) from anon, public;
grant  execute on function public.endorse_service(uuid, boolean, text) to authenticated;

-- Optional, only if you no longer run the deals import script by hand: neither the app nor any cron job
-- calls publish_listed_deals, so a script with the deals key is its only caller.
-- revoke execute on function public.publish_listed_deals(text, text, jsonb) from anon, authenticated, public;
-- Undo: grant execute on function public.publish_listed_deals(text, text, jsonb) to anon, authenticated;

---------------------------------------------------------------------------------------------
-- BLOCK 3. Nothing to run: public.members view (Supabase "security definer view" error).
-- It deliberately shows the opt-in community directory (show_in_community = true, incoming/current students)
-- to signed-in members only. Switching it to security_invoker would break the Connect directory, because
-- profiles' own rules only let a member read their own row. Recommendation: keep it, and keep this comment
-- on it so the next audit knows it is intended:
---------------------------------------------------------------------------------------------
-- comment on view public.members is 'Intended: opt-in directory for signed-in members (security definer on purpose; audited 2026-12-02).';
