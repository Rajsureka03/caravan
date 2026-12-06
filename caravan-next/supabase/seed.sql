-- Caravan v3 local seed (Nov 28, 2026). SAMPLE DATA for local development only: people, events and posts below are
-- illustrative, not real listings. `supabase db reset` runs this after migrations.

-- ---------------------------------------------------------------- catalogs
insert into cv.metros (id, name, region, center, radius_km) values
  ('atlanta-ga',  'Atlanta',  'GA', 'SRID=4326;POINT(-84.3880 33.7490)', 45),
  ('new-york-ny', 'New York', 'NY', 'SRID=4326;POINT(-74.0060 40.7128)', 40),
  ('boston-ma',   'Boston',   'MA', 'SRID=4326;POINT(-71.0589 42.3601)', 35);

insert into cv.campuses (id, name, metro_id, center, email_domain) values
  ('gatech',       'Georgia Tech',            'atlanta-ga',  'SRID=4326;POINT(-84.3963 33.7756)', 'gatech.edu'),
  ('emory',        'Emory University',        'atlanta-ga',  'SRID=4326;POINT(-84.3238 33.7925)', 'emory.edu'),
  ('gsu',          'Georgia State University','atlanta-ga',  'SRID=4326;POINT(-84.3857 33.7531)', 'gsu.edu'),
  ('nyu',          'New York University',     'new-york-ny', 'SRID=4326;POINT(-73.9965 40.7295)', 'nyu.edu'),
  ('columbia',     'Columbia University',     'new-york-ny', 'SRID=4326;POINT(-73.9626 40.8075)', 'columbia.edu'),
  ('northeastern', 'Northeastern University', 'boston-ma',   'SRID=4326;POINT(-71.0892 42.3398)', 'northeastern.edu');

insert into cv.topics (id, label, parent_id, stages) values
  ('immigration', 'Immigration & visas', null, '{pre_arrival,current_student,early_career}'),
  ('f1',          'F-1 status',          'immigration', '{pre_arrival,current_student}'),
  ('cpt',         'CPT',                 'immigration', '{current_student}'),
  ('opt',         'OPT',                 'immigration', '{current_student,early_career}'),
  ('stem_opt',    'STEM OPT',            'opt',         '{early_career}'),
  ('h1b',         'H-1B',                'immigration', '{early_career}'),
  ('housing',     'Housing',             null, '{pre_arrival,current_student,early_career}'),
  ('sublease',    'Subleases',           'housing',     '{current_student,early_career}'),
  ('roommates',   'Roommates',           'housing',     '{pre_arrival,current_student}'),
  ('relocation',  'Relocation',          null, '{pre_arrival,early_career}'),
  ('arrival',     'Arrival checklist',   'relocation',  '{pre_arrival}'),
  ('banking',     'Banking & SSN',       'relocation',  '{pre_arrival,current_student}'),
  ('transit',     'Getting around',      null, '{pre_arrival,current_student,early_career}'),
  ('jobs',        'Jobs & internships',  null, '{current_student,early_career}'),
  ('food',        'Food',                null, '{pre_arrival,current_student,early_career}'),
  ('nightlife',   'Nightlife',           null, '{current_student,early_career}'),
  ('festival',    'Festivals',           null, '{pre_arrival,current_student,early_career}'),
  ('academics',   'Academics',           null, '{pre_arrival,current_student}'),
  ('health',      'Health insurance',    null, '{pre_arrival,current_student}'),
  ('taxes',       'Taxes',               null, '{current_student,early_career}');

