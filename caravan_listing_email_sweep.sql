-- Caravan · Market listing approval emails: safety net (Dec 3, 2026)
-- Every 10 minutes, email the Caravan team (yourcaravan01@gmail.com) any listing that is waiting for approval but was
-- never emailed (for example if the seller's phone lost signal right after submitting). Only ever emails the team.
-- Run once in Supabase -> SQL Editor. Expected result: one row with a number (the job id).
select cron.schedule(
  'caravan-listing-email-sweep',
  '*/10 * * * *',
  $$select net.http_post(
      url := 'https://javznbuiujiywzavssiw.supabase.co/functions/v1/listing-review',
      headers := '{"content-type":"application/json"}'::jsonb,
      body := '{"action":"sweep"}'::jsonb,
      timeout_milliseconds := 30000)$$
);
-- To undo: select cron.unschedule('caravan-listing-email-sweep');
