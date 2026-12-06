-- =====================================================================================================================
-- caravan_student_id_deals.sql  ·  Pass 77 (Dec 3, 2026)
-- Food & Nightlife: deals are unlocked by a Student ID from a supported school, never by a third-party membership.
--
--   1. schools            + short_name, card_brand_name, email_domains[], is_supported, deal_campus_key
--                           ("school_id" everywhere below = schools.unitid, the key Caravan already uses)
--   2. profiles           + school_verified_via ('email_domain' | 'manual_selection'); school_unitid is the school_id
--   3. deals              + accepts_all_listed_schools, + eligibility_review (audit flag)
--      deal_eligible_schools (deal_id, school_unitid) junction for deals valid at specific extra schools
--   4. resolve_school_from_email(email) → unitid   (exact domain or any subdomain, longest match wins)
--   5. Trigger on auth.users (sign-up, email change, every sign-in) → profiles.school_unitid + 'email_domain'
--   6. deal_is_eligible(deal, unitid) and claim_deal now refuses partner deals the member's school can't use
--   7. Third-party membership cleanup + audit flags
--   8. Seed: the 80 supported schools (domains + branded card names)
--
-- Safe to run more than once. Run it all in the Supabase SQL Editor. The DOWN section at the bottom is commented out.
-- =====================================================================================================================
begin;

-- 1. Schools ----------------------------------------------------------------------------------------------------------
alter table public.schools
  add column if not exists short_name      text,
  add column if not exists card_brand_name text,                         -- BuzzCard, PantherCard, EmoryCard…; null = none
  add column if not exists email_domains   text[] not null default '{}', -- root domains; subdomains match automatically
  add column if not exists is_supported    boolean not null default false,
  add column if not exists deal_campus_key text;                         -- deals.school_key / deal_campuses.key

create index if not exists schools_email_domains_gin on public.schools using gin (email_domains);
create index if not exists schools_supported_idx on public.schools (unitid) where is_supported;
-- "schools are public" (select, true) already covers the new columns.

-- 2. Profiles ---------------------------------------------------------------------------------------------------------
alter table public.profiles add column if not exists school_verified_via text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_school_verified_via_chk') then
    alter table public.profiles add constraint profiles_school_verified_via_chk
      check (school_verified_via is null or school_verified_via in ('email_domain', 'manual_selection'));
  end if;
  if not exists (select 1 from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
                 where c.conrelid = 'public.profiles'::regclass and c.contype = 'f' and a.attname = 'school_unitid') then
    alter table public.profiles add constraint profiles_school_unitid_fkey
      foreign key (school_unitid) references public.schools (unitid) on delete set null not valid;
  end if;
end $$;

-- Members can pick their school ('manual_selection') but can't claim 'email_domain' themselves; only the trigger can.
create or replace function public.guard_school_verified_via() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    if new.school_verified_via = 'email_domain'
       and (tg_op = 'INSERT' or old.school_verified_via is distinct from 'email_domain' or new.school_unitid is distinct from old.school_unitid) then
      new.school_verified_via := 'manual_selection';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard_school_via on public.profiles;
create trigger profiles_guard_school_via before insert or update on public.profiles
  for each row execute function public.guard_school_verified_via();

-- 3. Deal eligibility -------------------------------------------------------------------------------------------------
alter table public.deals
  add column if not exists accepts_all_listed_schools boolean not null default false,
  add column if not exists eligibility_review text;   -- non-null = hidden until the team confirms Student IDs are honoured

create table if not exists public.deal_eligible_schools (
  deal_id       uuid    not null references public.deals (id) on delete cascade,
  school_unitid integer not null references public.schools (unitid) on delete cascade,
  primary key (deal_id, school_unitid)
);
create index if not exists deal_eligible_schools_school_idx on public.deal_eligible_schools (school_unitid);
alter table public.deal_eligible_schools enable row level security;
drop policy if exists "eligible schools are public" on public.deal_eligible_schools;
create policy "eligible schools are public" on public.deal_eligible_schools for select to anon, authenticated using (true);
grant select on public.deal_eligible_schools to anon, authenticated;
-- No insert/update/delete policies: only the SQL Editor / service role edits eligibility.

