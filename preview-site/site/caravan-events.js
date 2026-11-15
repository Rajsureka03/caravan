/* Caravan Events tab.
   Mounts into #caravan-events-root (rendered by the app when the Events tab is open).
   Reads collected events from the artifact database (events/*) and student-posted
   events (community/<userId>.events[]). Everything is rendered with textContent. */
(function () {
  function thaw(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); } // database snapshots are frozen; work on copies
  'use strict';

  var COVERED = [
    { name: 'Georgia Institute of Technology', short: 'Georgia Tech', city: 'Atlanta, GA', keys: ['georgia tech', 'georgia institute of technology', 'gt'] },
    { name: 'Georgia State University', short: 'Georgia State', city: 'Atlanta, GA', keys: ['georgia state', 'gsu'] },
    { name: 'University of Georgia', short: 'UGA', city: 'Athens, GA', keys: ['university of georgia', 'uga'] },
    { name: 'University of Pennsylvania', short: 'Penn', city: 'Philadelphia, PA', keys: ['university of pennsylvania', 'upenn', 'penn'] },
    { name: 'Carnegie Mellon University', short: 'CMU', city: 'Pittsburgh, PA', keys: ['carnegie mellon', 'cmu'] },
    { name: 'New York University', short: 'NYU', city: 'New York, NY', keys: ['new york university', 'nyu'] },
    { name: 'Columbia University', short: 'Columbia', city: 'New York, NY', keys: ['columbia university', 'columbia'] },
    { name: 'University of Illinois Urbana-Champaign', short: 'UIUC', city: 'Champaign–Urbana, IL', keys: ['illinois urbana', 'uiuc', 'university of illinois'] },
    { name: 'University of Michigan - Ann Arbor', short: 'Michigan', city: 'Ann Arbor, MI', keys: ['university of michigan', 'umich', 'michigan'] },
    { name: 'University of Texas - Austin', short: 'UT Austin', city: 'Austin, TX', keys: ['texas - austin', 'texas at austin', 'ut austin'] },
    { name: 'Vanderbilt University', short: 'Vanderbilt', city: 'Nashville, TN', keys: ['vanderbilt'] },
    { name: 'University of North Carolina at Chapel Hill', short: 'UNC', city: 'Chapel Hill, NC', keys: ['north carolina at chapel hill', 'unc'] },
    { name: 'University of Florida', short: 'UF', city: 'Gainesville, FL', keys: ['university of florida', 'uf'] },
    { name: 'Rice University', short: 'Rice', city: 'Houston, TX', keys: ['rice university', 'rice'] },
    { name: 'University of Chicago', short: 'UChicago', city: 'Chicago, IL', keys: ['university of chicago', 'uchicago'] },
    { name: 'Pomona College', short: 'Pomona', city: 'Claremont, CA', keys: ['pomona'] },
    { name: 'Davidson College', short: 'Davidson', city: 'Davidson, NC', keys: ['davidson'] },
    { name: 'Amherst College', short: 'Amherst', city: 'Amherst, MA', keys: ['amherst college'] },
    { name: 'Barnard College', short: 'Barnard', city: 'New York, NY', keys: ['barnard'] },
    { name: 'Penn State', short: 'Penn State', city: 'State College, PA', keys: ['penn state', 'pennsylvania state', 'psu'] },
    { name: 'Emory University', short: 'Emory', city: 'Atlanta, GA', keys: ['emory'] },
    { name: 'Claremont McKenna College', short: 'Claremont McKenna', city: 'Claremont, CA', keys: ['claremont mckenna', 'cmc'] },
    { name: 'Harvey Mudd College', short: 'Harvey Mudd', city: 'Claremont, CA', keys: ['harvey mudd', 'hmc'] },
    { name: 'Boston University', short: 'BU', city: 'Boston, MA', keys: ['boston university', 'bu'] },
    { name: 'Northeastern University', short: 'Northeastern', city: 'Boston, MA', keys: ['northeastern'] },
    { name: 'Harvard University', short: 'Harvard', city: 'Cambridge, MA', keys: ['harvard'] },
    { name: 'Massachusetts Institute of Technology', short: 'MIT', city: 'Cambridge, MA', keys: ['massachusetts institute of technology', 'mit'] },
    { name: 'Tufts University', short: 'Tufts', city: 'Medford, MA', keys: ['tufts'] },
    { name: 'Wellesley College', short: 'Wellesley', city: 'Wellesley, MA', keys: ['wellesley'] },
    { name: 'Brown University', short: 'Brown', city: 'Providence, RI', keys: ['brown university', 'brown'] },
    { name: 'California Institute of Technology', short: 'Caltech', city: 'Pasadena, CA', keys: ['california institute of technology', 'caltech'] },
    { name: 'Cornell University', short: 'Cornell', city: 'Ithaca, NY', keys: ['cornell'] },
    { name: 'Dartmouth College', short: 'Dartmouth', city: 'Hanover, NH', keys: ['dartmouth'] },
    { name: 'Duke University', short: 'Duke', city: 'Durham, NC', keys: ['duke'] },
    { name: 'Georgetown University', short: 'Georgetown', city: 'Washington, DC', keys: ['georgetown'] },
    { name: 'Johns Hopkins University', short: 'Johns Hopkins', city: 'Baltimore, MD', keys: ['johns hopkins', 'jhu'] },
    { name: 'Middlebury College', short: 'Middlebury', city: 'Middlebury, VT', keys: ['middlebury'] },
    { name: 'Northwestern University', short: 'Northwestern', city: 'Evanston, IL', keys: ['northwestern'] },
    { name: 'Princeton University', short: 'Princeton', city: 'Princeton, NJ', keys: ['princeton'] },
    { name: 'Stanford University', short: 'Stanford', city: 'Stanford, CA', keys: ['stanford'] },
    { name: 'Swarthmore College', short: 'Swarthmore', city: 'Swarthmore, PA', keys: ['swarthmore'] },
    { name: 'The Ohio State University', short: 'Ohio State', city: 'Columbus, OH', keys: ['ohio state', 'osu'] },
    { name: 'University of California - Berkeley', short: 'UC Berkeley', city: 'Berkeley, CA', keys: ['berkeley', 'ucb'] },
    { name: 'University of California - Davis', short: 'UC Davis', city: 'Davis, CA', keys: ['california - davis', 'california, davis', 'uc davis', 'ucd'] },
    { name: 'University of California, Los Angeles', short: 'UCLA', city: 'Los Angeles, CA', keys: ['los angeles', 'ucla'] },
    { name: 'University of Southern California', short: 'USC', city: 'Los Angeles, CA', keys: ['southern california', 'usc'] },
    { name: 'University of California - San Diego', short: 'UC San Diego', city: 'San Diego, CA', keys: ['san diego', 'ucsd'] },
    { name: 'University of Washington', short: 'UW', city: 'Seattle, WA', keys: ['university of washington', 'uw'] },
    { name: 'University of Wisconsin-Madison', short: 'UW–Madison', city: 'Madison, WI', keys: ['wisconsin', 'uw-madison'] },
    { name: 'Virginia Tech', short: 'Virginia Tech', city: 'Blacksburg, VA', keys: ['virginia tech', 'virginia polytechnic', 'vt'] },
    { name: 'Washington University in St. Louis', short: 'WashU', city: 'St. Louis, MO', keys: ['washington university in st', 'washu', 'wustl'] },
    { name: 'Yale University', short: 'Yale', city: 'New Haven, CT', keys: ['yale'] }
  ];
  window.CARAVAN_EVENT_SCHOOLS = COVERED.map(function (c) { return c.name; });
  var CITIES = []; COVERED.forEach(function (c) { if (CITIES.indexOf(c.city) < 0) CITIES.push(c.city); }); CITIES.sort();
  function schoolsIn(city) { return COVERED.filter(function (c) { return c.city === city; }); }
  var STATE_NAMES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
  function stateOf(city) { var m = /,\s*([A-Z]{2})$/.exec(city || ''); return m ? m[1] : ''; }
  function cityName(city) { return (city || '').replace(/,\s*[A-Z]{2}$/, ''); }
  function schoolsInState(st) { return COVERED.filter(function (c) { return stateOf(c.city) === st; }).sort(function (a, b) { return a.city.localeCompare(b.city) || a.short.localeCompare(b.short); }); }
  // Approximate campus/city coordinates for each covered city (to find the nearest one to the viewer).
  var CITY_LL = { 'Atlanta, GA': [33.776, -84.398], 'Athens, GA': [33.948, -83.377], 'Philadelphia, PA': [39.952, -75.193], 'Pittsburgh, PA': [40.443, -79.943],
    'New York, NY': [40.758, -73.985], 'Champaign–Urbana, IL': [40.102, -88.227], 'Ann Arbor, MI': [42.278, -83.738], 'Austin, TX': [30.285, -97.734],
    'Nashville, TN': [36.145, -86.803], 'Chapel Hill, NC': [35.905, -79.047], 'Gainesville, FL': [29.644, -82.355], 'Houston, TX': [29.717, -95.402],
    'Chicago, IL': [41.789, -87.600], 'Claremont, CA': [34.097, -117.712], 'Davidson, NC': [35.500, -80.846], 'Amherst, MA': [42.371, -72.517],
    'State College, PA': [40.798, -77.860], 'Boston, MA': [42.350, -71.105], 'Cambridge, MA': [42.374, -71.110], 'Medford, MA': [42.407, -71.120],
    'Wellesley, MA': [42.294, -71.306], 'Providence, RI': [41.827, -71.403], 'Pasadena, CA': [34.138, -118.125], 'Ithaca, NY': [42.453, -76.474],
    'Hanover, NH': [43.703, -72.289], 'Durham, NC': [36.001, -78.939], 'Washington, DC': [38.908, -77.073], 'Baltimore, MD': [39.330, -76.620],
    'Middlebury, VT': [44.009, -73.177], 'Evanston, IL': [42.056, -87.675], 'Princeton, NJ': [40.343, -74.651], 'Stanford, CA': [37.427, -122.170],
    'Swarthmore, PA': [39.905, -75.354], 'Columbus, OH': [40.007, -83.031], 'Berkeley, CA': [37.872, -122.259], 'Davis, CA': [38.538, -121.762],
    'Los Angeles, CA': [34.050, -118.330], 'San Diego, CA': [32.880, -117.234], 'Seattle, WA': [47.655, -122.308], 'Madison, WI': [43.076, -89.412],
    'Blacksburg, VA': [37.229, -80.424], 'St. Louis, MO': [38.648, -90.305], 'New Haven, CT': [41.316, -72.922] };
  function miles(a, b) {
    var r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 3958.8 * 2 * Math.asin(Math.sqrt(h));
  }
  function nearestCity(lat, lon) {
    var best = null, bd = Infinity;
    CITIES.forEach(function (c) { var ll = CITY_LL[c]; if (!ll) return; var d = miles([lat, lon], ll); if (d < bd) { bd = d; best = c; } });
    return best ? { city: best, miles: Math.round(bd) } : null;
  }
  // Words that link a major, club or hobby to an event (title, host, description, event types).
  var MAJOR_WORDS = [
    [/computer|software|informatics|computing|cyber/i, ['computer science', 'computing', 'software', 'coding', 'hackathon', 'programming', 'developer', 'artificial intelligence', ' ai ', 'machine learning', 'cybersecurity', 'tech talk']],
    [/data|statistic|analytics|math/i, ['data', 'analytics', 'statistics', 'machine learning', 'ai ', 'math']],
    [/human.?computer|hci|design|ux|interaction|media|architecture/i, ['design', 'ux', 'user experience', 'hci', 'human-computer', 'interaction', 'creative', 'figma']],
    [/electrical|mechanical|aerospace|civil|chemical|industrial|materials|biomedical|engineering|robot/i, ['engineering', 'engineer', 'robotics', 'maker', 'aerospace', 'hardware', 'swe ', 'society of']],
    [/business|finance|econom|account|management|commerce|mba|marketing/i, ['business', 'finance', 'investment', 'entrepreneur', 'startup', 'consulting', 'case competition', 'marketing', 'economics', 'networking']],
    [/biology|chemistry|neuro|health|pharm|medicine|nursing|public health/i, ['health', 'medical', 'pre-med', 'biology', 'science', 'research', 'lab']],
    [/psych|sociology|anthropolog|education/i, ['psychology', 'wellbeing', 'research', 'education', 'community']],
    [/policy|political|international relations|law|public affairs/i, ['policy', 'politics', 'international affairs', 'law', 'diplomacy', 'global']],
    [/physics|astronomy|earth|environment|sustainab/i, ['physics', 'astronomy', 'environment', 'sustainability', 'climate', 'science']],
    [/artificial intelligence|machine learning|semiconductor|quantum/i, ['artificial intelligence', ' ai ', 'machine learning', 'deep learning', 'chips', 'semiconductor', 'quantum', 'hackathon']],
    [/fintech|investment banking|venture capital|real estate|consulting/i, ['finance', 'fintech', 'investment', 'banking', 'venture', 'consulting', 'case competition', 'real estate', 'networking']],
    [/entrepreneur|startup/i, ['entrepreneur', 'startup', 'founder', 'pitch', 'venture', 'innovation']],
    [/biotech|medical research|nutrition|kinesiology|sports and fitness/i, ['biotech', 'medical', 'research', 'health', 'nutrition', 'fitness', 'wellness', 'sports']],
    [/accessibility|game development/i, ['accessibility', 'disability', 'inclusive design', 'game', 'gaming', 'game jam', 'design']],
    [/clean energy|transportation|urban|supply chain|logistics/i, ['energy', 'climate', 'transportation', 'urban', 'city', 'infrastructure', 'supply chain', 'logistics', 'operations']],
    [/human rights|nonprofit|social impact|criminology/i, ['human rights', 'justice', 'nonprofit', 'volunteer', 'service', 'social impact', 'advocacy']],
    [/journalism|communications|writing|publishing|english|linguistics|film|media/i, ['journalism', 'writing', 'author', 'poetry', 'publishing', 'media', 'film', 'screening', 'language', 'storytelling']],
    [/history|philosophy|art history|music|cognitive science|research and academia/i, ['history', 'philosophy', 'art', 'museum', 'music', 'concert', 'cognitive', 'lecture', 'research', 'symposium']],
    [/information systems/i, ['information systems', 'technology', 'data', 'cybersecurity', 'software', 'business']]
  ];
  var HOBBY_WORDS = { Basketball: ['basketball'], Chess: ['chess'], Cooking: ['cooking', 'cook-off', 'potluck', 'baking'], Cricket: ['cricket'],
    Dance: ['dance', 'dancing', 'salsa', 'bhangra', 'garba', 'k-pop', 'kpop'], Film: ['film', 'movie', 'cinema', 'screening'], Gaming: ['gaming', 'game night', 'esports', 'video game', 'board game'],
    Hiking: ['hike', 'hiking', 'outdoor', 'trail'], Music: ['music', 'concert', 'band', 'choir', 'jazz', 'orchestra', 'open mic'], Painting: ['painting', 'paint', 'art workshop', 'watercolor'],
    Photography: ['photography', 'photo walk', 'camera'], Reading: ['book club', 'reading', 'poetry', 'author talk', 'book talk'], Running: ['run', 'running', '5k', 'marathon'],
    Soccer: ['soccer', 'futsal', 'football club'], Travel: ['travel', 'trip', 'study abroad', 'excursion'] };
  var STATES = []; COVERED.forEach(function (c) { var st = stateOf(c.city); if (STATES.indexOf(st) < 0) STATES.push(st); });
  STATES.sort(function (a, b) { return STATE_NAMES[a].localeCompare(STATE_NAMES[b]); });
  // Cities matching what the student types (city name, state, or a college in the city), within a state if one is chosen.
  function matchCities(text, st) {
    var q = (text || '').trim().toLowerCase();
    return CITIES.filter(function (c) {
      if (st && stateOf(c) !== st) return false;
      if (!q) return true;
      var hay = [cityName(c), STATE_NAMES[stateOf(c)] || '', stateOf(c)].concat(schoolsIn(c).map(function (x) { return x.name + ' ' + x.short; })).join(' | ').toLowerCase();
      return cityName(c).toLowerCase().indexOf(q) === 0 || hay.indexOf(q) >= 0;
    }).sort(function (a, b) { var pa = cityName(a).toLowerCase().indexOf(q) === 0 ? 0 : 1, pb = cityName(b).toLowerCase().indexOf(q) === 0 ? 0 : 1; return pa - pb || a.localeCompare(b); });
  }

  var TAGS = [
    ['international', 'International'], ['cultural', 'Cultural'], ['language-exchange', 'Language exchange'],
    ['social', 'Social'], ['career', 'Career'], ['networking', 'Networking'], ['food', 'Food'],
    ['arts', 'Arts'], ['music', 'Music'], ['sports', 'Sports'], ['wellness', 'Wellness'],
    ['academic', 'Academic'], ['volunteering', 'Volunteering'], ['faith', 'Faith'], ['orientation', 'Orientation']
  ];
  var TAG_LABEL = {}; TAGS.forEach(function (t) { TAG_LABEL[t[0]] = t[1]; });

  var REGIONS = {
    'south-asia': ['India', 'Pakistan', 'Bangladesh', 'Nepal', 'Sri Lanka', 'Bhutan', 'Maldives', 'Afghanistan'],
    'east-asia': ['China', 'Japan', 'South Korea', 'Korea', 'Taiwan', 'Hong Kong', 'Macau', 'Mongolia', 'North Korea'],
    'southeast-asia': ['Vietnam', 'Thailand', 'Indonesia', 'Philippines', 'Malaysia', 'Singapore', 'Myanmar', 'Cambodia', 'Laos', 'Brunei', 'Timor-Leste'],
    'middle-east': ['Iran', 'Iraq', 'Saudi Arabia', 'United Arab Emirates', 'UAE', 'Qatar', 'Kuwait', 'Bahrain', 'Oman', 'Yemen', 'Jordan', 'Lebanon', 'Syria', 'Israel', 'Palestine', 'Turkey', 'Türkiye', 'Egypt'],
    'africa': ['Nigeria', 'Ghana', 'Kenya', 'Ethiopia', 'South Africa', 'Uganda', 'Tanzania', 'Rwanda', 'Zimbabwe', 'Zambia', 'Cameroon', 'Senegal', "Côte d'Ivoire", 'Ivory Coast', 'Morocco', 'Algeria', 'Tunisia', 'Sudan', 'Somalia', 'Botswana', 'Malawi', 'Mozambique', 'Namibia', 'Angola', 'Democratic Republic of the Congo', 'Congo', 'Mali', 'Burkina Faso', 'Niger', 'Benin', 'Togo', 'Sierra Leone', 'Liberia', 'Gambia', 'Guinea', 'Eritrea', 'Libya', 'Madagascar', 'Mauritius', 'Burundi', 'Cabo Verde', 'Central African Republic', 'Chad', 'Comoros', 'Côte d’Ivoire', 'Djibouti', 'Equatorial Guinea', 'Eswatini', 'Gabon', 'Guinea-Bissau', 'Lesotho', 'Mauritania', 'São Tomé and Príncipe', 'Seychelles', 'South Sudan'],
    'latin-america': ['Mexico', 'Brazil', 'Argentina', 'Colombia', 'Chile', 'Peru', 'Venezuela', 'Ecuador', 'Bolivia', 'Paraguay', 'Uruguay', 'Guatemala', 'Honduras', 'El Salvador', 'Nicaragua', 'Costa Rica', 'Panama', 'Belize'],
    'caribbean': ['Jamaica', 'Trinidad and Tobago', 'Haiti', 'Dominican Republic', 'Cuba', 'Bahamas', 'Barbados', 'Puerto Rico', 'Guyana', 'Suriname', 'Antigua and Barbuda', 'Dominica', 'Grenada', 'Saint Kitts and Nevis', 'Saint Lucia', 'Saint Vincent and the Grenadines'],
    'europe': ['United Kingdom', 'UK', 'Germany', 'France', 'Italy', 'Spain', 'Portugal', 'Netherlands', 'Belgium', 'Switzerland', 'Austria', 'Sweden', 'Norway', 'Denmark', 'Finland', 'Ireland', 'Poland', 'Greece', 'Russia', 'Ukraine', 'Romania', 'Czech Republic', 'Czechia', 'Hungary', 'Serbia', 'Croatia', 'Bulgaria', 'Slovakia', 'Lithuania', 'Latvia', 'Estonia', 'Iceland', 'Albania', 'Andorra', 'Belarus', 'Bosnia and Herzegovina', 'Cyprus', 'Kosovo', 'Liechtenstein', 'Luxembourg', 'Malta', 'Moldova', 'Monaco', 'Montenegro', 'North Macedonia', 'San Marino', 'Slovenia', 'Vatican City', 'Armenia', 'Azerbaijan', 'Georgia'],
    'north-america': ['Canada', 'United States'],
    'oceania': ['Australia', 'New Zealand', 'Fiji', 'Papua New Guinea', 'Samoa', 'Tonga', 'Kiribati', 'Marshall Islands', 'Micronesia', 'Nauru', 'Palau', 'Solomon Islands', 'Tuvalu', 'Vanuatu']
  };
  var REGION_LABEL = { 'south-asia': 'South Asian', 'east-asia': 'East Asian', 'southeast-asia': 'Southeast Asian', 'middle-east': 'Middle Eastern', 'africa': 'African', 'latin-america': 'Latin American', 'caribbean': 'Caribbean', 'europe': 'European', 'north-america': 'North American', 'oceania': 'Pacific' };

  function regionOf(country) {
    if (!country) return null;
    var c = country.trim().toLowerCase();
    for (var r in REGIONS) { if (REGIONS[r].some(function (x) { return x.toLowerCase() === c; })) return r; }
    return null;
  }
  // ---------- organization names: spell out acronyms, keep the acronym in parentheses ----------
  // Expansions come from each school's official name or the organization's own official pages.
  var ORG_EXACT = {
    'Latina/o Studies Program & LSP Student Success Office': 'Latina/o Studies Program (LSP) & Student Success Office',
    'KOREAN GRADUATE STUDENTS AND SCHOLARS ASSOCIATION': 'Korean Graduate Students and Scholars Association',
    'Que Rico - UNC’s Premier Latin Dance Team': 'Que Rico, Premier Latin Dance Team at the University of North Carolina at Chapel Hill (UNC)'
  };
  var ORG_PREFIX = { // Cornell lists groups under a college code, e.g. "LAW - Korea Law and Culture Society"
    ENG: 'Cornell Engineering', LAW: 'Cornell Law School', VET: 'Cornell College of Veterinary Medicine',
    JGSM: 'Johnson Graduate School of Management', ILR: 'School of Industrial and Labor Relations', HOTEL: 'School of Hotel Administration'
  };
  var ORG_TOKENS = [
    ['Hindu YUVA', 'Hindu Youth for Unity, Virtues, and Action'],
    ['UNC-Chapel Hill', 'University of North Carolina at Chapel Hill'],
    ['UNC-CH', 'University of North Carolina at Chapel Hill'],
    ['UW-Madison', 'University of Wisconsin–Madison'], ['UW Madison', 'University of Wisconsin–Madison'],
    ['NYU', 'New York University'], ['SAIS', 'Johns Hopkins School of Advanced International Studies'],
    ['JHU', 'Johns Hopkins University'], ['UNC', 'University of North Carolina at Chapel Hill'],
    ['MENA', 'Middle East and North Africa'], ['SFS', 'Walsh School of Foreign Service'], ['YDS', 'Yale Divinity School'],
    ['IFC', 'Interfraternity Council'], ['INSITE', 'Program for International Scholarship, Innovation, Teaching, and Engagement'],
    ['MIT', 'Massachusetts Institute of Technology'], ['UCLA', 'University of California, Los Angeles'],
    ['UCSD', 'University of California San Diego'], ['UIUC', 'University of Illinois Urbana-Champaign'],
    ['UGA', 'University of Georgia'], ['CMU', 'Carnegie Mellon University'], ['UPenn', 'University of Pennsylvania']
  ];
  var orgCache = {};
  function orgLabel(name) {
    name = String(name || '');
    if (!name) return name;
    if (orgCache[name]) return orgCache[name];
    var out = ORG_EXACT[name];
    if (!out) {
      out = name; var tail = '';
      var m = /^([A-Z]{2,6}) - (.+)$/.exec(out);
      if (m && ORG_PREFIX[m[1]]) { out = m[2]; tail = ' · ' + ORG_PREFIX[m[1]] + ' (' + m[1] + ')'; }
      var done = {};
      ORG_TOKENS.forEach(function (t) {
        var ab = t[0], full = t[1];
        if (done[full] || out.indexOf(full) >= 0) return;
        var re = new RegExp('(^|[^A-Za-z@])' + ab.replace(/[-]/g, '\\-') + '(?![A-Za-z])(?!\\s*\\))');
        if (re.test(out) && out.indexOf('(' + ab + ')') < 0) {
          out = out.replace(re, function (all, pre) { return pre + full + ' (' + ab + ')'; });
          done[full] = 1;
        }
      });
      out += tail;
    }
    orgCache[name] = out;
    return out;
  }

  function matchSchool(name) {
    if (!name) return null;
    var n = name.toLowerCase();
    for (var i = 0; i < COVERED.length; i++) if (COVERED[i].name.toLowerCase() === n) return COVERED[i];
    if (window.CARAVAN_DIR_OTHER && window.CARAVAN_DIR_OTHER[n]) return null; // a different official school, e.g. Michigan State
    for (var j = 0; j < COVERED.length; j++) if (COVERED[j].keys.some(function (k) { return k.length > 3 ? n.indexOf(k) >= 0 : n === k; })) return COVERED[j];
    return null;
  }

  // ---------- tiny DOM helpers ----------
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'style') e.style.cssText = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function safeUrl(u) { try { var x = new URL(u); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : null; } catch (e) { return null; } }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }

  var CSS = '' +
    '.cv-ev .going{align-self:center;font-size:13px;font-weight:600;color:var(--n-600,#5F5C55)}' +
    '.cv-ev .calask{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:10px;border:1px solid var(--n-200,#EAE6DF);background:var(--n-50,#FAF8F5);font-size:13px}' +
    '.cv-ev .calask .rem{display:flex;gap:8px;align-items:center;color:var(--n-600,#5F5C55);font-size:12.5px}' +
    '.cv-ev .calnote{margin:0;font-size:12.5px;line-height:1.45;color:var(--n-600,#5F5C55)}' +
    '.cv-ev .calpref{display:inline-flex;gap:8px;align-items:center;font-size:13px;color:var(--n-600,#5F5C55)}' +
    '.cv-ev{display:flex;flex-direction:column;gap:20px;font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '.cv-ev h2{margin:0;font-family:Newsreader,Georgia,serif;font-weight:700;font-size:30px;letter-spacing:-.015em}' +
    '.cv-ev .lede{margin:0;font-size:15px;line-height:1.5;color:#57534E}' +
    '.cv-ev .bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center}' +
    '.cv-ev input[type=search],.cv-ev .loc input[type=text],.cv-ev select,.cv-ev .fld input,.cv-ev .fld textarea,.cv-ev .fld select{height:44px;padding:0 12px;border:1px solid #D6CCBD;border-radius:10px;background:#fff;font:inherit;font-size:15px;color:#1E293B;box-sizing:border-box}' +
    '.cv-ev input[type=search]{flex:1 1 260px;min-width:0}' +
    '.cv-ev .chips{display:flex;flex-wrap:wrap;gap:8px}' +
    '.cv-ev .chip{min-height:36px;padding:0 12px;border-radius:999px;border:1px solid #D6CCBD;background:#fff;color:#1E293B;font-size:13px;font-weight:600}' +
    '.cv-ev .btn{min-height:44px;padding:0 16px;border-radius:10px;border:0;background:#C2410C;color:#fff;font-weight:600;font-size:14px}' +
    '.cv-ev .btn.ghost{background:transparent;color:#C2410C;border:1px solid #C2410C}' +
    '.cv-ev .note{padding:12px 14px;border-radius:12px;background:#FBF1DE;color:#5C3F0B;font-size:14px;line-height:1.5}' +
    '.cv-ev .day{margin:8px 0 0;font-size:13px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#C2410C}' +
    '.cv-ev .home{display:flex;flex-direction:column;gap:12px;padding:14px;border:1px solid #F0D9A8;background:#FFF8EA;border-radius:14px}.cv-ev .home>h3.day{font-size:14px;color:#7A5410}.cv-ev .home .sub{margin:6px 0 0;font-size:14px;font-weight:700;color:#1E293B}' +
    '.cv-ev .card{display:flex;gap:16px;padding:16px;background:#fff;border:1px solid #EDE4D6;border-radius:14px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07)}' +
    '.cv-ev .date{flex:0 0 56px;height:60px;border-radius:12px;background:#FDF1E7;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#9A3412}' +
    '.cv-ev .date b{font-family:Newsreader,Georgia,serif;font-size:22px;line-height:1}' +
    '.cv-ev .date span{font-size:12px;font-weight:600;text-transform:uppercase}' +
    '.cv-ev .body{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}' +
    '.cv-ev .title{margin:0;font-size:17px;font-weight:600;line-height:1.3}' +
    '.cv-ev .meta{font-size:14px;color:#57534E;line-height:1.45}' +
    '.cv-ev .desc{font-size:14px;color:#44403C;line-height:1.5;margin:0}' +
    '.cv-ev .tags{display:flex;flex-wrap:wrap;gap:6px}' +
    '.cv-ev .tag{padding:3px 9px;border-radius:999px;background:#F4EEE4;font-size:12px;font-weight:600;color:#44403C}' +
    '.cv-ev .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}' +
    '.cv-ev .acts a,.cv-ev .acts button{min-height:36px;display:inline-flex;align-items:center;padding:0 12px;border-radius:9px;font-size:13px;font-weight:600;text-decoration:none}' +
    '.cv-ev .acts a{background:#C2410C;color:#fff}.cv-ev .acts button{background:#fff;border:1px solid #D6CCBD;color:#1E293B}' +
    '.cv-ev .form{display:flex;flex-direction:column;gap:14px;padding:18px;background:#fff;border:1px solid #EDE4D6;border-radius:14px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07)}' +
    '.cv-ev .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}' +
    '.cv-ev .fld{display:flex;flex-direction:column;gap:6px;min-width:0}.cv-ev .fld label{font-size:14px;font-weight:600}' +
    '.cv-ev .fld textarea{height:auto;min-height:88px;padding:10px 12px;resize:vertical}' +
    '.cv-ev .err{font-size:13px;color:#B91C1C}.cv-ev .muted{font-size:13px;color:#57534E;line-height:1.45}' +
    '.cv-ev .empty{padding:28px;text-align:center;background:#fff;border:1px dashed #D6CCBD;border-radius:14px;color:#57534E;font-size:15px;line-height:1.5}' +
    '.cv-ev .loc{display:flex;flex-direction:column;gap:14px;padding:16px;background:#fff;border:1px solid #EDE4D6;border-radius:14px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07)}' +
    '.cv-ev .loc .row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:12px}' +
    '.cv-ev .loc label.h{font-size:14px;font-weight:600;display:block;margin-bottom:6px}' +
    '.cv-ev .loc select,.cv-ev .loc input[type=text]{width:100%}' +
    '.cv-ev .combo{position:relative}' +
    '.cv-ev .sugg{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:20;margin:0;padding:6px;list-style:none;background:#fff;border:1px solid #D6CCBD;border-radius:10px;box-shadow:0 8px 20px rgba(120,72,28,.12);max-height:280px;overflow-y:auto}' +
    '.cv-ev .sugg li{padding:9px 10px;border-radius:8px;cursor:pointer;font-size:14px;line-height:1.35}' +
    '.cv-ev .sugg li[aria-selected=true],.cv-ev .sugg li:hover{background:#FDF1E7}' +
    '.cv-ev .sugg li small{display:block;color:#57534E;font-size:12px}' +
    '.cv-ev .checks{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px}' +
    '.cv-ev .checks label{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid #EDE4D6;border-radius:10px;font-size:14px;line-height:1.35;cursor:pointer}' +
    '.cv-ev .checks label.on{border-color:#C2410C;background:#FBF7F0}' +
    '.cv-ev .checks input{width:18px;height:18px;margin:1px 0 0;accent-color:#C2410C;flex:0 0 auto}' +
    '.cv-ev .checks small{display:block;color:#57534E;font-size:12px}' +
    '.cv-ev .linkbtn{border:0;background:none;padding:4px 2px;color:#C2410C;font-weight:600;font-size:13px;text-decoration:underline;cursor:pointer}' +
    '@media (max-width:640px){.cv-ev .loc .row{grid-template-columns:1fr}}' +
    // ---- Forest pass (design.md): neutral ramp + one amber accent, 160ms ease-out, cards lift, buttons change fill ----
    // Tokens exist only under html[data-theme="forest"], so every var() carries the Forest hex as its fallback.
    '.cv-ev{color:var(--n-800,#1E2A24)}' +
    '.cv-ev :focus-visible{outline:2px solid var(--accent,#D97706);outline-offset:2px}' +
    '.cv-ev .chip{border-color:var(--n-300,#DDD6CA);background:var(--surface,#FFFDF9);color:var(--n-700,#3F443E);font-size:12px;font-weight:500;transition:background-color var(--dur,160ms) ease-out,border-color var(--dur,160ms) ease-out,color var(--dur,160ms) ease-out,transform var(--dur,160ms) ease-out}' +
    '.cv-ev .chip:hover{background:var(--n-100,#F4EFE6)}' +
    '.cv-ev .chip[aria-pressed=true]{background:var(--n-900,#0F2E23);border-color:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5)}.cv-ev .chip[aria-pressed=true]:hover{background:var(--n-950,#0A1F18)}' +
    '.cv-ev :is(.chip,.btn,.acts a,.acts button,.acts2 a,.acts2 button,.seg button,.calnav button,.cal-cell,.agday):active{transform:translateY(1px)}' +
    // section labels: mono uppercase micro-label (beats the theme\'s heading sizes)
    '.cv-ev .day{margin:0 !important;font-family:var(--font-mono,"JetBrains Mono",ui-monospace,Menlo,monospace) !important;font-size:11px !important;font-weight:500 !important;letter-spacing:.1em !important;text-transform:uppercase;color:var(--n-500,#8E897F) !important;font-variant-numeric:tabular-nums}' +
    '.cv-ev .sec{margin:0;font-family:var(--font-display,"Bricolage Grotesque",Figtree,system-ui,sans-serif) !important;font-size:18px !important;line-height:1.3;font-weight:600;color:var(--n-900,#C2410C)}' +
    // one level of boxes: sections are plain (hairline on top), only events are cards
    '.cv-ev .home,.cv-ev .forme{display:flex;flex-direction:column;gap:14px;padding:16px 0 0;border:0;border-top:1px solid var(--n-200,#EAE6DF);border-radius:0;background:none;box-shadow:none}' +
    '.cv-ev .home .sub{margin:0;font-size:13px;font-weight:500;color:var(--n-600,#5F5C55)}' +
    '.cv-ev .cq{container-type:inline-size}' +
    '.cv-ev .evgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;align-items:stretch}' +
    '@container (max-width:960px){.cv-ev .evgrid{grid-template-columns:repeat(3,minmax(0,1fr))}}' +
    '@container (max-width:720px){.cv-ev .evgrid{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
    '@container (max-width:480px){.cv-ev .evgrid{grid-template-columns:minmax(0,1fr)}}' +
    // event card (grid cell): identical 16px padding, 10px gap, actions pinned to the bottom so a row lines up
    '.cv-ev .card,.cv-ev .mini,.cv-ev .feature{min-width:0;background:var(--surface,#FFFDF9);border:1px solid var(--n-200,#EAE6DF);border-radius:var(--radius-card,16px);box-shadow:var(--shadow-1,0 1px 2px rgba(15,46,35,.04),0 2px 8px rgba(15,46,35,.035));transition:transform var(--dur,160ms) ease-out,box-shadow var(--dur,160ms) ease-out,border-color var(--dur,160ms) ease-out}' +
    '.cv-ev .card,.cv-ev .mini{display:flex;flex-direction:column;gap:10px;padding:16px}' +
    '.cv-ev :is(.card,.mini,.feature):hover{transform:translateY(-2px);box-shadow:var(--shadow-2,0 1px 2px rgba(15,46,35,.05),0 14px 32px -14px rgba(15,46,35,.16));border-color:var(--n-300,#DDD6CA)}' +
    '.cv-ev .chead{display:flex;align-items:center;gap:10px;min-width:0}' +
    '.cv-ev .when{display:flex;flex-direction:column;gap:2px;min-width:0;font-size:12px;font-weight:500;line-height:1.4;color:var(--n-700,#3F443E);font-variant-numeric:tabular-nums}' +
    '.cv-ev .when .wd{font-family:var(--font-mono,"JetBrains Mono",ui-monospace,Menlo,monospace) !important;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--n-500,#8E897F)}' +
    // date block: forest fill, cream text, mono uppercase month, tabular-nums day
    '.cv-ev .date,.cv-ev .fdate{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;background:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5);border:0;font-variant-numeric:tabular-nums}' +
    '.cv-ev .date{flex:0 0 48px;width:48px;height:52px;border-radius:10px}' +
    '.cv-ev .fdate{flex:0 0 84px;padding:12px 0;border-radius:var(--radius-row,12px)}' +
    '.cv-ev :is(.date,.fdate) .m{font-family:var(--font-mono,"JetBrains Mono",ui-monospace,Menlo,monospace) !important;font-size:11px;font-weight:500;letter-spacing:.1em;text-transform:uppercase;line-height:1;color:inherit}' +
    '.cv-ev :is(.date,.fdate) b{font-family:var(--font-display,"Bricolage Grotesque",Figtree,system-ui,sans-serif) !important;font-weight:600;line-height:1;letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:inherit}' +
    '.cv-ev .date b{font-size:20px}.cv-ev .fdate b{font-size:32px}' +
    '.cv-ev .sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}' +
    '.cv-ev .card .title,.cv-ev .mtitle{margin:0;font-family:var(--font-display,"Bricolage Grotesque",Figtree,system-ui,sans-serif) !important;font-size:15.5px !important;line-height:1.3;font-weight:600;letter-spacing:-.01em;color:var(--n-900,#C2410C);overflow-wrap:anywhere}' +
    '.cv-ev a.mtitle{text-decoration:none}.cv-ev a.mtitle:hover{text-decoration:underline}' +
    '.cv-ev .meta{font-size:13px;line-height:1.45;color:var(--n-600,#5F5C55)}' +
    '.cv-ev .host{display:flex;align-items:center;gap:8px;min-width:0;font-size:13px;line-height:1.45;color:var(--n-600,#5F5C55)}.cv-ev .host b{font-weight:500;color:var(--n-800,#1E2A24)}.cv-ev .host > span:last-child{min-width:0;overflow-wrap:anywhere}' +
    '.cv-ev .hav{flex:0 0 24px;width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;background:var(--n-150,#EFE8DB) !important;color:var(--n-700,#3F443E) !important}' +
    '.cv-ev .desc{margin:0;font-size:13px;line-height:1.45;color:var(--n-600,#5F5C55);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;max-width:65ch}' +
    '.cv-ev .tags{display:flex;flex-wrap:wrap;gap:6px}' +
    '.cv-ev .tag,.cv-ev .tag.src,.cv-ev .tag.you,.cv-ev .tag.stu{padding:3px 9px;border-radius:var(--radius-tag,6px);background:var(--n-100,#F4EFE6);color:var(--n-700,#3F443E);font-size:12px;font-weight:500;line-height:1.4}' +
    // actions: one primary (forest), one outline toggle; quiet link-style secondary row under a hairline
    '.cv-ev .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto}' +
    '.cv-ev .acts a,.cv-ev .acts button{min-height:36px;display:inline-flex;align-items:center;padding:0 14px;border-radius:var(--radius-button,8px);font-size:13px;font-weight:600;text-decoration:none;transition:background-color var(--dur,160ms) ease-out,border-color var(--dur,160ms) ease-out,color var(--dur,160ms) ease-out,transform var(--dur,160ms) ease-out}' +
    '.cv-ev .acts a{background:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5) !important;box-shadow:var(--shadow-button,inset 0 1px 0 rgba(255,255,255,.1),0 1px 2px rgba(15,46,35,.22))}.cv-ev .acts a:hover{background:var(--n-950,#0A1F18) !important}' +
    '.cv-ev .acts button{background:var(--surface,#FFFDF9);border:1px solid var(--n-300,#DDD6CA);color:var(--n-900,#0F2E23)}.cv-ev .acts button:hover{background:var(--n-100,#F4EFE6)}' +
    '.cv-ev .acts button.plan[aria-pressed=true]{background:var(--n-100,#F4EFE6);border-color:var(--n-900,#0F2E23);color:var(--n-900,#0F2E23)}' +
    '.cv-ev .acts2{display:flex;flex-wrap:wrap;align-items:center;gap:0 14px;padding-top:6px;border-top:1px solid var(--n-200,#EAE6DF)}' +
    '.cv-ev .acts2 a,.cv-ev .acts2 button{min-height:36px;display:inline-flex;align-items:center;padding:0;border:0;background:none;font:inherit;font-size:13px;font-weight:500;color:var(--n-900,#0F2E23);text-decoration:underline;text-decoration-color:var(--n-300,#DDD6CA);text-underline-offset:3px;cursor:pointer;transition:color var(--dur,160ms) ease-out,text-decoration-color var(--dur,160ms) ease-out,transform var(--dur,160ms) ease-out}' +
    '.cv-ev .acts2 a:hover,.cv-ev .acts2 button:hover{text-decoration-color:currentColor}' +
    '.cv-ev .mini .acts2{margin-top:auto}' +
    // featured card
    '.cv-ev .feature{display:flex;gap:16px;align-items:flex-start;padding:16px}' +
    '.cv-ev .fbody{flex:1;min-width:0;display:flex;flex-direction:column;gap:10px}' +
    '.cv-ev .kicker{font-family:var(--font-mono,"JetBrains Mono",ui-monospace,Menlo,monospace) !important;font-size:11px;font-weight:500;letter-spacing:.1em;text-transform:uppercase;color:var(--accent-strong,#B45309)}' +
    '.cv-ev .ftitle{font-family:var(--font-display,"Bricolage Grotesque",Figtree,system-ui,sans-serif) !important;font-size:18px;font-weight:600;line-height:1.3;letter-spacing:-.022em;color:var(--n-900,#C2410C);text-decoration:none;overflow-wrap:anywhere}.cv-ev a.ftitle:hover{text-decoration:underline}' +
    '.cv-ev .feature .acts{margin-top:0}' +
    '.cv-ev .mdate{font-family:var(--font-mono,"JetBrains Mono",ui-monospace,Menlo,monospace) !important;font-size:11px;font-weight:500;letter-spacing:.1em;text-transform:uppercase;color:var(--n-500,#8E897F);font-variant-numeric:tabular-nums}' +
    '@container (max-width:560px){.cv-ev .feature{flex-direction:column}.cv-ev .fdate{flex:0 0 auto;flex-direction:row;gap:8px;padding:8px 12px}.cv-ev .fdate b{font-size:20px}}' +
    // list / calendar toggle: segmented pills on an n-100 track
    '.cv-ev .viewbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}' +
    '.cv-ev .seg{display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:var(--n-100,#F4EFE6)}' +
    '.cv-ev .seg button{min-height:32px;padding:0 14px;border:0;border-radius:999px;background:transparent;color:var(--n-700,#3F443E);font:inherit;font-size:13px;font-weight:600;cursor:pointer;transition:background-color var(--dur,160ms) ease-out,color var(--dur,160ms) ease-out,transform var(--dur,160ms) ease-out}' +
    '.cv-ev .seg button:hover{background:var(--n-150,#EFE8DB)}' +
    '.cv-ev .seg button[aria-pressed=true]{background:var(--n-900,#0F2E23)!important;color:var(--n-50,#FAF8F5)!important}.cv-ev .seg button[aria-pressed=true]:hover{background:var(--n-950,#0A1F18)!important}' +
    '.cv-ev .cnt{font-family:var(--font-mono,"JetBrains Mono",ui-monospace,Menlo,monospace) !important;font-size:11px;font-weight:500;letter-spacing:.1em;text-transform:uppercase;color:var(--n-500,#8E897F);font-variant-numeric:tabular-nums}' +
    // calendar: month grid, Sun-Sat; compact agenda in narrow containers
    '.cv-ev .cal{display:flex;flex-direction:column;gap:12px}' +
    '.cv-ev .calnav{display:flex;align-items:center;gap:8px}' +
    '.cv-ev .calnav h3{flex:1;margin:0;font-family:var(--font-display,"Bricolage Grotesque",Figtree,system-ui,sans-serif) !important;font-size:18px !important;line-height:1.3;font-weight:600;color:var(--n-900,#C2410C);font-variant-numeric:tabular-nums}' +
    '.cv-ev .calnav button{min-width:36px;min-height:36px;padding:0 12px;border:1px solid var(--n-300,#DDD6CA);border-radius:var(--radius-button,8px);background:var(--surface,#FFFDF9);color:var(--n-900,#0F2E23);font:inherit;font-size:13px;font-weight:600;cursor:pointer;transition:background-color var(--dur,160ms) ease-out,border-color var(--dur,160ms) ease-out,transform var(--dur,160ms) ease-out}' +
    '.cv-ev .calnav button:hover:not(:disabled){background:var(--n-100,#F4EFE6)}.cv-ev .calnav button:disabled{opacity:.5;cursor:not-allowed}' +
    '.cv-ev .calgrid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}' +
    '.cv-ev .calwd{padding:0 4px 2px;font-family:var(--font-mono,"JetBrains Mono",ui-monospace,Menlo,monospace) !important;font-size:11px;font-weight:500;letter-spacing:.1em;text-transform:uppercase;color:var(--n-500,#8E897F)}' +
    '.cv-ev .cal-cell{min-width:0;min-height:96px;display:flex;flex-direction:column;align-items:stretch;gap:4px;padding:8px;border:1px solid var(--n-200,#EAE6DF);border-radius:10px;background:var(--n-50,#FAF8F5);color:var(--n-500,#8E897F);font:inherit;text-align:left;box-sizing:border-box}' +
    '.cv-ev .cal-cell.out{border-color:transparent;background:none}' +
    '.cv-ev button.cal-cell{background:var(--surface,#FFFDF9);color:var(--n-800,#1E2A24);cursor:pointer;transition:background-color var(--dur,160ms) ease-out,border-color var(--dur,160ms) ease-out,color var(--dur,160ms) ease-out,transform var(--dur,160ms) ease-out}' +
    '.cv-ev button.cal-cell:hover{background:var(--n-100,#F4EFE6);border-color:var(--n-300,#DDD6CA)}' +
    '.cv-ev button.cal-cell[aria-pressed=true]{background:var(--n-900,#0F2E23);border-color:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5)}' +
    '.cv-ev .cal-num{font-size:12px;font-weight:600;line-height:1.4;font-variant-numeric:tabular-nums}' +
    '.cv-ev .cal-cell.today .cal-num{display:inline-flex;align-self:flex-start;padding:0 2px;box-shadow:inset 0 -2px 0 var(--accent,#D97706)}' +
    '.cv-ev .cal-ev{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12px;font-weight:500;line-height:1.4}' +
    '.cv-ev .cal-more{font-size:12px;font-weight:400;line-height:1.4;color:var(--n-600,#5F5C55)}.cv-ev [aria-pressed=true] .cal-more{color:inherit}' +
    '.cv-ev .cal-agenda{display:none;margin:0;padding:0;list-style:none;flex-direction:column;gap:8px}' +
    '.cv-ev .agday{width:100%;display:flex;align-items:flex-start;gap:12px;padding:12px;border:1px solid var(--n-200,#EAE6DF);border-radius:var(--radius-row,12px);background:var(--surface,#FFFDF9);color:var(--n-800,#1E2A24);font:inherit;text-align:left;cursor:pointer;transition:background-color var(--dur,160ms) ease-out,border-color var(--dur,160ms) ease-out,transform var(--dur,160ms) ease-out}' +
    '.cv-ev .agday:hover{background:var(--n-100,#F4EFE6)}.cv-ev .agday[aria-pressed=true]{border-color:var(--n-900,#0F2E23);box-shadow:inset 3px 0 0 var(--n-900,#0F2E23)}' +
    '.cv-ev .agday > span:last-child{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}' +
    '@container (max-width:560px){.cv-ev .calgrid{display:none}.cv-ev .cal-agenda{display:flex}}' +
    '.cv-ev .calday{display:flex;flex-direction:column;gap:12px;padding-top:16px;border-top:1px solid var(--n-200,#EAE6DF)}' +
    '.cv-ev .calhead{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}.cv-ev .calhead .linkbtn{min-height:36px;color:var(--n-900,#0F2E23);font-weight:500;text-decoration-color:var(--n-300,#DDD6CA);text-underline-offset:3px}.cv-ev .calhead .linkbtn:hover{text-decoration-color:currentColor}' +
    '@media (prefers-reduced-motion:reduce){.cv-ev *{transition:none !important}.cv-ev :is(.card,.mini,.feature):hover{transform:none}}' +
    '@media (max-width:560px){.cv-ev .grid2{grid-template-columns:1fr}.cv-ev .acts a,.cv-ev .acts button,.cv-ev .acts2 a,.cv-ev .acts2 button{min-height:44px}}';

  // ---------- state ----------
  var S = {
    host: null, root: null, db: null, user: null, uid: null, canPost: null,
    school: '', country: '', major: '', field: '', orgs: [], hobbies: [], userPicked: false, geo: '', geoNote: '', forMeOnly: false, state: '', city: '', cityText: '', checked: {}, suggOpen: false, suggIdx: -1, q: '', range: '14', tag: '', src: '', etype: '', group: '', showBreak: false, forYou: false, freeOnly: false, savedOnly: false,
    events: [], community: [], loading: true, dbMissing: false, meta: null, showForm: false, formErr: '', posting: false, unsubs: [],
    saved: store('caravan.events.saved') || {},
    view: store('caravan.events.view') === 'calendar' ? 'calendar' : 'list', calMonth: '', calDay: '', formeTop: ''
  };

  function slug(n) { return n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  // The view is a state, then a city in it, then the colleges the student ticks (any college in the state).
  function checkedSchools() { return S.state ? schoolsInState(S.state).filter(function (c) { return S.checked[c.name]; }) : []; }
  function chosenSchool() { var l = checkedSchools(); return l.length === 1 ? l[0] : null; }
  function setState(st) { S.state = st; S.city = ''; S.cityText = ''; S.checked = {}; schoolsInState(st).forEach(function (c) { S.checked[c.name] = true; }); S.group = ''; }
  function setCity(city) {
    S.state = stateOf(city); S.city = city; S.cityText = cityName(city); S.checked = {};
    schoolsIn(city).forEach(function (c) { S.checked[c.name] = true; }); S.group = ''; S.suggOpen = false; S.suggIdx = -1;
  }
  function scope() {
    var list = checkedSchools(); if (!list.length) return null;
    var cities = []; list.forEach(function (c) { if (cities.indexOf(c.city) < 0) cities.push(c.city); });
    var place = cities.length === 1 ? cities[0] : STATE_NAMES[S.state];
    return { city: place, cities: cities, schools: list, names: list.map(function (c) { return c.name; }), label: list.length === 1 ? list[0].short : place };
  }

  function allEvents() {
    var sc = scope();
    var now = Date.now(), until = (S.range === 'all' || S.range === 'today' || S.range === 'weekend') ? Infinity : now + Number(S.range) * 864e5;
    var reg = regionOf(S.country);
    var q = S.q.trim().toLowerCase();
    var seen = {};
    var list = S.events.concat(S.community).filter(function (e) {
      if (!e || !e.title || !e.start) return false;
      if (seen[e.id]) return false; seen[e.id] = 1;
      if (!sc || !e.schools || !e.schools.some(function (n) { return sc.names.indexOf(n) >= 0; })) return false;
      var t = Date.parse(e.end || e.start); if (isNaN(t) || t < now - 3 * 3600e3) return false;
      if (Date.parse(e.start) > until) return false;
      if (S.tag && (!e.tags || e.tags.indexOf(S.tag) < 0)) return false;
      if (S.src && (S.src === 'Student orgs' ? String(e.source).indexOf('Student orgs') !== 0 : e.source !== S.src)) return false;
      if (S.etype && (!e.event_types || e.event_types.indexOf(S.etype) < 0)) return false;
      if (S.group && e.host !== S.group) return false;
      if (S.freeOnly && e.free !== true) return false;
      if (S.freeFood && !freeFood(e)) return false;
      if (S.intl && !intlFriendly(e)) return false;
      if ((S.range === 'today' || S.range === 'weekend') && !inDays(e, S.range)) return false;
      if (S.forYou && !homeHit(e) && !(reg && e.regions && e.regions.indexOf(reg) >= 0) && !(e.tags && e.tags.indexOf('international') >= 0)) return false;
      if (S.savedOnly && !S.saved[e.id]) return false;
      if (S.forMeOnly && relevance(e).score < 3) return false;
      if (q && (e.title + ' ' + (e.description || '') + ' ' + (e.venue || '') + ' ' + (e.source_name || '') + ' ' + (e.host || '') + ' ' + orgLabel(e.host) + ' ' + (e.event_types || []).join(' ') + ' ' + (e.tags || []).join(' ')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    list.sort(function (a, b) { return Date.parse(a.start) - Date.parse(b.start); });
    return list;
  }


  // ---------- your home community: nationality, language and cultural-festival words per country ----------
  // Used to put every event from the student's own national/cultural community at the top of the feed.
  // Religion is deliberately NOT used (an Indian student isn't necessarily Hindu, a Pakistani student isn't necessarily Muslim).
  // First word = the label shown ("From the Indian community"). Words are matched as whole words in the host, title and description.
  var COMMUNITY = {
    'India': ['Indian', 'india', 'desi', 'hindi', 'tamil', 'telugu', 'kannada', 'malayalam', 'marathi', 'gujarati', 'punjabi', 'bengali', 'odia', 'bollywood', 'bhangra', 'garba', 'dandiya', 'diwali', 'deepavali', 'holi', 'navratri', 'onam', 'pongal', 'carnatic', 'kathak', 'bharatanatyam', 'utsav'],
    'Pakistan': ['Pakistani', 'pakistan', 'urdu', 'punjabi'], 'Bangladesh': ['Bangladeshi', 'bangladesh', 'bengali', 'bangla'],
    'Nepal': ['Nepali', 'nepalese', 'nepal'], 'Sri Lanka': ['Sri Lankan', 'sri lanka', 'sinhala', 'tamil'], 'Bhutan': ['Bhutanese', 'bhutan'],
    'Maldives': ['Maldivian', 'maldives'], 'Afghanistan': ['Afghan', 'afghanistan', 'nowruz'],
    'China': ['Chinese', 'china', 'mandarin', 'lunar new year', 'mid-autumn'], 'Japan': ['Japanese', 'japan', 'anime'],
    'South Korea': ['Korean', 'korea', 'k-pop', 'kpop', 'chuseok'], 'Korea': ['Korean', 'korea', 'k-pop', 'kpop', 'chuseok'],
    'Taiwan': ['Taiwanese', 'taiwan'], 'Hong Kong': ['Hong Kong', 'hongkong', 'cantonese'], 'Macau': ['Macanese', 'macau'], 'Mongolia': ['Mongolian', 'mongolia'],
    'Vietnam': ['Vietnamese', 'vietnam', 'tết'], 'Thailand': ['Thai', 'thailand', 'songkran'], 'Indonesia': ['Indonesian', 'indonesia'],
    'Philippines': ['Filipino', 'filipina', 'filipinx', 'philippines', 'pilipino'], 'Malaysia': ['Malaysian', 'malaysia'], 'Singapore': ['Singaporean', 'singapore'],
    'Myanmar': ['Burmese', 'myanmar'], 'Cambodia': ['Cambodian', 'cambodia', 'khmer'], 'Laos': ['Lao', 'laotian', 'laos'], 'Brunei': ['Bruneian', 'brunei'], 'Timor-Leste': ['Timorese', 'timor-leste'],
    'Iran': ['Iranian', 'iran', 'persian', 'nowruz'], 'Iraq': ['Iraqi', 'iraq'], 'Saudi Arabia': ['Saudi'], 'United Arab Emirates': ['Emirati', 'uae'], 'UAE': ['Emirati', 'uae'],
    'Qatar': ['Qatari', 'qatar'], 'Kuwait': ['Kuwaiti', 'kuwait'], 'Bahrain': ['Bahraini', 'bahrain'], 'Oman': ['Omani', 'oman'], 'Yemen': ['Yemeni', 'yemen'],
    'Jordan': ['Jordanian'], 'Lebanon': ['Lebanese', 'lebanon'], 'Syria': ['Syrian', 'syria'], 'Israel': ['Israeli', 'israel'], 'Palestine': ['Palestinian', 'palestine'],
    'Turkey': ['Turkish', 'türkiye'], 'Türkiye': ['Turkish', 'türkiye'], 'Egypt': ['Egyptian', 'egypt'],
    'Nigeria': ['Nigerian', 'nigeria', 'naija'], 'Ghana': ['Ghanaian', 'ghana'], 'Kenya': ['Kenyan', 'kenya'], 'Ethiopia': ['Ethiopian', 'ethiopia', 'habesha'],
    'South Africa': ['South African'], 'Uganda': ['Ugandan', 'uganda'], 'Tanzania': ['Tanzanian', 'tanzania'], 'Rwanda': ['Rwandan', 'rwanda'],
    'Zimbabwe': ['Zimbabwean', 'zimbabwe'], 'Zambia': ['Zambian', 'zambia'], 'Cameroon': ['Cameroonian', 'cameroon'], 'Senegal': ['Senegalese', 'senegal'],
    "Côte d'Ivoire": ['Ivorian', "côte d'ivoire", 'ivory coast'], 'Ivory Coast': ['Ivorian', "côte d'ivoire", 'ivory coast'], 'Morocco': ['Moroccan', 'morocco'],
    'Algeria': ['Algerian', 'algeria'], 'Tunisia': ['Tunisian', 'tunisia'], 'Sudan': ['Sudanese', 'sudan'], 'Somalia': ['Somali', 'somalia'], 'Botswana': ['Motswana', 'botswana'],
    'Malawi': ['Malawian', 'malawi'], 'Mozambique': ['Mozambican', 'mozambique'], 'Namibia': ['Namibian', 'namibia'], 'Angola': ['Angolan', 'angola'],
    'Democratic Republic of the Congo': ['Congolese', 'congo'], 'Congo': ['Congolese', 'congo'], 'Mali': ['Malian'], 'Burkina Faso': ['Burkinabè', 'burkina faso'],
    'Niger': ['Nigerien'], 'Benin': ['Beninese', 'benin'], 'Togo': ['Togolese', 'togo'], 'Sierra Leone': ['Sierra Leonean', 'sierra leone'], 'Liberia': ['Liberian', 'liberia'],
    'Gambia': ['Gambian', 'gambia'], 'Guinea': ['Guinean'], 'Eritrea': ['Eritrean', 'eritrea', 'habesha'], 'Libya': ['Libyan', 'libya'], 'Madagascar': ['Malagasy', 'madagascar'], 'Mauritius': ['Mauritian', 'mauritius'],
    'Mexico': ['Mexican', 'méxico', 'mexico', 'folklórico', 'folklorico', 'día de los muertos', 'dia de los muertos'], 'Brazil': ['Brazilian', 'brazil', 'brasil'],
    'Argentina': ['Argentine', 'argentinian', 'argentina'], 'Colombia': ['Colombian', 'colombia', 'colombians'], 'Chile': ['Chilean'], 'Peru': ['Peruvian', 'peru'],
    'Venezuela': ['Venezuelan', 'venezuela'], 'Ecuador': ['Ecuadorian', 'ecuador'], 'Bolivia': ['Bolivian', 'bolivia'], 'Paraguay': ['Paraguayan', 'paraguay'],
    'Uruguay': ['Uruguayan', 'uruguay'], 'Guatemala': ['Guatemalan', 'guatemala'], 'Honduras': ['Honduran', 'honduras'], 'El Salvador': ['Salvadoran', 'el salvador'],
    'Nicaragua': ['Nicaraguan', 'nicaragua'], 'Costa Rica': ['Costa Rican', 'costa rica'], 'Panama': ['Panamanian', 'panama'],
    'Jamaica': ['Jamaican', 'jamaica'], 'Trinidad and Tobago': ['Trinidadian', 'trinidad', 'tobago', 'trini'], 'Haiti': ['Haitian', 'haiti'],
    'Dominican Republic': ['Dominican', 'dominican republic'], 'Cuba': ['Cuban', 'cuba'], 'Bahamas': ['Bahamian', 'bahamas'], 'Barbados': ['Barbadian', 'barbados', 'bajan'],
    'Puerto Rico': ['Puerto Rican', 'puerto rico', 'boricua'], 'Guyana': ['Guyanese', 'guyana'], 'Suriname': ['Surinamese', 'suriname'],
    'United Kingdom': ['British', 'united kingdom', 'uk'], 'UK': ['British', 'united kingdom', 'uk'], 'Germany': ['German', 'germany', 'deutsch'], 'France': ['French', 'france', 'francophone'],
    'Italy': ['Italian', 'italy'], 'Spain': ['Spanish', 'spain', 'español'], 'Portugal': ['Portuguese', 'portugal'], 'Netherlands': ['Dutch', 'netherlands'],
    'Belgium': ['Belgian', 'belgium'], 'Switzerland': ['Swiss', 'switzerland'], 'Austria': ['Austrian', 'austria'], 'Sweden': ['Swedish', 'sweden'], 'Norway': ['Norwegian', 'norway'],
    'Denmark': ['Danish', 'denmark'], 'Finland': ['Finnish', 'finland'], 'Ireland': ['Irish', 'ireland'], 'Poland': ['Polish', 'poland'], 'Greece': ['Greek', 'greece', 'hellenic'],
    'Russia': ['Russian', 'russia'], 'Ukraine': ['Ukrainian', 'ukraine'], 'Romania': ['Romanian', 'romania'], 'Czech Republic': ['Czech', 'czechia'], 'Czechia': ['Czech', 'czechia'],
    'Hungary': ['Hungarian', 'hungary'], 'Serbia': ['Serbian', 'serbia'], 'Croatia': ['Croatian', 'croatia'], 'Bulgaria': ['Bulgarian', 'bulgaria'], 'Slovakia': ['Slovak', 'slovakia'],
    'Lithuania': ['Lithuanian', 'lithuania'], 'Latvia': ['Latvian', 'latvia'], 'Estonia': ['Estonian', 'estonia'], 'Iceland': ['Icelandic', 'iceland'],
    'Canada': ['Canadian', 'canada'], 'Australia': ['Australian', 'australia'], 'New Zealand': ['New Zealand', 'kiwi', 'māori', 'maori'], 'Fiji': ['Fijian', 'fiji'],
    'Papua New Guinea': ['Papua New Guinean', 'papua new guinea'], 'Samoa': ['Samoan', 'samoa'], 'Tonga': ['Tongan', 'tonga'],
    'Albania': ['Albanian', 'albania'], 'Andorra': ['Andorran', 'andorra'], 'Antigua and Barbuda': ['Antiguan', 'barbudan', 'antigua'], 'Armenia': ['Armenian', 'armenia'],
    'Azerbaijan': ['Azerbaijani', 'azeri', 'azerbaijan'], 'Belarus': ['Belarusian', 'belarus'], 'Belize': ['Belizean', 'belize'], 'Bosnia and Herzegovina': ['Bosnian', 'herzegovinian', 'bosnia'],
    'Burundi': ['Burundian', 'burundi'], 'Cabo Verde': ['Cape Verdean', 'cabo verde', 'cape verde'], 'Central African Republic': ['Central African'], 'Chad': ['Chadian'],
    'Comoros': ['Comorian', 'comoros'], 'Côte d’Ivoire': ['Ivorian', "côte d'ivoire", 'côte d’ivoire', 'ivory coast'], 'Cyprus': ['Cypriot', 'cyprus'], 'Djibouti': ['Djiboutian', 'djibouti'],
    'Dominica': ['Dominica'], 'Equatorial Guinea': ['Equatorial Guinean', 'equatorial guinea'], 'Eswatini': ['Swazi', 'eswatini', 'swaziland'], 'Gabon': ['Gabonese', 'gabon'],
    'Georgia': ['Georgian'], 'Grenada': ['Grenadian', 'grenada'], 'Guinea-Bissau': ['Bissau-Guinean', 'guinea-bissau'], 'Kazakhstan': ['Kazakh', 'kazakhstani', 'kazakhstan'],
    'Kiribati': ['I-Kiribati', 'kiribati'], 'Kosovo': ['Kosovar', 'kosovo'], 'Kyrgyzstan': ['Kyrgyz', 'kyrgyzstan'], 'Lesotho': ['Basotho', 'lesotho'], 'Liechtenstein': ['Liechtensteiner', 'liechtenstein'],
    'Luxembourg': ['Luxembourgish', 'luxembourger', 'luxembourg'], 'Malta': ['Maltese', 'malta'], 'Marshall Islands': ['Marshallese', 'marshall islands'], 'Mauritania': ['Mauritanian', 'mauritania'],
    'Micronesia': ['Micronesian', 'micronesia'], 'Moldova': ['Moldovan', 'moldova'], 'Monaco': ['Monégasque', 'monegasque', 'monaco'], 'Montenegro': ['Montenegrin', 'montenegro'], 'Nauru': ['Nauruan', 'nauru'],
    'North Korea': ['North Korean', 'north korea'], 'North Macedonia': ['Macedonian', 'north macedonia'], 'Palau': ['Palauan', 'palau'], 'Saint Kitts and Nevis': ['Kittitian', 'nevisian', 'st. kitts', 'saint kitts'],
    'Saint Lucia': ['Saint Lucian', 'st. lucia', 'saint lucia'], 'Saint Vincent and the Grenadines': ['Vincentian', 'st. vincent', 'saint vincent'], 'San Marino': ['Sammarinese', 'san marino'],
    'São Tomé and Príncipe': ['São Toméan', 'são tomé', 'sao tome'], 'Seychelles': ['Seychellois', 'seychelles'], 'Slovenia': ['Slovenian', 'slovene', 'slovenia'], 'Solomon Islands': ['Solomon Islander', 'solomon islands'],
    'South Sudan': ['South Sudanese', 'south sudan'], 'Tajikistan': ['Tajik', 'tajikistan'], 'Turkmenistan': ['Turkmen', 'turkmenistan'], 'Tuvalu': ['Tuvaluan', 'tuvalu'],
    'Uzbekistan': ['Uzbek', 'uzbekistan'], 'Vanuatu': ['Ni-Vanuatu', 'vanuatu'], 'Vatican City': ['Vatican'],
    'United States': null   // home country of the U.S. itself: no separate "community" section
  };
  // Phrases that contain a community word but mean something else.
  var NOT_COMMUNITY = /asian pacific islander desi|apida|american indian|indian country|native american|indigenous|west indian|new mexico|jiu[- ]?jitsu|papua new guinea(?=.*guinean)|turkey trot|french fries|spanish (i{1,3}|[0-9])\b/i;
  var RELIGIOUS = /muslim|islamic|hindu|sikh|jewish|hillel|chabad|christian|buddhis|catholic|church|ministr|fellowship|shabbos|shabbat|satsang|koinonia|bible|gospel/i;   // faith groups aren't nationality groups
  var _comm = { country: null, re: null, label: '' };
  function communityRe() {
    var c = (S.country || '').trim();
    if (_comm.country === c) return _comm.re;
    _comm.country = c; _comm.re = null; _comm.label = '';
    var words = c in COMMUNITY ? COMMUNITY[c] : (c ? [c] : null);
    if (words) {
      _comm.label = words[0];
      var esc = words.map(function (w) { return w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
      _comm.re = new RegExp('(^|[^a-zÀ-ɏ])(' + esc.join('|') + ')(?=$|[^a-zÀ-ɏ])', 'i');
    }
    return _comm.re;
  }
  function communityLabel() { communityRe(); return _comm.label; }
  // 'host' when the event is run by a group from your community, 'text' when the event itself is about it, else ''.
  function homeHit(e) {
    var re = communityRe(); if (!re || !e) return '';
    var host = (e.host || '') + ' ' + orgLabel(e.host || '');
    if (re.test(host) && !NOT_COMMUNITY.test(host)) return 'host';
    var t = e.title || '';                          // the event itself is about your community (e.g. "Diwali Night")
    if (re.test(t) && !NOT_COMMUNITY.test(t)) return 'text';
    if (e.cultural_group) { var d = (e.description || '').slice(0, 400); if (re.test(d) && !NOT_COMMUNITY.test(d)) return 'text'; }
    var reg = regionOf(S.country);                  // broader groups from your region (e.g. South Asian or African student associations)
    if (reg && e.cultural_group && e.group_regions && e.group_regions.indexOf(reg) >= 0 && !RELIGIOUS.test(host + ' ' + (e.title || ''))) return 'region';
    return '';
  }
  // ---------- personal relevance: school, major, clubs, hobbies, home region ----------
  function hasMe() { return !!(S.school || S.major || S.field || S.orgs.length || S.hobbies.length || S.country); }
  function relevance(e) {
    var why = [], score = 0;
    var text = (' ' + [e.title, e.host, e.description, (e.event_types || []).join(' '), (e.tags || []).join(' ')].join(' ') + ' ').toLowerCase();
    var mine = matchSchool(S.school);
    if (mine && e.schools && e.schools.indexOf(mine.name) >= 0 && e.source !== 'Eventbrite' && e.source !== 'Meetup') { score += 2; why.push('At ' + mine.short); }
    var majorText = (S.major + ' ' + S.field).trim();
    if (majorText) {
      var hit = null;
      MAJOR_WORDS.forEach(function (m) { if (hit || !m[0].test(majorText)) return; m[1].forEach(function (w) { if (!hit && text.indexOf(w) >= 0) hit = w.trim(); }); });
      if (hit) { score += 3; why.push('Related to your major (' + (S.major || S.field) + ')'); }
    }
    S.orgs.forEach(function (o) {
      var ol = o.toLowerCase();
      if (e.host && e.host.toLowerCase().indexOf(ol.replace(/ (club|society)$/, '')) >= 0) { score += 5; why.push('Hosted by a group like yours: ' + o); return; }
      var key = ol.replace(/students? (and scholars )?association|club|society|council|government/g, '').trim();
      if (key.length > 3 && text.indexOf(key) >= 0) { score += 3; why.push('Fits your involvement: ' + o); }
    });
    S.hobbies.forEach(function (hb) {
      var ws = HOBBY_WORDS[hb] || [hb.toLowerCase()];
      if (ws.some(function (w) { return new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(text); })) { score += 2; why.push('You like ' + hb.toLowerCase()); }
    });
    var hh = homeHit(e);
    if (hh === 'host' || hh === 'text') { score += 8; why.unshift('From the ' + communityLabel() + ' community'); }
    else if (hh === 'region') { score += 4; why.unshift('From ' + REGION_LABEL[regionOf(S.country)] + ' student groups'); }
    var reg = regionOf(S.country);
    if (!hh && reg && e.regions && e.regions.indexOf(reg) >= 0) { score += 1; why.push('From your home region'); }
    return { score: score, why: why.slice(0, 3) };
  }

  // Show times in the campus's own time zone (students may be viewing from abroad).
  function tzOf(e) { var c = (e && e.city) || ''; return /, (CA|WA)$/.test(c) ? 'America/Los_Angeles' : /, (TX|IL|TN|WI|MO)$|Urbana, IL|Champaign/.test(c) ? 'America/Chicago' : 'America/New_York'; }
  function tzLabel(tz) { return tz === 'America/Chicago' ? 'CT' : tz === 'America/Los_Angeles' ? 'PT' : 'ET'; }
  // Treat a date + time typed in the form as wall-clock time on campus.
  function campusDate(dateStr, timeStr, tz) {
    var guess = new Date(dateStr + 'T' + timeStr + 'Z'); if (isNaN(guess)) return null;
    var parts = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(guess).forEach(function (x) { parts[x.type] = x.value; });
    var asIfUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
    return new Date(guess.getTime() - (asIfUtc - guess.getTime()));
  }
  function dayKey(d, tz) { return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', timeZone: tz }); }
  function fmtTime(e) {
    var d = new Date(e.start), tz = tzOf(e);
    if (e.all_day) return 'All day';
    var o = { hour: 'numeric', minute: '2-digit', timeZone: tz };
    var t = d.toLocaleTimeString([], o);
    if (e.end) { var d2 = new Date(e.end); if (!isNaN(d2) && dayKey(d2, tz) === dayKey(d, tz)) t += ' – ' + d2.toLocaleTimeString([], o); }
    return t + ' ' + tzLabel(tz);
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isDateOnly(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
  // A Date to format with the campus time zone. Date-only all-day starts become noon UTC, which is the same day in every US zone.
  function evDate(e, end) { var s = end ? e.end : e.start; return isDateOnly(s) ? new Date(s + 'T12:00:00Z') : new Date(s); }
  // {y, m, d} of a moment in a time zone.
  function ymdIn(d, tz) {
    var p = {};
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).forEach(function (x) { p[x.type] = x.value; }); }
    catch (err) { return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }; }
    return { y: +p.year, m: +p.month, d: +p.day };
  }
  function keyOf(p) { return p.y + '-' + pad2(p.m) + '-' + pad2(p.d); }
  function dayId(e) { return keyOf(ymdIn(evDate(e), tzOf(e))); }   // campus-local 'YYYY-MM-DD'
  function keyDate(k) { return new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10), 12)); }   // noon UTC: format with timeZone 'UTC'
  function addDays(k, n) { var d = keyDate(k); d.setUTCDate(d.getUTCDate() + n); return keyOf({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }); }
  function weekOf(k) { return addDays(k, -keyDate(k).getUTCDay()); }   // the Sunday that starts the week (US convention)

  // ---------- add to calendar (Google Calendar template link; downloads are blocked in the preview) ----------
  function gcalStamp(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
  function gcalUrl(e) {
    var dates;
    if (e.all_day) {
      var k0 = dayId(e), k1 = k0;
      if (e.end) { var de = evDate(e, true); if (!isNaN(de)) { var ke = keyOf(ymdIn(de, tzOf(e))); if (ke > k1) k1 = ke; } }
      dates = k0.replace(/-/g, '') + '/' + addDays(k1, 1).replace(/-/g, '');   // all-day end date is exclusive
    } else {
      var s = new Date(e.start); if (isNaN(s)) return null;
      var en = e.end ? new Date(e.end) : null;
      if (!en || isNaN(en) || en <= s) en = new Date(s.getTime() + 3600e3);   // no end time: assume 1 hour
      dates = gcalStamp(s) + '/' + gcalStamp(en);
    }
    var url = safeUrl(e.url);
    var details = [(e.description || '').trim().slice(0, 600), url ? 'Details: ' + url : ''].filter(Boolean).join('\n\n');
    var where = e.online ? 'Online' : [e.venue, e.city].filter(Boolean).join(', ');
    var q = 'action=TEMPLATE&text=' + encodeURIComponent(e.title || 'Event') + '&dates=' + dates;
    if (details) q += '&details=' + encodeURIComponent(details);
    if (where) q += '&location=' + encodeURIComponent(where);
    return 'https://calendar.google.com/calendar/render?' + q;
  }
  function calLink(e) {
    var href = gcalUrl(e); if (!href) return null;
    return el('a', { href: href, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Add ' + e.title + ' to Google Calendar (opens in a new tab)', text: 'Google Calendar' });
  }

  // ---------- student-posted events: Caravan team approval (Nov 13, 2026) ----------
  // Verified students submit an event; it's listed only after someone on the Caravan team approves it. The student sees
  // their own event with "Waiting for Caravan team review" (or "Not approved" and the reason). The team sees a review queue
  // at the top of Events with automatic flags. Website: Supabase student_events (student_event_submit / student_events_list /
  // student_events_queue / student_event_review / student_event_withdraw). Preview: submissions in community/<student>,
  // approved copies in eventapproved/<id>, rejections in eventrejected/<id> (team writes both).
  var MOD = { approved: [], mine: [], all: [], rejected: {}, queue: [], team: false, msg: '' };
  function eventFlags(ev) {
    var t = ((ev.title || '') + ' ' + (ev.description || '') + ' ' + (ev.venue || '')).toLowerCase(), f = [];
    if (/\b(alcohol|beer|wine|vodka|tequila|shots?|keg|open bar|byob|21\+|drinking)\b/.test(t)) f.push('Mentions alcohol');
    if (/\b(venmo|cash ?app|zelle|paypal|crypto|bitcoin|payment|entry fee|cover charge|tickets?)\b|\$\s?\d/.test(t)) f.push('Mentions money or payment');
    if (/\+?\d[\d\s().-]{8,}\d/.test(t)) f.push('Contains a phone number');
    if (/whatsapp|telegram|wechat|signal|dm me|text me|snapchat|@[a-z0-9_.]{3,}/.test(t)) f.push('Asks people to contact off Caravan');
    if (/\b(my (house|place|apartment|apt|room)|dorm room|house party|home address)\b/.test(t)) f.push('At a private home');
    if (!ev.url) f.push('No organizer link');
    return f;
  }
  function mergeStudent() {
    var ap = {}; MOD.approved.forEach(function (e) { ap[e.id] = 1; });
    S.community = MOD.approved.concat(MOD.mine.filter(function (e) { return !ap[e.id]; }));
    renderList(); renderQueue();
  }
  function recompute() {   // preview only
    var ap = {}; MOD.approved.forEach(function (e) { ap[e.id] = 1; });
    MOD.mine = MOD.all.filter(function (e) { return S.uid && e.owner === S.uid && !ap[e.id]; }).map(function (e) {
      return Object.assign({}, e, { status: MOD.rejected[e.id] != null ? 'rejected' : 'pending', reason: MOD.rejected[e.id] || '', mineEv: true }); });
    MOD.queue = MOD.team ? MOD.all.filter(function (e) { return !ap[e.id] && MOD.rejected[e.id] == null && Date.parse(e.end || e.start) > Date.now(); })
      .map(function (e) { return { id: e.id, event: e, flags: eventFlags(e), owner: e.owner }; }) : [];
    mergeStudent();
  }
  function loadStudentEvents() {
    var sb = sbc();
    if (sb) {
      sb.rpc('student_events_list').then(function (r) {
        if (!r || r.error) return;
        MOD.approved = []; MOD.mine = [];
        (r.data || []).forEach(function (x) {
          var e = Object.assign({}, x.event || {}, { id: 'se-' + x.id, sid: x.id, source: 'Student-posted', source_name: 'Posted by a student', status: x.status, reason: x.reason || '', mineEv: !!x.mine });
          if (x.status === 'approved') MOD.approved.push(e); else if (x.mine) MOD.mine.push(e);
        });
        mergeStudent();
      }, function () {});
      sb.rpc('places_is_team').then(function (r) { MOD.team = !!(r && !r.error && r.data === true); if (MOD.team) loadQueue(); }, function () {});
      return;
    }
    if (!S.db || window.CARAVAN_WEBSITE === true) return;
    S.unsubs.push(S.db.collection('eventapproved').limit(1000).onSnapshot(function (snap) {
      MOD.approved = snap.docs.map(function (d) { var e = thaw(d.data()) || {}; e.source = 'Student-posted'; e.source_name = 'Posted by a student'; e.status = 'approved'; return e; }).filter(function (e) { return e.id && e.title; });
      recompute();
    }, function () {}));
    S.unsubs.push(S.db.collection('eventrejected').limit(1000).onSnapshot(function (snap) {
      MOD.rejected = {}; snap.docs.forEach(function (d) { MOD.rejected[d.id] = (thaw(d.data()) || {}).reason || ''; }); recompute();
    }, function () {}));
    S.unsubs.push(S.db.collection('community').limit(1000).onSnapshot(function (snap) {
      MOD.all = []; snap.docs.forEach(function (d) { ((thaw(d.data()) || {}).events || []).forEach(function (e) { if (e && typeof e === 'object') { e.owner = d.id; e.source = 'Student-posted'; MOD.all.push(e); } }); });
      recompute();
    }, function (err) { console.error('Caravan Events error (student-posted events):', err); }));
  }
  function loadQueue() {
    var sb = sbc(); if (!sb || !MOD.team) return;
    sb.rpc('student_events_queue').then(function (r) {
      if (!r || r.error) return;
      MOD.queue = (r.data || []).map(function (x) { return { id: x.id, event: x.event || {}, flags: x.flags || [], by: x.by || '', school: x.school || '', verified: x.verified }; });
      renderQueue();
    }, function () {});
  }
  function review(item, ok) {
    var reason = '';
    if (!ok) { reason = window.prompt('Why isn’t “' + (item.event.title || 'this event') + '” approved? The student will see this.', ''); if (reason == null) return; }
    var sb = sbc();
    if (sb) { sb.rpc('student_event_review', { p_id: item.id, p_ok: ok, p_reason: reason }).then(function () { loadQueue(); loadStudentEvents(); }, function () {}); return; }
    if (!S.db) return;
    var now = new Date().toISOString();
    (ok ? S.db.doc('eventapproved/' + item.id).set(Object.assign(strip(item.event), { owner: item.owner, approvedAt: now }))
        : S.db.doc('eventrejected/' + item.id).set({ owner: item.owner, reason: reason.slice(0, 500), at: now })).catch(function () { window.alert('Couldn’t save that review. Try again.'); });
  }
  function withdraw(e) {
    if (!window.confirm('Withdraw “' + e.title + '”?')) return;
    var sb = sbc();
    if (sb && e.sid) { sb.rpc('student_event_withdraw', { p_id: e.sid }).then(function () { loadStudentEvents(); }, function () {}); return; }
    deleteMine(e.id);
  }
  function renderQueue() {
    var box = S.host && S.host.querySelector('#cv-ev-queue'); if (!box) return;
    box.textContent = '';
    if (!MOD.team || !MOD.queue.length) return;
    var sec = el('section', { class: 'calask', 'aria-label': 'Caravan team: events waiting for review' }, [
      el('b', { text: 'Caravan team · ' + MOD.queue.length + (MOD.queue.length === 1 ? ' student event' : ' student events') + ' waiting for review' }),
      el('span', { class: 'calnote', text: 'Only you and the team see this. Nothing is listed until you approve it.' })]);
    MOD.queue.forEach(function (q) {
      var e = q.event, d = Date.parse(e.start);
      sec.appendChild(el('div', { style: 'display:flex;flex-direction:column;gap:6px;padding-top:10px;border-top:1px solid var(--n-200,#EAE6DF)' }, [
        el('b', { text: e.title || '(no title)' }),
        el('span', { class: 'calnote', text: [isNaN(d) ? '' : new Date(d).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), e.online ? 'Online' : e.venue || '', (e.schools || [])[0] || q.school || '', q.by ? 'by ' + q.by + (q.verified === false ? ' (not verified)' : '') : ''].filter(Boolean).join(' · ') }),
        e.description ? el('p', { class: 'calnote', text: e.description }) : null,
        safeUrl(e.url) ? el('a', { href: safeUrl(e.url), target: '_blank', rel: 'noopener noreferrer', text: safeUrl(e.url) }) : null,
        (q.flags || []).length ? el('div', { class: 'tags' }, q.flags.map(function (f) { return el('span', { class: 'tag', text: '⚑ ' + f }); })) : el('span', { class: 'calnote', text: 'No automatic flags.' }),
        el('div', { class: 'acts2' }, [el('button', { type: 'button', text: 'Approve', onclick: function () { review(q, true); } }), el('button', { type: 'button', text: 'Don’t approve…', onclick: function () { review(q, false); } })])]));
    });
    box.appendChild(sec);
  }

  // ---------- filters added Nov 13, 2026: free food, international-friendly, today / this weekend ----------
  var FOOD_RE = /\b(free (food|pizza|lunch|dinner|breakfast|brunch|snacks?|boba|bubble tea|coffee|donuts?|tacos|bbq|meal|dessert|ice cream)|food (will be |is )?(provided|served|available)|refreshments|pizza|snacks (will be )?(provided|served)|light (bites|lunch|dinner)|catered|complimentary (food|meal|lunch|dinner|snacks))\b/i;
  function freeFood(e) {
    if (e.free === false) return false;
    var t = (e.title || '') + ' ' + (e.description || '');
    return FOOD_RE.test(t) || (e.free === true && !!(e.tags && e.tags.indexOf('food') >= 0));
  }
  var INTL_TAGS = ['international', 'cultural', 'language-exchange', 'orientation'];
  var INTL_RE = /\b(international|global|exchange students?|F-1|J-1|OPT|CPT|ISSS|OIE|OISS|ISSO|multicultural|cultural|language exchange|conversation (hour|partners?)|world|newcomers?)\b/i;
  function intlFriendly(e) {
    if (e.tags && e.tags.some(function (t) { return INTL_TAGS.indexOf(t) >= 0; })) return true;
    if (e.cultural_group || (e.regions && e.regions.length) || (e.group_regions && e.group_regions.length)) return true;
    return INTL_RE.test((e.title || '') + ' ' + (e.host || '') + ' ' + (e.description || ''));
  }
  // Campus-local day ranges: today, or this weekend (Fri–Sun; on a Saturday or Sunday, what's left of it). Multi-day events
  // count when they overlap the range.
  function inDays(e, which) {
    var tz = tzOf(e), today = keyOf(ymdIn(new Date(), tz)), first = today, last = today;
    if (which === 'weekend') {
      var dow = keyDate(today).getUTCDay();
      if (dow === 0) { first = last = today; } else if (dow === 6) { first = today; last = addDays(today, 1); }
      else { first = addDays(today, 5 - dow); last = addDays(first, 2); }
    }
    var k = dayId(e), ke = k;
    if (e.end) { var de = evDate(e, true); if (!isNaN(de)) { var x = keyOf(ymdIn(de, tz)); if (x > ke) ke = x; } }
    return k <= last && ke >= first;
  }

  // ---------- RSVP + calendar (Nov 13, 2026) ----------
  // "I'm going" puts the event in My plans, counts the student in, and adds it to their calendar. The first time, the student
  // picks Google Calendar or Apple / Outlook (.ics) and can tick "remember"; after that every RSVP adds it automatically.
  // A web page can't write into a calendar silently: Google Calendar opens in a new tab with the event filled in (one tap on
  // Save), and the .ics file opens straight in Apple Calendar or Outlook. RSVP data: website = Supabase (event_rsvps, via
  // event_rsvp_set / event_rsvp_counts); claude.ai preview = page database rsvp/<student> {events: [ids]}.
  // "Going" on Caravan doesn't register the student with the organizer; the button title says so.
  var RS = { counts: {}, mode: '', key: '', timer: 0, ask: '', note: {}, busy: false };
  S.calPref = store('caravan.events.calpref') || '';   // '' = ask, 'google', 'apple', 'none'
  function sbc() { return window.CARAVAN_WEBSITE === true && window.CaravanAuth && window.CaravanAuth.client ? window.CaravanAuth.client() : null; }
  function rsvpWant(items) {   // website: fetch counts for the events on screen (debounced; only when the set changes)
    var sb = sbc(); if (!sb) return;
    var ids = items.slice(0, 500).map(function (e) { return String(e.id); }), key = ids.join('|');
    if (key === RS.key) return; RS.key = key;
    clearTimeout(RS.timer);
    RS.timer = setTimeout(function () {
      sb.rpc('event_rsvp_counts', { p_events: ids }).then(function (r) {
        if (!r || r.error || !r.data) return;   // not signed in, or event_rsvps isn't set up yet: RSVP still works on this device
        RS.mode = 'sb'; RS.counts = Object.assign({}, RS.counts, r.data.counts || {});
        var changed = false; (r.data.mine || []).forEach(function (id) { if (!S.saved[id]) { S.saved[id] = 1; changed = true; } });
        if (changed) store('caravan.events.saved', S.saved);
        renderList();
      }, function () {});
    }, 350);
  }
  function rsvpSave(e, on) {
    var sb = sbc();
    if (sb) {
      sb.rpc('event_rsvp_set', { p_event: String(e.id), p_on: on }).then(function (r) {
        if (r && !r.error && typeof r.data === 'number') { RS.mode = 'sb'; RS.counts[e.id] = r.data; renderList(); }
      }, function () {});
      return;
    }
    if (S.db && S.uid && window.CARAVAN_WEBSITE !== true) {
      var ids = Object.keys(S.saved).slice(-300);
      S.db.doc('rsvp/' + S.uid).set({ events: ids, updated: new Date().toISOString() }).catch(function () {});
    }
  }
  function toggleGoing(e) {
    var on = !S.saved[e.id];
    if (on) S.saved[e.id] = 1; else delete S.saved[e.id];
    store('caravan.events.saved', S.saved);
    if (RS.mode) RS.counts[e.id] = Math.max(on ? 1 : 0, (RS.counts[e.id] || 0) + (on ? 1 : -1));
    delete RS.note[e.id];
    if (on) {
      if (S.calPref === 'google' || S.calPref === 'apple') addToCal(e, S.calPref);   // inside the click, so the new tab isn't blocked
      else if (S.calPref !== 'none') RS.ask = String(e.id);
    } else if (RS.ask === String(e.id)) RS.ask = '';
    rsvpSave(e, on);
    renderList();
  }
  function calSpan(e) {
    if (e.all_day) {
      var k0 = dayId(e), k1 = k0;
      if (e.end) { var de = evDate(e, true); if (!isNaN(de)) { var ke = keyOf(ymdIn(de, tzOf(e))); if (ke > k1) k1 = ke; } }
      return { allDay: true, from: k0.replace(/-/g, ''), to: addDays(k1, 1).replace(/-/g, '') };
    }
    var s = new Date(e.start); if (isNaN(s)) return null;
    var en = e.end ? new Date(e.end) : null;
    if (!en || isNaN(en) || en <= s) en = new Date(s.getTime() + 3600e3);
    return { allDay: false, from: gcalStamp(s), to: gcalStamp(en) };
  }
  function icsEsc(t) { return String(t || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1'); }
  function icsFold(line) { var out = []; while (line.length > 73) { out.push(line.slice(0, 73)); line = ' ' + line.slice(73); } out.push(line); return out.join('\r\n'); }
  function icsFor(e) {
    var sp = calSpan(e); if (!sp) return null;
    var url = safeUrl(e.url), where = e.online ? 'Online' : [e.venue, e.city].filter(Boolean).join(', ');
    var desc = [(e.description || '').trim().slice(0, 600), url ? 'Details: ' + url : '', 'Added from Caravan'].filter(Boolean).join('\n\n');
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Caravan//Events//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
      'UID:' + icsEsc(String(e.id).replace(/[^A-Za-z0-9._-]/g, '-')) + '@caravan', 'DTSTAMP:' + gcalStamp(new Date()),
      sp.allDay ? 'DTSTART;VALUE=DATE:' + sp.from : 'DTSTART:' + sp.from, sp.allDay ? 'DTEND;VALUE=DATE:' + sp.to : 'DTEND:' + sp.to,
      'SUMMARY:' + icsEsc(e.title || 'Event')];
    if (where) L.push('LOCATION:' + icsEsc(where));
    L.push('DESCRIPTION:' + icsEsc(desc));
    if (url) L.push('URL:' + url);
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(e.title || 'Event'), 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR');
    return L.map(icsFold).join('\r\n') + '\r\n';
  }
  function downloadIcs(e) {
    var ics = icsFor(e); if (!ics) return false;
    try {
      var a = document.createElement('a'), u = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
      a.href = u; a.download = (slug(e.title || 'event').slice(0, 60) || 'event') + '.ics'; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 10000);
      return true;
    } catch (x) { return false; }
  }
  function addToCal(e, kind) {
    if (kind === 'google') {
      var u = gcalUrl(e); if (u) window.open(u, '_blank', 'noopener');
      RS.note[e.id] = u ? 'Google Calendar opened in a new tab with this event filled in. Tap Save there.' : 'This event has no date Caravan can use.';
    } else if (kind === 'apple') {
      RS.note[e.id] = downloadIcs(e) ? 'Calendar file downloaded. Open it to add the event to Apple Calendar or Outlook.' : 'Couldn’t create the calendar file here. Use “Apple / Outlook” on the website.';
    }
  }
  function calAsk(e) {
    var rid = 'cv-ev-rem-' + slug(String(e.id)).slice(0, 40);
    var rem = el('input', { type: 'checkbox', id: rid, checked: true });
    function pick(k) { return function () { if (rem.checked) { S.calPref = k; store('caravan.events.calpref', k); } RS.ask = ''; if (k !== 'none') addToCal(e, k); renderList(); }; }
    return el('div', { class: 'calask', role: 'group', 'aria-label': 'Add ' + e.title + ' to your calendar' }, [
      el('b', { text: 'You’re going. Add it to your calendar?' }),
      el('div', { class: 'acts2' }, [
        el('button', { type: 'button', text: 'Google Calendar', onclick: pick('google') }),
        el('button', { type: 'button', text: 'Apple / Outlook (.ics)', onclick: pick('apple') }),
        el('button', { type: 'button', text: 'Not now', onclick: pick('none') })]),
      el('label', { for: rid, class: 'rem' }, [rem, ' Remember this, and add events automatically whenever I RSVP'])]);
  }
  function calPrefSelect() {
    var sel = el('select', { 'aria-label': 'When I RSVP, add the event to', onchange: function (ev) { S.calPref = ev.target.value; store('caravan.events.calpref', S.calPref); } },
      [['', 'Ask me each time'], ['google', 'Google Calendar'], ['apple', 'Apple Calendar / Outlook (.ics)'], ['none', 'Don’t add to a calendar']].map(function (x) { var o = el('option', { value: x[0], text: x[1] }); if (S.calPref === x[0]) o.selected = true; return o; }));
    return el('label', { class: 'calpref' }, [el('span', { text: 'When I RSVP, add to' }), sel]);
  }

  // ---------- rendering ----------
  function render() {
    if (!S.host) return;
    var cs = chosenSchool(), sc = scope();
    var reg = regionOf(S.country);
    var h = S.host; h.textContent = '';
    h.appendChild(el('style', { text: CSS }));
    var wrap = el('div', { class: 'cv-ev' });
    h.appendChild(wrap);

    wrap.appendChild(el('div', { style: 'display:flex;flex-direction:column;gap:8px' }, [
      el('h2', { text: sc ? 'Events in ' + cityName(sc.city) + (cs ? ' · ' + cs.short : '') : 'Events near campus' }),
      el('p', { class: 'lede', text: sc ? 'Upcoming events around ' + (sc.cities.length === 1 ? sc.city : sc.cities.map(cityName).join(', ') + ' (' + S.state + ')') + (window.CARAVAN_DRAWER ? ' · campus calendars, student orgs, Eventbrite and Meetup.' : ' from university calendars, student organizations, Eventbrite, Meetup and students on Caravan — for every international background, not just one.') : 'Choose a state and city to see upcoming events from university calendars, student organizations, Eventbrite, Meetup and students on Caravan.' })
    ]));

    wrap.appendChild(el('div', { id: 'cv-ev-queue' }));
    if (MOD.msg) wrap.appendChild(el('div', { class: 'note', role: 'status', text: MOD.msg }));
    wrap.appendChild(locationPicker());

    // Search and filters appear only after steps 1-3: a state, a city and at least one college.
    var nChecked = checkedSchools().length;
    var ready = !!(S.state && S.city && nChecked);
    if (!ready) {
      var next = !S.state ? 'Start with step 1: choose a state.' : !S.city ? 'Next, step 2: type and pick a city in ' + STATE_NAMES[S.state] + '.' : 'Last, step 3: tick at least one college.';
      wrap.appendChild(el('div', { class: 'note', role: 'status', text: next + ' Search, dates and filters will appear once you’ve picked a state, a city and a college.' }));
      var postRow0 = el('div', { class: 'bar', style: 'justify-content:flex-end' }, [
        el('button', { type: 'button', class: 'btn ghost', text: S.showForm ? 'Close' : '+ Post an event', onclick: function () { S.showForm = !S.showForm; S.formErr = ''; render(); } })]);
      wrap.appendChild(postRow0);
      if (S.showForm) wrap.appendChild(postForm(cs || matchSchool(S.school)));
      wrap.appendChild(el('p', { class: 'muted', text: 'Caravan lists public events and links to the original page. Details can change, so check the event page before you go. Events posted by students are listed only after the Caravan team approves them.' }));
      return;
    }
    var search = el('input', { type: 'search', placeholder: 'Search events: Diwali, language exchange, career fair…', 'aria-label': 'Search events', value: S.q,
      oninput: function (ev) { S.q = ev.target.value; renderList(); } });
    wrap.appendChild(el('div', { class: 'bar' }, [search]));

    if (S.school && !matchSchool(S.school) && !S.state) {
      wrap.appendChild(el('div', { class: 'note', text: 'Events for ' + S.school + ' are coming soon. For now you can browse the ' + CITIES.length + ' cities in ' + STATES.length + ' states Caravan covers, or post an event for your campus below.' }));
    }

    // filters
    var rangeChips = el('div', { class: 'chips', role: 'group', 'aria-label': 'When' }, [['today', 'Today'], ['weekend', 'This weekend'], ['7', 'This week'], ['14', 'Next 2 weeks'], ['31', 'This month'], ['all', 'Any time']].map(function (r) {
      return el('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.range === r[0]), text: r[1], onclick: function () { S.range = r[0]; render(); } });
    }));
    var tagSel = el('select', { 'aria-label': 'Category', onchange: function (ev) { S.tag = ev.target.value; renderList(); } },
      [el('option', { value: '', text: 'All categories' })].concat(TAGS.map(function (t) { var o = el('option', { value: t[0], text: t[1] }); if (S.tag === t[0]) o.selected = true; return o; })));
    var srcSel = el('select', { 'aria-label': 'Source', onchange: function (ev) { S.src = ev.target.value; renderList(); } },
      [['', 'All sources'], ['University calendar', 'University calendars'], ['Student orgs', 'Student organizations'], ['Eventbrite', 'Eventbrite'], ['Meetup', 'Meetup'], ['Partiful', 'Partiful'], ['Student-posted', 'Posted by students']].map(function (x) { var o = el('option', { value: x[0], text: x[1] }); if (S.src === x[0]) o.selected = true; return o; }));
    // "From the Indian community" when the student's country is known; otherwise the region / international fallback.
    var comm = communityLabel();
    var toggles = el('div', { class: 'chips' }, [
      el('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.forYou), text: comm ? 'From the ' + comm + ' community' : reg ? 'From your community · ' + REGION_LABEL[reg] : 'International & cultural', onclick: function () { S.forYou = !S.forYou; render(); } }),
      hasMe() ? el('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.forMeOnly), text: '★ Picked for you', onclick: function () { S.forMeOnly = !S.forMeOnly; render(); } }) : null,
      el('button', { type: 'button', class: 'chip', 'aria-pressed': String(!!S.intl), text: 'International-friendly', onclick: function () { S.intl = !S.intl; render(); } }),
      el('button', { type: 'button', class: 'chip', 'aria-pressed': String(!!S.freeFood), text: 'Free food', onclick: function () { S.freeFood = !S.freeFood; render(); } }),
      el('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.freeOnly), text: 'Free', onclick: function () { S.freeOnly = !S.freeOnly; render(); } }),
      el('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.savedOnly), text: '✓ Going', onclick: function () { S.savedOnly = !S.savedOnly; render(); } })
    ]);
    wrap.appendChild(el('div', { style: 'display:flex;flex-direction:column;gap:10px' }, [rangeChips, el('div', { class: 'bar' }, [tagSel, srcSel, calPrefSelect()]), toggles]));
    wrap.appendChild(el('div', { id: 'cv-ev-forme' }));   // "Picked for you" sits under the search and filters (Raj, Nov 6, 2026)

    // post an event
    var postRow = el('div', { class: 'bar', style: 'justify-content:space-between' }, [
      el('span', { class: 'muted', id: 'cv-ev-fresh' }),
      el('button', { type: 'button', class: 'btn ghost', text: S.showForm ? 'Close' : '+ Post an event', onclick: function () { S.showForm = !S.showForm; S.formErr = ''; render(); } })
    ]);
    wrap.appendChild(postRow);
    if (S.showForm) wrap.appendChild(postForm(cs || (sc && sc.schools[0]) || matchSchool(S.school)));

    wrap.appendChild(el('div', { id: 'cv-ev-break' }));
    // List / Calendar: segmented pills (selected = forest fill, cream text)
    var seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'View', 'data-nx-skip': '' }, [['list', 'List'], ['calendar', 'Calendar']].map(function (v) {
      return el('button', { type: 'button', 'data-view': v[0], 'aria-pressed': String(S.view === v[0]), text: v[1], onclick: function () {
        if (S.view === v[0]) return;
        S.view = v[0]; store('caravan.events.view', S.view);
        [].forEach.call(seg.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === S.view)); });
        renderList();
      } });
    }));
    wrap.appendChild(el('div', { class: 'viewbar' }, [seg, el('span', { class: 'cnt', id: 'cv-ev-count', 'aria-live': 'polite' })]));
    var list = el('div', { id: 'cv-ev-list', class: 'cq', style: 'display:flex;flex-direction:column;gap:16px' });
    wrap.appendChild(list);
    wrap.appendChild(el('p', { class: 'muted', text: 'Caravan lists public events and links to the original page. Details can change, so check the event page before you go. Events posted by students are listed only after the Caravan team approves them.' }));
    renderList();
    renderQueue();
  }

  // Step 1 state, step 2 city (type-ahead), step 3 tick colleges in the state.
  function locationPicker() {
    var box = el('section', { class: 'loc', 'aria-label': 'Where' });
    var stSel = el('select', { id: 'cv-ev-state', onchange: function (ev) { S.userPicked = true; if (ev.target.value) setState(ev.target.value); else { S.state = ''; S.city = ''; S.cityText = ''; S.checked = {}; } subscribe(); render(); } },
      [el('option', { value: '', text: 'All states' })].concat(STATES.map(function (st) {
        var n = schoolsInState(st).length;
        var o = el('option', { value: st, text: STATE_NAMES[st] + ' (' + n + (n === 1 ? ' college)' : ' colleges)') }); if (S.state === st) o.selected = true; return o;
      })));
    var input = el('input', { type: 'text', id: 'cv-ev-city', role: 'combobox', autocomplete: 'off', 'aria-autocomplete': 'list', 'aria-controls': 'cv-ev-sugg', 'aria-expanded': 'false',
      placeholder: S.state ? 'Start typing a city in ' + STATE_NAMES[S.state] : 'Start typing a city, e.g. Atlanta', value: S.cityText });
    var sugg = el('ul', { id: 'cv-ev-sugg', class: 'sugg', role: 'listbox', 'aria-label': 'Matching cities', hidden: true });
    function choose(c) { S.userPicked = true; setCity(c); subscribe(); render(); var i = S.host.querySelector('#cv-ev-city'); if (i) i.focus(); }
    function draw() {
      var list = matchCities(S.cityText, S.state);
      sugg.textContent = '';
      var show = S.suggOpen && (S.cityText.trim() !== cityName(S.city) || !S.city);
      if (!show) { sugg.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); return list; }
      if (!list.length) sugg.appendChild(el('li', { role: 'option', 'aria-disabled': 'true', text: 'No Caravan events for “' + S.cityText.trim() + '” yet' + (S.state ? ' in ' + STATE_NAMES[S.state] : '') + '.' }));
      list.forEach(function (c, i) {
        var li = el('li', { role: 'option', id: 'cv-ev-sugg-' + i, 'aria-selected': String(i === S.suggIdx) }, [cityName(c) + ', ' + STATE_NAMES[stateOf(c)], el('small', { text: schoolsIn(c).map(function (x) { return x.short; }).join(' · ') })]);
        li.addEventListener('mousedown', function (e) { e.preventDefault(); choose(c); });
        sugg.appendChild(li);
      });
      sugg.hidden = false; input.setAttribute('aria-expanded', 'true');
      if (S.suggIdx >= 0) input.setAttribute('aria-activedescendant', 'cv-ev-sugg-' + S.suggIdx); else input.removeAttribute('aria-activedescendant');
      return list;
    }
    input.addEventListener('input', function () { S.cityText = input.value; S.suggOpen = true; S.suggIdx = -1; draw(); });
    input.addEventListener('focus', function () { S.suggOpen = true; draw(); });
    input.addEventListener('blur', function () { setTimeout(function () { S.suggOpen = false; S.suggIdx = -1; if (!S.cityText.trim() && S.city) { S.city = ''; render(); return; } draw(); }, 120); });
    input.addEventListener('keydown', function (e) {
      var list = matchCities(S.cityText, S.state);
      if (e.key === 'ArrowDown') { e.preventDefault(); S.suggOpen = true; S.suggIdx = Math.min(list.length - 1, S.suggIdx + 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); S.suggIdx = Math.max(-1, S.suggIdx - 1); draw(); }
      else if (e.key === 'Enter') { var c = list[S.suggIdx >= 0 ? S.suggIdx : 0]; if (c && S.cityText.trim()) { e.preventDefault(); choose(c); } }
      else if (e.key === 'Escape') { S.suggOpen = false; draw(); }
    });
    draw();
    box.appendChild(el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between' }, [
      el('span', { class: 'muted', role: 'status', text: S.geoNote || (S.geo === 'denied' ? 'Location is off — showing your school’s area.' : '') }),
      navigator.geolocation && S.geo !== 'blocked' && !geoBlocked() ? el('button', { type: 'button', class: 'linkbtn', text: '📍 Use my location', onclick: function () { locate(true); } }) : null
    ]));
    box.appendChild(el('div', { class: 'row' }, [
      el('div', null, [el('label', { class: 'h', for: 'cv-ev-state', text: '1. State' }), stSel]),
      el('div', null, [el('label', { class: 'h', for: 'cv-ev-city', text: '2. City' }), el('div', { class: 'combo' }, [input, sugg])])
    ]));
    if (S.state) {
      var all = schoolsInState(S.state), n = checkedSchools().length;
      var checks = el('div', { class: 'checks' }, all.map(function (c) {
        var on = !!S.checked[c.name];
        var cb = el('input', { type: 'checkbox', checked: on, onchange: function (ev) { S.checked[c.name] = ev.target.checked; S.group = ''; S.etype = ''; subscribe(); render(); } });
        var inCity = S.city && c.city === S.city;
        return el('label', { class: on ? 'on' : null }, [cb, el('span', null, [c.name, el('small', { text: c.city + (inCity ? ' · in your city' : '') })])]);
      }));
      box.appendChild(el('div', null, [
        el('div', { class: 'bar', style: 'justify-content:space-between;margin-bottom:8px' }, [
          el('span', { class: 'h', style: 'font-size:14px;font-weight:600', text: '3. Colleges in ' + STATE_NAMES[S.state] + ' · ' + n + ' of ' + all.length + ' selected' }),
          el('span', null, [
            el('button', { type: 'button', class: 'linkbtn', text: 'Select all', onclick: function () { all.forEach(function (c) { S.checked[c.name] = true; }); subscribe(); render(); } }),
            ' ',
            el('button', { type: 'button', class: 'linkbtn', text: 'Clear', onclick: function () { S.checked = {}; subscribe(); render(); } })
          ])
        ]),
        checks,
        el('p', { class: 'muted', style: 'margin:8px 0 0', text: 'Colleges in the city you choose are ticked for you. Tick any other college in ' + STATE_NAMES[S.state] + ' to add its events.' })
      ]));
    }
    return box;
  }

  // Breakdown of the school's student-organization events by event type and by cultural group.
  function renderBreak() {
    var box = S.host && S.host.querySelector('#cv-ev-break'); if (!box) return;
    box.textContent = '';
    if (!scope()) return;
    var keep = { etype: S.etype, group: S.group }; S.etype = ''; S.group = '';
    var base = allEvents(); S.etype = keep.etype; S.group = keep.group;
    var types = {}, groups = {}, reg = regionOf(S.country);
    base.forEach(function (e) {
      (e.event_types || []).forEach(function (t) { types[t] = (types[t] || 0) + 1; });
      if (e.cultural_group && e.host) { var g = groups[e.host] || (groups[e.host] = { n: 0, regions: e.group_regions || [] }); g.n++; }
    });
    // Only types and groups with at least 5 events are offered (a selected one stays so it can be cleared).
    var MIN = 5;
    var tkeys = Object.keys(types).filter(function (t) { return (types[t] >= MIN && !/^\*/.test(t)) || S.etype === t; })   // '*Atlanta Campus' etc. are campus locations, not types
     .sort(function (a, b) { return types[b] - types[a]; });
    var gkeys = Object.keys(groups).filter(function (g) { return groups[g].n >= MIN || S.group === g; }).sort(function (a, b) {
      var ha = homeHit({ host: a }) === 'host' ? 0 : 1, hb = homeHit({ host: b }) === 'host' ? 0 : 1;
      if (ha !== hb) return ha - hb;
      var ma = reg && groups[a].regions.indexOf(reg) >= 0 ? 0 : 1, mb = reg && groups[b].regions.indexOf(reg) >= 0 ? 0 : 1;
      return ma - mb || groups[b].n - groups[a].n || a.localeCompare(b);
    });
    if (!tkeys.length && !gkeys.length) return;
    var head = el('button', { type: 'button', class: 'chip', 'aria-expanded': String(S.showBreak), text: (S.showBreak ? 'Hide' : 'Show') + ' breakdown: event types and cultural groups', onclick: function () { S.showBreak = !S.showBreak; renderBreak(); } });
    var panel = el('div', { class: 'form', style: 'gap:12px' });
    box.appendChild(el('div', { style: 'display:flex;flex-direction:column;gap:10px' }, [head, S.showBreak ? panel : null]));
    if (!S.showBreak) return;
    function chip(label, n, on, fn, hi) { return el('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), style: hi && !on ? 'border-color:#D97706' : null, text: label + ' · ' + n, onclick: fn }); }
    if (tkeys.length) {
      panel.appendChild(el('strong', { text: 'Student organization events by type' }));
      panel.appendChild(el('div', { class: 'chips' }, tkeys.map(function (t) { return chip(t, types[t], S.etype === t, function () { S.etype = S.etype === t ? '' : t; renderList(); }); })));
    }
    if (gkeys.length) {
      panel.appendChild(el('strong', { text: 'Cultural and identity groups hosting events' }));
      panel.appendChild(el('span', { class: 'muted', text: 'Groups are identified from the host organization’s name' + (reg ? '; groups from your region are listed first.' : '.') + ' Only types and groups with 5 or more events are shown.' }));
      panel.appendChild(el('div', { class: 'chips' }, gkeys.map(function (g) {
        var hi = reg && groups[g].regions.indexOf(reg) >= 0;
        return chip(orgLabel(g), groups[g].n, S.group === g, function () { S.group = S.group === g ? '' : g; renderList(); }, hi);
      })));
    }
    if (S.etype || S.group) panel.appendChild(el('div', { class: 'bar' }, [el('button', { type: 'button', class: 'btn ghost', text: 'Clear type and group', onclick: function () { S.etype = ''; S.group = ''; renderList(); } })]));
  }

  function renderForMe() {
    var box = S.host && S.host.querySelector('#cv-ev-forme'); if (!box) return;
    box.textContent = ''; S.formeTop = '';
    if (!hasMe() || S.loading || !scope()) return;
    var keep = S.forMeOnly; S.forMeOnly = false;
    var pool = allEvents(); S.forMeOnly = keep;
    var scored = pool.map(function (e) { return { e: e, r: relevance(e) }; }).filter(function (x) { return x.r.score >= 3; });
    if (!scored.length) return;
    scored.sort(function (a, b) { return b.r.score - a.r.score || Date.parse(a.e.start) - Date.parse(b.e.start); });
    var bits = [S.school && matchSchool(S.school) ? matchSchool(S.school).short : '', S.major || S.field, S.orgs.slice(0, 2).join(', '), S.hobbies.slice(0, 2).join(', ').toLowerCase()].filter(Boolean);
    var sec = el('section', { class: 'forme cq', 'aria-labelledby': 'cv-ev-forme-h' }, [
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;justify-content:space-between;align-items:baseline' }, [
        el('h3', { class: 'sec', id: 'cv-ev-forme-h', text: 'Picked for you' }),
        el('span', { class: 'muted', text: scored.length + ' events match ' + (bits.join(' · ') || 'your profile') + ' · update these in My profile' })])
    ]);
    var top = scored[0]; S.formeTop = String(top.e.id);
    sec.appendChild(featureCard(top.e, 'Our top pick for you', top.r.why));
    var grid = el('div', { class: 'evgrid' });
    scored.slice(1, 9).forEach(function (x) {
      var e = x.e, url = safeUrl(e.url), d = evDate(e);
      grid.appendChild(el('article', { class: 'mini' }, [
        el('span', { class: 'mdate', text: d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone: tzOf(e) }) + ' · ' + fmtTime(e) }),
        url ? el('a', { class: 'mtitle', href: url, target: '_blank', rel: 'noopener noreferrer', text: e.title }) : el('span', { class: 'mtitle', text: e.title }),
        hostLine(e),
        el('div', { class: 'tags' }, x.r.why.map(function (w) { return el('span', { class: 'tag you', text: w }); })),
        secondaryActs(e, url)
      ]));
    });
    if (grid.children.length) sec.appendChild(grid);
    box.appendChild(sec);
  }

  // Week heading for the matrix: "This week", "Next week", "Week of Nov 22".
  function weekLabel(wk, thisWk) {
    if (wk === thisWk) return 'This week';
    if (wk === addDays(thisWk, 7)) return 'Next week';
    return 'Week of ' + keyDate(wk).toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  function nEvents(n) { return n + (n === 1 ? ' event' : ' events'); }
  // A run of events grouped by week: a mono label spanning the grid, then a 4-column matrix of cards.
  function weekGroups(parent, evs, reg) {
    var thisWk = weekOf(keyOf(ymdIn(new Date(), evs.length ? tzOf(evs[0]) : 'America/New_York'))), groups = [], by = {};
    evs.forEach(function (e) { var w = weekOf(dayId(e)); if (!by[w]) { by[w] = []; groups.push(w); } by[w].push(e); });
    groups.forEach(function (w) {
      parent.appendChild(el('h3', { class: 'day', text: weekLabel(w, thisWk) + ' · ' + nEvents(by[w].length) }));
      parent.appendChild(el('div', { class: 'evgrid' }, by[w].map(function (e) { return card(e, reg); })));
    });
  }

  function renderList() {
    renderBreak();
    renderForMe();
    var list = S.host && S.host.querySelector('#cv-ev-list'); if (!list) return;
    var fresh = S.host.querySelector('#cv-ev-fresh');
    if (fresh) fresh.textContent = S.meta && S.meta.updated ? 'Updated ' + new Date(S.meta.updated).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    var cnt = S.host.querySelector('#cv-ev-count');
    function setCnt(t) { if (cnt && cnt.textContent !== t) cnt.textContent = t; }   // only touch the live region when the count changes
    // keep keyboard focus on a calendar control across re-renders (live data can re-render at any time)
    var act = document.activeElement, refocus = act && list.contains(act) ? (act.getAttribute('data-day') ? '[data-day="' + act.getAttribute('data-day') + '"]' : act.getAttribute('data-cal') ? '[data-cal="' + act.getAttribute('data-cal') + '"]' : '') : '';
    list.textContent = '';
    if (S.dbMissing || S.loading || !scope()) setCnt('');
    var retry = function (fn) { return el('button', { type: 'button', style: 'min-height: 36px; margin-top: 10px; padding: 0 14px; border: 1px solid currentColor; border-radius: 10px; background: transparent; color: inherit; font: inherit; font-weight: 600; cursor: pointer', text: 'Try again', onclick: fn }); };
    if (S.dbMissing) { list.appendChild(el('div', { class: 'empty', role: 'alert' }, [el('div', { text: 'Events couldn’t connect to Caravan’s event data.' }), retry(function () { location.reload(); })])); return; }
    if (S.loading) { list.appendChild(el('div', { class: 'empty', text: 'Loading events…' })); return; }
    var sc = scope();
    if (!sc) { list.appendChild(el('div', { class: 'empty', text: S.state ? 'Tick at least one college above to see its events.' : 'Choose a state and city above to see their events.' })); return; }
    if ((S.loadErrs || []).length && !S.events.length) {
      setCnt('');
      list.appendChild(el('div', { class: 'empty', role: 'alert' }, [el('div', { text: 'Events for ' + sc.label + ' couldn’t load: ' + S.loadErrs[0] + '.' }), retry(function () { subscribe(); renderList(); })]));
      return;
    }
    var items = allEvents();
    rsvpWant(items);
    setCnt(nEvents(items.length));
    if (!items.length) {
      list.appendChild(el('div', { class: 'empty', text: S.events.length || S.community.length ? 'No events match these filters. Try “Any time” or clear the search.' : 'No events loaded for ' + sc.label + ' yet. They refresh daily.' }));
      return;
    }
    var reg = regionOf(S.country);
    if (S.view === 'calendar') {
      renderCalendar(list, items, reg);
    } else {
      // Featured: the next event (skipping the one already featured in "Picked for you"), then the matrix.
      var feat = null;
      for (var i = 0; i < items.length && i < 3; i++) if (String(items[i].id) !== S.formeTop) { feat = items[i]; break; }
      if (feat) {
        var now = Date.now(), st = Date.parse(feat.start), en = Date.parse(feat.end || '') || st + 3600e3;
        list.appendChild(featureCard(feat, st <= now && now < en ? 'Happening now' : 'Up next', null, reg));
      }
      var pool = items.filter(function (e) { return e !== feat; });
      var tier = { host: [], text: [], region: [] }, rest = [];
      pool.forEach(function (e) { var h = homeHit(e); if (h) tier[h].push(e); else rest.push(e); });
      var nMine = tier.host.length + tier.text.length + tier.region.length;
      if (nMine) {   // every event from the student's own national/cultural community, before anything else
        var lab = communityLabel(), rl = REGION_LABEL[regionOf(S.country)];
        var sec = el('section', { class: 'home', 'aria-label': 'From the ' + lab + ' community' }, [
          el('h3', { class: 'day', text: 'From the ' + lab + ' community · ' + nEvents(nMine) })]);
        [[tier.host, lab + ' student groups'], [tier.text, lab + ' cultural events and talks'], [tier.region, rl ? 'More from ' + rl + ' student groups' : '']].forEach(function (t) {
          if (!t[0].length) return;
          sec.appendChild(el('h4', { class: 'sub', text: t[1] + ' (' + t[0].length + ')' }));
          sec.appendChild(el('div', { class: 'evgrid' }, t[0].slice(0, 60).map(function (e) { return card(e, reg); })));
        });
        list.appendChild(sec);
      }
      if (rest.length) {
        var others = el('section', { class: nMine ? 'home' : '', style: 'display:flex;flex-direction:column;gap:12px', 'aria-label': nMine ? 'All other events' : 'Upcoming events' });
        if (nMine) others.appendChild(el('h3', { class: 'day', text: 'All other events · ' + nEvents(rest.length) }));
        weekGroups(others, rest.slice(0, 200), reg);
        list.appendChild(others);
      }
      if (rest.length > 200) list.appendChild(el('p', { class: 'muted', text: 'Showing the first 200 of ' + rest.length + '. Narrow the search to see more.' }));
    }
    if (refocus) { var f = [].filter.call(list.querySelectorAll(refocus), function (x) { return x.offsetParent !== null; })[0]; if (f) f.focus(); }
  }

  // ---------- calendar view: month grid (Sun–Sat), compact agenda in narrow containers ----------
  function renderCalendar(list, items, reg) {
    var tz0 = tzOf(items[0]), today = keyOf(ymdIn(new Date(), tz0));
    var thisMonth = today.slice(0, 7);
    if (!S.calMonth || S.calMonth < thisMonth) S.calMonth = (S.calDay || items[0] && dayId(items[0]) || today).slice(0, 7);
    var ym = S.calMonth, y = +ym.slice(0, 4), m = +ym.slice(5, 7);
    var byDay = {}; items.forEach(function (e) { var k = dayId(e); (byDay[k] = byDay[k] || []).push(e); });
    var first = new Date(Date.UTC(y, m - 1, 1, 12)), lead = first.getUTCDay(), nDays = new Date(Date.UTC(y, m, 0, 12)).getUTCDate();
    var monthName = first.toLocaleDateString([], { month: 'long', year: 'numeric', timeZone: 'UTC' });
    var inMonth = 0; Object.keys(byDay).forEach(function (k) { if (k.slice(0, 7) === ym) inMonth += byDay[k].length; });
    function go(delta) {
      var d = new Date(Date.UTC(y, m - 1 + delta, 1, 12));
      S.calMonth = d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1);
      if (S.calDay && S.calDay.slice(0, 7) !== S.calMonth) S.calDay = '';
      renderList();
    }
    function pick(k) { S.calDay = S.calDay === k ? '' : k; renderList(); }
    function dayLabel(k) { var n = (byDay[k] || []).length; return keyDate(k).toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: 'UTC' }) + ', ' + (n ? nEvents(n) : 'no events'); }
    function titles(k) {
      var evs = byDay[k] || [];
      return evs.slice(0, 2).map(function (e) { return el('span', { class: 'cal-ev', text: e.title }); })
        .concat(evs.length > 2 ? [el('span', { class: 'cal-more', text: '+' + (evs.length - 2) + ' more' })] : []);
    }
    var cal = el('section', { class: 'cal', 'aria-label': 'Calendar', 'data-nx-skip': '' });   // fully styled with Forest tokens; keep the theme's colour remap off it
    cal.appendChild(el('div', { class: 'calnav' }, [
      el('h3', { 'aria-live': 'polite', text: monthName }),
      el('span', { class: 'cnt', text: nEvents(inMonth) }),
      el('button', { type: 'button', 'data-cal': 'prev', 'aria-label': 'Previous month', disabled: ym <= thisMonth, text: '‹', onclick: function () { go(-1); } }),
      el('button', { type: 'button', 'data-cal': 'next', 'aria-label': 'Next month', text: '›', onclick: function () { go(1); } })
    ]));
    if (S.range !== 'all') cal.appendChild(el('p', { class: 'muted', style: 'margin:0', text: 'Showing your date filter. Choose “Any time” to fill the whole month.' }));
    // month grid
    var grid = el('div', { class: 'calgrid', role: 'group', 'aria-label': monthName });
    for (var w = 0; w < 7; w++) grid.appendChild(el('div', { class: 'calwd', 'aria-hidden': 'true', text: new Date(Date.UTC(2023, 0, 1 + w, 12)).toLocaleDateString([], { weekday: 'short', timeZone: 'UTC' }) }));   // Jan 1 2023 was a Sunday
    var cells = Math.ceil((lead + nDays) / 7) * 7;
    for (var c = 0; c < cells; c++) {
      var dn = c - lead + 1;
      if (dn < 1 || dn > nDays) { grid.appendChild(el('div', { class: 'cal-cell out', 'aria-hidden': 'true' })); continue; }
      var k = ym + '-' + pad2(dn), has = !!byDay[k], cls = 'cal-cell' + (k === today ? ' today' : '');
      if (has) grid.appendChild(el('button', { type: 'button', class: cls, 'data-day': k, 'aria-pressed': String(S.calDay === k), 'aria-label': dayLabel(k), onclick: (function (kk) { return function () { pick(kk); }; })(k) },
        [el('span', { class: 'cal-num', text: String(dn) })].concat(titles(k))));
      else grid.appendChild(el('div', { class: cls }, [el('span', { class: 'cal-num', text: String(dn) })]));
    }
    // arrow keys move between days that have events (Tab works too)
    grid.addEventListener('keydown', function (ev) {
      var cur = ev.target.getAttribute && ev.target.getAttribute('data-day'); if (!cur) return;
      var btns = [].slice.call(grid.querySelectorAll('button[data-day]')), i = btns.indexOf(ev.target), d0 = +cur.slice(8), to = null;
      if (ev.key === 'ArrowRight') to = btns[i + 1];
      else if (ev.key === 'ArrowLeft') to = btns[i - 1];
      else if (ev.key === 'ArrowDown') to = btns.filter(function (b) { return +b.getAttribute('data-day').slice(8) >= d0 + 7; })[0] || btns[btns.length - 1];
      else if (ev.key === 'ArrowUp') to = btns.filter(function (b) { return +b.getAttribute('data-day').slice(8) <= d0 - 7; }).pop() || btns[0];
      else if (ev.key === 'Home') to = btns[0];
      else if (ev.key === 'End') to = btns[btns.length - 1];
      else return;
      ev.preventDefault(); if (to) to.focus();
    });
    cal.appendChild(grid);
    // compact agenda (shown instead of the grid below ~560px)
    var days = Object.keys(byDay).filter(function (k) { return k.slice(0, 7) === ym; }).sort();
    var agenda = el('ul', { class: 'cal-agenda', 'aria-label': monthName });
    days.forEach(function (k) {
      var kd = keyDate(k);
      agenda.appendChild(el('li', null, [el('button', { type: 'button', class: 'agday', 'data-day': k, 'aria-pressed': String(S.calDay === k), 'aria-label': dayLabel(k), onclick: function () { pick(k); } }, [
        el('span', { class: 'date', 'aria-hidden': 'true' }, [el('span', { class: 'm', text: kd.toLocaleDateString([], { weekday: 'short', timeZone: 'UTC' }) }), el('b', { text: String(kd.getUTCDate()) })]),
        el('span', null, titles(k))
      ])]));
    });
    if (!days.length) agenda.appendChild(el('li', { class: 'muted', text: 'No events in ' + monthName + ' with these filters.' }));
    cal.appendChild(agenda);
    list.appendChild(cal);
    // the picked day's events, below the grid
    if (S.calDay && byDay[S.calDay]) {
      var evs = byDay[S.calDay];
      list.appendChild(el('section', { class: 'calday cq', 'aria-label': 'Events on ' + dayLabel(S.calDay) }, [
        el('div', { class: 'calhead' }, [
          el('h3', { class: 'day', text: keyDate(S.calDay).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) + ' · ' + nEvents(evs.length) }),
          el('button', { type: 'button', class: 'linkbtn', 'data-cal': 'clear', text: 'Show the whole month', onclick: function () { S.calDay = ''; renderList(); } })]),
        el('div', { class: 'evgrid' }, evs.map(function (e) { return card(e, reg); }))
      ]));
    } else {
      if (S.calDay) S.calDay = '';
      if (days.length) list.appendChild(el('p', { class: 'muted', style: 'margin:0', text: 'Pick a day to see its events.' }));
    }
  }

  // "Invite friends" / "Share in chat" open the pickers from caravan-event-invites.js in a modal dialog.
  function inviteEv(e, url) {
    return { id: String(e.id), title: e.title, start: e.start, end: e.end || null, tz: tzOf(e) || '',
      venue: e.venue || '', city: e.city || '', online: !!e.online, host: e.host ? orgLabel(e.host) : '', url: url || '' };
  }
  function pickerButton(kind, e, url) {
    var api = window.CaravanEventInvites;
    if (!api || !api.dialog || (kind === 'share' && !api.sharePicker)) return null;
    var tag = kind + ':' + String(e.id);
    var btn = el('button', { type: 'button', class: 'inv', 'aria-haspopup': 'dialog', 'data-inv': tag, text: kind === 'share' ? 'Share to DM' : 'Invite friends', onclick: function () {
      api.dialog(kind, inviteEv(e, url), btn, {
        // the list can re-render while the dialog is open: return focus to the same button in the new list
        restore: function () { return S.host && [].filter.call(S.host.querySelectorAll('[data-inv]'), function (b) { return b.getAttribute('data-inv') === tag && b.offsetParent !== null; })[0]; }
      });
    } });
    return btn;
  }
  function inviteButton(e, url) { return pickerButton('invite', e, url); }
  function shareButton(e, url) { return pickerButton('share', e, url); }

  function hostAvatar(name) {
    var words = String(name || '').replace(/\(.*?\)/g, ' ').split(/[^A-Za-zÀ-ɏ]+/).filter(function (w) { return w && !/^(of|the|and|for|at|in|a)$/i.test(w); });
    var ini = words.slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join('') || '★';
    return el('span', { class: 'hav', 'aria-hidden': 'true', text: ini });   // one quiet neutral (design.md: avatars use neutral steps)
  }
  function hostLine(e) {
    if (!e.host) return null;
    return el('div', { class: 'host' }, [hostAvatar(orgLabel(e.host)), el('span', null, ['Hosted by ', el('b', { text: orgLabel(e.host) })])]);
  }

  // Date block: forest fill, mono month, tabular day. Screen readers get the full date from the hidden text.
  function dateBlock(e, big) {
    var d = evDate(e), tz = tzOf(e);
    var kids = [el('span', { class: 'sr', text: d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', timeZone: tz }) })];
    if (big) kids.push(el('span', { class: 'm', 'aria-hidden': 'true', text: d.toLocaleDateString([], { weekday: 'short', timeZone: tz }) }));
    kids.push(el('b', { 'aria-hidden': 'true', text: d.toLocaleDateString([], { day: 'numeric', timeZone: tz }) }));
    kids.push(el('span', { class: 'm', 'aria-hidden': 'true', text: d.toLocaleDateString([], { month: 'short', timeZone: tz }) }));
    if (!big) kids.splice(1, 0, kids.pop());   // small block reads month over day
    return el('div', { class: big ? 'fdate' : 'date' }, kids);
  }
  function cardTags(e, reg) {
    var tags = el('div', { class: 'tags' });
    if (e.status === 'pending') tags.appendChild(el('span', { class: 'tag stu', text: 'Waiting for Caravan team review' }));
    else if (e.status === 'rejected') tags.appendChild(el('span', { class: 'tag stu', text: 'Not approved' }));
    tags.appendChild(el('span', { class: 'tag ' + (e.source === 'Student-posted' ? 'stu' : 'src'), text: e.source === 'Student-posted' ? 'Posted by a student · approved by Caravan' : (e.source_name || e.source) }));
    var rel = hasMe() ? relevance(e) : null;
    var hhit = homeHit(e);
    if (hhit === 'host' || hhit === 'text') tags.appendChild(el('span', { class: 'tag you', text: '★ ' + communityLabel() + ' community' }));
    else if (hhit === 'region') tags.appendChild(el('span', { class: 'tag you', text: '★ ' + REGION_LABEL[regionOf(S.country)] + ' groups' }));
    if (rel && rel.score >= 3) rel.why.filter(function (w) { return !/ community$/.test(w); }).forEach(function (w) { tags.appendChild(el('span', { class: 'tag you', text: '★ ' + w })); });
    else if (reg && e.regions && e.regions.indexOf(reg) >= 0) tags.appendChild(el('span', { class: 'tag you', text: 'From your region' }));
    if (freeFood(e)) tags.appendChild(el('span', { class: 'tag', text: 'Free food' }));
    else if (e.free === true) tags.appendChild(el('span', { class: 'tag', text: 'Free' }));
    if (!hhit && intlFriendly(e)) tags.appendChild(el('span', { class: 'tag', text: 'International-friendly' }));
    if (e.online) tags.appendChild(el('span', { class: 'tag', text: 'Online' }));
    if (e.event_types && e.event_types.length) e.event_types.slice(0, 3).forEach(function (t) { tags.appendChild(el('span', { class: 'tag', text: t })); });
    else (e.tags || []).slice(0, 4).forEach(function (t) { if (TAG_LABEL[t]) tags.appendChild(el('span', { class: 'tag', text: TAG_LABEL[t] })); });
    return tags;
  }
  // Primary row: details link + "my plans" toggle. Secondary row: calendar, share, invite (and delete for your own post).
  function mainActs(e, url) {
    var acts = el('div', { class: 'acts' });
    if (url) acts.appendChild(el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: 'See details ↗' }));
    if (e.status === 'pending' || e.status === 'rejected') {
      acts.appendChild(el('button', { type: 'button', text: 'Withdraw', onclick: function () { withdraw(e); } }));
      return el('div', { style: 'display:flex;flex-direction:column;gap:8px' }, [
        el('p', { class: 'calnote', role: 'status', text: e.status === 'pending' ? 'Only you can see this until the Caravan team approves it.' : 'The Caravan team didn’t approve this event' + (e.reason ? ': ' + e.reason : '.') }), acts]);
    }
    var going = !!S.saved[e.id], n = RS.counts[e.id] || 0;
    acts.appendChild(el('button', { type: 'button', class: 'plan', 'aria-pressed': String(going), title: 'Adds it to your plans and your calendar, and counts you in on Caravan. If the organizer asks you to register, do that on the event page too.', text: going ? '✓ Going' : 'I’m going', onclick: function () { toggleGoing(e); } }));
    if (RS.mode || n) acts.appendChild(el('span', { class: 'going', text: n ? n + ' going' : 'Be the first to go' }));
    var box = el('div', { style: 'display:flex;flex-direction:column;gap:8px' }, [acts]);
    if (RS.ask === String(e.id) && going) box.appendChild(calAsk(e));
    else if (RS.note[e.id] && going) box.appendChild(el('p', { class: 'calnote', role: 'status', text: RS.note[e.id] }));
    return box;
  }
  function secondaryActs(e, url) {
    if (e.status === 'pending' || e.status === 'rejected') return null;
    var row = el('div', { class: 'acts2' }, [calLink(e), icsFor(e) ? el('button', { type: 'button', 'aria-label': 'Add ' + e.title + ' to Apple Calendar or Outlook (downloads an .ics file)', text: 'Apple / Outlook', onclick: function () { addToCal(e, 'apple'); renderList(); } }) : null, shareButton(e, url), inviteButton(e, url)]);
    return row.children.length ? row : null;
  }

  function featureCard(e, kicker, why, reg) {
    var url = safeUrl(e.url);
    return el('article', { class: 'feature', 'data-ev-id': String(e.id) }, [
      dateBlock(e, true),
      el('div', { class: 'fbody' }, [
        el('span', { class: 'kicker', text: kicker }),
        url ? el('a', { class: 'ftitle', href: url, target: '_blank', rel: 'noopener noreferrer', text: e.title }) : el('span', { class: 'ftitle', text: e.title }),
        el('span', { class: 'meta', text: [fmtTime(e), e.online ? 'Online' : (e.venue || ''), e.city || ''].filter(Boolean).join(' · ') }),
        hostLine(e),
        e.description ? el('p', { class: 'desc', text: e.description }) : null,
        why ? el('div', { class: 'tags' }, why.map(function (w) { return el('span', { class: 'tag you', text: w }); })) : cardTags(e, reg),
        mainActs(e, url),
        secondaryActs(e, url)
      ])]);
  }

  function card(e, reg) {
    var url = safeUrl(e.url), tz = tzOf(e);
    var where = [e.online ? 'Online' : (e.venue || ''), e.city || ''].filter(Boolean).join(' · ');
    return el('article', { class: 'card', 'data-ev-id': String(e.id) }, [
      el('div', { class: 'chead' }, [dateBlock(e), el('div', { class: 'when' }, [
        el('span', { class: 'wd', text: evDate(e).toLocaleDateString([], { weekday: 'short', timeZone: tz }) }),
        el('span', { text: fmtTime(e) })])]),
      el('h4', { class: 'title', text: e.title }),
      where ? el('div', { class: 'meta', text: where }) : null,
      hostLine(e),
      e.description ? el('p', { class: 'desc', text: e.description }) : null,
      cardTags(e, reg),
      mainActs(e, url),
      secondaryActs(e, url)
    ]);
  }

  function postForm(cs) {
    var f = { title: '', date: '', time: '', end: '', venue: '', online: false, url: '', desc: '', tags: {}, school: (cs && cs.name) || '' };
    var errBox = el('div', { class: 'err', role: 'alert', text: S.formErr });
    function inp(label, type, key, ph) {
      var id = 'cv-ev-' + key;
      return el('div', { class: 'fld' }, [el('label', { for: id, text: label }), el('input', { id: id, type: type, placeholder: ph || '', oninput: function (ev) { f[key] = ev.target.value; } })]);
    }
    if (S.canPost === false) return el('div', { class: 'note', text: 'You can browse events, but posting needs edit access to this preview.' });
    var schoolSel = el('select', { id: 'cv-ev-school', onchange: function (ev) { f.school = ev.target.value; } }, COVERED.map(function (c) { var o = el('option', { value: c.name, text: c.short }); if (c.name === f.school) o.selected = true; return o; }));
    var tagBox = el('div', { class: 'chips' }, TAGS.slice(0, 10).map(function (t) {
      var b = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', text: t[1] });
      b.addEventListener('click', function () { f.tags[t[0]] = !f.tags[t[0]]; b.setAttribute('aria-pressed', String(!!f.tags[t[0]])); });
      return b;
    }));
    var online = el('input', { type: 'checkbox', id: 'cv-ev-online', onchange: function (ev) { f.online = ev.target.checked; } });
    var desc = el('textarea', { id: 'cv-ev-desc', maxlength: '500', placeholder: 'What is it, who is it for, anything to bring?', oninput: function (ev) { f.desc = ev.target.value; } });
    var submit = el('button', { type: 'button', class: 'btn', text: S.posting ? 'Sending…' : 'Send for review', onclick: function () { submitEvent(f, errBox); } });
    return el('div', { class: 'form' }, [
      el('strong', { text: 'Post an event for your campus' }),
      el('span', { class: 'muted', text: 'Share a club meetup, cultural night or study group. The Caravan team reviews every event before it’s listed, usually within a day. Public events only: no private parties, paid tickets or selling.' }),
      inp('Event name *', 'text', 'title', 'e.g. Diwali dinner with the Indian Student Association'),
      el('div', { class: 'grid2' }, [inp('Date *', 'date', 'date'), el('div', { class: 'fld' }, [el('label', { for: 'cv-ev-school', text: 'School *' }), schoolSel])]),
      el('div', { class: 'grid2' }, [inp('Start time (campus time) *', 'time', 'time'), inp('End time', 'time', 'end')]),
      el('div', { class: 'grid2' }, [inp('Place', 'text', 'venue', 'Building and room, or address'), inp('Link (RSVP or details)', 'url', 'url', 'https://')]),
      el('label', { style: 'display:flex;gap:8px;align-items:center;font-size:14px' }, [online, 'This event is online']),
      el('div', { class: 'fld' }, [el('label', { for: 'cv-ev-desc', text: 'Description' }), desc]),
      el('div', { class: 'fld' }, [el('span', { style: 'font-size:14px;font-weight:600', text: 'Categories' }), tagBox]),
      errBox, el('div', { class: 'bar' }, [submit])
    ]);
  }

  function submitEvent(f, errBox) {
    var err = '';
    if (!f.title.trim()) err = 'Add an event name.';
    else if (!f.date || !f.time) err = 'Add a date and start time.';
    else if (f.url && !safeUrl(f.url)) err = 'The link must start with https://';
    var school0 = matchSchool(f.school), tz0 = tzOf({ city: school0 ? school0.city : '' });
    var start = f.date && f.time ? campusDate(f.date, f.time, tz0) : null;
    if (!err && (!start || isNaN(start) || start.getTime() < Date.now() - 3600e3)) err = 'Pick a date and time in the future.';
    if (err) { S.formErr = err; errBox.textContent = err; return; }
    if (!S.verified) { errBox.textContent = 'Only students who confirmed their school email can post events. Confirm yours in My profile.'; return; }
    if (MOD.mine.filter(function (x) { return x.status === 'pending'; }).length >= 3) { errBox.textContent = 'You have 3 events waiting for review. Post more once the team has looked at those.'; return; }
    var sbw = sbc();
    if (!sbw && (!S.db || !S.uid)) { errBox.textContent = 'Log in to your Caravan account to post events.'; return; }
    var end = f.end ? campusDate(f.date, f.end, tz0) : null;
    var school = matchSchool(f.school);
    var ev = {
      id: 'stu-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), owner: S.uid,
      title: f.title.trim().slice(0, 140), start: start.toISOString(), end: end && !isNaN(end) && end > start ? end.toISOString() : null, all_day: false,
      venue: f.venue.trim().slice(0, 140) || null, city: school ? school.city : null, schools: school ? [school.name] : [],
      source: 'Student-posted', source_name: 'Posted by a student', url: f.url ? safeUrl(f.url) : null,
      description: f.desc.trim().slice(0, 500) || null, online: !!f.online, free: null,
      tags: Object.keys(f.tags).filter(function (k) { return f.tags[k]; }), regions: [], created: new Date().toISOString()
    };
    var sent = function () {
      S.posting = false; S.showForm = false; S.formErr = '';
      MOD.msg = 'Thanks! “' + ev.title + '” is with the Caravan team for review. It’s listed once they approve it, and you can see its status on your event card.';
      if (school) { setCity(school.city); S.checked = {}; S.checked[school.name] = true; subscribe(); } render();
    };
    if (sbw) {
      S.posting = true;
      sbw.rpc('student_event_submit', { p_event: strip(ev), p_flags: eventFlags(ev) }).then(function (r) {
        if (r && !r.error) { sent(); return; }
        S.posting = false; var m = (r && r.error && r.error.message) || '';
        errBox.textContent = /not_verified/.test(m) ? 'Only students who confirmed their school email can post events.' : /too_many_pending/.test(m) ? 'You have 3 events waiting for review already.' : /not_signed_in/.test(m) ? 'Log in to your Caravan account to post events.' : 'Couldn’t send the event. Try again.';
      }, function () { S.posting = false; errBox.textContent = 'Couldn’t send the event. Check your connection.'; });
      return;
    }
    var mine = MOD.all.filter(function (x) { return x.owner === S.uid && Date.parse(x.end || x.start) > Date.now() - 864e5; });
    if (mine.length >= 20) { errBox.textContent = 'You can have up to 20 upcoming events posted at once.'; return; }
    S.posting = true;
    S.db.doc('community/' + S.uid).set({ events: mine.concat([ev]).map(strip), updated: new Date().toISOString() }).then(function () {
      sent();
    }, function (e) {
      S.posting = false; errBox.textContent = e && (e.code === 'permission_denied' || e.code === 'not_granted') ? 'You don’t have permission to post here.' : 'Couldn’t post the event. Try again.';
    });
  }
  function strip(e) { var o = {}; Object.keys(e).forEach(function (k) { if (['owner', 'status', 'reason', 'mineEv', 'sid'].indexOf(k) < 0) o[k] = e[k]; }); return o; }
  function deleteMine(id) {
    if (!S.db || !S.uid) return;
    var mine = MOD.all.filter(function (x) { return x.owner === S.uid && x.id !== id; });
    S.db.doc('community/' + S.uid).set({ events: mine.map(strip), updated: new Date().toISOString() }).catch(function () {});
  }

  // ---------- data ----------
  function subscribe() {
    S.unsubs.forEach(function (u) { try { u(); } catch (e) {} }); S.unsubs = [];
    if (!S.db) return;
    var city = checkedSchools();
    S.loading = city.length > 0; S.events = []; S.loadErrs = [];
    if (city.length) {
      // Per school: eventsets/<slug>, <slug>--2 … --8 (split to stay under the document size limit); every school in the city
      var parts = {}, got = 0, ids = [];
      city.forEach(function (c) { ids.push(slug(c.name)); for (var n = 2; n <= 8; n++) ids.push(slug(c.name) + '--' + n); });
      var merge = function () { var all = []; ids.forEach(function (_, i) { all = all.concat(parts[i] || []); }); S.events = all; };
      ids.forEach(function (id, i) {
        S.unsubs.push(S.db.doc('eventsets/' + id).onSnapshot(function (snap) {
          var d = snap.exists ? thaw(snap.data()) : null;
          parts[i] = d && Array.isArray(d.events) ? d.events.filter(function (e) { return e && typeof e === 'object'; }) : [];
          if (++got >= ids.length) S.loading = false;
          merge(); renderList();
        }, function (err) {   // a real failure (not a missing file): say so instead of showing an empty list
          S.loadErrs.push((err && err.message) || String(err)); console.error('Caravan Events error:', err);
          if (++got >= ids.length) S.loading = false; renderList(); }));
      });
    }
    loadStudentEvents();   // Nov 13, 2026: student-posted events are listed only after the Caravan team approves them
    if (window.CARAVAN_WEBSITE !== true) S.unsubs.push(S.db.collection('rsvp').limit(1000).onSnapshot(function (snap) {   // preview: going counts
      var c = {}; snap.docs.forEach(function (d) { ((thaw(d.data()) || {}).events || []).forEach(function (id) { c[id] = (c[id] || 0) + 1; }); });
      RS.counts = c; RS.mode = 'db'; renderList();
    }, function () {}));
    S.unsubs.push(S.db.doc('settings/events_meta').onSnapshot(function (snap) { S.meta = snap.exists ? thaw(snap.data()) : null; renderList(); }, function (err) { console.error('Caravan Events error (settings/events_meta):', err); }));
  }

  function connect() {
    if (!window.claude || !window.claude.use) {   // website: caravan-static-db.js must be the page's first script
      console.error('Caravan Events error: no page database (window.claude). On the website, caravan-static-db.js must load before the other scripts.');
      S.dbMissing = true; renderList(); return; }
    window.claude.use('db').then(function (db) {
      if (!db) { console.error('Caravan Events error: the page database is not available.'); S.dbMissing = true; S.loading = false; renderList(); return; }
      S.db = db; subscribe(); render();
    }, function (err) { console.error('Caravan Events error: opening the page database failed:', err); S.dbMissing = true; S.loading = false; renderList(); });
    window.claude.use('user').then(function (u) {
      if (!u) return; S.user = u;
      Promise.resolve(u.id()).then(function (id) { S.uid = id; recompute(); });
      var c = u.can ? u.can('data.write') : null; S.canPost = c === false ? false : null;
      if (u.canEdit) Promise.resolve(u.canEdit()).then(function (v) { MOD.team = v === true; recompute(); }, function () {});
    });
  }

  // ---------- mounting ----------
  // Default the state/city to the viewer's location (browser permission). Falls back to the school's city.
  // Embedded previews often can't use location at all (the host page must allow it).
  function geoBlocked() {
    try { var fp = document.permissionsPolicy || document.featurePolicy; return !!(fp && fp.allowsFeature && !fp.allowsFeature('geolocation')); } catch (e) { return false; }
  }
  function locate(explicit) {
    if (!navigator.geolocation) return;
    if (geoBlocked()) { S.geo = 'blocked'; S.geoNote = 'Location isn’t available inside this preview' + (matchSchool(S.school) ? ', so you’re seeing your school’s area. Pick a state or city above to look elsewhere.' : '. Pick a state or city above.'); if (S.host) render(); return; }
    if (!explicit && store('caravan.events.geo') === 'denied') { S.geo = 'denied'; return; }
    S.geoNote = 'Finding events near you…'; if (S.host) render();
    navigator.geolocation.getCurrentPosition(function (pos) {
      S.geo = 'ok'; store('caravan.events.geo', 'ok');
      var n = nearestCity(pos.coords.latitude, pos.coords.longitude);
      if (!n) { S.geoNote = ''; render(); return; }
      var mine = matchSchool(S.school);
      if (n.miles <= 100 || explicit || !mine) {
        if (!S.userPicked || explicit) { setCity(n.city); subscribe(); }
        S.geoNote = n.miles <= 25 ? '📍 Showing events near you in ' + n.city + '.' : '📍 Nearest Caravan city to you: ' + n.city + ' (about ' + n.miles + ' miles away).';
      } else {
        S.geoNote = 'No Caravan city within 100 miles of you (nearest: ' + n.city + ', about ' + n.miles + ' miles) — showing your school’s area.';
      }
      render();
    }, function (err) {
      S.geo = 'denied'; if (err && err.code === 1 && !explicit) store('caravan.events.geo', 'denied');
      S.geoNote = err && err.code === 1
        ? ('Your browser didn’t share your location' + (matchSchool(S.school) ? ', so you’re seeing your school’s area. Pick a state or city above to look elsewhere.' : '. Pick a state or city above.'))
        : 'Couldn’t get your location right now — showing your school’s area. Pick a state or city above, or try again.';
      render();
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 3600000 });
  }
  function readProps(root) {
    var sch = root.getAttribute('data-school') || '', ctry = root.getAttribute('data-country') || '';
    var split = function (k) { return (root.getAttribute(k) || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean); };
    S.major = root.getAttribute('data-major') || ''; S.field = root.getAttribute('data-field') || ''; S.verified = root.getAttribute('data-verified') === '1';
    S.orgs = split('data-orgs'); S.hobbies = split('data-hobbies');
    var changed = sch !== S.school || ctry !== S.country;
    S.school = sch; S.country = ctry;
    if (changed && !S.userPicked && S.geo !== 'ok') { var m = matchSchool(sch); if (m) setCity(m.city); }
    return changed;
  }
  function attach() {
    var root = document.getElementById('caravan-events-root');
    if (!root) { S.root = null; return; }
    if (!S.host) { S.host = document.createElement('div'); }
    if (root !== S.root) {
      S.root = root;
      var changed = readProps(root);
      new MutationObserver(function () { if (readProps(root)) subscribe(); render(); }).observe(root, { attributes: true, attributeFilter: ['data-school', 'data-verified', 'data-country', 'data-major', 'data-field', 'data-orgs', 'data-hobbies'] });
      if (changed && S.db) subscribe();
      render();
      if (!S.geoTried) { S.geoTried = true; locate(false); }
    }
    if (S.host.parentNode !== root) root.appendChild(S.host);
  }
  // "View event" from an event invite in Messages (caravan-chat.js): find the event on this page, scroll to it and
  // highlight it. If it isn't in the current list (another city, a filter), search for its title instead.
  var FOCUS = { t: null };
  function focusEvent(ev) {
    if (!ev || !ev.id) return;
    if (!document.getElementById('cv-ev-hl-css')) { var st = document.createElement('style'); st.id = 'cv-ev-hl-css';
      st.textContent = '.cv-ev article.cv-ev-hl{outline:3px solid #D97706 !important;outline-offset:4px;box-shadow:0 0 0 8px rgba(217,119,6,.14) !important;transition:outline-color .6s,box-shadow .6s}' +
        '.cv-ev-note{margin:8px 0;padding:10px 14px;border-radius:10px;background:#FBF1DE;color:#5C3F0B;font-size:14px}';
      document.head.appendChild(st); }
    clearInterval(FOCUS.t);
    var id = String(ev.id), t0 = Date.now(), searched = false;
    FOCUS.t = setInterval(function () {
      var host = S.host && S.host.isConnected ? S.host : null;
      var hit = host && [].filter.call(host.querySelectorAll('article[data-ev-id]'), function (a) { return a.getAttribute('data-ev-id') === id && a.offsetParent !== null; })[0];
      if (hit) {
        clearInterval(FOCUS.t);
        var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        hit.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
        hit.classList.add('cv-ev-hl'); hit.setAttribute('tabindex', '-1'); try { hit.focus({ preventScroll: true }); } catch (e) {}
        setTimeout(function () { hit.classList.remove('cv-ev-hl'); }, 4000);
        return;
      }
      if (!host || S.loading) { if (Date.now() - t0 > 12000) clearInterval(FOCUS.t); return; }
      if (!searched && ev.title) {   // not in this list: search for it by title
        searched = true; S.q = String(ev.title).slice(0, 80);
        var box = host.querySelector('input[type=search]'); if (box) box.value = S.q;
        renderList(); return;
      }
      if (Date.now() - t0 > 4000) {
        clearInterval(FOCUS.t);
        var list = host.querySelector('#cv-ev-list');
        if (list && !host.querySelector('.cv-ev-note')) list.parentNode.insertBefore(el('p', { class: 'cv-ev-note', role: 'status',
          text: '“' + ev.title + '” isn’t in the events for this area' + (ev.city ? ' (it’s in ' + ev.city + ')' : '') + '. Pick that city above to see it' + (ev.url ? ', or open the organiser’s page from the chat.' : '.') }), list);
      }
    }, 250);
  }
  window.CaravanEvents = Object.assign(window.CaravanEvents || {}, { focus: focusEvent, words: { hobby: HOBBY_WORDS, major: MAJOR_WORDS } });   // words: shared with the Map's For You matching

  // Caravan Agent (caravan-agent.js): the events loaded for the student's school, and Add to my plans
  window.CaravanEvents.list = function () { return S.events || []; };
  window.CaravanEvents.saved = function () { return Object.assign({}, S.saved); };
  window.CaravanEvents.save = function (id, on) {
    if (on === false) delete S.saved[id]; else S.saved[id] = 1;
    store('caravan.events.saved', S.saved); try { renderList(); } catch (e) {} return true;
  };
  var started = false;
  function boot() {
    if (!started) { started = true; connect(); }
    attach();
    new MutationObserver(attach).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
