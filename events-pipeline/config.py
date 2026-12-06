"""Cities and candidate feeds. discover.py probes the candidates and writes feeds.json.

CITIES: "City, ST" -> lat/lon and IANA timezone.
SCHOOLS: (school name, "City, ST", [engage tenant slugs], [localist hosts]) - candidates only;
         discover.py keeps the ones that actually answer with public data.
LUMA: Luma discover-page slug -> "City, ST" (metro).
ICAL: public .ics feeds -> (name, "City, ST", school).
"""

CITIES = {
    'Atlanta, GA': ([33.7490, -84.3880], 'America/New_York'),
    'New York, NY': ([40.7128, -74.0060], 'America/New_York'),
    'Boston, MA': ([42.3601, -71.0589], 'America/New_York'),
    'Cambridge, MA': ([42.3736, -71.1097], 'America/New_York'),
    'Medford, MA': ([42.4075, -71.1190], 'America/New_York'),
    'Chestnut Hill, MA': ([42.3355, -71.1685], 'America/New_York'),
    'Houston, TX': ([29.7604, -95.3698], 'America/Chicago'),
    'Chicago, IL': ([41.8781, -87.6298], 'America/Chicago'),
    'Evanston, IL': ([42.0565, -87.6753], 'America/Chicago'),
    'Los Angeles, CA': ([34.0522, -118.2437], 'America/Los_Angeles'),
    'San Francisco, CA': ([37.7749, -122.4194], 'America/Los_Angeles'),
    'Berkeley, CA': ([37.8719, -122.2585], 'America/Los_Angeles'),
    'Stanford, CA': ([37.4275, -122.1697], 'America/Los_Angeles'),
    'San Jose, CA': ([37.3352, -121.8811], 'America/Los_Angeles'),
    'Seattle, WA': ([47.6062, -122.3321], 'America/Los_Angeles'),
    'Austin, TX': ([30.2672, -97.7431], 'America/Chicago'),
    'Washington, DC': ([38.9072, -77.0369], 'America/New_York'),
    'College Park, MD': ([38.9869, -76.9426], 'America/New_York'),
    'Dallas, TX': ([32.7767, -96.7970], 'America/Chicago'),
    'Richardson, TX': ([32.9857, -96.7502], 'America/Chicago'),
    'Denton, TX': ([33.2148, -97.1331], 'America/Chicago'),
    'Arlington, TX': ([32.7357, -97.1081], 'America/Chicago'),
    'Fort Worth, TX': ([32.7555, -97.3308], 'America/Chicago'),
    'Philadelphia, PA': ([39.9526, -75.1652], 'America/New_York'),
    'Nashville, TN': ([36.1627, -86.7816], 'America/Chicago'),
    'Durham, NC': ([35.9940, -78.8986], 'America/New_York'),
    'Chapel Hill, NC': ([35.9132, -79.0558], 'America/New_York'),
    'Raleigh, NC': ([35.7796, -78.6382], 'America/New_York'),
    'Madison, WI': ([43.0731, -89.4012], 'America/Chicago'),
    'Baltimore, MD': ([39.2904, -76.6122], 'America/New_York'),
    'Pittsburgh, PA': ([40.4406, -79.9959], 'America/New_York'),
    'Ann Arbor, MI': ([42.2808, -83.7430], 'America/Detroit'),
    'Detroit, MI': ([42.3314, -83.0458], 'America/Detroit'),
    'Miami, FL': ([25.7617, -80.1918], 'America/New_York'),
    'Denver, CO': ([39.7392, -104.9903], 'America/Denver'),
    'Boulder, CO': ([40.0150, -105.2705], 'America/Denver'),
    'Phoenix, AZ': ([33.4484, -112.0740], 'America/Phoenix'),
    'Tempe, AZ': ([33.4255, -111.9400], 'America/Phoenix'),
    'Minneapolis, MN': ([44.9778, -93.2650], 'America/Chicago'),
    'St. Paul, MN': ([44.9537, -93.0900], 'America/Chicago'),
    'San Diego, CA': ([32.7157, -117.1611], 'America/Los_Angeles'),
    'Columbus, OH': ([39.9612, -82.9988], 'America/New_York'),
    'St. Louis, MO': ([38.6270, -90.1994], 'America/Chicago'),
    'Providence, RI': ([41.8240, -71.4128], 'America/New_York'),
    'New Haven, CT': ([41.3083, -72.9279], 'America/New_York'),
    'Princeton, NJ': ([40.3431, -74.6551], 'America/New_York'),
    'New Brunswick, NJ': ([40.4862, -74.4518], 'America/New_York'),
    'Edison, NJ': ([40.5187, -74.4121], 'America/New_York'),
    'Newark, NJ': ([40.7357, -74.1724], 'America/New_York'),
    'Ithaca, NY': ([42.4440, -76.5019], 'America/New_York'),
    'Gainesville, FL': ([29.6516, -82.3248], 'America/New_York'),
    'Champaign/Urbana, IL': ([40.1020, -88.2272], 'America/Chicago'),
    'Davis, CA': ([38.5449, -121.7405], 'America/Los_Angeles'),
    'Irvine, CA': ([33.6846, -117.8265], 'America/Los_Angeles'),
    'Tampa, FL': ([27.9506, -82.4572], 'America/New_York'),
    'Orlando, FL': ([28.5384, -81.3789], 'America/New_York'),
    'Salt Lake City, UT': ([40.7608, -111.8910], 'America/Denver'),
    'Portland, OR': ([45.5152, -122.6784], 'America/Los_Angeles'),
}