-- If caravan_partner_deals.sql Part A ran, deals uses column-level grants, so the new columns need their own.
grant select (accepts_all_listed_schools, eligibility_review) on public.deals to anon, authenticated;

-- Caravan partner deals with no campus are valid with any participating Student ID.
update public.deals set accepts_all_listed_schools = true
 where kind = 'partner' and coalesce(school_key, '') = '' and not accepts_all_listed_schools;

-- 4. Email → school ---------------------------------------------------------------------------------------------------
create or replace function public.resolve_school_from_email(p_email text) returns integer
language sql stable security definer set search_path = public as $$
  with x as (select lower(trim(split_part(coalesce(p_email, ''), '@', 2))) as d)
  select s.unitid
    from x, public.schools s, unnest(s.email_domains) as ed
   where s.is_supported and x.d <> '' and position('@' in coalesce(p_email, '')) > 0
     and (x.d = lower(ed) or right(x.d, length(ed) + 1) = '.' || lower(ed))   -- gatech.edu, student.gsu.edu, mail.uc.edu
   order by length(ed) desc, s.unitid
   limit 1;
$$;
grant execute on function public.resolve_school_from_email(text) to anon, authenticated;

-- 5. Auto-attach on sign-up / email change / sign-in ------------------------------------------------------------------
create or replace function public.apply_school_from_email() returns trigger
language plpgsql security definer set search_path = public as $$
declare v integer; n text;
begin
  begin
    v := public.resolve_school_from_email(new.email);
    if v is null then return new; end if;                 -- gmail.com etc.: leave the profile alone, never block log-in
    select name into n from public.schools where unitid = v;
    update public.profiles p
       set school_unitid = v,
           school = coalesce(n, p.school),
           school_verified_via = 'email_domain',
           verified_school_unitid = case when p.verified_school_unitid = v then p.verified_school_unitid end,
           verified_at = case when p.verified_school_unitid = v then p.verified_at end
     where p.id = new.id
       and coalesce(p.school_verified_via, '') <> 'manual_selection'   -- a school the member picked themselves wins
       and (p.school_unitid is distinct from v or p.school_verified_via is distinct from 'email_domain');
  exception when others then
    raise warning 'apply_school_from_email: % (%: %)', new.id, sqlstate, sqlerrm;
  end;
  return new;
end $$;
-- Fires after on_auth_user_created (alphabetical), so the profile row already exists on sign-up.
drop trigger if exists on_auth_user_school on auth.users;
create trigger on_auth_user_school after insert or update of email, last_sign_in_at on auth.users
  for each row execute function public.apply_school_from_email();

-- 6. Eligibility check + claim_deal -----------------------------------------------------------------------------------
create or replace function public.deal_is_eligible(p_deal uuid, p_unitid integer) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.deals d
     where d.id = p_deal
       and (d.accepts_all_listed_schools
            or exists (select 1 from public.deal_eligible_schools e where e.deal_id = d.id and e.school_unitid = p_unitid)
            or (coalesce(d.school_key, '') <> '' and exists (select 1 from public.schools s
                 where s.unitid = p_unitid and s.is_supported and s.deal_campus_key = d.school_key))));
$$;
grant execute on function public.deal_is_eligible(uuid, integer) to anon, authenticated;