insert into cv.lenses (id, kind, label, description, active_months, related_topics) values
  ('holiday:diwali',        'holiday_calendar', 'Diwali season',        'Boost Diwali events and Diwali-week plans', '{10,11}', '{festival,food}'),
  ('holiday:lunar_new_year','holiday_calendar', 'Lunar New Year',       null, '{1,2}', '{festival,food}'),
  ('holiday:ramadan_eid',   'holiday_calendar', 'Ramadan & Eid',        'Iftar spots, late-night food, Eid gatherings', '{2,3,4}', '{food,festival}'),
  ('holiday:nowruz',        'holiday_calendar', 'Nowruz',               null, '{3}', '{festival}'),
  ('holiday:christmas_abroad','holiday_calendar','Winter break abroad', 'For people staying in the US over winter break', '{12,1}', '{festival,transit}'),
  ('housing:shared_room_ok','housing_norms',    'Open to sharing a room', 'Common and fine for many students; filters roommate posts', '{}', '{roommates,housing}'),
  ('housing:vegetarian_kitchen','housing_norms','Vegetarian kitchen',   'Prefers a vegetarian shared kitchen', '{}', '{roommates,housing}'),
  ('housing:no_guarantor',  'housing_norms',    'No US guarantor',      'Show guarantor-free and international-friendly leases', '{}', '{housing,sublease}'),
  ('family:supports_family','family_context',   'Sends money home',     'Surface remittance and budgeting tips', '{}', '{banking}'),
  ('family:spouse_f2',      'family_context',   'Here with a spouse',   'Dependent visa (F-2/H-4) and family events', '{}', '{immigration}'),
  ('hub:south_asia',        'regional_hub',     'South Asian community',null, '{}', '{}'),
  ('hub:east_asia',         'regional_hub',     'East Asian community', null, '{}', '{}'),
  ('hub:west_africa',       'regional_hub',     'West African community',null,'{}', '{}'),
  ('hub:latin_america',     'regional_hub',     'Latin American community',null,'{}', '{}'),
  ('hub:mena',              'regional_hub',     'Middle East & North Africa community',null,'{}', '{}'),
  ('lang:hi',               'language',         'Hindi speakers',       null, '{}', '{}'),
  ('lang:zh',               'language',         'Mandarin speakers',    null, '{}', '{}'),
  ('lang:es',               'language',         'Spanish speakers',     null, '{}', '{}'),
  ('food:halal',            'food_practice',    'Halal food',           null, '{}', '{food}'),
  ('food:vegetarian',       'food_practice',    'Vegetarian food',      null, '{}', '{food}');

insert into cv.interests (id, label, category) values
  ('cricket','Cricket','sport'), ('soccer','Soccer','sport'), ('badminton','Badminton','sport'), ('bouldering','Bouldering','sport'),
  ('running','Running','sport'), ('hiking','Hiking','outdoors'), ('board_games','Board games','hobby'), ('photography','Photography','arts'),
  ('cooking','Cooking','food'), ('coffee_shops','Coffee shops','food'), ('salsa','Salsa & bachata','arts'), ('kpop_dance','K-pop dance','arts'),
  ('late_night_study','Late-night study','study_habit'), ('morning_study','Morning study','study_habit'), ('library_quiet','Quiet library sessions','study_habit'),
  ('leetcode','LeetCode / interview prep','work_habit'), ('hackathons','Hackathons','tech'), ('research','Research','work_habit'),
  ('volunteering','Volunteering','faith_service'), ('anime','Anime','hobby');

insert into cv.sources (id, kind, name, url, metro_id, campus_id, topics, lens_ids, trust, is_default) values
  ('11111111-0000-4000-8000-000000000001','campus_calendar','Georgia Tech OIE events','https://oie.gatech.edu','atlanta-ga','gatech','{academics,f1}','{}',0.95,true),
  ('11111111-0000-4000-8000-000000000002','official_gov','USCIS updates','https://www.uscis.gov',null,null,'{immigration,opt,h1b,stem_opt}','{}',0.98,true),
  ('11111111-0000-4000-8000-000000000003','community_org','Atlanta Indian student network',null,'atlanta-ga',null,'{festival,food}','{hub:south_asia,holiday:diwali}',0.75,false),
  ('11111111-0000-4000-8000-000000000004','ambassador','Caravan Atlanta ambassadors',null,'atlanta-ga',null,'{housing,sublease,transit,arrival}','{}',0.85,true),
  ('11111111-0000-4000-8000-000000000005','community_org','NYC Chinese Students & Scholars',null,'new-york-ny',null,'{festival,food}','{hub:east_asia,holiday:lunar_new_year,lang:zh}',0.75,false),
  ('11111111-0000-4000-8000-000000000006','newsletter','Immigration attorney Q&A digest',null,null,null,'{h1b,opt,stem_opt}','{}',0.8,false),
  ('11111111-0000-4000-8000-000000000007','campus_calendar','NYU OGS events','https://www.nyu.edu/students/student-information-and-resources/student-visa-and-immigration.html','new-york-ny','nyu','{f1,opt,academics}','{}',0.95,true);