def _s(name, city, stem, engage=None, localist=None):
    """Candidate generator: engage slug defaults to the domain stem; Localist hosts default to
    calendar.<stem>.edu and events.<stem>.edu."""
    eng = engage if engage is not None else [stem]
    loc = localist if localist is not None else ['calendar.%s.edu' % stem, 'events.%s.edu' % stem]
    return (name, city, eng, loc)


SCHOOLS = [
    # Atlanta
    _s('Georgia Institute of Technology', 'Atlanta, GA', 'gatech', localist=['calendar.gatech.edu']),
    _s('Georgia State University', 'Atlanta, GA', 'gsu', engage=['gsu', 'pin.gsu.edu'], localist=['calendar.gsu.edu']),
    _s('Emory University', 'Atlanta, GA', 'emory', localist=['calendar.emory.edu', 'events.emory.edu']),
    _s('Spelman College', 'Atlanta, GA', 'spelman'),
    _s('Morehouse College', 'Atlanta, GA', 'morehouse'),
    # New York
    _s('New York University', 'New York, NY', 'nyu', localist=['events.nyu.edu', 'calendar.nyu.edu']),
    _s('Columbia University', 'New York, NY', 'columbia', localist=['events.columbia.edu', 'calendar.columbia.edu']),
    _s('The New School', 'New York, NY', 'newschool'),
    _s('Fordham University', 'New York, NY', 'fordham'),
    _s('Baruch College', 'New York, NY', 'baruch', localist=['events.baruch.cuny.edu']),
    _s('Hunter College', 'New York, NY', 'hunter', localist=['events.hunter.cuny.edu']),
    _s('The City College of New York', 'New York, NY', 'ccny', localist=['events.ccny.cuny.edu']),
    _s("St. John's University", 'New York, NY', 'stjohns'),
    _s('Pace University', 'New York, NY', 'pace'),
    _s('Barnard College', 'New York, NY', 'barnard'),
    # Boston / Cambridge
    _s('Harvard University', 'Cambridge, MA', 'harvard', localist=['calendar.harvard.edu', 'events.harvard.edu']),
    _s('Massachusetts Institute of Technology', 'Cambridge, MA', 'mit', engage=['mit', 'engage.mit.edu'], localist=['calendar.mit.edu', 'events.mit.edu']),
    _s('Boston University', 'Boston, MA', 'bu', localist=['calendar.bu.edu', 'events.bu.edu']),
    _s('Northeastern University', 'Boston, MA', 'northeastern', engage=['northeastern', 'neu'], localist=['calendar.northeastern.edu', 'events.northeastern.edu']),
    _s('Suffolk University', 'Boston, MA', 'suffolk'),
    _s('University of Massachusetts Boston', 'Boston, MA', 'umb'),
    _s('Emerson College', 'Boston, MA', 'emerson'),
    _s('Boston College', 'Chestnut Hill, MA', 'bc'),
    _s('Tufts University', 'Medford, MA', 'tufts'),
    # Houston
    _s('University of Houston', 'Houston, TX', 'uh'),
    _s('Rice University', 'Houston, TX', 'rice'),
    _s('Texas Southern University', 'Houston, TX', 'tsu'),
    _s('University of St. Thomas', 'Houston, TX', 'stthom'),
    # Chicago
    _s('University of Chicago', 'Chicago, IL', 'uchicago', localist=['calendar.uchicago.edu', 'events.uchicago.edu']),
    _s('University of Illinois Chicago', 'Chicago, IL', 'uic', engage=['uic', 'connect.uic.edu']),
    _s('DePaul University', 'Chicago, IL', 'depaul'),
    _s('Loyola University Chicago', 'Chicago, IL', 'luc'),
    _s('Illinois Institute of Technology', 'Chicago, IL', 'iit'),
    _s('Columbia College Chicago', 'Chicago, IL', 'colum'),
    _s('Northwestern University', 'Evanston, IL', 'northwestern'),
    # Los Angeles
    _s('University of California, Los Angeles', 'Los Angeles, CA', 'ucla'),
    _s('University of Southern California', 'Los Angeles, CA', 'usc'),
    _s('Loyola Marymount University', 'Los Angeles, CA', 'lmu'),
    _s('California State University, Los Angeles', 'Los Angeles, CA', 'calstatela'),
    # Bay Area
    _s('Stanford University', 'Stanford, CA', 'stanford'),
    _s('University of California, Berkeley', 'Berkeley, CA', 'berkeley', engage=['berkeley', 'callink.berkeley.edu']),
    _s('San Francisco State University', 'San Francisco, CA', 'sfsu'),
    _s('University of San Francisco', 'San Francisco, CA', 'usfca'),
    _s('San José State University', 'San Jose, CA', 'sjsu'),
    _s('Santa Clara University', 'San Jose, CA', 'scu'),
    # Seattle
    _s('University of Washington', 'Seattle, WA', 'washington', engage=['uw', 'washington', 'huskylink.washington.edu'], localist=['calendar.washington.edu', 'events.washington.edu']),
    _s('Seattle University', 'Seattle, WA', 'seattleu'),
    # Austin
    _s('The University of Texas at Austin', 'Austin, TX', 'utexas'),
    _s("St. Edward's University", 'Austin, TX', 'stedwards'),
    # Washington DC
    _s('George Washington University', 'Washington, DC', 'gwu'),
    _s('Georgetown University', 'Washington, DC', 'georgetown'),
    _s('American University', 'Washington, DC', 'american'),
    _s('Howard University', 'Washington, DC', 'howard'),
    _s('The Catholic University of America', 'Washington, DC', 'cua'),
    _s('University of Maryland', 'College Park, MD', 'umd', engage=['umd', 'terplink.umd.edu']),
    # Dallas
    _s('Southern Methodist University', 'Dallas, TX', 'smu'),
    _s('The University of Texas at Dallas', 'Richardson, TX', 'utdallas'),
    _s('University of North Texas', 'Denton, TX', 'unt'),
    _s('The University of Texas at Arlington', 'Arlington, TX', 'uta'),
    _s('Texas Christian University', 'Fort Worth, TX', 'tcu'),
    # Philadelphia
    _s('University of Pennsylvania', 'Philadelphia, PA', 'upenn'),
    _s('Temple University', 'Philadelphia, PA', 'temple'),
    _s('Drexel University', 'Philadelphia, PA', 'drexel'),
    _s("Saint Joseph's University", 'Philadelphia, PA', 'sju'),
    # Nashville
    _s('Vanderbilt University', 'Nashville, TN', 'vanderbilt', engage=['vanderbilt', 'anchorlink.vanderbilt.edu']),
    _s('Belmont University', 'Nashville, TN', 'belmont'),
    _s('Tennessee State University', 'Nashville, TN', 'tnstate'),
    _s('Lipscomb University', 'Nashville, TN', 'lipscomb'),
    # Triangle
    _s('Duke University', 'Durham, NC', 'duke'),
    _s('North Carolina Central University', 'Durham, NC', 'nccu'),
    _s('University of North Carolina at Chapel Hill', 'Chapel Hill, NC', 'unc', engage=['unc', 'heellife.unc.edu']),
    _s('North Carolina State University', 'Raleigh, NC', 'ncsu'),
    # Madison
    _s('University of Wisconsin-Madison', 'Madison, WI', 'wisc', engage=['wisc', 'win.wisc.edu'], localist=['calendar.wisc.edu', 'today.wisc.edu']),
    # Baltimore
    _s('Johns Hopkins University', 'Baltimore, MD', 'jhu'),
    _s('University of Maryland, Baltimore County', 'Baltimore, MD', 'umbc'),
    _s('Towson University', 'Baltimore, MD', 'towson'),
    _s('Morgan State University', 'Baltimore, MD', 'morgan'),
    # Pittsburgh
    _s('University of Pittsburgh', 'Pittsburgh, PA', 'pitt'),
    _s('Carnegie Mellon University', 'Pittsburgh, PA', 'cmu'),
    _s('Duquesne University', 'Pittsburgh, PA', 'duq'),
    # Michigan
    _s('University of Michigan', 'Ann Arbor, MI', 'umich', engage=['umich', 'maizepages.umich.edu']),
    _s('Wayne State University', 'Detroit, MI', 'wayne'),
    # Miami
    _s('University of Miami', 'Miami, FL', 'miami'),
    _s('Florida International University', 'Miami, FL', 'fiu'),
    # Denver
    _s('University of Denver', 'Denver, CO', 'du'),
    _s('Metropolitan State University of Denver', 'Denver, CO', 'msudenver'),
    _s('University of Colorado Denver', 'Denver, CO', 'ucdenver'),
    _s('University of Colorado Boulder', 'Boulder, CO', 'colorado'),
    # Phoenix
    _s('Arizona State University', 'Tempe, AZ', 'asu'),
    _s('Grand Canyon University', 'Phoenix, AZ', 'gcu'),
    # Minneapolis
    _s('University of Minnesota', 'Minneapolis, MN', 'umn', localist=['events.tc.umn.edu', 'calendar.umn.edu', 'events.umn.edu']),
    _s('University of St. Thomas (Minnesota)', 'St. Paul, MN', 'stthomas'),
    # San Diego
    _s('University of California San Diego', 'San Diego, CA', 'ucsd'),
    _s('San Diego State University', 'San Diego, CA', 'sdsu'),
    _s('University of San Diego', 'San Diego, CA', 'sandiego'),
    # Columbus
    _s('The Ohio State University', 'Columbus, OH', 'osu'),
    # St. Louis
    _s('Washington University in St. Louis', 'St. Louis, MO', 'wustl'),
    _s('Saint Louis University', 'St. Louis, MO', 'slu'),
    _s('University of Missouri-St. Louis', 'St. Louis, MO', 'umsl'),
    # Providence
    _s('Brown University', 'Providence, RI', 'brown'),
    _s('Rhode Island College', 'Providence, RI', 'ric'),
    # New Haven
    _s('Yale University', 'New Haven, CT', 'yale'),
    _s('Southern Connecticut State University', 'New Haven, CT', 'southernct'),
    # New Jersey
    _s('Princeton University', 'Princeton, NJ', 'princeton'),
    _s('Rutgers University-New Brunswick', 'New Brunswick, NJ', 'rutgers'),
    # Ithaca
    _s('Cornell University', 'Ithaca, NY', 'cornell'),
    _s('Ithaca College', 'Ithaca, NY', 'ithaca'),
    # Florida
    _s('University of Florida', 'Gainesville, FL', 'ufl'),
    _s('University of South Florida', 'Tampa, FL', 'usf'),
    _s('University of Central Florida', 'Orlando, FL', 'ucf'),
    # Illinois
    _s('University of Illinois Urbana-Champaign', 'Champaign/Urbana, IL', 'illinois'),
    # Others
    _s('University of California, Davis', 'Davis, CA', 'ucdavis'),
    _s('University of California, Irvine', 'Irvine, CA', 'uci'),
    _s('University of Utah', 'Salt Lake City, UT', 'utah'),
    _s('Portland State University', 'Portland, OR', 'pdx'),
]