create or replace function public.claim_deal(p_deal uuid) returns public.deal_claims
language plpgsql security definer set search_path = public as $$
declare d public.deals; c public.deal_claims; uid uuid := auth.uid(); n int; v_code text; v_school integer;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select * into d from public.deals where id = p_deal and active and eligibility_review is null
     and (valid_until is null or valid_until >= current_date);
  if not found then raise exception 'deal_unavailable'; end if;
  if not d.accepts_all_listed_schools then
    select school_unitid into v_school from public.profiles where id = uid;
    if v_school is null then raise exception 'needs_school'; end if;
    if not public.deal_is_eligible(p_deal, v_school) then raise exception 'not_eligible_school'; end if;
  end if;
  select * into c from public.deal_claims
   where user_id = uid and deal_id = p_deal and used_at is null
     and (d.kind = 'listed' or started_at is null or d.redeem_minutes = 0 or started_at > now() - make_interval(mins => d.redeem_minutes))
   order by claimed_at desc limit 1;
  if found then return c; end if;
  if d.kind = 'partner' and d.per_student = 'once' and exists (select 1 from public.deal_claims where user_id = uid and deal_id = p_deal) then raise exception 'already_used'; end if;
  if d.kind = 'partner' and d.per_student = 'daily' and exists (select 1 from public.deal_claims where user_id = uid and deal_id = p_deal and claimed_at >= date_trunc('day', now())) then raise exception 'used_today'; end if;
  select count(*) into n from public.deal_claims where user_id = uid and claimed_at > now() - interval '1 day';
  if n >= 30 then raise exception 'too_many'; end if;
  loop
    v_code := 'CRV-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4)) || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));
    exit when not exists (select 1 from public.deal_claims where code = v_code);
  end loop;
  insert into public.deal_claims (user_id, deal_id, code, snapshot, started_at)
  values (uid, p_deal, v_code, jsonb_build_object('restaurant', d.restaurant, 'title', d.title, 'details', d.details, 'cats', d.cats,
    'address', d.address, 'lat', d.lat, 'lon', d.lon, 'partner_code', d.partner_code, 'terms', d.terms, 'redeem_minutes', d.redeem_minutes,
    'per_student', d.per_student, 'valid_until', d.valid_until, 'url', d.url, 'kind', d.kind, 'source_url', d.source_url,
    'source_name', d.source_name, 'checked', d.checked, 'how', d.how),
    case when d.redeem_minutes = 0 and d.kind = 'partner' then now() end)
  returning * into c;
  return c;
end $$;

-- 7. Third-party membership cleanup + audit -----------------------------------------------------------------------------
-- None of these columns exist in Caravan today; dropped only if someone added them.
alter table public.deals    drop column if exists midtown_atl_member, drop column if exists member_org_id, drop column if exists third_party_offer_type;
alter table public.profiles drop column if exists midtown_atl_member, drop column if exists member_org_id;

-- Deals whose only basis is a third-party membership (IN*MidtownATL members, co-op member-owners). Hidden until the
-- team confirms the venue honours a Student ID; then clear the flag:  update deals set eligibility_review = null where id = '…';
update public.deals set eligibility_review = 'third_party_membership'
 where eligibility_review is null and kind <> 'partner'
   and concat_ws(' ', title, details, terms, how) ~* '(IN\*MidtownATL|midtown ?atl member|member-owners|co-op connection)';

