-- Pass 294 (Dec 11, 2026): lock down SECURITY DEFINER functions that logged-out visitors could call over /rest/v1/rpc.
-- Safe to run more than once. Nothing here changes data or table rules.
--
-- 1) Trigger functions: only Postgres runs these (when a row changes). Nobody should be able to call them through the API.
--    Firing a trigger does not check EXECUTE, so the triggers keep working.
revoke execute on function public.apply_school_from_email()            from public, anon, authenticated;
revoke execute on function public.ats_queue()                          from public, anon, authenticated;
revoke execute on function public.cv_on_event_going()                  from public, anon, authenticated;
revoke execute on function public.cv_on_job_applied()                  from public, anon, authenticated;
revoke execute on function public.cv_on_job_tracked()                  from public, anon, authenticated;
revoke execute on function public.ej_notify_employer()                 from public, anon, authenticated;
revoke execute on function public.employers_guard()                    from public, anon, authenticated;
revoke execute on function public.event_registrations_sync_confirms()  from public, anon, authenticated;
revoke execute on function public.job_apply_required_check()           from public, anon, authenticated;
revoke execute on function public.job_posts_guard()                    from public, anon, authenticated;
revoke execute on function public.mk_price_drop()                      from public, anon, authenticated;
revoke execute on function public.msg_bridge_enqueue()                 from public, anon, authenticated;

-- 2) Actions that already refuse anyone who isn't signed in (or isn't team/host). Logged-out visitors lose access;
--    signed-in members keep it, so the app behaves the same.
revoke execute on function public.community_event_publish(jsonb)                          from public, anon;
revoke execute on function public.community_event_review(uuid, boolean, text)             from public, anon;
revoke execute on function public.community_events_queue()                                from public, anon;
revoke execute on function public.event_host_registrants(text)                            from public, anon;
revoke execute on function public.event_host_save(text, jsonb, integer, jsonb)            from public, anon;
revoke execute on function public.event_rsvp(text, text, jsonb, jsonb)                    from public, anon;
revoke execute on function public.original_mark(uuid, text, integer, text, text, text, timestamptz, text, text[]) from public, anon;
revoke execute on function public.original_react(uuid, text)                              from public, anon;
revoke execute on function public.original_remind(text, boolean)                          from public, anon;
revoke execute on function public.original_unmark(uuid)                                   from public, anon;
revoke execute on function public.originals_stats(integer)                                from public, anon;
revoke execute on function public.outreach_stage_dispatch(uuid, text)                     from public, anon;

-- Kept on purpose for logged-out visitors (reviewed Dec 11, 2026):
--   mfa_gate, mfa_ok                 PostgREST runs mfa_gate before EVERY request (db_pre_request), including logged-out ones
--   is_caravan_team, is_employer_member, market_is_owner   used inside table access rules
--   community_events, originals_list, original_split, ev_fields_json, event_form, event_rsvp_states,
--   event_can_publish, recommended_services, deal_is_eligible, resolve_school_from_email   public, read-only browsing
--   publish_listed_deals, staff_redeem, staff_restaurant   restaurant staff links (secret token, no Caravan account)

-- Check (should list only the "kept" functions above):
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute') order by 1;