# Luma discover pages (https://luma.com/<slug>); discover.py drops slugs that 404.
LUMA = {
    'atlanta': 'Atlanta, GA', 'nyc': 'New York, NY', 'boston': 'Boston, MA', 'houston': 'Houston, TX',
    'chicago': 'Chicago, IL', 'la': 'Los Angeles, CA', 'sf': 'San Francisco, CA', 'seattle': 'Seattle, WA',
    'austin': 'Austin, TX', 'dc': 'Washington, DC', 'dallas': 'Dallas, TX', 'philadelphia': 'Philadelphia, PA',
    'nashville': 'Nashville, TN', 'raleigh': 'Raleigh, NC', 'baltimore': 'Baltimore, MD', 'pittsburgh': 'Pittsburgh, PA',
    'detroit': 'Detroit, MI', 'miami': 'Miami, FL', 'denver': 'Denver, CO', 'phoenix': 'Phoenix, AZ',
    'minneapolis': 'Minneapolis, MN', 'san-diego': 'San Diego, CA', 'sandiego': 'San Diego, CA',
    'columbus': 'Columbus, OH', 'st-louis': 'St. Louis, MO', 'stlouis': 'St. Louis, MO', 'madison': 'Madison, WI',
    'portland': 'Portland, OR', 'salt-lake-city': 'Salt Lake City, UT', 'tampa': 'Tampa, FL', 'orlando': 'Orlando, FL',
}