-- 8. Seed: the 80 supported schools ------------------------------------------------------------------------------------
-- (unitid, short_name, card_brand_name, email_domains, deal_campus_key). Card names left null where a school has no
-- distinct branded card; the app then says "<Short name> Student ID".
update public.schools s
   set short_name = v.short_name, card_brand_name = v.card_brand_name, email_domains = v.email_domains,
       deal_campus_key = v.campus, is_supported = true
  from (values
  (164465, 'Amherst', null, array['amherst.edu'], 'amherst'),
  (104179, 'Arizona', 'CatCard', array['arizona.edu'], 'arizona'),
  (104151, 'ASU', 'Sun Card', array['asu.edu'], 'asu'),
  (189097, 'Barnard', null, array['barnard.edu'], 'barnard'),
  (164748, 'Berklee', null, array['berklee.edu'], 'berklee'),
  (217156, 'Brown', null, array['brown.edu'], 'brown'),
  (164988, 'BU', 'Terrier Card', array['bu.edu'], 'bu'),
  (230047, 'BYU–Hawaii', null, array['byuh.edu'], 'byuh'),
  (110404, 'Caltech', null, array['caltech.edu'], 'caltech'),
  (211440, 'Carnegie Mellon', null, array['cmu.edu'], 'cmu'),
  (201885, 'Cincinnati', 'Bearcat Card', array['uc.edu'], 'ucinci'),
  (112260, 'Claremont McKenna', null, array['cmc.edu'], 'cmc'),
  (190150, 'Columbia', null, array['columbia.edu'], 'columbia'),
  (190415, 'Cornell', null, array['cornell.edu'], 'cornell'),
  (182670, 'Dartmouth', null, array['dartmouth.edu'], 'dartmouth'),
  (198385, 'Davidson', null, array['davidson.edu'], 'davidson'),
  (198419, 'Duke', 'DukeCard', array['duke.edu'], 'duke'),
  (139658, 'Emory', 'EmoryCard', array['emory.edu'], 'emory'),
  (133951, 'FIU', 'FIU OneCard', array['fiu.edu'], 'fiu'),
  (232186, 'George Mason', 'Mason ID', array['gmu.edu'], 'gmu'),
  (131496, 'Georgetown', 'GOCard', array['georgetown.edu'], 'georgetown'),
  (139940, 'Georgia State', 'PantherCard', array['gsu.edu'], 'gsu'),
  (139755, 'Georgia Tech', 'BuzzCard', array['gatech.edu'], 'gatech'),
  (166027, 'Harvard', null, array['harvard.edu'], 'harvard'),
  (115409, 'Harvey Mudd', null, array['hmc.edu'], 'hmc'),
  (145637, 'Illinois', 'i-card', array['illinois.edu'], 'uiuc'),
  (151351, 'IU Bloomington', 'CrimsonCard', array['iu.edu', 'indiana.edu'], 'iu'),
  (162928, 'Johns Hopkins', 'J-Card', array['jhu.edu', 'jh.edu'], 'jhu'),
  (170976, 'Michigan', 'Mcard', array['umich.edu'], 'umich'),
  (171100, 'Michigan State', null, array['msu.edu'], 'msu'),
  (230959, 'Middlebury', 'MiddCard', array['middlebury.edu'], 'middlebury'),
  (174066, 'Minnesota', 'U Card', array['umn.edu'], 'umn'),
  (166683, 'MIT', null, array['mit.edu'], 'mit'),
  (167358, 'Northeastern', 'Husky Card', array['northeastern.edu', 'neu.edu'], 'neu'),
  (147767, 'Northwestern', 'WildCARD', array['northwestern.edu'], 'northwestern'),
  (193900, 'NYU', 'NYU Card', array['nyu.edu'], 'nyu'),
  (204796, 'Ohio State', 'BuckID', array['osu.edu'], 'osu'),
  (215062, 'Penn', 'PennCard', array['upenn.edu'], 'upenn'),
  (214777, 'Penn State', 'id+ Card', array['psu.edu'], 'pennstate'),
  (121345, 'Pomona', null, array['pomona.edu'], 'pomona'),
  (186131, 'Princeton', 'TigerCard', array['princeton.edu'], 'princeton'),
  (243780, 'Purdue', null, array['purdue.edu'], 'purdue'),
  (227757, 'Rice', null, array['rice.edu'], 'rice'),
  (195030, 'Rochester', null, array['rochester.edu'], 'rochester'),
  (186380, 'Rutgers', 'RUconnection Card', array['rutgers.edu'], 'rutgers'),
  (140951, 'SCAD', 'SCAD Card', array['scad.edu'], 'scad'),
  (243744, 'Stanford', null, array['stanford.edu'], 'stanford'),
  (196097, 'Stony Brook', null, array['stonybrook.edu'], 'stonybrook'),
  (197151, 'SVA', null, array['sva.edu'], 'sva'),
  (216287, 'Swarthmore', null, array['swarthmore.edu'], 'swarthmore'),
  (196413, 'Syracuse', null, array['syr.edu'], 'syracuse'),
  (193654, 'The New School', null, array['newschool.edu'], 'newschool'),
  (168148, 'Tufts', null, array['tufts.edu'], 'tufts'),
  (196088, 'UB', 'UB Card', array['buffalo.edu'], 'buffalo'),
  (110635, 'UC Berkeley', 'Cal 1 Card', array['berkeley.edu'], 'berkeley'),
  (110644, 'UC Davis', 'Aggie Card', array['ucdavis.edu'], 'ucdavis'),
  (110653, 'UC Irvine', 'ZotCard', array['uci.edu'], 'uci'),
  (110680, 'UC San Diego', null, array['ucsd.edu'], 'ucsd'),
  (110705, 'UC Santa Barbara', 'Access Card', array['ucsb.edu'], 'ucsb'),
  (132903, 'UCF', 'UCF Card', array['ucf.edu'], 'ucf'),
  (144050, 'UChicago', 'UChicago Card', array['uchicago.edu'], 'uchicago'),
  (110662, 'UCLA', 'BruinCard', array['ucla.edu'], 'ucla'),
  (134130, 'UF', 'Gator 1 Card', array['ufl.edu'], 'ufl'),
  (139959, 'UGA', 'UGACard', array['uga.edu'], 'uga'),
  (225511, 'UH', 'Cougar Card', array['uh.edu'], 'uh'),
  (145600, 'UIC', 'i-card', array['uic.edu'], 'uic'),
  (166629, 'UMass Amherst', 'UCard', array['umass.edu'], 'umass'),
  (199120, 'UNC', 'One Card', array['unc.edu'], 'unc'),
  (123961, 'USC', 'USCard', array['usc.edu'], 'usc'),
  (137351, 'USF', 'USF Card', array['usf.edu'], 'usf'),
  (228769, 'UT Arlington', 'MavID', array['uta.edu'], 'uta'),
  (228778, 'UT Austin', null, array['utexas.edu'], 'utaustin'),
  (230764, 'Utah', 'UCard', array['utah.edu'], 'utah'),
  (236948, 'UW', 'Husky Card', array['uw.edu', 'washington.edu'], 'uw'),
  (240444, 'UW–Madison', 'Wiscard', array['wisc.edu'], 'uwmadison'),
  (221999, 'Vanderbilt', 'Commodore Card', array['vanderbilt.edu'], 'vanderbilt'),
  (233921, 'Virginia Tech', 'Hokie Passport', array['vt.edu'], 'vt'),
  (179867, 'WashU', null, array['wustl.edu'], 'washu'),
  (168218, 'Wellesley', null, array['wellesley.edu'], 'wellesley'),
  (130794, 'Yale', null, array['yale.edu'], 'yale')
  ) as v(unitid, short_name, card_brand_name, email_domains, campus)
 where s.unitid = v.unitid;