-- ---------------------------------------------------------------- sample members (local auth users)
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001','ananya@example.edu'),
  ('aaaaaaaa-0000-4000-8000-000000000002','kwame@example.edu'),
  ('aaaaaaaa-0000-4000-8000-000000000003','lucia@example.edu'),
  ('aaaaaaaa-0000-4000-8000-000000000004','wei@example.edu'),
  ('aaaaaaaa-0000-4000-8000-000000000005','omar@example.edu'),
  ('aaaaaaaa-0000-4000-8000-000000000006','priya@example.edu');

insert into cv.profiles (id, display_name, life_stage, campus_id, metro_id, home_country, home_region, program, arrival_term, languages, bio, home_point, home_precision, verified_campus, trust_score, field_visibility) values
  ('aaaaaaaa-0000-4000-8000-000000000001','Ananya','current_student','gatech','atlanta-ga','IN','Kerala','MS CS','Fall 2026','{en,ml,hi}','Second-semester MS CS. Looking for a cricket group and late-night study buddies.','SRID=4326;POINT(-84.3920 33.7790)','neighborhood',true,0.8,
    '{"pronouns":"public","home_country":"public","home_region":"connections","program":"campus","arrival_term":"public","languages":"public","bio":"public","campus_id":"public"}'),
  ('aaaaaaaa-0000-4000-8000-000000000002','Kwame','current_student','gatech','atlanta-ga','GH','Kumasi','PhD ECE','Fall 2025','{en,tw}','Soccer on weekends, research by day.','SRID=4326;POINT(-84.4010 33.7810)','neighborhood',true,0.75,
    '{"pronouns":"public","home_country":"public","home_region":"public","program":"public","arrival_term":"public","languages":"public","bio":"public","campus_id":"public"}'),
  ('aaaaaaaa-0000-4000-8000-000000000003','Lucía','pre_arrival','emory','atlanta-ga','CO','Medellín','MPH','Spring 2027','{es,en}','Arriving in January. Need housing near Emory with no US guarantor.',null,'campus',false,0.5,
    '{"pronouns":"public","home_country":"public","home_region":"private","program":"public","arrival_term":"public","languages":"public","bio":"public","campus_id":"public"}'),
  ('aaaaaaaa-0000-4000-8000-000000000004','Wei','early_career','nyu','new-york-ny','CN','Chengdu','MS Data Science (grad)','Fall 2024','{zh,en}','On STEM OPT at a fintech. Happy to talk H-1B lottery prep.','SRID=4326;POINT(-73.9900 40.7300)','neighborhood',true,0.85,
    '{"pronouns":"public","home_country":"public","home_region":"connections","program":"public","arrival_term":"private","languages":"public","bio":"public","campus_id":"public"}'),
  ('aaaaaaaa-0000-4000-8000-000000000005','Omar','current_student','gsu','atlanta-ga','EG','Cairo','BBA Finance','Fall 2025','{ar,en}','Badminton and finding the best late-night shawarma.','SRID=4326;POINT(-84.3870 33.7550)','neighborhood',true,0.7,
    '{"pronouns":"public","home_country":"public","home_region":"public","program":"public","arrival_term":"public","languages":"public","bio":"public","campus_id":"public"}'),
  ('aaaaaaaa-0000-4000-8000-000000000006','Priya','current_student','gatech','atlanta-ga','IN','Pune','MS HCI','Fall 2026','{en,hi,mr}','HCI student, board games and bouldering.','SRID=4326;POINT(-84.3900 33.7770)','neighborhood',true,0.7,
    '{"pronouns":"public","home_country":"public","home_region":"public","program":"public","arrival_term":"public","languages":"public","bio":"public","campus_id":"public"}');