# Public iCalendar feeds (international offices, multicultural centers). discover.py verifies each.
ICAL = [
    # (url, source_name, "City, ST", school)  - Trumba-hosted public calendars (trumba.com robots.txt allows all)
    ('https://www.trumba.com/calendars/sea_enroll-iss.ics', 'UW International Student Services', 'Seattle, WA', 'University of Washington'),
    ('https://www.trumba.com/calendars/sea_ap-iso-scholars.ics', 'UW International Scholars Operations', 'Seattle, WA', 'University of Washington'),
    ('https://www.trumba.com/calendars/sea_campus.ics', 'UW Seattle campus calendar', 'Seattle, WA', 'University of Washington'),
    ('https://www.trumba.com/calendars/uu-office-for-global-engagement-international-services.ics', 'U of Utah International Student & Scholar Services', 'Salt Lake City, UT', 'University of Utah'),
    ('https://www.trumba.com/calendars/uu-office-for-global-engagement.ics', 'U of Utah Office for Global Engagement', 'Salt Lake City, UT', 'University of Utah'),
]

# CampusGroups vanity hosts (tried in addition to <stem>.campusgroups.com for schools without an Engage feed)
CAMPUSGROUPS = {
    'University of Wisconsin-Madison': ['win.wisc.edu'],
    'University of Washington': ['huskylink.washington.edu'],
    'University of Illinois Chicago': ['connect.uic.edu', 'uic.campusgroups.com'],
    'Duke University': ['dukegroups.com'],
    'Yale University': ['yaleconnect.yale.edu'],
    'Massachusetts Institute of Technology': ['engage.mit.edu'],
    'Columbia University': ['columbia.campusgroups.com'],
    'Cornell University': ['cornell.campusgroups.com'],
    'Northwestern University': ['northwestern.campusgroups.com'],
    'University of Pennsylvania': ['upenn.campusgroups.com'],
    'Harvard University': ['harvard.campusgroups.com'],
    'Princeton University': ['princeton.campusgroups.com'],
}