-- Language / ESL institutes (student email on .com / .org): add a row like this, then mark it supported.
-- insert into public.schools (unitid, name, city, state, domain, level, short_name, card_brand_name, email_domains, is_supported)
-- values (9000001, 'ELS Language Centers – Atlanta', 'Atlanta', 'GA', 'els.edu', 0, 'ELS Atlanta', null, array['els.edu'], true)
-- on conflict (unitid) do update set email_domains = excluded.email_domains, is_supported = true;

-- Backfill: members who already signed up with a school email.
update public.profiles p
   set school_unitid = r.v, school = coalesce(s.name, p.school), school_verified_via = 'email_domain'
  from (select u.id, public.resolve_school_from_email(u.email) as v from auth.users u) r
  join public.schools s on s.unitid = r.v
 where p.id = r.id and r.v is not null and coalesce(p.school_verified_via, '') <> 'manual_selection'
   and (p.school_unitid is distinct from r.v or p.school_verified_via is distinct from 'email_domain');

commit;

-- Checks (run after) ----------------------------------------------------------------------------------------------------
-- select count(*) from schools where is_supported;                                        -- expect 80
-- select resolve_school_from_email('a@gatech.edu'), resolve_school_from_email('b@student.gsu.edu'),
--        resolve_school_from_email('c@mail.uc.edu'), resolve_school_from_email('d@gmail.com'); -- 139755, 139940, 201885, null
-- select restaurant, title, school_key from deals where eligibility_review is not null order by restaurant;  -- audit list

-- DOWN (undo) -----------------------------------------------------------------------------------------------------------
-- begin;
-- drop trigger if exists on_auth_user_school on auth.users;            drop function if exists public.apply_school_from_email();
-- drop trigger if exists profiles_guard_school_via on public.profiles; drop function if exists public.guard_school_verified_via();
-- drop function if exists public.resolve_school_from_email(text);
-- (re-run the previous claim_deal from caravan_partner_deals.sql before dropping deal_is_eligible)
-- drop function if exists public.deal_is_eligible(uuid, integer);
-- drop table if exists public.deal_eligible_schools;
-- alter table public.deals drop column if exists accepts_all_listed_schools, drop column if exists eligibility_review;
-- alter table public.profiles drop constraint if exists profiles_school_verified_via_chk, drop column if exists school_verified_via;
-- alter table public.schools drop column if exists short_name, drop column if exists card_brand_name,
--   drop column if exists email_domains, drop column if exists is_supported, drop column if exists deal_campus_key;
-- commit;
