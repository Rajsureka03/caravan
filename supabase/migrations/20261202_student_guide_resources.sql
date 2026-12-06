-- Caravan · Student Guide resources (Dec 2, 2026). Safe to run more than once.
-- Run in Supabase → SQL Editor. Creates/updates public.guide_resources, readable by everyone (anon + signed in).
-- scope = 'national': source_url is a nationwide U.S. government or provider page.
-- scope = 'campus'  : the app links each student to THEIR school's official website (IPEDS HD2024 record, also in
--                     public.schools.domain); source_url here is the nationwide fallback when no school is chosen.

create table if not exists public.guide_resources (
  id          text primary key,
  section     text not null check (section in ('essentials','arrival','discounts','study','housing','tips')),
  sort        int  not null default 100,
  scope       text not null default 'national' check (scope in ('national','campus')),
  title       text not null,
  meta        text,
  badge       text,
  body        text,
  source_name text,
  source_url  text,
  takeaways   text[],
  updated_at  timestamptz not null default now()
);
-- the three columns the guide needs (no-ops if the table already has them)
alter table public.guide_resources add column if not exists takeaways   text[];
alter table public.guide_resources add column if not exists source_name text;
alter table public.guide_resources add column if not exists source_url  text;

alter table public.guide_resources enable row level security;
drop policy if exists "guide_resources: read" on public.guide_resources;
create policy "guide_resources: read" on public.guide_resources for select to anon, authenticated using (true);
grant select on public.guide_resources to anon, authenticated;

