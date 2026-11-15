-- APPLIED Nov 10, 2026 (after 20261110_sync_requests and 20261110_sublease_applications), from the Supabase security advisor.
-- rtc_are_friends: internal helper only (otherwise anyone signed in could test whether any two students are connected).
revoke execute on function public.rtc_are_friends(uuid, uuid) from public, anon, authenticated;
-- call functions: signed-in students only
revoke execute on function public.rtc_heartbeat(text), public.rtc_peer_status(uuid), public.create_sync_request(uuid, text, text),
  public.respond_sync_request(uuid, text), public.close_sync_request(uuid, text) from public, anon;
grant execute on function public.rtc_heartbeat(text), public.rtc_peer_status(uuid), public.create_sync_request(uuid, text, text),
  public.respond_sync_request(uuid, text), public.close_sync_request(uuid, text) to authenticated;
-- trigger function: runs from the trigger, never through the API
revoke execute on function public.sublease_applications_rate() from public, anon, authenticated;