insert into cv.preferences (user_id, topics, radius_km, feed_sort, intro_style) values
  ('aaaaaaaa-0000-4000-8000-000000000001','{cpt,housing,food,festival}',6,'relevance','event_anchored'),
  ('aaaaaaaa-0000-4000-8000-000000000002','{cpt,jobs,sublease}',8,'relevance','pod'),
  ('aaaaaaaa-0000-4000-8000-000000000003','{arrival,housing,banking,health}',10,'relevance','one_to_one'),
  ('aaaaaaaa-0000-4000-8000-000000000004','{h1b,stem_opt,taxes}',5,'trusted','event_anchored'),
  ('aaaaaaaa-0000-4000-8000-000000000005','{food,jobs}',8,'nearby','pod'),
  ('aaaaaaaa-0000-4000-8000-000000000006','{cpt,food,festival}',6,'relevance','pod');

insert into cv.user_lenses (user_id, lens_id, visibility, use_for_feed, use_for_matching) values
  ('aaaaaaaa-0000-4000-8000-000000000001','holiday:diwali','public',true,true),
  ('aaaaaaaa-0000-4000-8000-000000000001','food:vegetarian','private',true,false),
  ('aaaaaaaa-0000-4000-8000-000000000001','hub:south_asia','connections',true,false),
  ('aaaaaaaa-0000-4000-8000-000000000002','hub:west_africa','public',true,true),
  ('aaaaaaaa-0000-4000-8000-000000000002','holiday:christmas_abroad','public',true,true),
  ('aaaaaaaa-0000-4000-8000-000000000003','housing:no_guarantor','private',true,false),
  ('aaaaaaaa-0000-4000-8000-000000000003','hub:latin_america','public',true,true),
  ('aaaaaaaa-0000-4000-8000-000000000003','lang:es','public',true,true),
  ('aaaaaaaa-0000-4000-8000-000000000004','holiday:lunar_new_year','public',true,true),
  ('aaaaaaaa-0000-4000-8000-000000000004','lang:zh','public',true,true),
  ('aaaaaaaa-0000-4000-8000-000000000005','holiday:ramadan_eid','connections',true,false),
  ('aaaaaaaa-0000-4000-8000-000000000005','food:halal','public',true,true),
  ('aaaaaaaa-0000-4000-8000-000000000006','holiday:diwali','public',true,true),
  ('aaaaaaaa-0000-4000-8000-000000000006','lang:hi','public',true,true);

insert into cv.user_interests (user_id, interest_id, level, visibility) values
  ('aaaaaaaa-0000-4000-8000-000000000001','cricket',3,'public'),('aaaaaaaa-0000-4000-8000-000000000001','late_night_study',3,'public'),
  ('aaaaaaaa-0000-4000-8000-000000000001','cooking',2,'public'),('aaaaaaaa-0000-4000-8000-000000000001','leetcode',2,'campus'),
  ('aaaaaaaa-0000-4000-8000-000000000002','soccer',3,'public'),('aaaaaaaa-0000-4000-8000-000000000002','research',3,'public'),
  ('aaaaaaaa-0000-4000-8000-000000000002','late_night_study',2,'public'),('aaaaaaaa-0000-4000-8000-000000000002','cooking',1,'public'),
  ('aaaaaaaa-0000-4000-8000-000000000003','salsa',3,'public'),('aaaaaaaa-0000-4000-8000-000000000003','running',2,'public'),
  ('aaaaaaaa-0000-4000-8000-000000000003','coffee_shops',2,'public'),
  ('aaaaaaaa-0000-4000-8000-000000000004','board_games',2,'public'),('aaaaaaaa-0000-4000-8000-000000000004','hiking',2,'public'),
  ('aaaaaaaa-0000-4000-8000-000000000004','leetcode',3,'public'),
  ('aaaaaaaa-0000-4000-8000-000000000005','badminton',3,'public'),('aaaaaaaa-0000-4000-8000-000000000005','cooking',2,'public'),
  ('aaaaaaaa-0000-4000-8000-000000000005','late_night_study',2,'public'),
  ('aaaaaaaa-0000-4000-8000-000000000006','board_games',3,'public'),('aaaaaaaa-0000-4000-8000-000000000006','bouldering',2,'public'),
  ('aaaaaaaa-0000-4000-8000-000000000006','cricket',1,'public'),('aaaaaaaa-0000-4000-8000-000000000006','late_night_study',2,'public');

