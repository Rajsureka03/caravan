-- 002 — Caravan assistant on WhatsApp (Pass 275, Dec 10, 2026, Raj)
-- The last day of a member's WhatsApp conversation with Caravan's assistant (for follow-up questions) and the daily cap.
-- Written and read only by the msg-wa-webhook Edge Function (service role); members have no direct access.
-- Turns older than 7 days are deleted nightly. Safe to run more than once.
create table if not exists public.wa_agent_turns (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  text text not null check (char_length(text) <= 4000),
  provider_id text,
  created_at timestamptz not null default now());
create index if not exists wa_agent_turns_user_time on public.wa_agent_turns (user_id, created_at desc);
create unique index if not exists wa_agent_turns_provider on public.wa_agent_turns (provider_id) where provider_id is not null;
alter table public.wa_agent_turns enable row level security;   -- no policies: service role only
revoke all on public.wa_agent_turns from anon, authenticated;
do $$ begin perform cron.unschedule('caravan-wa-agent-cleanup'); exception when others then null; end $$;
select cron.schedule('caravan-wa-agent-cleanup', '23 4 * * *', $c$delete from public.wa_agent_turns where created_at < now() - interval '7 days'$c$);
