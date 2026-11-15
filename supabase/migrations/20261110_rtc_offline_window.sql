-- Caravan calls: wider "offline" window (Nov 10, 2026). APPLIED Nov 10, 2026 (run in the Supabase SQL editor).
-- Background tabs send the call heartbeat about once a minute (browser timer throttling), so 75 s could mark an
-- open-but-hidden Caravan tab as offline and Ping First would refuse the request. 150 s keeps them reachable;
-- a closed tab still reads offline within ~2.5 minutes.
create or replace function public.rtc_peer_status(p_with uuid) returns text language plpgsql stable security definer set search_path = public as $$
declare s text; seen timestamptz;
begin
  if not public.rtc_are_friends(auth.uid(), p_with) then raise exception 'not_friends'; end if;
  select rtc_status, rtc_seen_at into s, seen from public.profiles where id = p_with;
  if seen is null or seen < now() - interval '150 seconds' then return 'offline'; end if;
  return s;
end $$;
revoke execute on function public.rtc_peer_status(uuid) from public, anon;
grant execute on function public.rtc_peer_status(uuid) to authenticated;