insert into cv.connections (requester, addressee, status, responded_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001','aaaaaaaa-0000-4000-8000-000000000006','accepted', now() - interval '3 days');

-- ---------------------------------------------------------------- events (dates relative to "now" so the seed stays fresh)
insert into cv.events (id, title, description, kind, starts_at, ends_at, metro_id, campus_id, venue_name, point, precision, transit_minutes_from_campus, cost_usd, topics, lens_ids, stages, source_id, audience) values
  ('eeeeeeee-0000-4000-8000-000000000001','CPT & internship authorization workshop','Bring your offer letter questions. Run by the international office.','campus', now() + interval '3 days', now() + interval '3 days 1 hour','atlanta-ga','gatech','Student Center, Room 320','SRID=4326;POINT(-84.3980 33.7740)','exact',0,0,'{cpt,f1,jobs}','{}','{current_student}','11111111-0000-4000-8000-000000000001','campus'),
  ('eeeeeeee-0000-4000-8000-000000000002','Diwali night market & rangoli','Food stalls, rangoli, and a dandiya circle.','cultural', now() + interval '6 days', now() + interval '6 days 4 hours','atlanta-ga',null,'Midtown community hall','SRID=4326;POINT(-84.3850 33.7810)','exact',12,10,'{festival,food}','{holiday:diwali,hub:south_asia,food:vegetarian}','{pre_arrival,current_student,early_career}','11111111-0000-4000-8000-000000000003','public'),
  ('eeeeeeee-0000-4000-8000-000000000003','MARTA 101: getting around without a car','Walk-through of Breeze cards, routes to Buford Hwy and the airport.','city_integration', now() + interval '2 days', null,'atlanta-ga','gatech','North Ave station','SRID=4326;POINT(-84.3870 33.7716)','exact',8,0,'{transit,arrival}','{}','{pre_arrival,current_student}','11111111-0000-4000-8000-000000000004','public'),
  ('eeeeeeee-0000-4000-8000-000000000004','Pickup soccer at Tech Rec fields','All levels; bring water.','sports', now() + interval '1 day', now() + interval '1 day 2 hours','atlanta-ga','gatech','Tech Rec fields','SRID=4326;POINT(-84.4040 33.7790)','exact',0,0,'{}','{}','{current_student,early_career}',null,'public'),
  ('eeeeeeee-0000-4000-8000-000000000005','Buford Highway food crawl','Five stops, under $25. Meet at Plaza Fiesta.','neighborhood', now() + interval '9 days', null,'atlanta-ga',null,'Buford Highway (meeting point shared after RSVP)','SRID=4326;POINT(-84.3200 33.8650)','neighborhood',35,25,'{food,transit}','{hub:east_asia,hub:latin_america}','{pre_arrival,current_student,early_career}','11111111-0000-4000-8000-000000000004','public'),
  ('eeeeeeee-0000-4000-8000-000000000006','Housing without a US guarantor: Q&A','Leasing offices that accept international students, deposits, and scams to avoid.','city_integration', now() + interval '4 days', null,'atlanta-ga','emory','Online + Emory Student Center','SRID=4326;POINT(-84.3240 33.7930)','campus',25,0,'{housing,sublease,arrival}','{housing:no_guarantor}','{pre_arrival,current_student}','11111111-0000-4000-8000-000000000004','public'),
  ('eeeeeeee-0000-4000-8000-000000000007','Badminton social night','Rackets provided.','sports', now() + interval '5 days', null,'atlanta-ga','gsu','GSU Rec Center','SRID=4326;POINT(-84.3850 33.7530)','exact',10,0,'{}','{}','{current_student}',null,'public'),
  ('eeeeeeee-0000-4000-8000-000000000008','Iftar-style community dinner','Halal dinner and conversation; everyone welcome.','cultural', now() + interval '12 days', null,'atlanta-ga',null,'Downtown community center','SRID=4326;POINT(-84.3900 33.7550)','neighborhood',12,0,'{food}','{food:halal,hub:mena}','{pre_arrival,current_student,early_career}',null,'public'),
  ('eeeeeeee-0000-4000-8000-000000000009','H-1B registration season: what changes this year','Attorney-led session with Q&A. Not legal advice.','career', now() + interval '7 days', null,'new-york-ny','nyu','NYU Kimmel Center','SRID=4326;POINT(-73.9977 40.7298)','exact',0,0,'{h1b,stem_opt,jobs}','{}','{early_career}','11111111-0000-4000-8000-000000000007','public'),
  ('eeeeeeee-0000-4000-8000-000000000010','Lunar New Year planning meetup','Help plan the Chinatown outing.','cultural', now() + interval '10 days', null,'new-york-ny',null,'Chinatown','SRID=4326;POINT(-73.9970 40.7158)','neighborhood',15,0,'{festival,food}','{holiday:lunar_new_year,hub:east_asia,lang:zh}','{current_student,early_career}','11111111-0000-4000-8000-000000000005','public'),
  ('eeeeeeee-0000-4000-8000-000000000011','Salsa beginners night','No partner needed.','social', now() + interval '8 days', null,'atlanta-ga',null,'Midtown studio','SRID=4326;POINT(-84.3830 33.7840)','exact',10,12,'{nightlife}','{hub:latin_america,lang:es}','{current_student,early_career}',null,'public'),
  ('eeeeeeee-0000-4000-8000-000000000012','Board game night at the library','Quiet-ish. Snacks.','social', now() + interval '2 days', null,'atlanta-ga','gatech','Crosland Tower','SRID=4326;POINT(-84.3955 33.7745)','exact',0,0,'{}','{}','{current_student}',null,'public');

-- ---------------------------------------------------------------- feed
insert into cv.feed_items (kind, title, body, url, author_id, source_id, event_id, metro_id, campus_id, point, topics, lens_ids, stages, audience, evergreen, trust, saves, replies, published_at) values
  ('curated','OPT unemployment days, explained','How the 90-day clock works, what counts as employment, and how to report it.','https://www.uscis.gov',null,'11111111-0000-4000-8000-000000000002',null,null,null,null,'{opt,stem_opt}','{}','{current_student,early_career}','public',true,0.98,120,0, now() - interval '40 days'),
  ('curated','H-1B registration: dates to put on your calendar','Registration window, selection notices and what employers need from you.',null,null,'11111111-0000-4000-8000-000000000006',null,null,null,null,'{h1b}','{}','{early_career}','public',false,0.8,64,12, now() - interval '2 days'),
  ('resource','Arrival week checklist for Atlanta','SSN appointment, Breeze card, bank account without SSN, and phone plans.',null,null,'11111111-0000-4000-8000-000000000004',null,'atlanta-ga',null,null,'{arrival,banking,transit}','{}','{pre_arrival}','public',true,0.85,88,9, now() - interval '20 days'),
  ('thread','Anyone subletting near Home Park for Spring?','Need Jan–May, ideally under $900 with a vegetarian kitchen.',null,'aaaaaaaa-0000-4000-8000-000000000001',null,null,'atlanta-ga','gatech','SRID=4326;POINT(-84.4000 33.7840)','{sublease,housing}','{housing:vegetarian_kitchen}','{current_student}','public',false,0.8,5,7, now() - interval '6 hours'),
  ('listing','Room in Midtown 2BR, Jan–Jul, $850','Furnished, 8 min walk to North Ave station. International students welcome; no guarantor needed.',null,'aaaaaaaa-0000-4000-8000-000000000002',null,null,'atlanta-ga','gatech','SRID=4326;POINT(-84.3860 33.7800)','{sublease,housing}','{housing:no_guarantor}','{current_student,early_career}','public',false,0.75,11,3, now() - interval '1 day'),
  ('event_promo','Diwali night market this Saturday','Volunteers needed for the rangoli table.',null,null,'11111111-0000-4000-8000-000000000003','eeeeeeee-0000-4000-8000-000000000002','atlanta-ga',null,'SRID=4326;POINT(-84.3850 33.7810)','{festival,food}','{holiday:diwali,hub:south_asia}','{pre_arrival,current_student,early_career}','public',false,0.75,30,4, now() - interval '10 hours'),
  ('thread','Best place to buy Indian groceries near campus?','Patel Brothers vs. the Decatur farmers market?',null,'aaaaaaaa-0000-4000-8000-000000000006',null,null,'atlanta-ga','gatech',null,'{food}','{hub:south_asia}','{current_student}','public',false,0.7,9,14, now() - interval '3 days'),
  ('curated','CPT vs. OPT: which one for a summer internship?','Plain-language comparison with examples.',null,null,'11111111-0000-4000-8000-000000000001',null,'atlanta-ga','gatech',null,'{cpt,opt,jobs}','{}','{current_student}','campus',true,0.95,70,2, now() - interval '30 days'),
  ('thread','Spring arrivals: who is landing at ATL in early January?','Let''s share rides from the airport.',null,'aaaaaaaa-0000-4000-8000-000000000003',null,null,'atlanta-ga','emory',null,'{arrival,transit}','{}','{pre_arrival}','public',false,0.5,6,10, now() - interval '12 hours'),
  ('thread','Halal late-night food near GSU?','Ranked list welcome.',null,'aaaaaaaa-0000-4000-8000-000000000005',null,null,'atlanta-ga','gsu',null,'{food,nightlife}','{food:halal}','{current_student}','public',false,0.7,4,8, now() - interval '2 days'),
  ('thread','STEM OPT I-983 tips from someone who just did it','What my DSO flagged and how I fixed it.',null,'aaaaaaaa-0000-4000-8000-000000000004',null,null,'new-york-ny','nyu',null,'{stem_opt,opt}','{}','{early_career}','public',false,0.85,40,11, now() - interval '5 days'),
  ('curated','Health insurance waiver deadlines','Most schools auto-enroll you; here is how waivers work.',null,null,'11111111-0000-4000-8000-000000000004',null,'atlanta-ga',null,null,'{health,arrival}','{}','{pre_arrival,current_student}','public',true,0.85,25,1, now() - interval '50 days'),
  ('post','Private note to my connections: cooking biryani Sunday','Two spots left.',null,'aaaaaaaa-0000-4000-8000-000000000001',null,null,'atlanta-ga','gatech',null,'{food}','{}','{current_student}','connections',false,0.8,0,1, now() - interval '4 hours');

insert into cv.pods (name, anchor_interest, anchor_event, metro_id, campus_id, max_size, created_by) values
  ('Sunday cricket @ Tech', 'cricket', null, 'atlanta-ga', 'gatech', 8, 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('Late-night study crew (Crosland)', 'late_night_study', null, 'atlanta-ga', 'gatech', 5, 'aaaaaaaa-0000-4000-8000-000000000002'),
  ('Diwali market group', null, 'eeeeeeee-0000-4000-8000-000000000002', 'atlanta-ga', null, 6, 'aaaaaaaa-0000-4000-8000-000000000006');

insert into cv.pod_members (pod_id, user_id) select id, created_by from cv.pods;
insert into cv.event_rsvps (event_id, user_id, status, open_to_intro) values
  ('eeeeeeee-0000-4000-8000-000000000002','aaaaaaaa-0000-4000-8000-000000000006','going',true),
  ('eeeeeeee-0000-4000-8000-000000000002','aaaaaaaa-0000-4000-8000-000000000001','interested',true),
  ('eeeeeeee-0000-4000-8000-000000000004','aaaaaaaa-0000-4000-8000-000000000002','going',true);