# Feeds discovery found but that belong elsewhere (checked by reading each feed's <link>).
EXCLUDE_FEEDS = {
    'https://cmu.campusgroups.com/rss_events',   # Carnegie Mellon *Qatar* campus, not Pittsburgh
}
FEED_OVERRIDES = {
    # rutgers.campusgroups.com is Rutgers-Newark's RaiderLink, not New Brunswick
    'https://rutgers.campusgroups.com/rss_events': {'school': 'Rutgers University-Newark', 'city': 'Newark, NJ'},
}

# Meetup groups read through each group's public iCalendar feed (https://www.meetup.com/<group>/events/ical/).
# That feed is Meetup's own calendar-subscription export, needs no key or login, and meetup.com/robots.txt allows it
# (it disallows /api/ and search pages, which we never touch). One feed per group, up to its next 10 events.
# discover.py probes each one and drops groups that no longer exist. (slug, name, "City, ST")
MEETUP_GROUPS = [
    # Atlanta
    ('expats-living-abroad-language-exchange-and-english-club', 'ATL Expats & Language Exchange', 'Atlanta, GA'),
    ('atlanta-english-esl-conversation-meetup', 'Atlanta English (ESL) Conversation', 'Atlanta, GA'),
    ('Friends-of-Alliance-Francaise-Atlanta', 'Friends of Alliance Française Atlanta', 'Atlanta, GA'),
    ('atlanta-joie-de-vivre', 'Atlanta Joie de Vivre (French)', 'Atlanta, GA'),
    ('atlanta-spanish-immersion-meetup-language-exchanges', 'Atlanta Spanish | Language Exchanges', 'Atlanta, GA'),
    ('languageexchangeatlanta', 'Language Exchange Atlanta', 'Atlanta, GA'),
    ('caribbeans-in-atlanta', 'Caribbeans in Atlanta', 'Atlanta, GA'),
    ('network-of-indian-professionals-atlanta-chapter', 'NetIP Atlanta (Indian professionals)', 'Atlanta, GA'),
    ('atlanta-spanish-english-language-exchange-intercambio', 'Spanish • English • Italian Exchange (international & exchange students)', 'Atlanta, GA'),
    ('Future-expats', 'Future Expats Atlanta', 'Atlanta, GA'),
    # New York
    ('speakit-nyc', 'SpeakIt NYC Language Exchange', 'New York, NY'),
    ('lexpal-nyc-internationals-language-lovers', 'LexPal NYC Internationals', 'New York, NY'),
    ('30s-40s-nyc-expatriates-internationals', 'NYC Expats & Internationals (30s-40s)', 'New York, NY'),
    ('international-friends-english', 'International Friends (English learners)', 'New York, NY'),
    ('nyc-languages-and-cultures-meetup-group-at-lil-jays-cafe', 'NYC Languages & Cultures', 'New York, NY'),
    ('new-york-langroops-language-exchange', 'Langroops NYC', 'New York, NY'),
    ('english-speaking-practice-nyc', 'English Speaking Practice NYC', 'New York, NY'),
    ('manhattan-mandarins-free-mandarin-english-exchange-group', 'Mandarin-English Exchange NYC', 'New York, NY'),
    ('the-new-spanish-english-language-exchange', 'Spanish-English Language Exchange NYC', 'New York, NY'),
    # Boston
    ('language-lovers-Boston', 'Language Lovers & Polyglots Boston', 'Boston, MA'),
    ('boston-japanese', 'Boston Japanese & English Language Club', 'Boston, MA'),
    ('boston-language-club', 'Boston Language Club', 'Boston, MA'),
    ('PolyglotClubNewEngland', 'Polyglot Club New England', 'Boston, MA'),
    ('boston-english-conversation-and-activity-meetup-group', 'Boston English Conversation', 'Boston, MA'),
    ('meetup-group-euroboston', 'EuroBoston', 'Boston, MA'),
    # Chicago
    ('intlcafe-io', "INT'L CAFE Chicago", 'Chicago, IL'),
    ('korean-138', 'Chicago Korean Language Group', 'Chicago, IL'),
    ('meet-international-people-chicago', 'Meet International People Chicago', 'Chicago, IL'),
    # San Francisco Bay Area
    ('friends-of-europe', 'Friends of Europe SF', 'San Francisco, CA'),
    ('sf-babel', 'SF Babel', 'San Francisco, CA'),
    ('spanfran', 'SpanFran Spanish/French Exchange', 'San Francisco, CA'),
    ('SanFranciscoHostel', 'SF Travelers, Students & Expats', 'San Francisco, CA'),
    ('bay-area-polyglots-and-language-lovers', 'Bay Area Polyglots', 'San Francisco, CA'),
    # Washington, DC
    ('dclanguageexchangegroup', 'DC Language Exchange', 'Washington, DC'),
    ('Internationals', 'DC International Professionals/Expats', 'Washington, DC'),
    ('Asian-Languages-Exchange-Group', 'Asian Languages Exchange DC', 'Washington, DC'),
    # Houston, Denver
    ('meetup-group-kapynvew', 'Houston Internationals & Newcomers', 'Houston, TX'),
    ('denverinternational', 'Denver International', 'Denver, CO'),
]

