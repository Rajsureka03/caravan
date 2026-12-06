-- RLS / privacy assertions. Run as a non-owner role with JWT claims set, like PostgREST does.
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, false); end $$;

-- Lucía (pre-arrival, not verified) ---------------------------------------------------------------
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
set role authenticated;
do $$ declare n int; c jsonb; begin
  select count(*) into n from cv.profiles; assert n = 1, 'sees only own profile row, got ' || n;
  select count(*) into n from cv.events where audience = 'campus'; assert n = 0, 'unverified user sees no campus-only events';
  select count(*) into n from cv.feed_items where audience = 'connections'; assert n = 0, 'no connections-only posts from strangers';
  c := cv.profile_card('aaaaaaaa-0000-4000-8000-000000000001');
  assert c ? 'home_country', 'public field visible';
  assert not (c ? 'home_region'), 'connections-only field hidden from stranger';
  assert not (c ? 'program'), 'campus-only field hidden from unverified user';
  assert not (c->'lenses') ? 'food:vegetarian', 'private lens hidden';
  assert not (c->'lenses') ? 'hub:south_asia', 'connections lens hidden';
  assert (c->'lenses') ? 'holiday:diwali', 'public lens visible';
  assert not (c ? 'home_point'), 'raw location never returned';
  select count(*) into n from cv.user_lenses; assert n = 3, 'own lenses only';
  begin perform cv.is_connected('aaaaaaaa-0000-4000-8000-000000000001','aaaaaaaa-0000-4000-8000-000000000006');
    assert false, 'two-party helper must not be callable';
  exception when insufficient_privilege then null; end;
  begin update cv.profiles set trust_score = 1, verified_campus = true where id = auth.uid(); end;
  select count(*) into n from cv.profiles where trust_score = 1 or verified_campus; assert n = 0, 'cannot self-verify or raise trust';
end $$;
reset role;

-- Priya (verified gatech, connected to Ananya) ------------------------------------------------------
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000006');
set role authenticated;
do $$ declare n int; c jsonb; begin
  c := cv.profile_card('aaaaaaaa-0000-4000-8000-000000000001');
  assert c ? 'home_region' and c ? 'program', 'connection + same campus sees those fields';
  assert (c->'lenses') ? 'hub:south_asia', 'connections lens visible to connection';
  assert not (c->'lenses') ? 'food:vegetarian', 'private lens still hidden';
  assert c ? 'distance_bucket', 'bucketed distance only';
  select count(*) into n from cv.events where audience = 'campus'; assert n = 1, 'verified gatech sees gatech campus event';
  select count(*) into n from cv.feed_items where audience = 'connections'; assert n = 1, 'sees connection-only post from Ananya';
  select count(*) into n from cv.event_rsvps; assert n = 2, 'sees own rsvp + intro-open attendee at same event, got ' || n;
  select count(*) into n from cv.match_candidates(50); assert n >= 2, 'has match candidates';
  select count(*) into n from cv.match_candidates(50) where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'; assert n = 0, 'existing connection excluded';
  select count(*) into n from cv.match_candidates(50) m where 'housing:no_guarantor' = any(m.lenses); assert n = 0, 'private lens never in matching';
  select count(*) into n from cv.events_near(33.7756, -84.3963, 5000, 'atlanta-ga', now(), now() + interval '30 days', null, null, 100);
  assert n >= 6, 'events within 5km of Georgia Tech: ' || n;
  select count(*) into n from cv.events_near(33.7756, -84.3963, 5000, 'atlanta-ga', now(), now() + interval '30 days', '{food}', '{holiday:diwali}', 100);
  assert n = 1, 'composable topic + lens filter: ' || n;
  select count(*) into n from cv.events_v where audience = 'campus'; assert n = 1, 'view keeps base-table RLS';
  select count(*) into n from cv.feed_v where audience = 'connections'; assert n = 1, 'feed view keeps RLS';
  select count(*) into n from cv.events_v where id = 'eeeeeeee-0000-4000-8000-000000000005' and lat = 33.87; assert n = 1, 'neighborhood-precision event point is snapped';
  select count(*) into n from cv.display_names(array['aaaaaaaa-0000-4000-8000-000000000001'::uuid]); assert n = 1, 'author names resolvable';
  insert into cv.connections (requester, addressee) values (auth.uid(), 'aaaaaaaa-0000-4000-8000-000000000005');
  begin insert into cv.connections (requester, addressee, status) values ('aaaaaaaa-0000-4000-8000-000000000005', auth.uid(), 'accepted');
    assert false, 'cannot forge a connection on someone else''s behalf';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Ananya blocks Omar -> Omar can no longer read her card or match her -------------------------------
insert into cv.blocks values ('aaaaaaaa-0000-4000-8000-000000000001','aaaaaaaa-0000-4000-8000-000000000005');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000005');
set role authenticated;
do $$ declare n int; begin
  assert cv.profile_card('aaaaaaaa-0000-4000-8000-000000000001') is null, 'blocked: no card';
  select count(*) into n from cv.match_candidates(50) where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'; assert n = 0, 'blocked: not a candidate';
  select count(*) into n from cv.display_names(array['aaaaaaaa-0000-4000-8000-000000000001'::uuid]); assert n = 0, 'blocked: name hidden';
end $$;
reset role;

-- anon --------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"anon"}', false);
set role anon;
do $$ declare n int; begin
  select count(*) into n from cv.events; assert n = 11, 'anon sees public events only: ' || n;
  select count(*) into n from cv.events_near(33.7756, -84.3963, null, 'atlanta-ga', now(), now() + interval '30 days'); assert n = 9, 'anon metro events (10 in Atlanta minus 1 campus-only): ' || n;
  select count(*) into n from cv.feed_items where audience <> 'public'; assert n = 0, 'anon sees public feed only';
  begin select count(*) into n from cv.profiles; assert false, 'anon cannot select profiles';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- onboarding a brand-new member + my_context ---------------------------------------------------------
insert into auth.users (id, email) values ('bbbbbbbb-0000-4000-8000-000000000001', 'new@example.edu');
select pg_temp.as_user('bbbbbbbb-0000-4000-8000-000000000001');
set role authenticated;
do $$ declare c jsonb; begin
  perform cv.complete_onboarding('{"displayName":"Sam","lifeStage":"pre_arrival","campusId":"northeastern","metroId":"boston-ma","interests":["hiking","board_games","nope"],"lenses":["housing:no_guarantor"]}');
  c := cv.my_context();
  assert c->>'lifeStage' = 'pre_arrival', 'stage saved';
  assert jsonb_array_length(c->'interests') = 2, 'unknown interest ignored';
  assert (c->'lenses'->0->>'visibility') = 'private' and (c->'lenses'->0->>'useForMatching')::boolean = false, 'onboarding lenses start private';
  assert (c->'point'->>'lat')::float between 42.3 and 42.4, 'falls back to campus center';
end $$;
reset role;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000001');
set role authenticated;
do $$ declare c jsonb; begin
  c := cv.my_context();
  assert c->'sourceIds' ? '11111111-0000-4000-8000-000000000001', 'default campus source included';
  assert not (c->'sourceIds' ? '11111111-0000-4000-8000-000000000007'), 'other campus default excluded';
end $$;
reset role;
select 'RLS tests passed' as result;
