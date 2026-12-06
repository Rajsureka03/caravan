-- Caravan messaging bridge (WhatsApp now, Apple Messages for Business later)
-- Status: NOT APPLIED. Raj reviews this first (standing rule: no Supabase schema change without approval).
--
-- What it adds
--   public.msg_links   one row per member per channel: the WhatsApp number (or Apple opaque id) they linked,
--                      verification state, and the 24-hour window clock (last_inbound_at).
--   public.msg_outbox  delivery queue: one row per Caravan message to forward. Retries with exponential backoff.
--                      The message text is copied here only until it is sent, then cleared (body = null).
--   trigger on public.messages  queues a copy when the recipient has a connected link.
--   RPCs  msg_bridge_status() for the app; msg_bridge_claim() / msg_bridge_key_ok() for the dispatcher.
--   cron  every 2 minutes: wake the dispatcher (retries); nightly: purge old queue rows.
--   vault secret 'msg_bridge_key' generated inside the database (never printed, never typed in chat).
--
-- Nothing here is readable by the browser except through msg_bridge_status(), which never returns
-- phone numbers in full, codes or message text.

begin;

-- ---------------------------------------------------------------- links
create table if not exists public.msg_links (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  channel           text not null check (channel in ('whatsapp', 'imessage')),
  handle            text,                       -- WhatsApp: E.164 without '+', e.g. 14045551234. Apple: opaque source id.
  handle_last4      text,                       -- shown in Settings ("•••• 1234")
  status            text not null default 'pending' check (status in ('pending', 'connected', 'paused', 'revoked')),
  paused_reason     text,                       -- 'user' | 'opt_out' | 'undeliverable' | 'provider'
  forward_mode      text not null default 'away' check (forward_mode in ('away', 'always')),
  verify_hash       text,                       -- sha256(link id || code); the code itself is never stored
  verify_expires_at timestamptz,
  verify_sent       int not null default 0,     -- codes sent in the current hour (rate limit)
  verify_sent_at    timestamptz,
  verify_tries      int not null default 0,     -- wrong codes for the current code
  opted_in_at       timestamptz,
  last_inbound_at   timestamptz,                -- last message FROM the member on that channel (opens WhatsApp's 24h window)
  last_error        text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (user_id, channel)
);
-- one Caravan account per phone number / Apple id
create unique index if not exists msg_links_handle_live on public.msg_links (channel, handle)
  where handle is not null and status in ('pending', 'connected', 'paused');
alter table public.msg_links enable row level security;   -- no client policies: only Edge Functions (service role) touch it

-- ---------------------------------------------------------------- outbox
create table if not exists public.msg_outbox (
  id                  uuid primary key default gen_random_uuid(),
  message_id          uuid references public.messages(id) on delete set null,
  link_id             uuid not null references public.msg_links(id) on delete cascade,
  channel             text not null,
  sender_id           uuid not null,            -- the Caravan member who wrote it (reply target for inbound)
  recipient_id        uuid not null,            -- the linked member it is delivered to
  body                text,                     -- cleared as soon as the message is sent or given up on
  status              text not null default 'queued'
                      check (status in ('queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'skipped')),
  attempts            int not null default 0,
  next_attempt_at     timestamptz not null default now(),
  provider_message_id text,
  last_error          text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  sent_at             timestamptz
);
create index if not exists msg_outbox_due on public.msg_outbox (next_attempt_at) where status = 'queued';
create unique index if not exists msg_outbox_provider_id on public.msg_outbox (provider_message_id) where provider_message_id is not null;
create index if not exists msg_outbox_link_recent on public.msg_outbox (link_id, created_at desc);
alter table public.msg_outbox enable row level security;  -- service role only

-- ---------------------------------------------------------------- dispatcher key (generated here, never shown)
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'msg_bridge_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'msg_bridge_key', 'Caravan messaging bridge: cron -> msg-bridge-dispatch');
  end if;
end $$;

create or replace function public.msg_bridge_key_ok(k text)
returns boolean language sql stable security definer set search_path = public, vault as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'msg_bridge_key' and decrypted_secret = k);
$$;
revoke all on function public.msg_bridge_key_ok(text) from public, anon, authenticated;

-- wake the dispatcher (best effort; the 2-minute cron catches anything missed)
create or replace function public.msg_bridge_wake()
returns void language plpgsql security definer set search_path = public, vault as $$
declare k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'msg_bridge_key';
  if k is null then return; end if;
  perform net.http_post(
    url := 'https://javznbuiujiywzavssiw.supabase.co/functions/v1/msg-bridge-dispatch',
    headers := '{"content-type":"application/json"}'::jsonb,
    body := jsonb_build_object('key', k),
    timeout_milliseconds := 5000);
exception when others then null;
end $$;
revoke all on function public.msg_bridge_wake() from public, anon, authenticated;

-- ---------------------------------------------------------------- enqueue on new Caravan message
create or replace function public.msg_bridge_enqueue()
returns trigger language plpgsql security definer set search_path = public as $$
declare l public.msg_links; seen timestamptz;
begin
  -- messages that arrived FROM WhatsApp/iMessage are not echoed back out
  if coalesce(new.metadata->>'via', '') <> '' then return new; end if;
  if new.message_type is distinct from 'text' then return new; end if;
  select * into l from public.msg_links where user_id = new.recipient_id and status = 'connected'
    order by (channel = 'whatsapp') desc limit 1;
  if l.id is null then return new; end if;
  if l.forward_mode = 'away' then
    select rtc_seen_at into seen from public.profiles where id = new.recipient_id;
    if seen is not null and seen > now() - interval '2 minutes' then return new; end if;   -- they are in Caravan right now
  end if;
  insert into public.msg_outbox (message_id, link_id, channel, sender_id, recipient_id, body)
    values (new.id, l.id, l.channel, new.sender_id, new.recipient_id, left(new.body, 1000));
  perform public.msg_bridge_wake();
  return new;
exception when others then
  return new;   -- the bridge never blocks Caravan's own messaging
end $$;

drop trigger if exists messages_bridge on public.messages;
create trigger messages_bridge after insert on public.messages
  for each row execute function public.msg_bridge_enqueue();

-- ---------------------------------------------------------------- dispatcher claim (skip-locked so two runs never send twice)
create or replace function public.msg_bridge_claim(n int default 25)
returns setof public.msg_outbox language sql security definer set search_path = public as $$
  update public.msg_outbox o set status = 'sending', attempts = o.attempts + 1, updated_at = now()
   where o.id in (select id from public.msg_outbox
                   where status = 'queued' and next_attempt_at <= now()
                   order by next_attempt_at limit greatest(1, least(n, 100))
                   for update skip locked)
  returning o.*;
$$;
revoke all on function public.msg_bridge_claim(int) from public, anon, authenticated;

-- rows stuck in 'sending' (function crashed mid-run) go back to the queue after 10 minutes
create or replace function public.msg_bridge_unstick()
returns void language sql security definer set search_path = public as $$
  update public.msg_outbox set status = 'queued', next_attempt_at = now(), updated_at = now()
   where status = 'sending' and updated_at < now() - interval '10 minutes';
$$;
revoke all on function public.msg_bridge_unstick() from public, anon, authenticated;

-- ---------------------------------------------------------------- what the app may read
create or replace function public.msg_bridge_status()
returns table (channel text, status text, handle_last4 text, paused_reason text, forward_mode text,
               window_open boolean, last_error text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.channel, l.status, l.handle_last4, l.paused_reason, l.forward_mode,
         (l.last_inbound_at is not null and l.last_inbound_at > now() - interval '24 hours'),
         case when l.status = 'paused' then l.last_error end, l.updated_at
    from public.msg_links l
   where l.user_id = auth.uid() and l.status <> 'revoked';
$$;
revoke all on function public.msg_bridge_status() from public, anon;
grant execute on function public.msg_bridge_status() to authenticated;

-- ---------------------------------------------------------------- schedules
select cron.unschedule(jobid) from cron.job where jobname in ('caravan-msg-bridge-tick', 'caravan-msg-bridge-purge');
select cron.schedule('caravan-msg-bridge-tick', '*/2 * * * *', $$ select public.msg_bridge_unstick(); select public.msg_bridge_wake(); $$);
-- keep delivery receipts 7 days, never message text (already cleared); drop never-verified links after 1 day
select cron.schedule('caravan-msg-bridge-purge', '23 4 * * *', $$
  update public.msg_outbox set body = null where body is not null and created_at < now() - interval '1 day';
  delete from public.msg_outbox where created_at < now() - interval '7 days';
  delete from public.msg_links where status = 'pending' and created_at < now() - interval '1 day';
$$);

commit;

-- Rollback (if ever needed):
--   select cron.unschedule(jobid) from cron.job where jobname like 'caravan-msg-bridge-%';
--   drop trigger if exists messages_bridge on public.messages;
--   drop function if exists public.msg_bridge_enqueue(), public.msg_bridge_wake(), public.msg_bridge_claim(int),
--        public.msg_bridge_unstick(), public.msg_bridge_status(), public.msg_bridge_key_ok(text);
--   drop table if exists public.msg_outbox, public.msg_links;
--   delete from vault.secrets where name = 'msg_bridge_key';