# Eventbrite organizers to list once EVENTBRITE_TOKEN is set (Eventbrite has no keyless or search API).
# Add one by pasting its organizer page: eventbrite.com/o/<name>-<ORGANIZER ID>. (id, name, "City, ST")
# Also read from EVENTBRITE_ORGANIZER_IDS (comma-separated) if set.
EVENTBRITE_ORGANIZERS = [
    ('2508219488', "Alliance Française d'Atlanta", 'Atlanta, GA'),
    ('6763508451', 'Mer Events (DC language exchanges & internationals)', 'Washington, DC'),
    ('99285248581', 'Meet People Social Chicago', 'Chicago, IL'),
    ('99281814711', 'Meet People Social Boston', 'Boston, MA'),
    ('16604205488', 'Northeastern Office of Global Services', 'Boston, MA'),
    ('88863247703', 'Kultur Ensemble Atlanta (Alliance Française + Goethe-Zentrum)', 'Atlanta, GA'),
    ('121271086630', 'Persian Cultural Center of Atlanta', 'Atlanta, GA'),
    ('64817265893', 'Afrovibez (Atlanta)', 'Atlanta, GA'),
    ('121251376619', 'Atlanta Social (language exchange & international mixers)', 'Atlanta, GA'),
]

# Eventbrite *series* (weekly or repeating events). An organizer's event list leaves these out, so list them here by the
# series id: the number at the end of the event's eventbrite.com/e/... link. (id, name, "City, ST")
EVENTBRITE_SERIES = [
    ('1987421155175', 'Atlanta Social and Language Exchange (weekly)', 'Atlanta, GA'),
]