insert into public.guide_resources (id, section, sort, scope, title, meta, badge, body, source_name, source_url, takeaways) values
  ('iso', 'essentials', 10, 'campus', 'Your international student office', 'Check in after you arrive', 'Must-do', 'Bring your passport, I-20 or DS-2019 and your I-94 record. Checking in keeps your SEVIS record active, and this is the office for travel signatures, CPT and OPT later.', 'Study in the States (DHS)', 'https://studyinthestates.dhs.gov/students', array['Your international office (often called ISSS, OIE or OISS) is where your designated school official (DSO) manages your SEVIS record and your I-20 or DS-2019.', 'Contact your DSO as soon as you enter the U.S., and no later than the program start date on your I-20.', 'Talk to them before you drop below a full course load, travel abroad, change your program or accept any job.', 'The link below opens your school’s international office page, or its official site if Caravan hasn’t verified that page yet.']::text[]),
  ('status', 'essentials', 15, 'national', 'Keeping your F-1 status', 'The rules that protect your visa', 'Must-do', 'Maintaining status means studying full time at the school that issued your I-20 and following the rules tied to your visa.', 'Study in the States (DHS)', 'https://studyinthestates.dhs.gov/students/maintaining-status', array['Maintaining status means enrolling in a full course of study at the school that issued your I-20 and following the rules tied to your visa.', 'Tell your DSO about a new U.S. address within 10 days of moving.', 'Keep your passport valid, keep your I-20 up to date, and get a travel signature before trips abroad.', 'A 2026 DHS rule changes how long F students are admitted, so check the date on your I-94 and ask your DSO what it means for you.']::text[]),
  ('id', 'essentials', 20, 'campus', 'Student ID card', 'Get it in week one', 'Campus', 'Your student ID opens buildings, printing, the gym and transit passes at many schools, and unlocks student prices nearby.', 'Study in the States (DHS)', 'https://studyinthestates.dhs.gov/students', array['Your campus card office usually issues your student ID during your first week, often with a photo taken on the spot.', 'It opens buildings, libraries, printing and the gym, and at many schools it doubles as a transit pass.', 'Carry it off campus too, because many museums, cinemas and shops give student prices only with a valid ID.']::text[]),
  ('health', 'essentials', 30, 'campus', 'Health insurance & student health', 'Know your plan', 'Health', 'Most schools enroll international students in a student health plan automatically. Only waive it if you have US coverage that meets your school’s rules.', 'Study in the States (DHS)', 'https://studyinthestates.dhs.gov/students', array['Many schools enroll international students in a student health plan automatically, and some make coverage a condition of enrollment.', 'Only waive the school plan if your other coverage meets your school’s requirements, and submit the waiver before its deadline.', 'J-1 students must keep insurance that meets U.S. Department of State minimums for themselves and any J-2 dependents.', 'Find your student health center and its after-hours line before you need them.']::text[]),
  ('phone', 'essentials', 40, 'national', 'A US phone number', 'No SSN needed for prepaid', 'Setup', 'Prepaid plans let you get a US number without a credit history or SSN. A US number makes banking, two-factor logins and deliveries much easier.', 'Federal Communications Commission (FCC)', 'https://www.fcc.gov/consumers/guides/cell-phone-unlocking', array['Prepaid plans are paid upfront and typically don’t require a credit check, so they work without a U.S. credit history.', 'Check that your phone is unlocked before you leave home, because a locked phone only works with the carrier that sold it.', 'A U.S. number makes banking, two-factor logins, job applications and deliveries much easier.']::text[]),
  ('bank', 'essentials', 50, 'national', 'Open a bank account', 'Bring passport + I-20', 'Money', 'Many banks near campus open student checking accounts with your passport, I-20 and proof of address. Ask your international office which banks students use.', 'Consumer Financial Protection Bureau (CFPB)', 'https://www.consumerfinance.gov/consumer-tools/bank-accounts/', array['Many banks near campus open student checking accounts with a passport, I-20 and proof of address, but each bank sets its own ID rules.', 'Compare monthly fees, minimum balances and overdraft fees before you choose an account.', 'The CFPB explains your rights with bank accounts and how to file a complaint if something goes wrong.', 'Ask your international office which banks other students use.']::text[]),
  ('transit', 'essentials', 60, 'campus', 'Getting around', 'Your city’s transit', 'Transit', 'Ask your international office or student union whether your school offers a free or discounted student pass before you buy one.', 'Study in the States (DHS)', 'https://studyinthestates.dhs.gov/students', array['Many schools include a free or discounted transit pass in student fees, so check before you buy one.', 'Campus shuttles often run late-night routes that public transit doesn’t cover.', 'Your student ID may be the pass itself, so register it if your school asks you to.']::text[]),
  ('work', 'essentials', 70, 'national', 'Working in the US: on-campus jobs, CPT & OPT', 'Ask before you accept any job', 'Work', 'F-1 students can work on campus within limits; off-campus work needs CPT, OPT or STEM OPT authorization.', 'U.S. Citizenship and Immigration Services (USCIS)', 'https://www.uscis.gov/working-in-the-united-states/students-and-exchange-visitors/students-and-employment', array['F-1 students may work on campus within limits, including up to 20 hours a week while school is in session.', 'Off-campus work is not allowed in your first academic year, and after that it needs CPT, OPT or STEM OPT.', 'Your DSO authorizes CPT on your I-20, while OPT requires an Employment Authorization Document (EAD) from USCIS before you start.', 'Working without authorization violates your status, so ask your international office before accepting any job.']::text[]),
  ('taxes', 'essentials', 80, 'national', 'Tax season: Form 8843 and your return', 'Every year you’re in the US', 'Taxes', 'International students usually file Form 8843 each year, and those with US income may also need a federal return.', 'Internal Revenue Service (IRS)', 'https://www.irs.gov/individuals/international-taxpayers/foreign-students-scholars-teachers-researchers-and-exchange-visitors', array['Most F-1 and J-1 students who are nonresidents for tax purposes must file Form 8843 every year, even with no U.S. income.', 'If you earned U.S. income, you may also need a federal nonresident return (usually Form 1040-NR) and a state return.', 'The IRS page explains residency rules, tax treaties and withholding for students.', 'Many international offices offer free nonresident tax software each spring, so ask before paying a preparer.']::text[]),
  ('educationusa', 'arrival', 5, 'national', 'Before you fly: EducationUSA', 'Free pre-departure advising', 'Pre-arrival', 'EducationUSA is the U.S. Department of State’s network of advising centers for students planning to study in the U.S.', 'EducationUSA (U.S. Department of State)', 'https://educationusa.state.gov/', array['EducationUSA is the U.S. Department of State’s network of advising centers for students planning to study in the U.S.', 'Many centers run free pre-departure sessions on visas, arrival and campus life.', 'Use it to find an advising center in your home country before you travel.']::text[]),
  ('i94', 'arrival', 10, 'national', 'Download your I-94 record', 'Right after you land', 'Documents', 'Your I-94 is your arrival record. Download it from the official CBP site and keep a copy with your I-20.', 'U.S. Customs and Border Protection (CBP)', 'https://i94.cbp.dhs.gov/', array['Your I-94 is your official arrival record, created electronically by CBP when you enter the U.S.', 'Download it after every entry and check your name, date of birth, class of admission (F-1 or J-1) and admit-until date.', 'Get errors corrected quickly, because your school, employers and the Social Security office all rely on it.']::text[]),
  ('first72', 'arrival', 20, 'national', 'Your first 72 hours', 'A short checklist', 'Checklist', 'Get a SIM or eSIM, tell family you arrived, check in with your international office, pick up your student ID, and find the closest grocery store and pharmacy.', 'Study in the States (DHS)', 'https://studyinthestates.dhs.gov/students', array['Contact your DSO as soon as you arrive, and finish your school’s check-in before the program start date on your I-20.', 'Set up a U.S. phone number, pick up your student ID and find the nearest grocery store and pharmacy.', 'Keep your passport, I-20 or DS-2019 and a copy of your I-94 together in a safe place.']::text[]),
  ('ssn', 'arrival', 30, 'national', 'Social Security number: only with a job', 'Don’t apply too early', 'Documents', 'F-1 students apply for an SSN once they have an on-campus job offer. Your international office gives you the letter you need.', 'Social Security Administration (SSA)', 'https://www.ssa.gov/number-card/request-number-first-time', array['F-1 and J-1 students can get a Social Security number only once they have authorized work, such as an on-campus job, CPT or OPT.', 'You start the request online with SSA and finish at a Social Security office with your passport, I-94, I-20 or DS-2019 and work documents.', 'Wait until your international office has completed your check-in, or SSA may not be able to verify your status.', 'Without an SSN you may need an ITIN from the IRS for some tax purposes.']::text[]),
  ('housing', 'arrival', 40, 'national', 'Temporary housing for your first weeks', 'Before you sign a lease', 'Housing', 'Never send a deposit for a place you haven’t seen, and never pay with gift cards or Zelle to a stranger.', 'Federal Trade Commission (FTC)', 'https://consumer.ftc.gov/articles/rental-listing-scams', array['Scammers copy real rental listings, swap in their own contact details and repost them on other sites.', 'Never wire money, pay with gift cards or send a deposit before you have seen the place and signed a lease.', 'Check that the listing appears on the property manager’s own website, and report fake listings to the FTC at ReportFraud.ftc.gov.']::text[]),
  ('spotify', 'discounts', 10, 'national', 'Spotify Premium Student', 'Music', 'Music', 'Discounted Premium for verified students, usually with extras bundled in.', 'Spotify', 'https://www.spotify.com/us/student/', array['Spotify offers a discounted Premium plan to students at accredited colleges and universities.', 'Your enrollment is checked by a verification service, and you may need to re-verify each year.', 'Read the offer terms, because the price and bundled extras change from time to time.']::text[]),
  ('prime', 'discounts', 20, 'national', 'Prime Student', 'Shopping', 'Shopping', 'A free trial, then Prime at a student price: free shipping for dorm supplies.', 'Amazon', 'https://www.amazon.com/primestudent', array['Prime Student starts with a free trial and then charges a reduced student price.', 'You sign up with a school email address or another proof of enrollment.', 'Set a reminder before the trial ends if you don’t want to be charged.']::text[]),
  ('github', 'discounts', 30, 'national', 'GitHub Student Developer Pack', 'Tech', 'Tech', 'Free developer tools and credits for students with a school email.', 'GitHub Education', 'https://education.github.com/pack', array['The pack gives verified students free access to developer tools and cloud credits.', 'Apply with your school email or another proof of current enrollment.', 'Partner offers change, so check each one’s terms before you rely on it.']::text[]),
  ('apple', 'discounts', 40, 'national', 'Apple education pricing', 'Tech', 'Tech', 'Student pricing on Macs and iPads from Apple’s education store.', 'Apple', 'https://www.apple.com/us-edu/store', array['Apple’s education store sells Macs and iPads at student prices.', 'Apple may ask you to verify that you are a current or newly accepted college student.', 'Compare with your campus bookstore, which sometimes runs its own deals.']::text[]),
  ('office', 'discounts', 50, 'national', 'Microsoft 365 for students', 'Tech', 'Tech', 'Many schools give students Word, Excel and PowerPoint free with their school email.', 'Microsoft', 'https://www.microsoft.com/en-us/education/products/office', array['Many schools give students Microsoft 365, including Word, Excel and PowerPoint, free through their school email.', 'Enter your school email on Microsoft’s page to see whether your school takes part.', 'Access usually ends when you leave the school, so save your files elsewhere before you graduate.']::text[]),
  ('unidays', 'discounts', 60, 'national', 'UNiDAYS & Student Beans', 'Everything', 'Everything', 'Verify once, then unlock student discounts at clothing, food and tech brands.', 'UNiDAYS', 'https://www.myunidays.com/US', array['UNiDAYS is a free service that verifies you are a student once and then shows discounts from many brands.', 'Offers cover clothing, food, tech and travel, and they change often.', 'Only enter your school login on the official site or app.']::text[]),
  ('pass', 'discounts', 70, 'campus', 'Student transit pass', 'Ask before you buy', 'Transit', 'Ask your school about a free or discounted pass. Many schools include one in student fees.', 'Study in the States (DHS)', 'https://studyinthestates.dhs.gov/students', array['Many schools include a free or discounted transit pass in student fees.', 'Your school’s transportation or student services pages explain how to activate it.', 'Buying a full-price pass before you check can mean paying twice.']::text[]),
  ('campus', 'study', 30, 'campus', 'Your campus libraries', 'Free with your student ID', 'Campus', 'Most campus libraries have quiet floors, group study rooms you can book, and late hours during exams.', 'Study in the States (DHS)', 'https://studyinthestates.dhs.gov/students', array['Campus libraries are free with your student ID and usually have quiet floors and group study rooms you can book.', 'Many stay open late or around the clock during exam weeks.', 'Librarians can help you find course books and research databases for free.']::text[])