# ---- Where Meetup groups usually meet (Nov 24, 2026) ----
# Meetup's free calendar feed has no venue, so the app can't measure distance to a Meetup event. These are hand-checked
# usual meeting spots (from the groups' public pages), so the Feed's 10-mile rule can use a real neighbourhood instead of
# the city centre. Positions are approximate (the app says "about N mi"). Update when a group moves.
# Rules are checked in order: title/description keyword -> place; then the group's usual place. (lat, lon, label)
MEETUP_PLACE_RULES = [
    (r'kennestone|marietta', (33.968, -84.551, 'Marietta')),
    (r'kennesaw', (34.023, -84.616, 'Kennesaw')),
    (r'doraville', (33.898, -84.283, 'Doraville')),
    (r'decatur', (33.775, -84.296, 'Decatur')),
    (r'buckhead|polanco', (33.848, -84.373, 'Buckhead')),
    (r'el ponce|old 4th ward|poncey', (33.773, -84.362, 'Old Fourth Ward')),
    (r'west midtown|santo gallo', (33.783, -84.410, 'West Midtown')),
    (r'kendall square', (42.3629, -71.0901, 'Kendall Square, Cambridge')),
    (r'@ ?bu\b|boston university', (42.3505, -71.1054, 'Boston University')),
    (r"mj o'?connor", (42.3510, -71.0700, 'Back Bay')),
    (r'glenview', (42.0698, -87.7878, 'Glenview')),
    (r'evanston', (42.0451, -87.6877, 'Evanston')),
    (r'lakeview', (41.9434, -87.6553, 'Lakeview')),
    (r"maria'?s", (41.8378, -87.6510, 'Bridgeport')),
    (r'wrigleyville', (41.9475, -87.6566, 'Wrigleyville')),
    (r'revolution taproom|kedzie', (41.9395, -87.7067, 'Avondale')),
    (r'brooklyn', (40.6782, -73.9442, 'Brooklyn')),
    (r'muddy waters', (37.7599, -122.4219, 'Mission District')),
    (r'lucky bar|dupont', (38.9096, -77.0434, 'Dupont Circle')),
]
MEETUP_PLACES = {   # group slug (lower case) -> usual place
    'languageexchangeatlanta': (33.898, -84.283, 'Doraville'),
    'friends-of-alliance-francaise-atlanta': (33.789, -84.384, 'Midtown (Alliance Française)'),
    'atlanta-joie-de-vivre': (33.779, -84.369, 'Midtown'),
    'atlanta-spanish-immersion-meetup-language-exchanges': (33.773, -84.362, 'Old Fourth Ward'),
    'dclanguageexchangegroup': (38.9096, -77.0434, 'Dupont Circle'),
    'asian-languages-exchange-group': (38.9096, -77.0434, 'Dupont Circle'),
    'spanfran': (37.7599, -122.4219, 'Mission District'),
    'meetup-group-euroboston': (42.3510, -71.0700, 'Back Bay'),
    'korean-138': (42.0698, -87.7878, 'Glenview'),
}