on conflict (id) do update set section = excluded.section, sort = excluded.sort, scope = excluded.scope, title = excluded.title,
  meta = excluded.meta, badge = excluded.badge, body = excluded.body, source_name = excluded.source_name,
  source_url = excluded.source_url, takeaways = excluded.takeaways, updated_at = now();

-- every resource has a real link and 3-4 takeaways
alter table public.guide_resources drop constraint if exists guide_resources_complete;
alter table public.guide_resources add constraint guide_resources_complete check (
  source_url ~ '^https://[^ #]+$' and coalesce(source_name, '') <> '' and cardinality(takeaways) between 3 and 4);

-- check: should return 22 rows, all ok
select id, section, scope, source_name, source_url, cardinality(takeaways) as n_takeaways from public.guide_resources order by section, sort;


-- ===== International student offices for Caravan's 80 featured campuses (Dec 2, 2026) =====
-- Each URL was checked on the school's own site (live page load or the school's official pages in search results).
-- The app links the "international office" Guide card to this page; other schools keep their official homepage.
create table if not exists public.guide_campus_offices (
  unitid      int primary key,            -- IPEDS id (same as the app's school list)
  campus_key  text,                       -- public.deal_campuses.key
  school      text not null,
  office_name text not null,
  office_url  text not null check (office_url ~ '^https://[^ #]+$'),
  verified_at date not null default current_date
);
alter table public.guide_campus_offices enable row level security;
drop policy if exists "guide_campus_offices: read" on public.guide_campus_offices;
create policy "guide_campus_offices: read" on public.guide_campus_offices for select to anon, authenticated using (true);
grant select on public.guide_campus_offices to anon, authenticated;

insert into public.guide_campus_offices (unitid, campus_key, school, office_name, office_url) values
  (110635, 'berkeley', 'University of California-Berkeley', 'Berkeley International Office', 'https://internationaloffice.berkeley.edu/'),
  (164748, 'berklee', 'Berklee College of Music', 'Berklee International Student Services', 'https://www.berklee.edu/international-student-services'),
  (217156, 'brown', 'Brown University', 'Brown Office of Global Engagement – ISSS', 'https://isss.brown.edu/'),
  (164988, 'bu', 'Boston University', 'BU International Students & Scholars Office', 'https://www.bu.edu/isso/'),
  (196088, 'buffalo', 'University at Buffalo', 'UB International Student Services', 'https://www.buffalo.edu/international-student-services.html'),
  (230047, 'byuh', 'Brigham Young University-Hawaii', 'BYU–Hawaii International Student Services', 'https://iss.byuh.edu/'),
  (110404, 'caltech', 'California Institute of Technology', 'Caltech International Offices (International Student Programs)', 'https://international.caltech.edu/about/isp'),
  (112260, 'cmc', 'Claremont McKenna College', 'CMC International Student Services', 'https://www.cmc.edu/student-life/international-student-services'),
  (189097, 'barnard', 'Barnard College', 'Barnard International Student Services', 'https://barnard.edu/international-student-services'),
  (211440, 'cmu', 'Carnegie Mellon University', 'CMU Office of International Education', 'https://www.cmu.edu/oie/'),
  (190150, 'columbia', 'Columbia University in the City of New York', 'Columbia International Students & Scholars Office', 'https://isso.columbia.edu/'),
  (190415, 'cornell', 'Cornell University', 'Cornell Office of Global Learning – International Services', 'https://globallearning.cornell.edu/'),
  (182670, 'dartmouth', 'Dartmouth College', 'Dartmouth Office of Visa and Immigration Services', 'https://ovis-intl.dartmouth.edu/about/about-ovis'),
  (198385, 'davidson', 'Davidson College', 'Davidson International Student Experience', 'https://www.davidson.edu/campus-life/international-student-experience'),
  (198419, 'duke', 'Duke University', 'Duke Visa Services', 'https://visaservices.duke.edu/about-duke-visa-services/'),
  (139658, 'emory', 'Emory University', 'Emory International Student and Scholar Services', 'https://isss.emory.edu/'),
  (133951, 'fiu', 'Florida International University', 'FIU Global', 'https://global.fiu.edu/'),
  (139755, 'gatech', 'Georgia Institute of Technology', 'Georgia Tech Office of International Education', 'https://oie.gatech.edu/'),
  (131496, 'georgetown', 'Georgetown University', 'Georgetown International Student & Scholar Services', 'https://internationalservices.georgetown.edu/'),
  (232186, 'gmu', 'George Mason University', 'Mason Office of International Programs and Services', 'https://oips.gmu.edu/oips/'),
  (139940, 'gsu', 'Georgia State University', 'Georgia State International Student and Scholar Services', 'https://isss.gsu.edu/'),
  (166027, 'harvard', 'Harvard University', 'Harvard International Office', 'https://www.hio.harvard.edu/'),
  (115409, 'hmc', 'Harvey Mudd College', 'Harvey Mudd International Students and Scholars', 'https://www.hmc.edu/international-students/'),
  (151351, 'iu', 'Indiana University-Bloomington', 'IU Office of International Services', 'https://ois.iu.edu/'),
  (162928, 'jhu', 'Johns Hopkins University', 'Johns Hopkins Office of International Services', 'https://ois.jhu.edu/'),
  (230959, 'middlebury', 'Middlebury College', 'Middlebury International Student and Scholar Services', 'https://www.middlebury.edu/international-student-and-scholar-services'),
  (166683, 'mit', 'Massachusetts Institute of Technology', 'MIT International Students Office', 'https://iso.mit.edu/'),
  (171100, 'msu', 'Michigan State University', 'MSU International Studies & Programs', 'https://isp.msu.edu/'),
  (167358, 'neu', 'Northeastern University', 'Northeastern Office of Global Services', 'https://international.northeastern.edu/ogs/'),
  (193654, 'newschool', 'The New School', 'The New School International Student & Scholar Services', 'https://www.newschool.edu/international-student-services/'),
  (147767, 'northwestern', 'Northwestern University', 'Northwestern International Student and Scholar Services', 'https://www.northwestern.edu/international/'),
  (193900, 'nyu', 'New York University', 'NYU Office of Global Services', 'https://www.nyu.edu/about/leadership-university-administration/office-of-the-president/office-of-the-provost/university-life/office-of-studentaffairs/office-of-global-services.html'),
  (204796, 'osu', 'Ohio State University', 'Ohio State Office of International Affairs', 'https://oia.osu.edu/'),
  (214777, 'pennstate', 'Pennsylvania State University', 'Penn State Global – Current International Students', 'https://global.psu.edu/landing/current-international-students'),
  (121345, 'pomona', 'Pomona College', 'Pomona International Student and Scholar Services', 'https://www.pomona.edu/international-student-scholar-services'),
  (186131, 'princeton', 'Princeton University', 'Princeton Davis International Center', 'https://davisic.princeton.edu/'),
  (243780, 'purdue', 'Purdue University', 'Purdue International Students & Scholars', 'https://www.purdue.edu/gpp/iss/'),
  (227757, 'rice', 'Rice University', 'Rice Office of International Students and Scholars', 'https://oiss.rice.edu/'),
  (195030, 'rochester', 'University of Rochester', 'Rochester International Services Office', 'https://www.rochester.edu/iso/'),
  (186380, 'rutgers', 'Rutgers University-New Brunswick', 'Rutgers Global – International Student and Scholar Services', 'https://global.rutgers.edu/international-students-scholars'),
  (140951, 'scad', 'Savannah College of Art and Design', 'SCAD International Student Services Office', 'https://www.scad.edu/life/international-student-life/international-student-resources'),
  (243744, 'stanford', 'Stanford University', 'Stanford Bechtel International Center', 'https://bechtel.stanford.edu/'),
  (196097, 'stonybrook', 'Stony Brook University', 'Stony Brook Visa and Immigration Services', 'https://www.stonybrook.edu/visa/about-vis/'),
  (197151, 'sva', 'School of Visual Arts', 'SVA International Student Office', 'https://sva.edu/life-at-sva/international-students'),
  (216287, 'swarthmore', 'Swarthmore College', 'Swarthmore International Student Center', 'https://www.swarthmore.edu/international-student-center'),
  (196413, 'syracuse', 'Syracuse University', 'Syracuse Center for International Services', 'https://experience.syracuse.edu/intercultural-collective/center-for-international-services/'),
  (168148, 'tufts', 'Tufts University', 'Tufts International Center', 'https://icenter.tufts.edu/about/'),
  (110644, 'ucdavis', 'University of California-Davis', 'UC Davis Services for International Students and Scholars', 'https://siss.ucdavis.edu/'),
  (132903, 'ucf', 'University of Central Florida', 'UCF Global', 'https://global.ucf.edu/'),
  (144050, 'uchicago', 'University of Chicago', 'UChicago Office of International Affairs', 'https://internationalaffairs.uchicago.edu/'),
  (110653, 'uci', 'University of California-Irvine', 'UCI International Center', 'https://ic.uci.edu/'),
  (201885, 'ucinci', 'University of Cincinnati', 'UC International Student Services', 'https://www.international.uc.edu/students/services.html'),
  (110662, 'ucla', 'University of California-Los Angeles', 'UCLA Dashew Center for International Students & Scholars', 'https://internationalcenter.ucla.edu/'),
  (110705, 'ucsb', 'University of California-Santa Barbara', 'UCSB Office of International Students & Scholars', 'https://oiss.ucsb.edu/'),
  (110680, 'ucsd', 'University of California-San Diego', 'UC San Diego International Students & Programs Office', 'https://ispo.ucsd.edu/index.html'),
  (134130, 'ufl', 'University of Florida', 'UF International Center', 'https://internationalcenter.ufl.edu/'),
  (139959, 'uga', 'University of Georgia', 'UGA Office of Global Engagement – Immigration Services', 'https://globalengagement.uga.edu/immigration/international-students/current-international-students/maintaining-status/'),
  (225511, 'uh', 'University of Houston', 'UH International Student and Scholar Services', 'https://www.uh.edu/issso/'),
  (145600, 'uic', 'University of Illinois Chicago', 'UIC Office of International Services', 'https://ois.uic.edu/'),
  (233921, 'vt', 'Virginia Polytechnic Institute and State University', 'Virginia Tech Global Engagement', 'https://global.vt.edu/'),
  (164465, 'amherst', 'Amherst College', 'Amherst Office of Immigration Services', 'https://www.amherst.edu/offices/immigration-services/international-student-resources'),
  (104179, 'arizona', 'University of Arizona', 'Arizona International Student Services', 'https://international.arizona.edu/iss'),
  (104151, 'asu', 'Arizona State University', 'ASU International Students and Scholars Center', 'https://issc.asu.edu/'),
  (145637, 'uiuc', 'University of Illinois Urbana-Champaign', 'Illinois International Student and Scholar Services', 'https://isss.illinois.edu/'),
  (166629, 'umass', 'University of Massachusetts-Amherst', 'UMass Amherst Office of Global Affairs', 'https://www.umass.edu/global-affairs/'),
  (170976, 'umich', 'University of Michigan-Ann Arbor', 'U-M International Center', 'https://internationalcenter.umich.edu/'),
  (174066, 'umn', 'University of Minnesota-Twin Cities', 'UMN International Student and Scholar Services', 'https://isss.umn.edu/'),
  (199120, 'unc', 'University of North Carolina at Chapel Hill', 'UNC International Student and Scholar Services', 'https://isss.unc.edu/'),
  (215062, 'upenn', 'University of Pennsylvania', 'Penn International Student and Scholar Services', 'https://global.upenn.edu/isss'),
  (123961, 'usc', 'University of Southern California', 'USC Office of International Services', 'https://ois.usc.edu/'),
  (137351, 'usf', 'University of South Florida', 'USF Office of International Services', 'https://www.usf.edu/world/international-services/immigration/'),
  (228769, 'uta', 'The University of Texas at Arlington', 'UTA International Student and Scholar Services', 'https://www.uta.edu/student-affairs/oie/isss'),
  (230764, 'utah', 'University of Utah', 'Utah International Student & Scholar Services', 'https://isss.utah.edu/'),
  (228778, 'utaustin', 'The University of Texas at Austin', 'Texas Global International Student and Scholar Services', 'https://global.utexas.edu/isss'),
  (236948, 'uw', 'University of Washington-Seattle Campus', 'UW International Student Services', 'https://iss.washington.edu/'),
  (240444, 'uwmadison', 'University of Wisconsin-Madison', 'UW–Madison International Student Services', 'https://iss.wisc.edu/'),
  (221999, 'vanderbilt', 'Vanderbilt University', 'Vanderbilt International Student & Scholar Services', 'https://www.vanderbilt.edu/isss/'),
  (179867, 'washu', 'Washington University in St Louis', 'WashU Office for International Students & Scholars', 'https://oiss.washu.edu/'),
  (168218, 'wellesley', 'Wellesley College', 'Wellesley Slater International Center', 'https://www.wellesley.edu/w100/slater-international-center'),
  (130794, 'yale', 'Yale University', 'Yale Office of International Students & Scholars', 'https://oiss.yale.edu/')
on conflict (unitid) do update set campus_key = excluded.campus_key, school = excluded.school,
  office_name = excluded.office_name, office_url = excluded.office_url, verified_at = current_date;

-- check: should return 80
select count(*) as campus_offices from public.guide_campus_offices;
