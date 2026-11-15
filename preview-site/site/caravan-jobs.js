/* Caravan Job board (v4, 2026-10-29) — sponsored jobs only, in a dense card-grid layout.
   Only jobs open to international students are listed: the posting says it sponsors / accepts OPT-CPT, or the employer
   had H-1B filings certified by the U.S. Department of Labor (Oct 2024 – Jun 2026, exact or brand name match).
   "No sponsorship", citizens/clearance-only and no-record employers are filtered out in jobs_split.py AND here (merge()).
   Layout: search hero (What / Where / Workplace switch) → filter chips (Visa evidence, Job type, Department, Salary,
   Experience, Education, Skills, Date posted, Startups) → card grid → job details in a modal with prev / next.
   Kept from v3: resume matching (caravan-match.js), the job agent, Recommended for you, job alerts, My jobs tracker.
   Data: settings/jobs_meta → jobsets/p1 … pN. Student data is private: data/users/<id>/jobboard. Rendered with textContent. */
(function () {
  // Keep agent text short: the first sentence, cut at a word boundary (older picks were long).
  function brief(t, max) {
    t = String(t || '').trim(); var m = t.match(/^.*?[.!?](\s|$)/); if (m && m[0].length >= 20) t = m[0].trim();
    if (t.length > max) { t = t.slice(0, max); t = t.slice(0, t.lastIndexOf(' ') > 40 ? t.lastIndexOf(' ') : max).replace(/[,;:\s]+$/, '') + '…'; }
    return t;
  }
  function thaw(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); } // database snapshots are frozen; work on copies
  'use strict';

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'style') e.style.cssText = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function safeUrl(u) { try { var x = new URL(u); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : null; } catch (e) { return null; } }
  function local(v) { try { if (v === undefined) return JSON.parse(localStorage.getItem('caravan.jobboard') || 'null'); localStorage.setItem('caravan.jobboard', JSON.stringify(v)); } catch (e) { return null; } }
  function today() { return new Date().toISOString().slice(0, 10); }
  function daysAgo(d) { if (!d) return null; var t = Date.parse(d); return isNaN(t) ? null : Math.max(0, Math.floor((Date.now() - t) / 864e5)); }
  function ago(d) { var n = daysAgo(d); if (n === null) return ''; return n === 0 ? 'Today' : n === 1 ? '1 day ago' : n < 30 ? n + ' days ago' : Math.floor(n / 30) + ' mo ago'; }
  var enc = encodeURIComponent;

  var STATE_NAMES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
  var SPON = {
    yes: { label: 'Says it sponsors / accepts OPT', bg: '#FDF1E7', fg: '#065F46', bd: '#FED7AA' },
    unspecified: { label: 'Doesn’t say', bg: '#F4EEE4', fg: '#44403C', bd: '#D6CCBD' },
    unclear: { label: 'Mixed wording — read it', bg: '#FBF1DE', fg: '#5C3F0B', bd: '#E8C98A' },
    no: { label: 'Says no sponsorship', bg: '#FEF2F2', fg: '#991B1B', bd: '#FECACA' },
    citizens: { label: 'U.S. citizens / clearance only', bg: '#FEF2F2', fg: '#991B1B', bd: '#FECACA' }
  };
  var STATUSES = [['saved', 'Saved'], ['applied', 'Applied'], ['interviewing', 'Interview'], ['offer', 'Offer'], ['closed', 'Not selected / closed']];
  // Major / field of study → the types of position it usually leads to (for "Best match for you").
  var MAJOR_CATS = [
    [/recruit|talent|human resources|\bhr\b|people (analytics|ops|operations)|organizational|industrial.?organizational/i, ['People & recruiting', 'Operations & supply chain']],
    [/computer|software|informatics|information (science|systems|tech)|cyber|computing/i, ['Software engineering', 'Data & AI']],
    [/data|statistic|math|analytics|actuar|machine learning|artificial/i, ['Data & AI', 'Software engineering', 'Finance & consulting']],
    [/electrical|computer engineering|mechanical|aerospace|civil|chemical|industrial|materials|biomedical|engineering|physics|robot/i, ['Hardware & engineering', 'Research & science']],
    [/human.?computer|hci|design|ux|interaction|architecture|media/i, ['Product & design', 'Software engineering']],
    [/business|finance|econom|account|management|consult|commerce|mba/i, ['Finance & consulting', 'Operations & supply chain', 'Marketing & sales']],
    [/marketing|communication|journalism|advertis/i, ['Marketing & sales', 'Product & design']],
    [/biology|chemistry|neuro|psych|health|public health|pharm|medicine|nursing|environment/i, ['Research & science', 'Data & AI']],
    [/supply|logistics|operations|policy|international relations|political/i, ['Operations & supply chain', 'Finance & consulting']]
  ];

  // Cards / Table view, remembered per browser (sandboxed storage can throw).
  function layoutPref(v) {
    try { if (v === undefined) return localStorage.getItem('caravan.jobboard.layout') === 'table' ? 'table' : 'cards'; localStorage.setItem('caravan.jobboard.layout', v); } catch (e) {}
    return v || 'cards';
  }
  var DEFAULT_F = function () {
    return { what: '', whats: [], where: '', country: '', state: '', city: '', roles: {}, cats: {}, role: 'all', days: '', work: {}, cat: '', spon: 'open', ev: '', visa: {}, pay: '', startups: false, skills: {}, maxYears: '', deg: '', src: '' };
  };
  var S = {
    host: null, root: null, db: null, uid: null, jobs: [], parts: {}, meta: null, loading: true, dbMissing: false, unsubs: [],
    f: DEFAULT_F(), sort: 'match', sel: null, open: null, openList: [], items: [], excluded: 0, view: 'search', shown: 36, pill: null, mobileDetail: false,
    layout: layoutPref(), tracker: {}, searches: [], agent: null, aBusy: false, aStatus: '', aTried: false, resume: null, interests: null, lastVisit: '', prevVisit: '', rStatus: '', rBusy: false, showProfile: false, profile: { school: '', major: '', field: '', degree: '', grad: '', skills: [] }, saving: null
  };

  // ---------- matching (Handshake-style "for you") ----------
  function profileCats() {
    // resume target roles and interests first (most specific), then field of study from the Caravan profile
    var R = S.resume || {}, out = [];
    [((R.targetRoles || []).join(' ')), ((R.interests || []).join(' ')), ((R.education || []).map(function (e) { return e.field; }).join(' ')), S.profile.major + ' ' + S.profile.field].forEach(function (m) {
      MAJOR_CATS.forEach(function (r) { if (m && r[0].test(m)) r[1].forEach(function (c) { if (out.indexOf(c) < 0) out.push(c); }); });
    });
    return out;
  }
  function profDeg() { var d = S.profile.degree || ''; return /ph\.?d|doctor/i.test(d) ? 'PhD' : /master|m\.?s\b|mba|meng/i.test(d) ? 'MS' : /bachelor|b\.?s\b|b\.?a\b|undergrad/i.test(d) ? 'BS' : ''; }
  function wantsRole() {
    var y = parseInt(S.profile.grad, 10); if (!y) return '';
    var now = new Date(), months = (y - now.getFullYear()) * 12 + (5 - now.getMonth());
    return months <= 12 ? 'New grad' : 'Internship';
  }
  // New matching model (caravan-match.js): eight weighted factors incl. employer sponsorship history from DOL data.
  var MP = { key: '', P: null };
  function matchProfile() {
    var key = JSON.stringify([S.resume && S.resume.updated, S.resume && (S.resume.skills || []).length, S.profile, S.interests]);
    if (MP.key !== key) { MP.key = key; MP.P = window.CaravanMatch.profile(S.resume, S.profile, { careerFams: careerFams() }); }
    return MP.P;
  }
  function match(j) {
    if (window.CaravanMatch) {
      var m = window.CaravanMatch.score(j, matchProfile());
      if (!hasProfile()) m.why = m.why.filter(function (w) { return !/^Right level|^A .* role/.test(w); });
      return m;
    }
    return matchLegacy(j);
  }
  function matchLegacy(j) {
    var score = 0, why = [], cats = profileCats(), deg = profDeg(), role = wantsRole();
    var ci = cats.indexOf(j.category);
    if (ci === 0) { score += 35; why.push(S.resume ? 'Fits the roles and interests on your resume' : 'Fits your field of study'); } else if (ci > 0) { score += 22; why.push('Related to your field of study'); }
    var RANK = { Associate: 0, BS: 1, MS: 2, PhD: 3 };
    if (!deg && S.resume && (S.resume.education || []).length) { var ed = S.resume.education[0].degree || ''; deg = /ph\.?d|doctor/i.test(ed) ? 'PhD' : /master|m\.?s|mba|meng/i.test(ed) ? 'MS' : /bachelor|b\.?s|b\.?a/i.test(ed) ? 'BS' : ''; }
    if (deg) {
      if (!j.degrees || !j.degrees.length) score += 8;
      else if (j.degrees.some(function (d) { return RANK[d] <= RANK[deg]; })) { score += 15; why.push('Your degree meets what it asks for (' + j.degrees.join(' / ') + ')'); }
    }
    if (role && j.type === role) { score += 15; why.push(role === 'Internship' ? 'Internship fits your class year' : 'Full-time fits your graduation date'); }
    var R = S.resume || {};
    var mine = S.profile.skills.concat(R.skills || []).map(function (s) { return String(s).toLowerCase(); });
    var shared = (j.skills || []).filter(function (s) { return mine.indexOf(s.toLowerCase()) >= 0; });
    if (shared.length) { score += Math.min(20, shared.length * 7); why.push('Skills you have: ' + shared.slice(0, 4).join(', ')); }
    // languages the posting asks for vs languages the student speaks (from resume)
    var spoken = (R.languages || []).map(function (l) { return String(l.language || l).toLowerCase(); });
    var gaps = [];
    (j.langs || []).forEach(function (L) {
      var has = spoken.some(function (x) { return x.indexOf(L.toLowerCase()) >= 0 || (L === 'Mandarin' && /chinese|mandarin/.test(x)); });
      if (has) { score += 20; why.push('You speak ' + L + ' — the role asks for it'); } else if (R.languages) { score -= 20; gaps.push('Asks for ' + L); } else gaps.push('Asks for ' + L);
    });
    // past roles and target roles vs this title (resume work history)
    var STOP = /^(intern|internship|summer|fall|spring|winter|20\d\d|new|grad|graduate|early|career|and|of|the|for|i|ii|associate|junior|program|co-op|student|assistant|-|–|&)$/i;
    var tw = String(j.title).toLowerCase().split(/[^a-z+#]+/).filter(function (w) { return w.length > 2 && !STOP.test(w); });
    var hit = null;
    (R.experience || []).forEach(function (e) {
      if (hit) return;
      var ew = String(e.title || '').toLowerCase().split(/[^a-z+#]+/).filter(function (w) { return w.length > 2 && !STOP.test(w); });
      var common = ew.filter(function (w) { return tw.indexOf(w) >= 0 || tw.some(function (t) { return t.slice(0, 5) === w.slice(0, 5); }); });
      if (common.length) hit = e;
    });
    if (hit) { score += 15; why.push('Your experience: ' + hit.title + (hit.organization ? ' at ' + hit.organization : '')); }
    var tr = (R.targetRoles || []).filter(function (t) { return String(t).toLowerCase().split(/\s+/).some(function (w) { return w.length > 3 && tw.indexOf(w) >= 0; }); });
    if (tr.length && !hit) { score += 10; why.push('Matches a role you’re aiming for: ' + tr[0]); }
    var ints = (R.interests || []).filter(function (t) { var w = String(t).toLowerCase(); return w.length > 2 && (String(j.title).toLowerCase().indexOf(w) >= 0 || String(j.category).toLowerCase().indexOf(w) >= 0 || (j.skills || []).join(' ').toLowerCase().indexOf(w) >= 0); });
    if (ints.length) { score += 8; why.push('Connects to your interest in ' + ints.slice(0, 2).join(', ')); }
    if (R.years != null && j.min_years != null && j.min_years > R.years) { score -= 15; gaps.push('Asks for ' + j.min_years + '+ years of experience (you have about ' + R.years + ')'); }
    if (j.sponsorship === 'yes') { score += 15; why.push('Posting says it sponsors'); }
    else if (j.sponsorship === 'unspecified') score += 5;
    var d = daysAgo(j.posted); if (d !== null && d <= 7) score += 5;
    return { score: Math.max(0, Math.min(100, score)), why: why, gaps: gaps };
  }
  function hasProfile() { return !!((S.interests || []).length || S.resume || S.profile.major || S.profile.field || S.profile.degree || S.profile.grad || S.profile.skills.length); }


  // ---------- job locations -> country / state or province / city ----------
  // Postings write places many ways ("San Francisco, CA", "US, CA, Santa Clara", street addresses, "Remote (US)").
  var COUNTRY_ALIAS = { 'united states': 'United States', 'united states of america': 'United States', 'usa': 'United States', 'us': 'United States', 'u.s.': 'United States', 'u.s.a.': 'United States',
    'canada': 'Canada', 'united kingdom': 'United Kingdom', 'uk': 'United Kingdom', 'england': 'United Kingdom', 'scotland': 'United Kingdom', 'wales': 'United Kingdom', 'great britain': 'United Kingdom',
    'india': 'India', 'singapore': 'Singapore', 'germany': 'Germany', 'ireland': 'Ireland', 'france': 'France', 'netherlands': 'Netherlands', 'the netherlands': 'Netherlands', 'israel': 'Israel',
    'japan': 'Japan', 'china': 'China', 'australia': 'Australia', 'mexico': 'Mexico', 'brazil': 'Brazil', 'poland': 'Poland', 'switzerland': 'Switzerland', 'spain': 'Spain', 'south korea': 'South Korea',
    'korea': 'South Korea', 'taiwan': 'Taiwan', 'hong kong': 'Hong Kong', 'united arab emirates': 'United Arab Emirates', 'uae': 'United Arab Emirates', 'philippines': 'Philippines', 'sweden': 'Sweden',
    'denmark': 'Denmark', 'italy': 'Italy', 'portugal': 'Portugal', 'belgium': 'Belgium', 'austria': 'Austria', 'czech republic': 'Czech Republic', 'czechia': 'Czech Republic', 'romania': 'Romania',
    'argentina': 'Argentina', 'colombia': 'Colombia', 'chile': 'Chile', 'costa rica': 'Costa Rica', 'vietnam': 'Vietnam', 'indonesia': 'Indonesia', 'malaysia': 'Malaysia', 'thailand': 'Thailand',
    'new zealand': 'New Zealand', 'south africa': 'South Africa', 'nigeria': 'Nigeria', 'kenya': 'Kenya', 'egypt': 'Egypt', 'saudi arabia': 'Saudi Arabia', 'qatar': 'Qatar', 'turkey': 'Turkey', 'türkiye': 'Turkey',
    'greece': 'Greece', 'finland': 'Finland', 'norway': 'Norway', 'hungary': 'Hungary', 'ukraine': 'Ukraine', 'pakistan': 'Pakistan', 'bangladesh': 'Bangladesh', 'estonia': 'Estonia', 'luxembourg': 'Luxembourg' };
  var PROVINCES = { BC: 'British Columbia', ON: 'Ontario', QC: 'Quebec', AB: 'Alberta', MB: 'Manitoba', SK: 'Saskatchewan', NS: 'Nova Scotia', NB: 'New Brunswick', NL: 'Newfoundland and Labrador', PE: 'Prince Edward Island' };
  var CITY_FIX = [[/^(greater )?(san francisco)( bay area)?$|^sf$|^bay area$/i, 'San Francisco'], [/^new york city$|^nyc$|^manhattan$/i, 'New York'], [/^greater (.+?)( area)?$/i, '$1'], [/^(.+?) (metro|metropolitan) area$/i, '$1']];
  function titleCase(t) { return t.toLowerCase().replace(/(^|[\s\-'.])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); }
  function stateCode(t) {
    var u = t.toUpperCase().replace(/\./g, '');
    if (STATE_NAMES[u] && t.length === 2) return { c: 'United States', s: u };
    if (u === 'DC' || /^district of columbia$/i.test(t)) return { c: 'United States', s: 'DC' };
    if (/^dc city$/i.test(t)) return null;
    for (var k in STATE_NAMES) if (STATE_NAMES[k].toLowerCase() === t.toLowerCase()) return { c: 'United States', s: k };
    if (PROVINCES[u] && t.length === 2) return { c: 'Canada', s: u };
    for (var q in PROVINCES) if (PROVINCES[q].toLowerCase() === t.toLowerCase()) return { c: 'Canada', s: q };
    return null;
  }
  function parsePlace(raw) {
    var t = String(raw || '').replace(/​/g, '').replace(/\((on-?site|hybrid|remote|in[- ]office|onsite)\)/ig, '').trim();
    if (/^(remote|anywhere|work from home|virtual)\b/i.test(t) && !/,/.test(t.replace(/^remote\s*[-–:]?\s*/i, ''))) {
      var rc = (t.match(/\((us|usa|united states|canada|uk)\)/i) || [])[1]; return { remote: true, c: rc ? COUNTRY_ALIAS[rc.toLowerCase()] : '' };
    }
    t = t.replace(/^(hybrid|on-?site|remote)\s*[-–:]\s*/i, '')
      .replace(/\bwashington,?\s+(d\.?\s?c\.?|district of columbia)(?=$|[\s,])/i, 'DC City, DC')
      .replace(/^united states-([^-]+)-(.+)$/i, '$2, $1, United States')
      .replace(/\s+(usa|u\.s\.a?\.?|united states)$/i, ', $1');
    var toks = t.split(/\s*[,|;]\s*|\s+[-–]\s+/).map(function (x) { return x.replace(/\s+\d{5}(-\d{4})?$/, '').trim(); }).filter(Boolean);
    var c = '', st = '', city = '', si = -1;
    toks.forEach(function (x, i) {
      var lx = x.toLowerCase();
      if (COUNTRY_ALIAS[lx]) { if (!c || c === 'United States') c = COUNTRY_ALIAS[lx]; return; }
      var sc = stateCode(x); if (sc && !st) { st = sc.s; c = c && c !== sc.c && c !== 'United States' ? c : sc.c; si = i; }
    });
    if (c && c !== 'United States' && st && STATE_NAMES[st] && !PROVINCES[st]) st = '';   // e.g. '…, GA, Canada'
    function okCity(x) { return x && !/\d|suite|ste\b|office|site\b|campus|center|hq|headquarters|building|plant|store|hub|flexible|any |multiple|various|remote|hybrid|full-time|part-time|[()\/]| or | and /i.test(x) && !COUNTRY_ALIAS[x.toLowerCase()] && !stateCode(x) && x.length <= 40; }
    if (si > 0 && okCity(toks[si - 1])) city = toks[si - 1];
    else if (si >= 0 && okCity(toks[si + 1]) && toks.length === si + 2) city = toks[si + 1];   // "US, CA, Santa Clara"
    else toks.some(function (x) { if (okCity(x)) { city = x; return true; } return false; });
    if (city) { CITY_FIX.forEach(function (f) { city = city.replace(f[0], f[1]); }); city = titleCase(city.trim()); }
    if (city === 'Dc City') { city = 'Washington'; st = 'DC'; c = 'United States'; }
    if (city) city = city.replace(/ (Facility|Area|Region)$/, '');
    return { c: c, s: st, city: city };
  }
  // All places for one job (cached on the job): [{c, s, city}] plus {remote:true} for remote roles.
  function placesOf(j) {
    if (j._pl) return j._pl;
    var out = [], remote = j.workplace === 'Remote' || (j.states || []).indexOf('Remote') >= 0;
    (j.locations || []).forEach(function (l) { var p = parsePlace(l); if (p.remote) { remote = true; return; } if (p.c || p.s || p.city) out.push(p); });
    var codes = (j.states || []).filter(function (x) { return STATE_NAMES[x]; });
    out.forEach(function (p) {
      if (!p.c && p.s) p.c = 'United States';
      if (!p.c && !p.s && p.city) { var k = cityHome()[p.city]; if (k) { p.c = k.c; p.s = k.s; } }
      if (!p.c && !p.s && codes.length === 1 && (j.locations || []).length === 1) { p.c = 'United States'; p.s = codes[0]; }
    });
    codes.forEach(function (cd) { if (!out.some(function (p) { return p.s === cd; })) out.push({ c: 'United States', s: cd, city: '' }); });
    if (remote) out.push({ remote: true, c: 'Remote', s: '', city: '' });
    j._pl = out; return out;
  }
  // City -> its most common {country, state} among postings that state both (e.g. Denver -> CO, Toronto -> ON).
  var _cityHome = null;
  function cityHome() {
    if (_cityHome && _cityHome.n === S.jobs.length) return _cityHome.m;
    var cnt = {};
    S.jobs.forEach(function (j) { (j.locations || []).forEach(function (l) { var p = parsePlace(l); if (p.city && p.s) { var k = p.c + '|' + p.s; cnt[p.city] = cnt[p.city] || {}; cnt[p.city][k] = (cnt[p.city][k] || 0) + 1; } }); });
    var m = {}; Object.keys(cnt).forEach(function (cty) { var best = Object.keys(cnt[cty]).sort(function (a, b) { return cnt[cty][b] - cnt[cty][a]; })[0]; m[cty] = { c: best.split('|')[0], s: best.split('|')[1] }; });
    _cityHome = { n: S.jobs.length, m: m }; return m;
  }
  function placeLabel(f) {
    if (!f.country && !f.state && !f.city) return f.where || '';
    if (f.country === 'Remote') return 'Remote';
    var st = f.state ? (f.country === 'Canada' ? PROVINCES[f.state] : STATE_NAMES[f.state] || f.state) : '';
    return [f.city, st, f.city || st ? '' : f.country].filter(Boolean).join(', ') || f.country;
  }
  function whatTerms(f) { var t = (f.whats || []).slice(); if (f.what && f.what.trim()) t.push(f.what.trim()); return t; }
  // ---------- filtering ----------
  function passes(j, f, skip) {
    f = f || S.f; skip = skip || '';
    var terms = whatTerms(f);   // several job types: a job matches if it fits ANY of them
    if (terms.length) {
      var hay = (j.title + ' ' + j.company + ' ' + (j.skills || []).join(' ') + ' ' + (j.category || '')).toLowerCase();
      var ttl = ' ' + String(j.title || '').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ') + ' ';
      if (!terms.some(function (t) { return isRole(t) ? roleIn(ttl, t) : t.toLowerCase().split(/\s+/).filter(Boolean).every(function (w) { return hay.indexOf(w) >= 0; }); })) return false;
    }
    if (f.country || f.state || f.city) {
      var pl = placesOf(j);
      if (f.country === 'Remote') { if (!pl.some(function (p) { return p.remote; })) return false; }
      else if (!pl.some(function (p) { return !p.remote && (!f.country || p.c === f.country) && (!f.state || p.s === f.state) && (!f.city || p.city === f.city); })) return false;
    } else if ((f.where || '').trim()) {   // searches saved before the country/state/city picker
      var where = f.where.trim().toLowerCase();
      if (/^remote/.test(where)) { if (j.workplace !== 'Remote' && (j.states || []).indexOf('Remote') < 0) return false; }
      else {
        var code = null; Object.keys(STATE_NAMES).forEach(function (k) { if (STATE_NAMES[k].toLowerCase() === where || k.toLowerCase() === where) code = k; });
        if (code) { if ((j.states || []).indexOf(code) < 0) return false; }
        else if ((j.locations || []).join(' | ').toLowerCase().indexOf(where) < 0) return false;
      }
    }
    var rs = Object.keys(f.roles || {}).filter(function (k) { return f.roles[k]; });
    if (skip !== 'role' && rs.length && rs.indexOf(j.type) < 0) return false;
    if (skip !== 'role' && !rs.length && f.role && f.role !== 'all' && j.type !== f.role) return false;
    if (skip !== 'days' && f.days && (!j.posted || String(j.posted) < new Date(Date.now() - Number(f.days) * 864e5).toISOString().slice(0, 10))) return false;
    var wk = Object.keys(f.work).filter(function (k) { return f.work[k]; });
    if (skip !== 'work' && wk.length && wk.indexOf(j.workplace || 'On-site') < 0) return false;
    var cs = Object.keys(f.cats || {}).filter(function (k) { return f.cats[k]; });
    if (skip !== 'cat' && cs.length && cs.indexOf(j.category) < 0) return false;
    if (skip !== 'cat' && !cs.length && f.cat && j.category !== f.cat) return false;
    if (!eligible(j)) return false;   // never list a job that isn't open to international students
    if (skip !== 'ev' && f.ev === 'says' && j.sponsorship !== 'yes') return false;
    if (skip !== 'ev' && f.ev === 'frequent' && j.sponsorship !== 'yes' && !((j.h1b || {}).ef >= 10)) return false;
    if (skip !== 'ev' && f.ev === 'h1b' && !((j.h1b || {}).ef >= 10)) return false;   // employer track record only, whatever the posting says
    if (skip !== 'ev' && f.ev === 'both' && !(j.sponsorship === 'yes' && (j.h1b || {}).ef >= 10)) return false;
    if (skip !== 'visa' && !visaPass(j, f.visa)) return false;   // visa chips combine with AND
    if (skip !== 'pay' && f.pay) { var pa = payAnnual(j); if (f.pay === 'listed' ? !j.pay : !(pa && pa >= Number(f.pay))) return false; }
    if (skip !== 'startups' && f.startups && !j.startup) return false;
    var sk = Object.keys(f.skills).filter(function (k) { return f.skills[k]; });
    if (skip !== 'skills' && sk.length && !sk.every(function (s) { return (j.skills || []).indexOf(s) >= 0; })) return false;
    if (skip !== 'exp' && f.maxYears !== '' && j.min_years != null && j.min_years > Number(f.maxYears)) return false;
    if (skip !== 'deg' && f.deg && j.degrees && j.degrees.length && j.degrees.indexOf(f.deg) < 0) return false;
    if (skip !== 'src' && f.src && srcLabel(j) !== f.src) return false;
    return true;
  }
  // Open to international students: the posting says it sponsors, or the employer has DOL-certified H-1B filings
  // (exact or brand name match). "No sponsorship" and citizens/clearance-only postings are always out.
  function eligible(j) {
    var s = j.sponsorship || 'unspecified', h = j.h1b || {};
    if (s === 'no' || s === 'citizens') return false;
    if (s === 'yes') return true;
    return (h.f || 0) > 0 && (h.m === 'exact' || h.m === 'brand');
  }
  function evRank(j) { var h = j.h1b || {}; return (j.sponsorship === 'yes' ? 1e6 : 0) + Math.min(h.ef || 0, 9e5); }
  // Phase 1 (Nov 12, 2026): the app's Opportunities sub-tabs (data-sub on #caravan-jobs-root): internships · fulltime ·
  // oncampus (coming soon) · myjobs. Internships and Full-time show only that job type everywhere on the board.
  function typeOk(j) { if (S.sub === 'sponsored') return !S.jtype || j.type === S.jtype; return S.sub === 'internships' ? j.type === 'Internship' : S.sub === 'fulltime' ? j.type === 'New grad' : true; }
  function results() {
    var L = S.jobs.filter(function (j) { return passes(j) && typeOk(j); });
    if (S.sort === 'match' && hasProfile()) {
      L.forEach(function (j) { j._m = match(j); });
      L.sort(function (a, b) { return b._m.score - a._m.score || String(b.posted || '').localeCompare(String(a.posted || '')); });
    } else if (S.sort === 'pay') {
      L.sort(function (a, b) { return (payAnnual(b) || 0) - (payAnnual(a) || 0) || String(b.posted || '').localeCompare(String(a.posted || '')); });
    } else if (S.sort === 'recent') {
      L.sort(function (a, b) { return String(b.posted || '').localeCompare(String(a.posted || '')) || evRank(b) - evRank(a); });
    } else {   // strongest visa evidence first: says it sponsors, then most entry-level H-1Bs; newer first within a tier
      L.sort(function (a, b) { var ta = evidence(a).tier, tb = evidence(b).tier; return tb - ta || String(b.posted || '').localeCompare(String(a.posted || '')) || evRank(b) - evRank(a); });
    }
    return L;
  }
  function srcLabel(j) { return j.source === 'YC' ? 'YC startups' : j.source === 'Hacker News' ? 'Hacker News' : 'Company career sites'; }
  function count(skip, mod) { var f = JSON.parse(JSON.stringify(S.f)); mod(f); return S.jobs.filter(function (j) { return passes(j, f, ''); }).length; }

  // ---------- persistence (private to the student) ----------
  function persist() {
    var data = { tracker: S.tracker, searches: S.searches, resume: S.resume, interests: S.interests, agent: S.agent, lastVisit: S.lastVisit, updated: new Date().toISOString() };
    local(data);
    if (!S.db || !S.uid) return;
    clearTimeout(S.saving);
    S.saving = setTimeout(function () { S.db.doc('data/users/' + S.uid + '/jobboard').set(data).catch(function () {}); }, 400);
  }
  function setStatus(j, status) {
    var prev = S.tracker[j.id];
    if (!status) delete S.tracker[j.id];
    else {
      var t = { status: status, at: today(), job: { id: j.id, title: j.title, company: j.company, url: j.url, locations: (j.locations || []).slice(0, 2), type: j.type, sponsorship: j.sponsorship } };
      if (prev) { if (prev.rem) t.rem = prev.rem; if (prev.iv) t.iv = prev.iv; }
      if (!prev || prev.status !== status) stageDefaults(t);   // Nov 13, 2026: each stage sets its reminder
      S.tracker[j.id] = t;
    }
    persist();
  }
  // ---------- application reminders (Nov 13, 2026) ----------
  // Every tracked job carries one reminder { date: 'YYYY-MM-DD' (local), note, auto, done }. Moving a job to a new stage sets
  // that stage's default reminder unless the student set their own (auto: false) for a date that hasn't passed.
  // Saved → apply within 3 days · Applied → follow up after 7 days · Interview → the day before the interview date
  // (2 days out until the student adds the date) · Offer → reply within 3 days · Not selected → no reminder.
  var STAGE_DEF = { saved: [3, 'Apply'], applied: [7, 'Follow up if you haven’t heard back'], offer: [3, 'Reply to the offer (check its deadline)'] };
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function localToday() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function addD(k, n) { var d = new Date(k + 'T12:00:00Z'); if (isNaN(d)) d = new Date(); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function stageDefaults(t) {
    var r = t.rem;
    if (r && !r.auto && !r.done && r.date >= localToday()) return;
    if (t.status === 'closed') { delete t.rem; return; }
    if (t.status === 'interviewing') { t.rem = t.iv ? { date: addD(t.iv, -1), note: 'Interview tomorrow: prepare', auto: true } : { date: addD(localToday(), 2), note: 'Add your interview date', auto: true }; return; }
    var d = STAGE_DEF[t.status]; if (d) t.rem = { date: addD(localToday(), d[0]), note: d[1], auto: true };
  }
  function dueList() {
    var td = localToday();
    return Object.keys(S.tracker).map(function (id) { return { id: id, t: S.tracker[id] }; })
      .filter(function (x) { var r = x.t.rem; return r && !r.done && r.date && r.date <= td && x.t.status !== 'closed'; })
      .sort(function (a, b) { return a.t.rem.date.localeCompare(b.t.rem.date); });
  }
  function remTitle(t) { var j = t.job || {}; return (t.rem.note || 'Reminder') + ': ' + (j.title || 'Job') + (j.company ? ' at ' + j.company : ''); }
  function remGcal(t) {
    var j = t.job || {}, u = safeUrl(j.url);
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + enc(remTitle(t)) + '&dates=' + t.rem.date.replace(/-/g, '') + '/' + addD(t.rem.date, 1).replace(/-/g, '') +
      '&details=' + enc((u ? 'Posting: ' + u + '\n\n' : '') + 'From your Caravan applications tracker');
  }
  function remIcs(t) {
    var j = t.job || {}, u = safeUrl(j.url);
    var esc = function (x) { return String(x || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1'); };
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Caravan//Jobs//EN', 'BEGIN:VEVENT', 'UID:job-' + String(j.id || Date.now()).replace(/[^A-Za-z0-9._-]/g, '-') + '-' + t.rem.date + '@caravan',
      'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + t.rem.date.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + addD(t.rem.date, 1).replace(/-/g, ''),
      'SUMMARY:' + esc(remTitle(t)), 'DESCRIPTION:' + esc((u ? 'Posting: ' + u + '\n\n' : '') + 'From your Caravan applications tracker')];
    if (u) L.push('URL:' + u);
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(remTitle(t)), 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR');
    try {
      var a = document.createElement('a'), href = URL.createObjectURL(new Blob([L.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }));
      a.href = href; a.download = 'caravan-reminder-' + t.rem.date + '.ics'; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(href); }, 10000);
    } catch (e) {}
  }
  // ---------- CSS (v4: dense card grid + filter chips + job modal) ----------
  var CSS = '' +
    '.jb{display:flex;flex-direction:column;gap:14px;font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '.jb *{box-sizing:border-box}' +
    '.jb h2{margin:0;font-family:Newsreader,Georgia,serif;font-weight:700;font-size:28px;letter-spacing:-.015em}' +
    '.jb .head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}' +
    '.jb .tabs{display:flex;gap:4px;padding:4px;background:#FBF7F0;border-radius:12px}' +
    '.jb .tabs button{min-height:38px;padding:0 14px;border:0;border-radius:9px;background:transparent;font:inherit;font-size:14px;font-weight:600;color:#1E293B;cursor:pointer}' +
    '.jb .tabs button[aria-pressed=true]{background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.12)}' +
    // promise banner
    '.jb .promise{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:12px 16px;border-radius:14px;background:#1E293B;color:#fff}' +
    '.jb .promise .seal{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;background:#D97706;color:#1E293B;font-weight:700;font-size:17px}' +
    '.jb .promise .ptxt{flex:1 1 320px;display:flex;flex-direction:column;gap:2px;font-size:14px;line-height:1.45}.jb .promise .ptxt b{font-size:15px}' +
    '.jb .promise details{flex:0 0 auto;font-size:13px}.jb .promise summary{cursor:pointer;font-weight:600;color:#F7D9A0;min-height:32px;display:flex;align-items:center}' +
    '.jb .promise details[open]{flex-basis:100%}.jb .promise details ul{margin:6px 0 0;padding-left:18px;line-height:1.5;color:#FBF7F0}' +
    // search hero
    '.jb .hero{display:flex;flex-direction:column;gap:10px;padding:14px;background:#fff;border:1px solid #EDE4D6;border-radius:18px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);box-shadow:0 2px 10px rgba(120,72,28,.05)}' +
    '.jb .sbar{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) auto;gap:8px;align-items:stretch}' +
    '.jb .sbar .whatwrap{position:relative;min-width:0}' +
    '.jb .sbar label{display:flex;align-items:center;gap:8px;min-height:50px;padding:4px 12px;border:1px solid #D6CCBD;border-radius:12px;background:#fff;cursor:text}' +
    '.jb .sbar .what{flex-wrap:wrap;width:100%}' +
    '.jb .sbar label b{font-size:12px;color:#57534E;font-weight:700;text-transform:uppercase;letter-spacing:.04em}' +
    '.jb .sbar input{flex:1;min-width:120px;height:40px;border:0;outline:none;font:inherit;font-size:16px;color:#1E293B;background:transparent}' +
    '.jb .sbar select{flex:1;min-width:0;height:40px;border:0;outline:none;font:inherit;font-size:15px;color:#1E293B;background:transparent;cursor:pointer}' +
    '.jb .sbar label:focus-within{border-color:#C2410C;box-shadow:0 0 0 3px #FDF1E7}' +
    '.jb .sbar .chips{display:contents}.jb .sbar .chip{display:inline-flex;align-items:center;gap:2px;padding:3px 3px 3px 10px;border-radius:999px;background:#FDF1E7;color:#9A3412;font-size:14px;font-weight:600}' +
    '.jb .sbar .chip button{min-width:28px;min-height:28px;border:0;border-radius:50%;background:transparent;color:#9A3412;font-size:16px;cursor:pointer}' +
    '.jb .sbar .wherebox{display:flex;gap:8px;min-width:0}.jb .sbar .where{flex:1 1 0;min-width:0}' +
    '.jb .btn{min-height:50px;padding:0 22px;border-radius:12px;border:0;background:#C2410C;color:#fff;font:inherit;font-weight:700;font-size:15px;cursor:pointer}.jb .btn:hover{background:#C2410C}' +
    '.jb .rmenu{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:40;max-height:340px;overflow:auto;background:#fff;border:1px solid #D6CCBD;border-radius:12px;box-shadow:0 10px 24px rgba(120,72,28,.16);padding:6px}' +
    '.jb .ropt{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:6px 10px;border:0;border-radius:8px;background:transparent;font:inherit;font-size:15px;color:#1E293B;text-align:left;cursor:pointer}' +
    '.jb .ropt:hover,.jb .ropt.hi{background:#FBF7F0}.jb .ropt .rk{flex:1}.jb .ropt small{color:#57534E;font-size:13px}.jb .ropt.add{color:#C2410C;font-weight:600}' +
    '.jb .ropt .box{flex:0 0 22px;width:22px;height:22px;border:2px solid #A8A29E;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;color:#fff}' +
    '.jb .ropt[aria-selected="true"] .box{background:#C2410C;border-color:#C2410C}.jb .rnote{padding:8px 10px;font-size:12px;color:#57534E}' +
    // workplace segmented control + filter chips
    '.jb .row2{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}' +
    '.jb .seg{display:inline-flex;gap:2px;padding:3px;background:#F4EEE4;border-radius:999px}' +
    '.jb .seg button{min-height:34px;padding:0 14px;border:0;border-radius:999px;background:transparent;font:inherit;font-size:13px;font-weight:600;color:#44403C;cursor:pointer}' +
    '.jb .seg button[aria-pressed=true]{background:#1E293B;color:#fff}' +
    '.jb .pills{display:flex;flex-wrap:wrap;gap:8px;position:relative}' +
    '.jb .pill{min-height:36px;padding:0 13px;border-radius:999px;border:1px solid #D6CCBD;background:#fff;font:inherit;font-size:13px;font-weight:600;color:#1E293B;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap}' +
    '.jb .pill:hover{border-color:#A8A29E}.jb .pill.on{background:#1E293B;border-color:#1E293B;color:#fff}' +
    '.jb .pill.vpill{border-color:#047857;color:#065F46;background:#FBF7F0}.jb .pill.vpill.on{background:#065F46;color:#fff}' +
    '.jb .pill .car{font-size:10px;opacity:.7}' +
    '.jb .pop{position:absolute;z-index:40;top:calc(100% + 6px);left:0;min-width:270px;max-width:min(420px,calc(100vw - 32px));padding:14px;background:#fff;border:1px solid #D6CCBD;border-radius:14px;box-shadow:0 12px 30px rgba(120,72,28,.18);display:flex;flex-direction:column;gap:8px}' +
    '.jb .pop h5{margin:0 0 2px;font-size:13px;color:#44403C;text-transform:uppercase;letter-spacing:.04em}' +
    '.jb .opt{display:flex;gap:8px;align-items:center;font-size:14px;cursor:pointer;min-height:32px}' +
    '.jb .opt input{width:17px;height:17px;margin:0;accent-color:#C2410C}.jb .opt small{margin-left:auto;padding-left:10px;color:#57534E}' +
    '.jb .chips{display:flex;flex-wrap:wrap;gap:6px}' +
    '.jb .chip{min-height:30px;padding:0 10px;border-radius:999px;border:1px solid #D6CCBD;background:#fff;color:#1E293B;font:inherit;font-size:12px;font-weight:600;cursor:pointer}' +
    '.jb .chip[aria-pressed=true]{background:#1E293B;border-color:#1E293B;color:#fff}' +
    // results header
    '.jb .sub{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:14px;color:#57534E}' +
    '.jb .sub b{color:#1E293B}.jb .sub select{height:36px;border:1px solid #D6CCBD;border-radius:9px;padding:0 8px;font:inherit;font-size:13px;background:#fff;color:#1E293B}' +
    '.jb .ghost{min-height:36px;padding:0 12px;border-radius:9px;border:1px solid #C2410C;background:#fff;color:#C2410C;font:inherit;font-weight:600;font-size:13px;cursor:pointer}' +
    '.jb .ext{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px;color:#57534E}' +
    '.jb .ext a{padding:3px 9px;border-radius:7px;border:1px solid #D6CCBD;color:#1E293B;text-decoration:none;font-weight:600;background:#fff}' +
    '.jb .alerts{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:13px}' +
    '.jb .alert{display:inline-flex;align-items:center;border:1px solid #D6CCBD;border-radius:999px;background:#fff;overflow:hidden}' +
    '.jb .alert button{border:0;background:transparent;min-height:32px;padding:0 10px;font:inherit;font-size:12px;font-weight:600;color:#1E293B;cursor:pointer}' +
    '.jb .alert .new{background:#D97706;color:#1E293B;border-radius:999px;padding:1px 7px;margin-left:6px}' +
    // card grid
    '.jb .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(270px,100%),1fr));gap:14px}' +
    '.jb .card{position:relative;display:flex;flex-direction:column;gap:8px;padding:14px 14px 0;background:#fff;border:1px solid #EDE4D6;border-radius:16px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);cursor:pointer;transition:box-shadow 160ms ease-out,border-color 160ms ease-out,transform 160ms ease-out;overflow:hidden}' +
    '.jb .card:hover{border-color:var(--n-300,#DDD6CA);box-shadow:var(--shadow-2,0 1px 2px rgba(15,46,35,.05),0 14px 32px -14px rgba(15,46,35,.16));transform:translateY(-2px)}' +
    '.jb .card:focus-within{border-color:#C2410C;box-shadow:0 0 0 2px #C2410C}' +
    '.jb .ctop{display:flex;align-items:center;gap:10px;padding-right:38px}' +
    '.jb .logo{flex:0 0 40px;width:40px;height:40px;border-radius:11px;display:flex;align-items:center;justify-content:center;color:#fff;font-family:Newsreader,Georgia,serif;font-weight:700;font-size:17px}' +
    '.jb .cco{display:flex;flex-direction:column;min-width:0}.jb .cco b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.jb .cco span{font-size:12px;color:#57534E}' +
    '.jb .heart{position:absolute;top:10px;right:10px;width:36px;height:36px;border:1px solid #EDE4D6;border-radius:50%;background:#fff;font-size:17px;line-height:1;color:#57534E;cursor:pointer}' +
    '.jb .heart[aria-pressed=true]{background:#D97706;border-color:#D97706;color:#1E293B}' +
    '.jb .ctitle{all:unset;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:16px;font-weight:700;line-height:1.3;color:#1E293B;cursor:pointer}' +
    '.jb .ctitle:focus-visible{outline:2px solid #C2410C;outline-offset:2px;border-radius:4px}' +
    '.jb .cmeta{font-size:13px;color:#57534E;line-height:1.4}' +
    '.jb .badges{display:flex;flex-wrap:wrap;gap:5px}' +
    '.jb .b{padding:3px 9px;border-radius:999px;font-size:12px;font-weight:600;background:#F4EEE4;color:#44403C}' +
    '.jb .b.pay{background:#FFF4DE;color:#5C3F0B}.jb .b.new{background:#D97706;color:#1E293B}.jb .b.match{background:#F1F5F9;color:#334155}.jb .b.trk{background:#F3E3F4;color:#5A2560}' +
    '.jb .b.yes{background:#065F46;color:#fff}' +
    '.jb .empty{padding:28px;text-align:center;background:#fff;border:1px dashed #D6CCBD;border-radius:14px;color:#57534E;font-size:15px;line-height:1.5}' +
    '.jb .more{align-self:center;min-height:44px;padding:0 22px;border-radius:999px;border:1px solid #C2410C;background:#fff;color:#C2410C;font:inherit;font-weight:700;cursor:pointer}' +
    // modal
    '.jb .ov{position:fixed;inset:0;z-index:1000;background:rgba(12,32,26,.45);display:flex;justify-content:center;align-items:flex-start;padding:4vh 16px;overflow-y:auto}' +
    '.jb .modal{position:relative;width:min(820px,100%);background:#fff;border-radius:20px;box-shadow:0 24px 60px rgba(0,0,0,.25);display:flex;flex-direction:column}' +
    '.jb .mbar{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:rgba(255,255,255,.96);border-bottom:1px solid #EDE4D6;border-radius:20px 20px 0 0}' +
    '.jb .mbar .nav{display:flex;gap:6px}.jb .mbtn{min-width:40px;min-height:40px;padding:0 12px;border:1px solid #EDE4D6;border-radius:10px;background:#fff;font:inherit;font-size:14px;font-weight:600;color:#1E293B;cursor:pointer}.jb .mbtn:disabled{opacity:.4;cursor:default}' +
    '.jb .detail{display:flex;flex-direction:column;gap:16px;padding:20px 24px 24px}' +
    '.jb .detail h3{margin:0;font-family:Newsreader,Georgia,serif;font-size:26px;line-height:1.2}' +
    '.jb .detail h4{margin:0;font-size:15px}' +
    '.jb .dhead{display:flex;gap:14px;align-items:flex-start}.jb .dhead .logo{flex-basis:52px;width:52px;height:52px;font-size:22px;border-radius:14px}' +
    '.jb .sec{display:flex;flex-direction:column;gap:8px;padding-top:14px;border-top:1px solid #EDE4D6}' +
    '.jb .acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}' +
    '.jb .apply{min-height:46px;display:inline-flex;align-items:center;padding:0 20px;border-radius:12px;background:#C2410C;color:#fff;font-weight:700;font-size:15px;text-decoration:none}.jb .apply:hover{background:#C2410C;color:#fff}' +
    '.jb .acts select{height:46px;border:1px solid #D6CCBD;border-radius:12px;padding:0 10px;font:inherit;font-size:14px;background:#fff;color:#1E293B}' +
    '.jb .save{min-height:46px;padding:0 14px;border-radius:12px;border:1px solid #D6CCBD;background:#fff;font:inherit;font-weight:600;font-size:14px;color:#1E293B;cursor:pointer}' +
    '.jb .save[aria-pressed=true]{background:#D97706;border-color:#D97706;color:#1E293B}' +
    '.jb .vbox{display:flex;flex-direction:column;gap:8px;padding:14px 16px;border-radius:14px;background:#FDF1E7;border:1px solid #FED7AA;color:#065F46}' +
    '.jb .vbox.t1{background:#FDFBF7;border-color:#D6CCBD;color:#334155}' +
    '.jb .vbox h4{font-size:16px}.jb .vbox q{font-style:italic}.jb .vbox ul{margin:0;padding-left:18px;font-size:14px;line-height:1.5}' +
    '.jb .vstats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}' +
    '.jb .stat{padding:10px;border-radius:10px;background:#FDFBF7;font-size:12px;color:#57534E;line-height:1.35}.jb .stat b{display:block;font-size:18px;color:#1E293B}' +
    '.jb .vbox .stat{background:rgba(255,255,255,.7)}' +
    '.jb .muted{font-size:13px;color:#57534E;line-height:1.5}' +
    '.jb .tags{display:flex;flex-wrap:wrap;gap:6px}.jb .tag{padding:3px 9px;border-radius:999px;background:#F4EEE4;font-size:12px;font-weight:600;color:#44403C}.jb .tag.sk{background:#FFF7ED;color:#7C2D12}' +
    '.jb .lnk{display:flex;flex-direction:column;gap:6px}.jb .lnk a{font-size:14px;font-weight:600;color:#C2410C}' +
    '.jb .why li{font-size:14px;line-height:1.5}' +
    // my jobs board
    '.jb .board{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}' +
    '.jb .col{display:flex;flex-direction:column;gap:8px;padding:12px;background:#FBF7F0;border-radius:12px}.jb .col h4{margin:0;font-size:14px}' +
    '.jb .tk{display:flex;flex-direction:column;gap:6px;padding:10px;background:#fff;border:1px solid #EDE4D6;border-radius:14px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);font-size:13px}' +
    '.jb .tk select{height:32px;border:1px solid #D6CCBD;border-radius:8px;font:inherit;font-size:12px;background:#fff}' +
    // for-you: resume profile + agent
    '.jb .foryou{display:flex;flex-direction:column;gap:10px}' +
    '.jb .prof{display:flex;flex-direction:column;gap:10px;padding:12px 16px;background:#fff;border:1px solid #EDE4D6;border-radius:14px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07)}' +
    '.jb .prof .row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}' +
    '.jb .prof h3{margin:0;font-size:16px}' +
    '.jb .prof .grid{grid-template-columns:repeat(auto-fit,minmax(230px,1fr))}' +
    '.jb .prof .grp{display:flex;flex-direction:column;gap:6px}.jb .prof .grp>span{font-size:12px;font-weight:700;color:#44403C;text-transform:uppercase;letter-spacing:.04em}' +
    '.jb .xchip{display:inline-flex;align-items:center;gap:4px;padding:3px 4px 3px 9px;border-radius:999px;background:#F4EEE4;font-size:12px;font-weight:600}' +
    '.jb .xchip button{border:0;background:transparent;min-width:22px;min-height:22px;font-size:14px;color:#57534E;cursor:pointer}' +
    '.jb .file{position:relative;display:inline-flex;align-items:center;min-height:38px;padding:0 14px;border-radius:9px;background:#C2410C;color:#fff;font-weight:700;font-size:13px;cursor:pointer}' +
    '.jb .file input{position:absolute;width:1px;height:1px;opacity:0}' +
    '.jb .rec{display:flex;flex-direction:column;gap:10px}' +
    '.jb .sfy{display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:16px;background:linear-gradient(180deg,#FFF7E8,#fff);border:1px solid #EBD3A4}' +
    '.jb .sfy h3{margin:0;font-size:18px;line-height:1.3}.jb .sfy .lede{margin:0;font-size:13px;line-height:1.5;color:#57534E}' +
    '.jb .sfy .irow{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.jb .sfy .irow>span{font-size:12px;font-weight:700;color:#5C3F0B;text-transform:uppercase;letter-spacing:.04em;margin-right:4px}' +
    '.jb .sfy .chip.rel{border-style:dashed}.jb .sfy .note{margin:0;font-size:13px;line-height:1.5;color:#5C3F0B}' +
    '.jb .morehd{margin:4px 0 -4px;font-size:16px}.jb .fywhy{margin:0;padding:7px 9px;border-radius:9px;background:#FFF4DE;color:#5C3F0B;font-size:12.5px;line-height:1.4;font-weight:600}' +
    '.jb .rec h3{margin:0;font-size:17px}' +
    '.jb .agent{display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:16px;background:linear-gradient(180deg,#F8FAFC,#fff);border:1px solid #CBD5E1}' +
    '.jb .agent h3{margin:0;font-size:18px}.jb .agent h4{margin:0;font-size:14px}' +
    '.jb .ahead{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:flex-start}' +
    '.jb .asum{margin:0;font-size:14px;line-height:1.5;color:#334155}' +
    '.jb .apicks{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(260px,300px);gap:10px;overflow-x:auto;padding-bottom:6px;scroll-snap-type:x mandatory}' +
    '.jb .apick{scroll-snap-align:start;display:flex;flex-direction:column;gap:6px;padding:12px 14px;background:#fff;border:1px solid #E2E8F0;border-radius:14px}' +
    '.jb .rank{font-family:Newsreader,Georgia,serif;font-weight:700;font-size:18px;color:#334155}' +
    '.jb .ptitle{border:0;background:none;padding:0;text-align:left;font:inherit;font-size:15px;font-weight:700;line-height:1.3;color:#1E293B;cursor:pointer}.jb .ptitle:hover{text-decoration:underline}' +
    '.jb .apick .c{font-size:13px;font-weight:600;color:#C2410C}' +
    '.jb .pwhy,.jb .pgap,.jb .pnext{margin:0;font-size:13px;line-height:1.45}.jb .pgap{color:#991B1B}.jb .pnext{color:#334155;font-weight:600}' +
    '.jb .aext{display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:1px solid #E2E8F0}.jb .qrow{display:flex;flex-direction:column;gap:4px}' +
    '/* v5 (2026-11-07): visa chips + evidence tags, Cards/Table view, match breakdown. Forest tokens with fallbacks; marked data-nx-skip so the theme layer leaves them alone. */' +
    '.jb .jx-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}' +
    '.jb .jx-ico{flex:0 0 auto;display:block}' +
    '.jb .jx-num{font-variant-numeric:tabular-nums;font-weight:600}' +
    '.jb .jx-vrow{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-family:var(--font-body,Figtree,system-ui,sans-serif)}' +
    '.jb .jx-vlab,.jb .jx-count{font:500 11px/1.4 var(--font-mono,\'JetBrains Mono\',ui-monospace,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--n-500,#8E897F);font-variant-numeric:tabular-nums}' +
    '.jb .jx-count{margin-left:auto}' +
    '.jb .jx-chip{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:6px 12px;border:1px solid var(--n-300,#DDD6CA);border-radius:999px;background:var(--surface,#FFFDF9);color:var(--n-800,#1E2A24);font:600 13px/1.2 var(--font-body,Figtree,system-ui,sans-serif);white-space:nowrap;cursor:pointer;transition:background-color 160ms ease-out,border-color 160ms ease-out,color 160ms ease-out,transform 160ms ease-out}' +
    '.jb .jx-chip:hover{background:var(--n-100,#F4EFE6)}.jb .jx-chip:active{transform:translateY(1px)}' +
    '.jb .jx-chip[aria-pressed=true]{background:var(--n-900,#0F2E23);border-color:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5)}.jb .jx-chip[aria-pressed=true]:hover{background:var(--n-950,#0A1F18)}' +
    '.jb .jx-cn{font-weight:500;font-variant-numeric:tabular-nums;color:var(--n-500,#8E897F)}.jb .jx-chip[aria-pressed=true] .jx-cn{color:var(--n-300,#DDD6CA)}' +
    '.jb .jx-legend{flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;font-size:12px;line-height:1.4;color:var(--n-600,#5F5C55)}.jb .jx-legend>span{display:inline-flex;align-items:center;gap:4px}' +
    '.jb .jx-tags{display:flex;flex-wrap:wrap;gap:6px}' +
    '.jb .jx-tag{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:3px 9px;border-radius:6px;background:var(--n-100,#F4EFE6);color:var(--n-700,#3F443E);font:500 12px/1.4 var(--font-body,Figtree,system-ui,sans-serif);white-space:nowrap}' +
    '.jb .jx-tag .jx-tt{overflow:hidden;text-overflow:ellipsis}' +
    '.jb .jx-tag.is-yes{font-weight:600;color:var(--n-900,#0F2E23)}.jb .jx-tag.is-no{color:var(--n-600,#5F5C55)}' +
    '.jb .jx-vzrow{display:contents}' +
    '.jb .jx-vz{display:inline-flex!important;align-items:center;gap:4px;padding:3px 10px 3px 7px;border-radius:999px;background:var(--vz-fill,#047857)!important;color:var(--vz-ink,#fff)!important;-webkit-text-fill-color:var(--vz-ink,#fff)!important;border:1.5px solid var(--vz-ring,transparent)!important;font:700 12.5px/1.35 var(--font-body,Figtree,system-ui,sans-serif)!important;letter-spacing:.01em;white-space:nowrap;box-shadow:0 0 0 1px rgba(0,0,0,.04),0 1px 2px rgba(0,0,0,.12)}' +
    '.jb .jx-vz *{color:inherit!important;-webkit-text-fill-color:inherit!important}.jb .jx-vz svg{stroke:currentColor!important;flex:0 0 auto}' +
    '.jb .jx-vfoot .jx-vnote,.jb .jx-vnote{color:var(--vz-note,#57534E)!important;-webkit-text-fill-color:var(--vz-note,#57534E)!important}' +
    '@media (forced-colors:active){.jb .jx-vz{forced-color-adjust:none;background:Highlight!important;color:HighlightText!important;-webkit-text-fill-color:HighlightText!important;border-color:HighlightText!important}}' +
    '.jb .jx-vfoot{margin:auto -14px 0;padding:10px 14px 12px;display:flex;flex-direction:column;gap:6px;border-top:1px solid var(--n-200,#EAE6DF)}' +
    '.jb .jx-vnote{font-size:12px;line-height:1.4;color:var(--n-600,#5F5C55);font-variant-numeric:tabular-nums}' +
    '.jb .jx-mb{position:relative;display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border:0;border-radius:6px;background:var(--n-100,#F4EFE6);color:var(--n-800,#1E2A24);font:600 12px/1.4 var(--font-body,Figtree,system-ui,sans-serif);font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer;transition:background-color 160ms ease-out,transform 160ms ease-out}' +
    '.jb .jx-mb::after{content:\'\';position:absolute;inset:-7px -3px}' +
    '.jb button.jx-mb:hover,.jb .jx-mb[aria-expanded=true]{background:var(--n-150,#EFE8DB)}.jb button.jx-mb:active{transform:translateY(1px)}.jb .jx-mb.is-static{cursor:default}.jb .jx-mb.is-static::after{content:none}' +
    '.jb .jx-pop{position:fixed;z-index:1100;width:min(340px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;display:flex;flex-direction:column;gap:12px;padding:14px 16px 16px;background:var(--surface,#FFFDF9);border:1px solid var(--n-200,#EAE6DF);border-radius:12px;box-shadow:var(--shadow-3,0 1px 3px rgba(15,46,35,.06),0 28px 64px -18px rgba(15,46,35,.3));color:var(--n-800,#1E2A24);font-family:var(--font-body,Figtree,system-ui,sans-serif)}' +
    '.jb .jx-ph{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}.jb .jx-ph b{display:block;font:600 15.5px/1.3 var(--font-display,var(--font-body,Figtree,system-ui,sans-serif));letter-spacing:-.01em;color:var(--n-900,#C2410C);font-variant-numeric:tabular-nums}.jb .jx-ph div>span{font-size:13px;line-height:1.45;color:var(--n-600,#5F5C55)}' +
    '.jb .jx-x{flex:0 0 auto;width:36px;height:36px;margin:-8px -10px 0 0;border:0;border-radius:8px;background:transparent;color:var(--n-600,#5F5C55);font:400 20px/1 var(--font-body,Figtree,system-ui,sans-serif);cursor:pointer;transition:background-color 160ms ease-out,transform 160ms ease-out}.jb .jx-x:hover{background:var(--n-100,#F4EFE6)}.jb .jx-x:active{transform:translateY(1px)}' +
    '.jb .jx-fl{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}' +
    '.jb .jx-f{display:grid;grid-template-columns:minmax(0,1fr) auto 28px;align-items:baseline;gap:4px 10px}' +
    '.jb .jx-fn{font-size:13px;font-weight:500;color:var(--n-800,#1E2A24)}.jb .jx-fw{font:500 11px/1.4 var(--font-mono,\'JetBrains Mono\',ui-monospace,monospace);letter-spacing:.06em;text-transform:uppercase;color:var(--n-500,#8E897F);font-variant-numeric:tabular-nums}.jb .jx-fs{font-size:13px;font-weight:600;text-align:right;color:var(--n-900,#0F2E23);font-variant-numeric:tabular-nums}' +
    '.jb .jx-bar{grid-column:1/-1;display:block;height:6px;border-radius:999px;background:var(--n-150,#EFE8DB);overflow:hidden}.jb .jx-bar>span{display:block;height:100%;border-radius:inherit;background:var(--accent,#D97706)}' +
    '.jb .jx-ft{grid-column:1/-1;font-size:12px;line-height:1.4;color:var(--n-600,#5F5C55)}.jb .jx-pn{margin:0;font-size:12px;line-height:1.4;color:var(--n-600,#5F5C55)}' +
    '.jb .jx-mbd{max-width:560px}' +
    '.jb .jx-seg{display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:var(--n-100,#F4EFE6)}' +
    '.jb .jx-seg button{min-height:30px;padding:0 14px;border:0;border-radius:999px;background:transparent;color:var(--n-700,#3F443E);font:600 13px/1 var(--font-body,Figtree,system-ui,sans-serif);cursor:pointer;transition:background-color 160ms ease-out,color 160ms ease-out,transform 160ms ease-out}' +
    '.jb .jx-seg button:hover{background:var(--n-150,#EFE8DB)}.jb .jx-seg button:active{transform:translateY(1px)}.jb .jx-seg button[aria-pressed=true]{background:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5)}' +
    '.jb .jx-tw{width:100%;max-width:100%;overflow-x:auto;background:var(--surface,#FFFDF9);border:1px solid var(--n-200,#EAE6DF);border-radius:16px;box-shadow:var(--shadow-1,0 1px 2px rgba(15,46,35,.04),0 2px 8px rgba(15,46,35,.035))}' +
    '.jb .jx-t{width:100%;min-width:1040px;border-collapse:collapse;font:400 13px/1.45 var(--font-body,Figtree,system-ui,sans-serif);color:var(--n-800,#1E2A24);font-variant-numeric:tabular-nums}' +
    '.jb .jx-t th{padding:10px 16px;text-align:left;white-space:nowrap;background:var(--n-50,#FAF8F5);border-bottom:1px solid var(--n-200,#EAE6DF);font:500 11px/1.4 var(--font-mono,\'JetBrains Mono\',ui-monospace,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--n-600,#5F5C55)}' +
    '.jb .jx-t td{padding:12px 16px;border-top:1px solid var(--n-200,#EAE6DF);vertical-align:middle;white-space:nowrap;transition:background-color 160ms ease-out}' +
    '.jb .jx-t tbody tr:first-child td{border-top:0}.jb .jx-t tbody tr{cursor:pointer}.jb .jx-t tbody tr:hover td{background:var(--n-100,#F4EFE6)}' +
    '.jb .jx-t .num{text-align:right}.jb .jx-t .ctr{text-align:center}.jb .jx-t td.ctr .jx-ico{display:inline-block;vertical-align:middle;color:var(--n-900,#0F2E23)}.jb .jx-t .dim{color:var(--n-500,#8E897F)}' +
    '.jb .jx-t td.savec{padding-top:6px;padding-bottom:6px}' +
    '.jb .jx-t .rolec{white-space:normal;min-width:240px;max-width:340px}' +
    '.jb .jx-role{all:unset;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font:600 14px/1.35 var(--font-body,Figtree,system-ui,sans-serif);color:var(--n-900,#C2410C);cursor:pointer;border-radius:4px}.jb .jx-role:hover{text-decoration:underline;text-decoration-color:var(--n-300,#DDD6CA);text-underline-offset:3px}' +
    '.jb .jx-co{display:block;font-size:13px;color:var(--n-600,#5F5C55)}.jb .jx-loc{display:block;max-width:220px;overflow:hidden;text-overflow:ellipsis}' +
    '.jb .jx-save{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border:1px solid var(--n-200,#EAE6DF);border-radius:8px;background:var(--surface,#FFFDF9);color:var(--n-600,#5F5C55);font-size:16px;line-height:1;cursor:pointer;transition:background-color 160ms ease-out,border-color 160ms ease-out,color 160ms ease-out,transform 160ms ease-out}' +
    '.jb .jx-save:hover{background:var(--n-100,#F4EFE6);border-color:var(--n-300,#DDD6CA)}.jb .jx-save:active{transform:translateY(1px)}.jb .jx-save[aria-pressed=true]{color:var(--accent-strong,#B45309)}' +
    '.jb :is(.jx-chip,.jx-seg button,.jx-mb,.jx-save,.jx-role,.jx-x,.jx-tw):focus-visible{outline:2px solid var(--accent,#D97706);outline-offset:2px}' +
    '@media (prefers-reduced-motion:reduce){.jb [class^=jx-],.jb [class*=\' jx-\'],.jb .card{transition:none!important}.jb .card:hover{transform:none}}' +
    '@media (max-width:860px){.jb .sbar{grid-template-columns:1fr}.jb .sbar .wherebox{flex-wrap:wrap}.jb .sbar .where{flex:1 1 140px}.jb h2{font-size:24px}}' +
    // resume-first board (Nov 12, 2026)
    '.jb .rf-onb{align-self:center;width:100%;max-width:720px;display:flex;flex-direction:column;gap:14px;margin:8px auto 0;padding:28px;background:#fff;border:1px solid #EDE4D6;border-radius:18px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 10px 30px rgba(120,72,28,.08)}' +
    '.jb .rf-tags span{display:inline-flex;align-items:center;height:24px;min-height:0;line-height:1}' +
    '.jb .rf-kick{margin:0;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#C2410C}.jb .rf-onb h3{margin:0;font-family:Newsreader,Georgia,serif;font-size:30px;line-height:1.15;letter-spacing:-.015em;color:#1E293B}' +
    '.jb .rf-lede{margin:0;font-size:15px;line-height:1.55;color:#57534E;max-width:60ch}' +
    '.jb .rf-known{display:flex;flex-wrap:wrap;gap:8px;align-items:stretch;padding:12px;border-radius:12px;background:#FBF7F0;border:1px solid #EDE4D6}.jb .rf-kl{flex-basis:100%;font-size:12px;font-weight:700;color:#57534E}' +
    '.jb .rf-kv{display:flex;flex-direction:column;gap:1px;padding:6px 11px;border-radius:9px;background:#fff;border:1px solid #EDE4D6}.jb .rf-kv small{font-size:11px;color:#78716C}.jb .rf-kv b{font-size:14px;color:#1E293B}' +
    '.jb .rf-drop{display:flex;flex-direction:column;align-items:center;gap:4px;padding:26px 16px;border:2px dashed #D6CCBD;border-radius:14px;background:#FFFDF9;text-align:center;cursor:pointer;color:#57534E;font-size:13px;transition:border-color 150ms ease-out,background-color 150ms ease-out}' +
    '.jb .rf-drop:hover,.jb .rf-drop.over{border-color:#C2410C;background:#FDF1E7}.jb .rf-drop.has{border-style:solid;border-color:#C2410C}.jb .rf-drop b{font-size:15px;color:#1E293B}' +
    '.jb .rf-dicon{display:grid;place-items:center;width:40px;height:40px;margin-bottom:4px;border-radius:50%;background:#C2410C;color:#fff;font-size:18px;font-weight:700}.jb .rf-file{display:none}' +
    '.jb .rf-link{align-self:flex-start;padding:4px 0;border:0;background:none;color:#C2410C;font:inherit;font-size:13px;font-weight:600;cursor:pointer;text-decoration:underline;text-underline-offset:3px}' +
    '.jb .rf-ta{width:100%;box-sizing:border-box;padding:12px;border:1px solid #D6CCBD;border-radius:12px;font:inherit;font-size:14px;line-height:1.5;resize:vertical;background:#fff;color:#1E293B}' +
    '.jb .rf-actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.jb .rf-go{min-width:220px}.jb .rf-go[disabled]{opacity:.5;cursor:default}' +
    '.jb .rf-status{margin:0;font-size:14px;font-weight:600;color:#C2410C}.jb .rf-priv{margin:0;font-size:12px;color:#78716C;line-height:1.5}' +
    '.jb .rf-escape{display:flex;justify-content:center;padding:6px 0 2px}.jb .rf-escape .rf-link{align-self:center;color:#78716C;font-weight:500}' +
    '.jb .rf-bar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:14px 16px;background:#fff;border:1px solid #EDE4D6;border-radius:14px}' +
    '.jb .rf-bar-l{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1 1 320px}.jb .rf-bar-l b{font-size:15px;color:#1E293B}.jb .rf-bar-r{display:flex;gap:12px;align-items:center}' +
    '.jb .rf-up{min-height:40px;font-size:14px;padding:0 16px}.jb .rf-tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px}.jb .rf-tags span{padding:2px 9px;border-radius:999px;background:#FBF7F0;border:1px solid #EDE4D6;font-size:12px;font-weight:600;color:#44403C}' +
    '.jb .rf-agent{display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:16px;background:#FFFDF9;border:1px solid #F3D3B5;box-shadow:0 0 0 1px rgba(194,65,12,.06) inset}' +
    '.jb .rf-ah{display:flex;gap:10px;align-items:center}.jb .rf-ah b{display:block;font-size:15px;color:#1E293B}.jb .rf-mark{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:#C2410C;color:#fff;flex:none}' +
    '.jb .rf-q{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border-radius:12px;background:#fff;border:1px solid #EDE4D6}.jb .rf-q p{margin:0;font-size:14.5px;line-height:1.45;color:#1E293B;font-weight:600}' +
    '.jb .rf-topic{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#C2410C}.jb .rf-opts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}' +
    '.jb .rf-pill{min-height:36px;padding:0 14px;border-radius:999px;border:1px solid #C2410C;background:#fff;color:#C2410C;font:inherit;font-size:13px;font-weight:700;cursor:pointer;transition:background-color 150ms ease-out,color 150ms ease-out}' +
    '.jb .rf-pill:hover{background:#C2410C;color:#fff}.jb .rf-pill.ghosty{border-color:#D6CCBD;color:#44403C}.jb .rf-pill.ghosty:hover{background:#F4EEE4;color:#1E293B}' +
    '.jb .rf-or{display:inline-flex;gap:6px;align-items:center;flex:1 1 220px}.jb .rf-free{flex:1;min-width:120px;height:36px;padding:0 12px;border:1px solid #D6CCBD;border-radius:999px;font:inherit;font-size:13px;background:#fff;color:#1E293B}' +
    '.jb .rf-done{display:flex;flex-wrap:wrap;gap:8px}.jb .rf-ans{display:inline-flex;align-items:center;gap:8px;padding:4px 6px 4px 11px;border-radius:999px;background:#FDF1E7;border:1px solid #FED7AA;font-size:12.5px;font-weight:600;color:#7C2D12}' +
    '.jb .rf-ans button{min-height:26px;padding:0 9px;border:0;border-radius:999px;background:#fff;color:#C2410C;font:inherit;font-size:12px;font-weight:700;cursor:pointer}' +
    '.jb .jx-mb.rf-score{font-size:13px;font-weight:800;padding:0 10px;min-height:26px;background:#C2410C;color:#fff;border-color:#C2410C}' +
    '.jb :is(.rf-drop,.rf-link,.rf-pill,.rf-ans button,.rf-free,.rf-ta):focus-visible{outline:2px solid #D97706;outline-offset:2px}' +
    '@media (max-width:640px){.jb .rf-onb{padding:20px}.jb .rf-go{width:100%}.jb .rf-bar-r{width:100%;justify-content:space-between}}' +
    '@media (max-width:640px){.jb .ov{padding:0}.jb .modal{min-height:100%;border-radius:0}.jb .mbar{border-radius:0}.jb .detail{padding:16px}.jb .detail h3{font-size:22px}.jb .grid{grid-template-columns:1fr}}';

  // ---------- your matching profile (resume + academic interests) ----------
  function loadScript(src) {
    return new Promise(function (ok, bad) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { bad(new Error('Could not load ' + src)); }; document.head.appendChild(s); });
  }
  function fileText(file) {
    var name = (file.name || '').toLowerCase();
    if (/\.pdf$/.test(name) || file.type === 'application/pdf') {
      return (window.pdfjsLib ? Promise.resolve() : loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js')).then(function () {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        return file.arrayBuffer();
      }).then(function (buf) { return window.pdfjsLib.getDocument({ data: buf }).promise; }).then(function (pdf) {
        var pages = []; for (var i = 1; i <= Math.min(pdf.numPages, 6); i++) pages.push(pdf.getPage(i).then(function (p) { return p.getTextContent(); }).then(function (c) { return c.items.map(function (x) { return x.str; }).join(' '); }));
        return Promise.all(pages).then(function (t) { return t.join('\n'); });
      });
    }
    if (/\.docx$/.test(name)) {
      return (window.mammoth ? Promise.resolve() : loadScript('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js'))
        .then(function () { return file.arrayBuffer(); }).then(function (buf) { return window.mammoth.extractRawText({ arrayBuffer: buf }); }).then(function (r) { return r.value; });
    }
    return file.text();
  }
  function readResume(text) {
    if (RM()) { analyze(text); return; }
    text = String(text || '').replace(/\s+\n/g, '\n').trim();
    if (text.length < 80) { S.rStatus = 'Couldn’t read enough text from that file. Try a PDF exported from Word/Google Docs, a .docx, or paste the text.'; S.rBusy = false; render(); return; }
    S.rBusy = true; S.rStatus = 'Reading your resume…'; render();
    var prompt = 'Extract a job-matching profile from this resume. Return ONLY JSON with this shape: ' +
      '{"skills": [string], "languages": [{"language": string, "level": string}], "experience": [{"title": string, "organization": string, "start": string, "end": string}], ' +
      '"education": [{"degree": string, "field": string, "school": string, "graduation": string}], "interests": [string], "targetRoles": [string], "years": number}. ' +
      'Rules: skills = technical tools, programming languages and professional skills written in the resume (max 30). languages = spoken/written human languages listed, including English, with the level if stated. ' +
      'experience = jobs, internships, research and leadership roles, most recent first (max 8). interests = academic and professional interests or focus areas evident from coursework, projects or an objective (max 8). ' +
      'targetRoles = job titles the person is aiming for if stated or clearly implied by their objective (max 4). years = total years of paid work experience (internships count as a fraction; round to one decimal). ' +
      'Do NOT include the person\'s name, email, phone, address, links or any ID numbers. Use only what the resume says; do not guess.\n\nRESUME:\n' + text.slice(0, 18000);
    window.claude.use('sample').then(function (sample) {
      if (!sample) throw { code: 'not_granted' };
      return sample.json(prompt, { modelTier: 'default' });
    }).then(function (r) {
      var arr = function (x, n) { return Array.isArray(x) ? x.slice(0, n) : []; };
      S.resume = { skills: arr(r.skills, 30).map(String), languages: arr(r.languages, 10).map(function (l) { return typeof l === 'string' ? { language: l, level: '' } : { language: String(l.language || ''), level: String(l.level || '') }; }).filter(function (l) { return l.language; }),
        experience: arr(r.experience, 8).map(function (e) { return { title: String(e.title || ''), organization: String(e.organization || ''), start: String(e.start || ''), end: String(e.end || '') }; }).filter(function (e) { return e.title; }),
        education: arr(r.education, 4).map(function (e) { return { degree: String(e.degree || ''), field: String(e.field || ''), school: String(e.school || ''), graduation: String(e.graduation || '') }; }),
        interests: arr(r.interests, 8).map(String), targetRoles: arr(r.targetRoles, 4).map(String), years: typeof r.years === 'number' ? r.years : null, updated: today() };
      S.rBusy = false; S.rStatus = 'Done — your job agent is now looking through every job for you.'; S.sort = 'match'; S.sel = null; S.showProfile = false; persist(); render();
      runAgent('resume');
    }).catch(function (e) {
      S.rBusy = false;
      S.rStatus = e && e.code === 'not_signed_in' ? 'Log in to have Caravan read your resume.' : e && e.code === 'unavailable' ? 'Resume reading isn’t switched on for this site yet.' : e && (e.code === 'not_granted') ? 'Allow Caravan to ask Claude (Permissions) to read your resume.' : e && e.code === 'rate_limited' ? 'Too many requests right now — try again in a minute.' : 'Couldn’t read the resume. Try again or paste the text.';
      render();
    });
  }
  function chipList(list, onRemove) {
    return el('div', { class: 'chips' }, list.map(function (t, i) {
      return el('span', { class: 'xchip' }, [String(t), onRemove ? el('button', { type: 'button', 'aria-label': 'Remove ' + t, text: '×', onclick: function () { onRemove(i); } }) : null]);
    }));
  }
  function profilePanel() {
    var R = S.resume, p = S.profile;
    var basics = [p.major || p.field, p.degree, p.grad ? 'Class of ' + p.grad : '', p.school].filter(Boolean).join(' · ');
    var box = el('section', { class: 'prof', 'aria-label': 'Your matching profile' });
    var fileIn = el('input', { type: 'file', accept: '.pdf,.docx,.txt,application/pdf,text/plain', onchange: function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      if (f.size > 8 * 1024 * 1024) { S.rStatus = 'That file is over 8 MB.'; render(); return; }
      S.rBusy = true; S.rStatus = 'Opening ' + f.name + '…'; render();
      (RM() ? RM().extractText(f) : fileText(f)).then(readResume).catch(function () { S.rBusy = false; S.rStatus = 'Couldn’t open that file. Try a PDF, .docx or .txt, or paste the text.'; render(); });
    } });
    var head = el('div', { class: 'row' }, [
      el('div', { style: 'display:flex;flex-direction:column;gap:2px' }, [el('h3', { text: R ? 'Matching on your resume' + (R.updated ? ' (updated ' + R.updated + ')' : '') : 'Get matches from your resume' }),
        el('span', { class: 'muted', text: (basics ? basics + ' · ' : '') + (R ? 'skills, languages, experience and interests' : 'Upload a resume and we’ll match jobs to your experience, skills, languages and academic interests — and keep updating as new jobs are posted.') })]),
      el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [
        el('label', { class: 'file' }, [R ? 'Replace resume' : 'Upload resume', fileIn]),
        el('button', { type: 'button', class: 'ghost', text: S.showProfile ? 'Hide details' : (R ? 'Edit details' : 'Paste text instead'), onclick: function () { S.showProfile = !S.showProfile; render(); } })
      ])
    ]);
    box.appendChild(head);
    if (S.rStatus) box.appendChild(el('span', { class: 'muted', role: 'status', style: S.rBusy ? 'color:#C2410C;font-weight:600' : '', text: S.rStatus }));
    if (!S.showProfile) return box;
    if (!R) {
      var ta = el('textarea', { rows: '6', 'aria-label': 'Paste your resume text', placeholder: 'Paste your resume text here', style: 'width:100%;box-sizing:border-box;padding:10px;border:1px solid #D6CCBD;border-radius:10px;font:inherit;font-size:14px' });
      box.appendChild(ta);
      box.appendChild(el('div', { class: 'row' }, [el('span', { class: 'muted', style: 'font-size:12px', text: 'Claude reads the text once to pull out skills, languages, experience and interests. Only those details are saved, privately to your account — not the file, and not your contact details.' }),
        el('button', { type: 'button', class: 'btn', style: 'min-height:38px;font-size:13px', disabled: S.rBusy, text: 'Use this text', onclick: function () { readResume(ta.value); } })]));
      return box;
    }
    function upd(fn) { return function (i) { fn(i); persist(); render(); }; }
    var g = el('div', { class: 'grid' });
    g.appendChild(el('div', { class: 'grp' }, [el('span', { text: 'Experience' }), (R.experience || []).length ? el('div', { style: 'display:flex;flex-direction:column;gap:4px' }, R.experience.map(function (e, i) {
      return el('div', { class: 'xchip', style: 'border-radius:10px;justify-content:space-between' }, [e.title + (e.organization ? ' · ' + e.organization : '') + (e.start || e.end ? ' (' + [e.start, e.end].filter(Boolean).join('–') + ')' : ''),
        el('button', { type: 'button', 'aria-label': 'Remove ' + e.title, text: '×', onclick: function () { R.experience.splice(i, 1); persist(); render(); } })]);
    })) : el('span', { class: 'muted', text: 'None found' })]));
    g.appendChild(el('div', { class: 'grp' }, [el('span', { text: 'Languages you speak' }), chipList((R.languages || []).map(function (l) { return l.language + (l.level ? ' (' + l.level + ')' : ''); }), upd(function (i) { R.languages.splice(i, 1); }))]));
    g.appendChild(el('div', { class: 'grp' }, [el('span', { text: 'Skills' }), chipList(R.skills || [], upd(function (i) { R.skills.splice(i, 1); }))]));
    var addInt = el('input', { type: 'text', placeholder: 'Add an interest, e.g. HCI, fintech', style: 'height:34px;padding:0 10px;border:1px solid #D6CCBD;border-radius:8px;font:inherit;font-size:13px' });
    addInt.addEventListener('keydown', function (e) { if (e.key === 'Enter' && addInt.value.trim()) { e.preventDefault(); R.interests = (R.interests || []).concat([addInt.value.trim()]); persist(); render(); } });
    g.appendChild(el('div', { class: 'grp' }, [el('span', { text: 'Academic & career interests' }), chipList(R.interests || [], upd(function (i) { R.interests.splice(i, 1); })), addInt]));
    if ((R.targetRoles || []).length) g.appendChild(el('div', { class: 'grp' }, [el('span', { text: 'Roles you’re aiming for' }), chipList(R.targetRoles, upd(function (i) { R.targetRoles.splice(i, 1); }))]));
    box.appendChild(g);
    box.appendChild(el('div', { class: 'row' }, [el('span', { class: 'muted', style: 'font-size:12px', text: 'Saved privately to your account. Only these details are kept — not the file or your contact details.' }),
      el('button', { type: 'button', class: 'ghost', text: 'Remove resume data', onclick: function () { S.resume = null; S.rStatus = ''; persist(); render(); } })]));
    return box;
  }
  // ---------- the job agent: reviews every job for the student and explains its picks ----------
  function stamp() { return (S.meta && S.meta.updated) || String(S.jobs.length); }
  function maybeAutoRun() {
    if (S.aTried || S.aBusy || !S.resume || S.loading || !S.jobs.length) return;
    if (S.agent && S.agent.stamp === stamp() && S.agent.resumeAt === S.resume.updated) return;
    S.aTried = true;
    setTimeout(function () { if (S.aBusy || (S.agent && S.agent.stamp === stamp() && S.agent.resumeAt === S.resume.updated)) return; runAgent('new jobs'); }, 0);
  }
  function profileForAgent() {
    var R = S.resume || {}, p = S.profile;
    return { school: p.school, major: p.major || p.field, degree: p.degree, classYear: p.grad, skills: (R.skills || []).concat(p.skills).slice(0, 35),
      languages: (R.languages || []).map(function (l) { return l.language + (l.level ? ' (' + l.level + ')' : ''); }), experience: (R.experience || []).map(function (e) { return e.title + (e.organization ? ' @ ' + e.organization : '') + (e.start || e.end ? ' ' + [e.start, e.end].filter(Boolean).join('-') : ''); }),
      education: (R.education || []).map(function (e) { return [e.degree, e.field, e.school, e.graduation].filter(Boolean).join(', '); }), interests: R.interests || [], targetRoles: R.targetRoles || [], yearsExperience: R.years };
  }
  function runAgent(reason) {
    if (!S.resume || S.aBusy || !S.jobs.length) return;
    if (!window.claude || !window.claude.use) return;
    S.aBusy = true; S.aStatus = 'Your agent is reviewing ' + S.jobs.length.toLocaleString() + ' jobs…'; render();
    // 1) shortlist locally: score everything, skip "no sponsorship"/citizens-only, at most 3 roles per company
    var pool = S.jobs.filter(function (j) { return j.sponsorship !== 'no' && j.sponsorship !== 'citizens'; });
    pool.forEach(function (j) { j._m = match(j); });
    pool.sort(function (a, b) { return b._m.score - a._m.score || String(b.posted || '').localeCompare(String(a.posted || '')); });
    var per = {}, cands = [];
    for (var i = 0; i < pool.length && cands.length < 45; i++) { var c = pool[i].company; per[c] = (per[c] || 0) + 1; if (per[c] <= 3) cands.push(pool[i]); }
    var lines = cands.map(function (j) {
      return JSON.stringify({ id: j.id, title: j.title, company: j.company, type: j.type, where: (j.locations || []).slice(0, 2).join('; ') + (j.workplace ? ' [' + j.workplace + ']' : ''),
        sponsorship: (j.sponsorship === 'yes' ? 'posting says it sponsors: ' + (j.sponsorship_quote || '') : j.sponsorship === 'unclear' ? 'posting is mixed' : 'posting doesn\u2019t say') +
          (j._m && j._m.sponsor ? '; likelihood ' + j._m.sponsor.label + ' (' + j._m.sponsor.score + '/100): ' + (j._m.sponsor.why[1] || '') : ''),
        fit: j._m ? j._m.score : null,
        degree: (j.degrees || []).join('/'), minYears: j.min_years, skills: (j.skills || []).slice(0, 10), languages: j.langs || [], posted: j.posted, about: (j.snippet || '').slice(0, 160) });
    });
    window.claude.use('sample').then(function (sample) {
      if (!sample) throw { code: 'not_granted' };
      return Promise.resolve(sample.limits ? sample.limits() : null).then(function (lim) {
        var max = lim && lim.maxPromptBytes ? lim.maxPromptBytes - 6000 : 60000;
        while (lines.length > 10 && new Blob([lines.join('\n')]).size > max) lines.pop();
        var prompt = 'You are a job-search agent for an international student. Pick the jobs they are best qualified for and most likely to get, using ONLY the candidate list below. ' +
          'Weigh: fit with their experience and skills, degree and years of experience required, languages, their interests and target roles, and sponsorship (an international student needs a role that sponsors or at least does not rule it out). ' +
          'Write for the student: say "you" and "your", use plain everyday words, no jargon, never say "the student". Keep every field short. ' +
          'Return ONLY JSON: {"summary": "ONE sentence, max 20 words, on the best direction for you", "picks": [{"id": "<id from list>", "fit": 0-100, "why": "ONE sentence, max 18 words, tied to your resume", "gaps": "max 10 words, or empty", "next_step": "max 12 words, starting with a verb"}], ' +
          '"searches": [{"query": "a job-title search for other job sites (LinkedIn, Indeed, Handshake…)", "why": "max 8 words"}], "location": "city/state to search other sites in, or empty"}. ' +
          'Give 8 to 10 picks ordered best first and exactly 3 searches. Never invent jobs or ids; never claim a role sponsors unless the list says so.\n\nSTUDENT PROFILE:\n' +
          JSON.stringify(profileForAgent()) + '\n\nCANDIDATE JOBS (one JSON per line):\n' + lines.join('\n');
        return sample.json(prompt, { modelTier: 'default' });
      });
    }).then(function (r) {
      var byId = {}; S.jobs.forEach(function (j) { byId[j.id] = j; });
      var prevIds = (S.agent && S.agent.picks || []).map(function (x) { return x.id; });
      var picks = (Array.isArray(r.picks) ? r.picks : []).filter(function (x) { return x && byId[x.id]; }).slice(0, 10).map(function (x) {
        return { id: x.id, fit: Math.max(0, Math.min(100, Number(x.fit) || 0)), why: String(x.why || '').slice(0, 400), gaps: String(x.gaps || '').slice(0, 200), next: String(x.next_step || '').slice(0, 300), isNew: prevIds.length > 0 && prevIds.indexOf(x.id) < 0 };
      });
      if (!picks.length) throw { code: 'empty' };
      S.agent = { picks: picks, summary: String(r.summary || '').slice(0, 500), searches: (Array.isArray(r.searches) ? r.searches : []).slice(0, 3).map(function (q) { return { query: String(q.query || q).slice(0, 80), why: String(q.why || '').slice(0, 160) }; }).filter(function (q) { return q.query; }),
        location: String(r.location || '').slice(0, 60), ranAt: new Date().toISOString(), stamp: stamp(), resumeAt: S.resume.updated, reviewed: S.jobs.length, shortlisted: lines.length };
      S.aBusy = false; S.aStatus = ''; persist(); render();
    }).catch(function (e) {
      S.aBusy = false;
      S.aStatus = e && e.code === 'not_signed_in' ? 'Log in so your job agent can review jobs for you.' : e && e.code === 'unavailable' ? 'The job agent isn’t switched on for this site yet.' : e && e.code === 'not_granted' ? 'Allow Caravan to ask Claude (Permissions) so your agent can review jobs for you.' : e && e.code === 'rate_limited' ? 'Your agent is busy — try again in a minute.' : 'Your agent couldn’t finish this time. Try “Run again”.';
      render();
    });
  }
  function boardLinks(q, where) {
    var e = encodeURIComponent, w = where || '';
    return [['LinkedIn', 'https://www.linkedin.com/jobs/search/?keywords=' + e(q) + (w ? '&location=' + e(w) : '')], ['Indeed', 'https://www.indeed.com/jobs?q=' + e(q) + (w ? '&l=' + e(w) : '')],
      ['Glassdoor', 'https://www.glassdoor.com/Job/jobs.htm?sc.keyword=' + e(q)], ['Dice', 'https://www.dice.com/jobs?q=' + e(q) + (w ? '&location=' + e(w) : '')],
      ['Wellfound', 'https://wellfound.com/jobs'], ['YC Work at a Startup', 'https://www.workatastartup.com/jobs'], ['Handshake', 'https://app.joinhandshake.com/']];
  }
  function agentPanel() {
    if (!S.resume) return null;
    var A = S.agent;
    var box = el('section', { class: 'agent', 'aria-label': 'Your job agent' });
    var when = A ? new Date(A.ranAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    box.appendChild(el('div', { class: 'ahead' }, [
      el('div', { style: 'display:flex;flex-direction:column;gap:3px' }, [el('h3', { text: '🤖 Your job agent' }),
        el('span', { class: 'muted', text: S.aBusy ? S.aStatus : A ? 'Checked ' + (A.reviewed || 0).toLocaleString() + ' jobs · last run ' + when + ' · updates each morning' : 'Finds the jobs that fit your resume best.' })]),
      el('button', { type: 'button', class: 'ghost', disabled: S.aBusy, text: S.aBusy ? 'Working…' : (A ? 'Run again' : 'Find my jobs'), onclick: function () { runAgent('manual'); } })
    ]));
    if (!S.aBusy && S.aStatus) box.appendChild(el('span', { class: 'muted', role: 'status', style: 'color:#991B1B', text: S.aStatus }));
    if (!A) return box;
    if (A.summary) box.appendChild(el('p', { class: 'asum', text: brief(A.summary, 160) }));
    var byId = {}; S.jobs.forEach(function (j) { byId[j.id] = j; });
    var grid = el('div', { class: 'apicks' }), hidden = A.picks.filter(function (pk) { return byId[pk.id] && !workOk(byId[pk.id]); }).length;
    if (hidden) box.appendChild(el('span', { class: 'muted', text: hidden + (hidden === 1 ? ' pick is' : ' picks are') + ' hidden by your ' + workLabel() + ' filter.' }));
    A.picks.forEach(function (pk, i) {
      var j = byId[pk.id]; if (!j || !workOk(j)) return;
      var url = safeUrl(j.url), tr = S.tracker[j.id];
      var pev = evidence(j);
      grid.appendChild(el('article', { class: 'apick' }, [
        el('div', { style: 'display:flex;justify-content:space-between;gap:8px;align-items:flex-start' }, [
          el('span', { class: 'rank', text: '#' + (i + 1) }),
          el('div', { class: 'badges', style: 'justify-content:flex-end' }, [pk.isNew ? el('span', { class: 'b new', text: 'New pick' }) : null, el('span', { class: 'b match', text: pk.fit + '% fit' }),
            el('span', { class: 'b' + (pev.tier === 3 ? ' yes' : ''), text: pev.tier === 3 ? '✓ Sponsors' : 'H-1B sponsor' })])
        ]),
        el('button', { type: 'button', class: 'ptitle', text: j.title, onclick: function () { openJob(j.id, A.picks.map(function (x) { return byId[x.id]; }).filter(Boolean)); } }),
        el('span', { class: 'c', text: j.company + ' · ' + ((j.locations || [])[0] || '') + (j.workplace && j.workplace !== 'On-site' ? ' · ' + j.workplace : '') }),
        el('p', { class: 'pwhy', text: brief(pk.why, 140) }),
        pk.gaps ? el('p', { class: 'pgap', text: '! ' + brief(pk.gaps, 90) }) : null,
        pk.next ? el('p', { class: 'pnext', text: 'Next: ' + brief(pk.next, 110) }) : null,
        el('div', { class: 'acts' }, [url ? el('a', { class: 'apply', style: 'min-height:36px;font-size:13px;padding:0 12px', href: url, target: '_blank', rel: 'noopener noreferrer', text: 'Apply ↗', onclick: function () { if (!S.tracker[j.id]) setStatus(j, 'saved'); } }) : null,
          el('button', { type: 'button', class: 'save', style: 'min-height:36px;font-size:13px', 'aria-pressed': String(!!tr), text: tr ? '♥ Saved' : '♡ Save', onclick: function () { setStatus(j, tr ? null : 'saved'); render(); } })])
      ]));
    });
    box.appendChild(grid);
    if ((A.searches || []).length) {
      var ext = el('div', { class: 'aext' }, [el('h4', { text: 'Try these searches on other job sites' }),
        el('span', { class: 'muted', text: 'One click opens each search on LinkedIn, Indeed, Handshake and more.' })]);
      A.searches.forEach(function (q) {
        var row = el('div', { class: 'qrow' }, [el('b', { text: '“' + q.query + '”' + (A.location ? ' · ' + A.location : '') }), q.why ? el('span', { class: 'muted', text: brief(q.why, 80) }) : null]);
        var links = el('div', { class: 'ext' });
        boardLinks(q.query, A.location).forEach(function (l) { links.appendChild(el('a', { href: l[1], target: '_blank', rel: 'noopener noreferrer', text: l[0] + ' ↗' })); });
        row.appendChild(links); ext.appendChild(row);
      });
      box.appendChild(ext);
    }
    box.appendChild(el('span', { class: 'muted', style: 'font-size:12px', text: 'Suggestions written with Caravan’s AI assistant from your resume. You decide: read the full posting before you apply.' }));
    return box;
  }

  function searchBar() {
    var f = S.f; f.whats = f.whats || [];
    function go() { S.shown = 36; renderResults(); }
    // What: type to search, tick several roles in the list, or press Enter to add your own words
    var chips = el('span', { class: 'chips', role: 'list', 'aria-label': 'Job roles you’re searching for' });
    var what = el('input', { id: 'jb-what', type: 'text', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'jb-what-menu', 'aria-autocomplete': 'list',
      placeholder: 'Job title, skill or company…', value: f.what || '', autocomplete: 'off' });
    var menu = el('div', { id: 'jb-what-menu', class: 'rmenu', role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': 'Job roles', hidden: true });
    var hi = -1;
    function has(v) { return f.whats.some(function (x) { return x.toLowerCase() === v.toLowerCase(); }); }
    function drawChips() {
      chips.textContent = '';
      f.whats.forEach(function (w, i) {
        chips.appendChild(el('span', { class: 'chip', role: 'listitem' }, [w, el('button', { type: 'button', 'aria-label': 'Remove ' + w, text: '×', onclick: function () { f.whats.splice(i, 1); drawChips(); drawMenu(); go(); what.focus(); } })]));
      });
      what.placeholder = f.whats.length ? 'Add more…' : 'Job title, skill or company…';
    }
    function toggle(v) {
      var i = f.whats.map(function (x) { return x.toLowerCase(); }).indexOf(v.toLowerCase());
      if (i >= 0) f.whats.splice(i, 1); else f.whats.push(v.slice(0, 60));
      f.what = ''; what.value = ''; hi = -1; drawChips(); drawMenu(); go(); what.focus();
    }
    function addTyped() { var v = what.value.trim().replace(/,$/, ''); if (!v) return; if (!has(v)) f.whats.push(v.slice(0, 60)); f.what = ''; what.value = ''; hi = -1; drawChips(); drawMenu(); go(); }
    function options() {
      var q = what.value.trim().toLowerCase();
      var list = roleCounts().filter(function (r) { return !q || r.k.toLowerCase().indexOf(q) >= 0; });
      f.whats.forEach(function (w) { if (!list.some(function (r) { return r.k.toLowerCase() === w.toLowerCase(); }) && (!q || w.toLowerCase().indexOf(q) >= 0)) list.unshift({ k: w, n: null }); });
      return list.slice(0, 60);
    }
    function drawMenu() {
      if (menu.hidden) return;
      menu.textContent = '';
      var opts = options(), q = what.value.trim();
      if (q && !opts.some(function (o) { return o.k.toLowerCase() === q.toLowerCase(); })) {
        menu.appendChild(el('button', { type: 'button', class: 'ropt add', role: 'option', 'aria-selected': 'false', onmousedown: function (e) { e.preventDefault(); addTyped(); } }, ['+ Search for “' + q + '”']));
      }
      opts.forEach(function (o, i) {
        var on = has(o.k);
        menu.appendChild(el('button', { type: 'button', class: 'ropt' + (i === hi ? ' hi' : ''), role: 'option', id: 'jb-ro-' + i, 'aria-selected': String(on),
          onmousedown: function (e) { e.preventDefault(); toggle(o.k); } }, [el('span', { class: 'box', 'aria-hidden': 'true', text: on ? '✓' : '' }), el('span', { class: 'rk', text: o.k }), o.n != null ? el('small', { text: o.n.toLocaleString() + ' jobs' }) : null]));
      });
      menu.appendChild(el('div', { class: 'rnote', text: 'Tick as many roles as you like. Jobs matching any of them are shown.' }));
    }
    function openMenu(v) { menu.hidden = !v; what.setAttribute('aria-expanded', String(v)); if (v) drawMenu(); }
    var t;
    what.addEventListener('focus', function () { openMenu(true); });
    what.addEventListener('blur', function () { setTimeout(function () { openMenu(false); }, 150); });
    what.addEventListener('input', function () {
      hi = -1; openMenu(true);
      if (/,$/.test(what.value)) { addTyped(); return; }
      clearTimeout(t); t = setTimeout(function () { f.what = what.value; go(); }, 200);
    });
    what.addEventListener('keydown', function (e) {
      var opts = options();
      if (e.key === 'ArrowDown') { e.preventDefault(); openMenu(true); hi = Math.min(opts.length - 1, hi + 1); drawMenu(); what.setAttribute('aria-activedescendant', 'jb-ro-' + hi); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(-1, hi - 1); drawMenu(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (hi >= 0 && opts[hi]) toggle(opts[hi].k); else addTyped(); }
      else if (e.key === 'Escape') { openMenu(false); }
      else if (e.key === 'Backspace' && !what.value && f.whats.length) { f.whats.pop(); drawChips(); drawMenu(); go(); }
    });
    drawChips();

    // Where: country -> state/province -> city, with job counts
    var idx = placeIndex();
    function sel(id, label, opts, val, onPick) {
      var s0 = el('select', { id: id, 'aria-label': label, onchange: function (e) { onPick(e.target.value); } }, opts.map(function (o) { var op = el('option', { value: o[0], text: o[1] }); if (o[0] === val) op.selected = true; return op; }));
      return el('label', { class: 'where', for: id }, [el('b', { text: label }), s0]);
    }
    var cOpts = [['', 'Any country']].concat(idx.countries.map(function (c) { return [c.k, (c.k === 'Remote' ? 'Remote' : c.k) + ' (' + c.n + ')']; }));
    var parts = [sel('jb-country', 'Country', cOpts, f.country, function (v) { f.country = v; f.state = ''; f.city = ''; f.where = ''; go(); renderSearchBar(); })];
    if (f.country && f.country !== 'Remote') {
      var sts = idx.states[f.country] || [];
      if (sts.length) parts.push(sel('jb-state', f.country === 'Canada' ? 'Province' : 'State', [['', f.country === 'Canada' ? 'Any province' : 'Any state']].concat(sts.map(function (x) {
        return [x.k, (f.country === 'Canada' ? PROVINCES[x.k] : (STATE_NAMES[x.k] || x.k)) + ' (' + x.n + ')']; })), f.state, function (v) { f.state = v; f.city = ''; go(); renderSearchBar(); }));
      var cities = idx.cities[f.country + '|' + (f.state || '')] || [];
      if (cities.length) parts.push(sel('jb-city', 'City', [['', 'Any city']].concat(cities.map(function (x) { return [x.k, x.k + ' (' + x.n + ')']; })), f.city, function (v) { f.city = v; go(); }));
    }
    return el('form', { class: 'sbar', role: 'search', onsubmit: function (e) { e.preventDefault(); if (what.value.trim()) addTyped(); else go(); } }, [
      el('div', { class: 'whatwrap' }, [el('label', { class: 'what', for: 'jb-what' }, [el('b', { text: 'What' }), chips, what]), menu]),
      el('div', { class: 'wherebox', role: 'group', 'aria-label': 'Where' }, parts),
      el('button', { type: 'submit', class: 'btn', text: 'Search' })
    ]);
  }
  // Job roles offered in the What list (shown when at least one job matches), with live counts.
  var ROLES = ['Software Engineer', 'Software Engineer Intern', 'Frontend Engineer', 'Backend Engineer', 'Full Stack Engineer', 'Mobile Engineer', 'DevOps Engineer', 'Site Reliability Engineer',
    'Data Analyst', 'Data Scientist', 'Data Engineer', 'Machine Learning Engineer', 'AI Engineer', 'Research Scientist', 'Research Assistant', 'Research Analyst', 'Research Intern',
    'Product Manager', 'Product Designer', 'UX Designer', 'UX Researcher', 'User Researcher', 'UI Designer', 'Graphic Designer',
    'Business Analyst', 'Financial Analyst', 'Investment Banking Analyst', 'Quantitative Analyst', 'Quantitative Researcher', 'Trader', 'Accountant', 'Auditor', 'Consultant', 'Strategy Analyst',
    'Marketing', 'Sales', 'Operations', 'Supply Chain', 'Project Manager', 'Program Manager', 'Human Resources',
    'Mechanical Engineer', 'Electrical Engineer', 'Civil Engineer', 'Chemical Engineer', 'Aerospace Engineer', 'Biomedical Engineer', 'Industrial Engineer', 'Manufacturing Engineer', 'Hardware Engineer', 'Embedded Engineer', 'Systems Engineer', 'Test Engineer', 'Quality Engineer',
    'Cybersecurity', 'Security Engineer', 'Network Engineer', 'IT Support', 'Lab Technician', 'Clinical Research', 'Policy Analyst', 'Teaching Assistant', 'Writer', 'Communications'];
  // A role picked from the list matches whole words in the job title ("Data Analyst" ≠ category "Data & AI").
  function isRole(t) { var l = t.toLowerCase(); return ROLES.some(function (r) { return r.toLowerCase() === l; }); }
  function roleIn(ttl, r) { return r.toLowerCase().split(/\s+/).every(function (w) { return ttl.indexOf(' ' + w + ' ') >= 0 || ttl.indexOf(' ' + w + 's ') >= 0; }); }
  function roleCounts() {
    var base = Object.assign({}, S.f, { whats: [], what: '' }), key = S.jobs.length + JSON.stringify(base);   // counts follow the other filters
    if (S._roles && S._roles.key === key) return S._roles.list;
    var ttls = S.jobs.filter(function (j) { return passes(j, base, ''); }).map(function (j) { return ' ' + String(j.title || '').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ') + ' '; });
    var list = ROLES.map(function (r) { return { k: r, n: ttls.filter(function (t) { return roleIn(t, r); }).length }; })
      .filter(function (r) { return r.n > 0; }).sort(function (a, b) { return b.n - a.n || a.k.localeCompare(b.k); });
    S._roles = { key: key, list: list }; return list;
  }

  function renderSearchBar() { var old = S.host && S.host.querySelector('form.sbar'); if (old) old.parentNode.replaceChild(searchBar(), old); }
  function persistF() { try { if (typeof persist === 'function') persist(); } catch (e) {} }
  // Counts of jobs per country, per state/province and per city (for the Where pickers).
  function placeIndex() {
    if (S._pidx && S._pidx.n === S.jobs.length) return S._pidx;
    var C = {}, ST = {}, CI = {};
    function bump(o, k) { o[k] = (o[k] || 0) + 1; }
    S.jobs.forEach(function (j) {
      var seen = {};
      placesOf(j).forEach(function (p) {
        var c = p.remote ? 'Remote' : p.c; if (!c) return;
        if (!seen['c' + c]) { seen['c' + c] = 1; bump(C, c); }
        if (p.remote) return;
        if (p.s && !seen['s' + c + p.s]) { seen['s' + c + p.s] = 1; ST[c] = ST[c] || {}; bump(ST[c], p.s); }
        if (p.city) {
          [c + '|', c + '|' + (p.s || '')].forEach(function (key, i) { if (i === 1 && !p.s) return; if (!seen['ci' + key + p.city]) { seen['ci' + key + p.city] = 1; CI[key] = CI[key] || {}; bump(CI[key], p.city); } });
        }
      });
    });
    function list(o) { return Object.keys(o || {}).map(function (k) { return { k: k, n: o[k] }; }).sort(function (a, b) { return b.n - a.n || a.k.localeCompare(b.k); }); }
    var countries = list(C).filter(function (x) { return x.k !== 'Remote'; });
    if (C.Remote) countries.push({ k: 'Remote', n: C.Remote });
    var states = {}, cities = {};
    Object.keys(ST).forEach(function (c) { states[c] = list(ST[c]).sort(function (a, b) { return (STATE_NAMES[a.k] || PROVINCES[a.k] || a.k).localeCompare(STATE_NAMES[b.k] || PROVINCES[b.k] || b.k); }); });
    Object.keys(CI).forEach(function (k) { cities[k] = list(CI[k]).filter(function (x) { return x.n >= 1; }).sort(function (a, b) { return a.k.localeCompare(b.k); }); });
    S._pidx = { n: S.jobs.length, countries: countries, states: states, cities: cities };
    return S._pidx;
  }
  function topCompanies(n) {
    var c = {}; S.jobs.forEach(function (j) { c[j.company] = (c[j.company] || 0) + 1; });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, n);
  }

  // ---------- rendering ----------
  function render() {
    try { renderInner(); } catch (err) {
      if (!S.host) return;
      S.host.textContent = '';
      var box = document.createElement('div');
      box.style.cssText = 'max-width:720px;margin:40px auto;padding:20px;border:1px solid #E7C3B6;border-radius:12px;background:#FEF2F2;color:#991B1B;font:15px/1.5 Figtree,sans-serif';
      box.textContent = 'The job board hit a problem while loading (' + (err && err.message ? err.message : err) + '). Try reloading the page.';
      S.host.appendChild(box);
      try { console.error('Job board render failed', err); } catch (e) {}
    }
  }
  // ---------- resume-first matching (Nov 12, 2026; resume-matcher.js) ----------
  // First visit: no job grid, just a resume card. With a resume: only jobs scoring >= 50% for this student, best first, with
  // an inline Caravan Agent banner that asks 2-3 questions about what the resume and profile leave open; each answer
  // re-scores the board on the spot. Saved in localStorage 'caravan_resume_profile_v1'; "Browse all uncurated jobs" is the
  // escape hatch to the full board.
  var RM = function () { return window.CaravanResumeMatcher; };
  function rp() {
    if (!S.rp) { var v = RM() ? RM().load() : null; S.rp = v || (S.resume ? { resume: S.resume, answers: {}, updated: S.resume.updated || today() } : null); }
    if (S.rp && !S.resume && S.rp.resume) S.resume = S.rp.resume;
    return S.rp;
  }
  function rpSave() { if (S.rp && RM()) RM().save(S.rp); }
  function schoolState() { try { var c = window.CaravanDeals && window.CaravanDeals._debug && window.CaravanDeals._debug.campusFor(S.profile.school); return c ? c[3] : ''; } catch (e) { return ''; } }
  function answersEff() { var r = rp() || {}, o = {}; if (S.resume && S.resume.wants) o.roletype = S.resume.wants; Object.assign(o, r.answers || {}); if ((S.sub === 'internships' || S.sub === 'fulltime') && o.roletype !== 'flexible') delete o.roletype; return o; }
  var CUR = { key: '', all: [] };
  function curatedAll() {
    var r = rp() || {}, A = answersEff(), key = JSON.stringify([S.jobs.length, S.resume && S.resume.updated, (S.resume && S.resume.skills || []).length, A, Object.keys(r.ai || {}).length, S.profile]);
    if (CUR.key === key) return CUR.all;
    var ctx = { skills: (S.resume && S.resume.skills) || [], years: S.resume ? S.resume.years : null, schoolState: schoolState() };
    CUR.all = S.jobs.map(function (j) {
      var m = match(j), ai = (r.ai || {})[j.id], base = ai ? { score: ai.score, why: ai.why } : m;
      var a = RM().adjust(j, base, A, ctx);
      j._m = Object.assign({}, m, { score: a.score }); j._why = a.why.filter(function (w) { return !/^Posted /.test(w); });
      return j;
    }).sort(function (a, b) { return b._m.score - a._m.score || String(b.posted || '').localeCompare(String(a.posted || '')); });
    CUR.key = key; return CUR.all;
  }
  function curated() { var t = RM().THRESHOLD; return curatedAll().filter(function (j) { return typeOk(j) && j._m.score >= t; }); }
  function onCampusSoon() {
    var school = S.profile.school;
    return el('section', { class: 'rf-onb', 'aria-labelledby': 'oc-h' }, [
      el('p', { class: 'rf-kick', text: 'Coming soon' }),
      el('h3', { id: 'oc-h', text: 'On-campus jobs are on their way' }),
      el('p', { class: 'rf-lede', text: 'Campus jobs' + (school ? ' at ' + school : '') + ' (dining halls, libraries, labs, and TA or RA roles) will be listed here.' }),
      el('p', { class: 'rf-priv', text: 'On an F-1 visa you can usually work on campus up to 20 hours a week while classes are in session, and full-time during official breaks. Check with your international office before you start.' }),
      el('div', { class: 'rf-actions' }, [
        el('button', { type: 'button', class: 'btn', text: SIMPLE ? 'Browse sponsored jobs' : 'Browse internships', onclick: function () { if (window.CaravanApp) window.CaravanApp.go('jobs', SIMPLE ? 'sponsored' : 'internships'); } }),
        window.CaravanAgent ? el('button', { type: 'button', class: 'ghost', text: 'Ask about campus jobs', onclick: function () { window.CaravanAgent.send('How do I find an on-campus job at my school, and what are the F-1 rules?'); } }) : null])]);
  }
  function analyze(text) {
    text = String(text || '').trim();
    if (text.length < 80) { S.rBusy = false; S.rStatus = 'Couldn’t read enough text. Try a PDF exported from Word or Google Docs, a .txt file, or paste the text.'; render(); return; }
    S.rBusy = true; S.rStatus = 'Reading your resume and scoring ' + S.jobs.length.toLocaleString() + ' jobs…'; render();
    var prev = rp() || {};
    RM().analyzeResumeAndMatch(text, { school: S.profile.school, major: S.profile.major, degree: S.profile.degree, grad: S.profile.grad }, S.jobs, {
      answers: prev.answers || {},
      rank: function (localR) { var keep = S.resume; S.resume = localR; MP.key = ''; CUR.key = ''; var top = curatedAll().slice(0, 120); S.resume = keep; MP.key = ''; CUR.key = ''; return top; }
    }).then(function (res) {
      S.resume = res.resume; S.resume.updated = today(); MP.key = ''; CUR.key = '';
      S.rp = { resume: S.resume, answers: prev.answers || {}, ai: res.scores || {}, aiQuestions: res.questions || null, engine: res.engine, updated: today() };
      rpSave(); persist();
      S.rBusy = false; S.rStatus = ''; S.reup = false; S.browseAll = false; S.sort = 'match'; S.shown = 36; S.rFile = null; S.rText = ''; render();
      var n = curated().length; announce(n + ' jobs match your resume at 50% or more.');
    }).catch(function (e) { console.error('Caravan resume matcher', e); S.rBusy = false; S.rStatus = 'Something went wrong reading that resume. Try another file or paste the text.'; render(); });
  }
  function announce(t) { var a = S.host && S.host.querySelector('#rf-live'); if (a) { a.textContent = ''; setTimeout(function () { a.textContent = t; }, 30); } }
  function known() {
    var p = S.profile, out = [];
    if (p.degree) out.push(['Degree', p.degree]); if (p.major || p.field) out.push(['Major', p.major || p.field]); if (p.grad) out.push(['Class of', p.grad]); if (p.school) out.push(['University', p.school]);
    return out;
  }
  function onboarding() {
    var upd = !!S.resume, file = S.rFile;
    var inp = el('input', { type: 'file', accept: '.pdf,.txt,.docx,application/pdf,text/plain', class: 'rf-file', onchange: function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ''; pick(f); } });
    function pick(f) { if (!f) return; if (f.size > 8 * 1024 * 1024) { S.rStatus = 'That file is over 8 MB.'; render(); return; } S.rFile = f; S.rStatus = ''; render(); }
    var drop = el('div', { class: 'rf-drop' + (file ? ' has' : ''), role: 'button', tabindex: '0', 'aria-label': file ? 'Resume selected: ' + file.name + '. Choose another file' : 'Upload your resume (PDF or TXT)',
      onclick: function () { inp.click(); }, onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } },
      ondragover: function (e) { e.preventDefault(); drop.classList.add('over'); }, ondragleave: function () { drop.classList.remove('over'); },
      ondrop: function (e) { e.preventDefault(); drop.classList.remove('over'); pick(e.dataTransfer.files && e.dataTransfer.files[0]); } }, [
      el('span', { class: 'rf-dicon', 'aria-hidden': 'true', text: file ? '✓' : '↑' }),
      el('b', { text: file ? file.name : 'Drop your resume here' }),
      el('span', { text: file ? Math.max(1, Math.round(file.size / 1024)) + ' KB · click to choose another' : 'or click to choose · PDF, TXT or DOCX' })]);
    var ta = S.rPaste ? el('textarea', { class: 'rf-ta', rows: '8', 'aria-label': 'Paste your resume text', placeholder: 'Paste the text of your resume here', oninput: function (e) { S.rText = e.target.value; go.disabled = S.rBusy || (!S.rFile && S.rText.trim().length < 80); } }) : null;
    if (ta) ta.value = S.rText || '';
    var go = el('button', { type: 'button', class: 'btn rf-go', disabled: S.rBusy || (!file && String(S.rText || '').trim().length < 80), text: S.rBusy ? 'Finding your jobs…' : (upd ? 'Update my matches' : 'Find My Qualified Jobs'), onclick: function () {
      if (S.rFile && !(S.rPaste && String(S.rText || '').trim().length >= 80)) { S.rBusy = true; S.rStatus = 'Opening ' + S.rFile.name + '…'; render(); RM().extractText(S.rFile).then(analyze, function () { S.rBusy = false; S.rStatus = 'Couldn’t open that file. Try a PDF, .txt or .docx, or paste the text.'; render(); }); }
      else analyze(S.rText);
    } });
    var k = known();
    return el('section', { class: 'rf-onb', 'aria-labelledby': 'rf-h' }, [
      el('p', { class: 'rf-kick', text: upd ? 'Update your resume' : 'Resume-first job matching' }),
      el('h3', { id: 'rf-h', text: upd ? 'Refresh your matches with your latest resume' : 'See only the jobs you’re qualified for' }),
      el('p', { class: 'rf-lede', text: 'Caravan reads your resume in your browser, scores all ' + (S.jobs.length ? S.jobs.length.toLocaleString() : '') + ' sponsored jobs against it and your profile, and shows only the ones where you’re at least a 50% match.' }),
      k.length ? el('div', { class: 'rf-known', 'aria-label': 'What Caravan already knows from your profile' }, [el('span', { class: 'rf-kl', text: 'Already on your profile' })].concat(k.map(function (x) { return el('span', { class: 'rf-kv' }, [el('small', { text: x[0] }), el('b', { text: x[1] })]); }))) : null,
      drop, inp,
      el('button', { type: 'button', class: 'rf-link', 'aria-expanded': String(!!S.rPaste), text: S.rPaste ? 'Hide pasted text' : 'Paste resume text instead', onclick: function () { S.rPaste = !S.rPaste; render(); } }),
      ta,
      el('div', { class: 'rf-actions' }, [go, upd ? el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: function () { S.reup = false; S.rFile = null; S.rStatus = ''; render(); } }) : null]),
      S.rStatus ? el('p', { class: 'rf-status', role: 'status', text: S.rStatus }) : null,
      el('p', { class: 'rf-priv', text: 'Read in your browser. Caravan keeps only the skills, roles, schools and dates it finds, never the file or your contact details. Change or remove it anytime.' })]);
  }
  function resumeBar() {
    var R = S.resume, sk = R.skills || [], ed = (R.education || [])[0];
    var meta = [ed && ed.degree ? ed.degree + (ed.field ? ' in ' + ed.field : '') : '', R.years ? R.years + ' yrs experience' : (R.experience || []).length ? (R.experience || []).length + ' roles' : '', sk.length + ' skills'].filter(Boolean).join(' · ');
    return el('section', { class: 'rf-bar', 'aria-label': 'Your resume' }, [
      el('div', { class: 'rf-bar-l' }, [el('b', { text: 'Matched to your resume' }), el('span', { class: 'muted', text: meta + ' · updated ' + (R.updated || (S.rp && S.rp.updated) || 'recently') }),
        el('div', { class: 'rf-tags' }, sk.slice(0, 8).map(function (s) { return el('span', { text: s }); }).concat(sk.length > 8 ? [el('span', { class: 'more', text: '+' + (sk.length - 8) })] : []))]),
      el('div', { class: 'rf-bar-r' }, [
        el('button', { type: 'button', class: 'btn rf-up', text: 'Re-upload / Update Resume', onclick: function () { S.reup = true; S.rStatus = ''; render(); } }),
        el('button', { type: 'button', class: 'rf-link', text: 'Remove', onclick: function () { if (!confirm('Remove your resume and answers from Caravan? The board goes back to the resume step.')) return; S.resume = null; S.rp = null; RM().save(null); MP.key = ''; CUR.key = ''; persist(); render(); } })])]);
  }
  var ANSWER_LABEL = { roletype: { internship: 'Internships & co-ops', fulltime: 'Full-time new grad', flexible: 'Part-time & fellowships too', both: 'All role types' }, mode: { anywhere: 'On-site anywhere', remote: 'Remote or hybrid only', near: 'Near campus' }, sponsor: { strong: 'Strong H-1B sponsors first', any: 'Sponsorship not a priority' } };
  function answerLabel(id, v) { if (id === 'track') return v === 'both' ? 'Both tracks' : v + ' only'; if (id === 'mode' && v.indexOf('city:') === 0) return 'Near ' + v.slice(5); return (ANSWER_LABEL[id] || {})[v] || v; }
  function freeAnswer(q, t) {
    t = String(t || '').trim(); if (!t) return null; var l = t.toLowerCase();
    if (q.id === 'mode') return /remote|hybrid/.test(l) ? 'remote' : /anywhere|relocat/.test(l) ? 'anywhere' : 'city:' + t.slice(0, 40);
    if (q.id === 'roletype') return /intern|co-?op/.test(l) ? 'internship' : /full|new grad/.test(l) ? 'fulltime' : /part|fellow/.test(l) ? 'flexible' : 'both';
    if (q.id === 'track') { var hit = (q.options || []).map(function (o) { return o[0]; }).filter(function (v) { return v !== 'both' && l.indexOf(v.split(' ')[0].toLowerCase()) >= 0; })[0]; return hit || 'both'; }
    if (q.id === 'sponsor') return /yes|need|h-?1b|sponsor/.test(l) ? 'strong' : 'any';
    return null;
  }
  function setAnswer(id, v) {
    var r = rp(); if (!r) return; r.answers = r.answers || {};
    if (v == null) delete r.answers[id]; else r.answers[id] = v;
    rpSave(); CUR.key = ''; S.shown = 36; render();
    announce(curated().length + ' jobs now match at 50% or more.');
  }
  function agentBanner() {
    var r = rp() || {}, A = answersEff();
    var qs = RM().questions(S.resume, S.profile, A, { schoolState: schoolState(), workplaceSet: false, typeTab: S.sub === 'internships' || S.sub === 'fulltime' }).filter(function (q) { return !(q.id === 'roletype' && (S.sub === 'internships' || S.sub === 'fulltime')); });
    if (r.aiQuestions && r.aiQuestions.length) qs = r.aiQuestions.filter(function (q) { return q && q.id && !(q.id in A) && Array.isArray(q.options); }).slice(0, 3);
    var done = Object.keys(A);
    var box = el('section', { class: 'rf-agent', 'aria-label': 'Caravan Agent: refine your matches' }, [
      el('div', { class: 'rf-ah' }, [el('span', { class: 'rf-mark', 'aria-hidden': 'true' }, [svgMark()]),
        el('div', {}, [el('b', { text: 'Caravan Agent' }), el('span', { class: 'muted', text: qs.length ? (qs.length === 1 ? 'One quick question' : qs.length + ' quick questions') + ' to sharpen your matches' : 'Your matches are tuned to your answers' })])])]);
    qs.forEach(function (q) {
      var inp = el('input', { type: 'text', class: 'rf-free', placeholder: q.free || 'Or type your own answer', 'aria-label': q.text + ' (type an answer)' });
      var apply = function () { var v = freeAnswer(q, inp.value); if (v) setAnswer(q.id, v); };
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); apply(); } });
      box.appendChild(el('div', { class: 'rf-q', role: 'group', 'aria-label': q.text }, [
        el('span', { class: 'rf-topic', text: q.topic || '' }), el('p', { text: q.text }),
        el('div', { class: 'rf-opts' }, q.options.map(function (o) { return el('button', { type: 'button', class: 'rf-pill', text: o[1], onclick: function () { setAnswer(q.id, o[0]); } }); }).concat([
          el('span', { class: 'rf-or' }, [inp, el('button', { type: 'button', class: 'rf-pill ghosty', text: 'Apply', onclick: apply })])]))]));
    });
    if (done.length) box.appendChild(el('div', { class: 'rf-done', 'aria-label': 'Your answers' }, done.map(function (id) {
      var fromResume = id === 'roletype' && S.resume && S.resume.wants && !(rp().answers || {}).roletype;
      return el('span', { class: 'rf-ans' }, [el('span', { text: '✓ ' + (fromResume ? 'From your resume: ' : '') + answerLabel(id, A[id]) }),
        fromResume ? null : el('button', { type: 'button', 'aria-label': 'Change: ' + answerLabel(id, A[id]), text: 'Change', onclick: function () { setAnswer(id, null); } })]);
    })));
    return box;
  }
  function svgMark() { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '20'); s.setAttribute('height', '20'); var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM5.5 14.5c2.2-3.3 4.4-5 6.5-5s4.3 1.7 6.5 5'); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linecap', 'round'); s.appendChild(p); return s; }
  function browseLink(back) {
    return el('div', { class: 'rf-escape' }, [el('button', { type: 'button', class: 'rf-link', text: back ? (S.resume ? '← Back to your matched jobs' : '← Back to resume matching') : 'Browse all uncurated jobs →', onclick: function () { S.browseAll = !back; S.shown = 36; render(); if (S.host) S.host.scrollIntoView({ block: 'start' }); } })]);
  }
  function renderCurated() {
    var sub = S.host.querySelector('#jb-sub'), res = S.host.querySelector('#jb-res');
    if (!sub || !res) return;
    sub.textContent = ''; res.textContent = '';
    if (S.loading) { res.appendChild(el('div', { class: 'empty', text: 'Loading jobs…' })); return; }
    if (S.dbMissing || S.loadErr || !S.jobs.length) { res.appendChild(el('div', { class: 'empty', text: S.jobs.length ? '' : 'No jobs loaded yet. The board refreshes every morning by 6am ET.' })); return; }
    var items = curated(), all = curatedAll().filter(typeOk); S.items = items;
    sub.appendChild(el('span', {}, [el('b', { text: items.length.toLocaleString() + ' jobs you qualify for' }), ' · ' + (all.length - items.length).toLocaleString() + ' below 50% match hidden']));
    var seg = el('div', { class: 'jx-seg', role: 'group', 'aria-label': 'Results view', 'data-nx-skip': 'true' }, [['cards', 'Cards'], ['table', 'Table']].map(function (o) {
      return el('button', { type: 'button', 'data-v': o[0], 'aria-pressed': String(S.layout === o[0]), text: o[1], onclick: function () { if (S.layout === o[0]) return; S.layout = layoutPref(o[0]); renderCurated(); } });
    }));
    sub.appendChild(seg);
    if (!items.length) { res.appendChild(el('div', { class: 'empty' }, [el('div', { text: 'No jobs reach a 50% match with these answers.' }), el('div', { class: 'muted', text: 'Try “Both” on a question above, or update your resume with more of your skills.' })])); return; }
    var rows = items.slice(0, S.shown);
    if (S.layout === 'table') res.appendChild(jobTable(rows, items));
    else {
      var g = el('div', { class: 'grid', role: 'list', 'aria-label': 'Jobs you qualify for' });
      rows.forEach(function (j) { g.appendChild(card(j, '', items, j._why && j._why.length ? 'Why you qualify: ' + j._why.slice(0, 2).join(' · ') : '')); });
      res.appendChild(g);
    }
    if (items.length > S.shown) res.appendChild(el('button', { type: 'button', class: 'more', text: 'Show more matches (' + (items.length - S.shown).toLocaleString() + ' left)', onclick: function () { S.shown += 36; renderCurated(); } }));
  }
  // ---------- simple board (Nov 13, 2026): YC-style list + applications tracker ----------
  // Three tabs from the app's sub-nav (data-sub): sponsored (internships + full-time, type switch inside) · oncampus · myjobs.
  // One column of rows: logo, Company · Role, one meta line, the visa evidence, Save and Apply. Clicking the role opens the
  // existing details modal. Search, location, job type and workplace are the only filters. ?jobs=full brings back the old board.
  var SIMPLE = !/[?&]jobs=full\b/.test(location.search);
  S.yq = ''; S.yloc = ''; S.jtype = S.jtype || ''; S.ywork = ''; S.yshown = 50; S.askApplied = '';
  var YCSS = '' +
    '.yc{display:flex;flex-direction:column;gap:16px;font-family:var(--fx-body,Figtree,system-ui,sans-serif);color:var(--n-800,#1E2A24)}' +
    '.yc h2{margin:0;font-family:Newsreader,Georgia,serif;font-weight:700;font-size:30px;letter-spacing:-.015em;color:var(--n-900,#0F2E23)}' +
    '.yc .lede{margin:0;font-size:15px;line-height:1.5;color:var(--n-600,#5F5C55)}' +
    '.yc .ctl{display:flex;flex-wrap:wrap;gap:10px;align-items:center}' +
    '.yc input[type=search],.yc input[type=text],.yc input[type=date],.yc select{min-height:44px;padding:0 12px;border:1px solid var(--n-300,#DDD6CA);border-radius:10px;background:var(--surface,#FFFDF9);font:inherit;font-size:15px;color:inherit;box-sizing:border-box}' +
    '.yc .ctl input[type=search]{flex:2 1 240px;min-width:0}.yc .ctl input[type=text]{flex:1 1 160px;min-width:0}' +
    '.yc .seg{display:inline-flex;padding:3px;border-radius:999px;background:var(--n-100,#F4EFE6);gap:2px}' +
    '.yc .seg button{min-height:38px;padding:0 14px;border:0;border-radius:999px;background:transparent;color:var(--n-700,#3F443E);font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.yc .seg button[aria-pressed=true]{background:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5)}' +
    '.yc .cnt{font-size:13px;color:var(--n-500,#8E897F)}' +
    '.yc ul.rows{list-style:none;margin:0;padding:0;border:1px solid var(--n-200,#EAE6DF);border-radius:14px;background:var(--surface,#FFFDF9);overflow:hidden}' +
    '.yc .row{display:flex;gap:14px;align-items:center;padding:14px 16px;border-top:1px solid var(--n-200,#EAE6DF)}.yc .row:first-child{border-top:0}' +
    '.yc .row:hover{background:var(--n-50,#FAF8F5)}' +
    '.yc .logo{flex:none;width:44px;height:44px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;color:#FAF8F5;font-weight:700;font-size:15px}' +
    '.yc .main{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}' +
    '.yc .l1{font-size:15.5px;line-height:1.35}.yc .l1 b{color:var(--n-900,#0F2E23)}' +
    '.yc .role{padding:0;border:0;background:none;font:inherit;color:var(--n-800,#1E2A24);text-align:left;cursor:pointer}.yc .role:hover{text-decoration:underline}' +
    '.yc .meta{font-size:13px;color:var(--n-500,#8E897F)}' +
    '.yc .visa{align-self:flex-start;margin-top:2px;padding:2px 8px;border-radius:999px;background:var(--n-100,#F4EFE6);color:var(--n-700,#3F443E);font-size:12px;font-weight:600}' +
    '.yc .act{flex:none;display:flex;gap:8px;align-items:center}' +
    '.yc .btn,.yc a.btn{min-height:38px;display:inline-flex;align-items:center;padding:0 16px;border:0;border-radius:var(--radius-button,8px);background:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5);font:inherit;font-size:14px;font-weight:600;text-decoration:none;cursor:pointer}' +
    '.yc .ghost,.yc a.ghost{min-height:38px;display:inline-flex;align-items:center;padding:0 12px;border:1px solid var(--n-300,#DDD6CA);border-radius:var(--radius-button,8px);background:var(--surface,#FFFDF9);color:var(--n-800,#1E2A24);font:inherit;font-size:13.5px;font-weight:600;text-decoration:none;cursor:pointer}' +
    '.yc .ghost[aria-pressed=true]{border-color:var(--n-900,#0F2E23)}' +
    '.yc .ask{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:13px;color:var(--n-600,#5F5C55)}' +
    '.yc .due{display:flex;flex-direction:column;gap:8px;padding:14px 16px;border:1px solid var(--n-200,#EAE6DF);border-left:3px solid var(--accent,#D97706);border-radius:12px;background:var(--n-50,#FAF8F5)}' +
    '.yc .due h3{margin:0;font-size:15px}.yc .due .it{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;font-size:14px}' +
    '.yc .pipe{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0;padding:0;list-style:none;font-size:14px}.yc .pipe li{padding:6px 12px;border-radius:999px;background:var(--n-100,#F4EFE6);color:var(--n-700,#3F443E);font-weight:600}' +
    '.yc .pipe .arr{background:none;padding:0;color:var(--n-400,#B7B0A4)}' +
    '.yc h3.st{margin:8px 0 0;font-size:15px;color:var(--n-900,#0F2E23)}' +
    '.yc .trk{flex-direction:column;align-items:stretch}.yc .trk .top{display:flex;gap:14px;align-items:center}' +
    '.yc .rem{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding-left:58px;font-size:13px;color:var(--n-600,#5F5C55)}' +
    '.yc .rem label{display:inline-flex;gap:6px;align-items:center}.yc .rem input[type=text]{min-width:0;flex:1 1 200px}' +
    '.yc .rem a,.yc .rem button.lnk{padding:0;border:0;background:none;color:var(--n-900,#0F2E23);font:inherit;font-weight:600;text-decoration:underline;cursor:pointer}' +
    '.yc .empty{padding:28px;border:1px dashed var(--n-300,#DDD6CA);border-radius:14px;text-align:center;color:var(--n-600,#5F5C55)}' +
    '.yc .badge{display:inline-flex;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--accent,#D97706);color:#0A1F18;font-size:12px;font-weight:700;align-items:center;justify-content:center}' +
    '@media (max-width:640px){.yc h2{font-size:24px}.yc .row{flex-wrap:wrap}.yc .act{width:100%;padding-left:58px}.yc .rem{padding-left:0}}';
  function stageLabel(k) { var s = STATUSES.filter(function (x) { return x[0] === k; })[0]; return s ? s[1] : k; }
  function goSub(sub) { if (window.CaravanApp) window.CaravanApp.go('jobs', sub); else { S.sub = sub; S.view = sub === 'myjobs' ? 'myjobs' : 'search'; render(); } }
  function renderSimple() {
    var h = S.host, act = document.activeElement, keepId = act && h.contains(act) ? act.id : '', caret = keepId && act.selectionStart != null ? act.selectionStart : null;
    closeBreakdown(false); h.textContent = '';
    h.appendChild(el('style', { text: YCSS }));
    var w = el('div', { class: 'yc' }); h.appendChild(w);
    if (S.sub === 'myjobs') renderTracker(w);
    else if (S.sub === 'oncampus') { w.appendChild(el('h2', { text: 'On-campus jobs' })); dueBanner(w); w.appendChild(onCampusSoon()); }
    else renderSponsored(w);
    if (keepId) { var k = document.getElementById(keepId); if (k) { k.focus(); if (caret != null && k.setSelectionRange) try { k.setSelectionRange(caret, caret); } catch (e) {} } }
    renderModal();
  }
  function dueBanner(w) {
    var n = dueList().length; if (!n) return;
    w.appendChild(el('div', { class: 'due', role: 'status' }, [el('div', { class: 'it' }, [
      el('span', {}, [el('span', { class: 'badge', text: String(n) }), ' ' + (n === 1 ? 'application reminder is' : 'application reminders are') + ' due']),
      el('button', { type: 'button', class: 'ghost', text: 'See my applications', onclick: function () { goSub('myjobs'); } })])]));
  }
  function renderSponsored(w) {
    w.appendChild(el('div', { style: 'display:flex;flex-direction:column;gap:6px' }, [el('h2', { text: 'Sponsored jobs' }),
      el('p', { class: 'lede', text: 'Internships and full-time roles at companies that say they sponsor visas or have a record of H-1B filings. Updated every morning.' })]));
    dueBanner(w);
    var q = el('input', { type: 'search', id: 'yc-q', placeholder: 'Role, company or skill', 'aria-label': 'Search jobs', value: S.yq, oninput: function (e) { S.yq = e.target.value; S.yshown = 50; renderYcList(); } });
    var loc = el('input', { type: 'text', id: 'yc-loc', placeholder: 'City, state or Remote', 'aria-label': 'Location', value: S.yloc, oninput: function (e) { S.yloc = e.target.value; S.yshown = 50; renderYcList(); } });
    var work = el('select', { id: 'yc-work', 'aria-label': 'Workplace', onchange: function (e) { S.ywork = e.target.value; S.yshown = 50; renderYcList(); } },
      [['', 'Any workplace'], ['Remote', 'Remote'], ['Hybrid', 'Hybrid'], ['On-site', 'On-site']].map(function (o) { var op = el('option', { value: o[0], text: o[1] }); if (S.ywork === o[0]) op.selected = true; return op; }));
    var seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Job type' }, [['', 'All'], ['Internship', 'Internships'], ['New grad', 'Full-time']].map(function (o) {
      return el('button', { type: 'button', id: 'yc-type-' + (o[0] ? o[0].replace(/\s/g, '') : 'all'), 'aria-pressed': String(S.jtype === o[0]), text: o[1], onclick: function () { S.jtype = o[0]; S.yshown = 50; render(); } });
    }));
    w.appendChild(el('div', { class: 'ctl', role: 'search' }, [q, loc]));
    w.appendChild(el('div', { class: 'ctl' }, [seg, work, el('span', { class: 'cnt', id: 'yc-cnt', 'aria-live': 'polite' })]));
    w.appendChild(el('div', { id: 'yc-list' }));
    renderYcList();
  }
  function ycItems() {
    var words = S.yq.trim().toLowerCase().split(/\s+/).filter(Boolean), loc = S.yloc.trim().toLowerCase();
    return S.jobs.filter(function (j) {
      if (!eligible(j) || (S.jtype && j.type !== S.jtype)) return false;
      if (S.ywork && (j.workplace || 'On-site') !== S.ywork) return false;
      if (words.length) { var hay = (j.title + ' ' + j.company + ' ' + (j.skills || []).join(' ') + ' ' + (j.category || '')).toLowerCase(); if (!words.every(function (x) { return hay.indexOf(x) >= 0; })) return false; }
      if (loc) {
        var code = null; Object.keys(STATE_NAMES).forEach(function (k) { if (STATE_NAMES[k].toLowerCase() === loc || k.toLowerCase() === loc) code = k; });
        var hay2 = ((j.locations || []).join(' | ') + ' | ' + (j.workplace || '')).toLowerCase();
        if (!(code && (j.states || []).indexOf(code) >= 0) && hay2.indexOf(loc) < 0) return false;
      }
      return true;
    }).sort(function (a, b) { return String(b.posted || '').localeCompare(String(a.posted || '')) || evRank(b) - evRank(a); });
  }
  function renderYcList() {
    var box = S.host && S.host.querySelector('#yc-list'), cnt = S.host && S.host.querySelector('#yc-cnt'); if (!box) return;
    box.textContent = '';
    if (S.loading) { box.appendChild(el('div', { class: 'empty', text: 'Loading jobs…' })); return; }
    if (S.dbMissing || S.loadErr || !S.jobs.length) { box.appendChild(el('div', { class: 'empty', text: S.loadErr ? 'Jobs couldn’t load (' + S.loadErr + '). Try reloading the page.' : 'No jobs loaded yet. The board refreshes every morning by 6am ET.' })); return; }
    var items = ycItems(); S.items = items;
    if (cnt) cnt.textContent = items.length.toLocaleString() + (items.length === 1 ? ' job' : ' jobs');
    if (!items.length) { box.appendChild(el('div', { class: 'empty', text: 'No jobs match. Try a broader search or a different location.' })); return; }
    var ul = el('ul', { class: 'rows', 'aria-label': 'Sponsored jobs' });
    items.slice(0, S.yshown).forEach(function (j) { ul.appendChild(ycRow(j, items)); });
    box.appendChild(ul);
    if (items.length > S.yshown) box.appendChild(el('div', { style: 'display:flex;justify-content:center;margin-top:14px' }, [el('button', { type: 'button', class: 'ghost', text: 'Show more (' + (items.length - S.yshown).toLocaleString() + ' left)', onclick: function () { S.yshown += 50; renderYcList(); } })]));
  }
  function ycRow(j, list) {
    var tr = S.tracker[j.id], url = safeUrl(j.url), ev = evidence(j), pay = payShort(j), lt = locText(j);
    var meta = [lt, j.type === 'New grad' ? 'Full-time' : 'Internship' + (j.term ? ' · ' + j.term : ''), j.workplace && j.workplace !== 'On-site' && lt !== j.workplace ? j.workplace : '', pay ? pay.t : '', ago(j.posted)].filter(Boolean).join(' · ');
    var save = tr && tr.status !== 'saved'
      ? el('button', { type: 'button', class: 'ghost', 'aria-label': j.title + ' at ' + j.company + ': ' + stageLabel(tr.status) + '. Open my applications', text: stageLabel(tr.status), onclick: function () { goSub('myjobs'); } })
      : el('button', { type: 'button', class: 'ghost', 'aria-pressed': String(!!tr), 'aria-label': (tr ? 'Saved: ' : 'Save ') + j.title + ' at ' + j.company, text: tr ? '✓ Saved' : 'Save', onclick: function () { setStatus(j, tr ? null : 'saved'); renderYcList(); } });
    var apply = url ? el('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Apply to ' + j.title + ' at ' + j.company + ' (opens the posting)', text: 'Apply', onclick: function () { S.askApplied = j.id; setTimeout(renderYcList, 0); } }) : null;
    var main = el('div', { class: 'main' }, [
      el('div', { class: 'l1' }, [el('b', { text: j.company }), ' · ', el('button', { type: 'button', class: 'role', text: j.title, onclick: function () { openJob(j.id, list); } })]),
      meta ? el('span', { class: 'meta', text: meta }) : null,
      el('span', { class: 'visa', text: ev.tier === 3 ? 'Sponsors visas' : ev.short })]);
    if (S.askApplied === j.id && (!tr || tr.status === 'saved')) main.appendChild(el('div', { class: 'ask', role: 'status' }, ['Did you apply?',
      el('button', { type: 'button', class: 'ghost', text: 'Mark as applied', onclick: function () { setStatus(j, 'applied'); S.askApplied = ''; renderYcList(); } }),
      el('button', { type: 'button', class: 'ghost', text: 'Not yet', onclick: function () { S.askApplied = ''; renderYcList(); } })]));
    return el('li', { class: 'row' }, [logo(j.company), main, el('div', { class: 'act' }, [save, apply])]);
  }
  function renderTracker(w) {
    var ids = Object.keys(S.tracker);
    w.appendChild(el('div', { style: 'display:flex;flex-direction:column;gap:6px' }, [el('h2', { text: 'My applications' }),
      el('p', { class: 'lede', text: 'Track each job from Saved to Offer. Caravan reminds you when to apply, follow up and prepare. ' + (S.uid ? 'Saved privately to your account.' : 'Saved in this browser.') })]));
    if (!ids.length) { w.appendChild(el('div', { class: 'empty' }, [el('p', { style: 'margin:0 0 12px', text: 'Nothing tracked yet. Save a job, or press Apply on a listing, and it shows up here.' }), el('button', { type: 'button', class: 'btn', text: 'Browse sponsored jobs', onclick: function () { goSub('sponsored'); } })])); renderModal(); return; }
    var n = function (k) { return ids.filter(function (id) { return S.tracker[id].status === k; }).length; };
    var pipe = el('ol', { class: 'pipe', 'aria-label': 'Applications by stage' });
    ['saved', 'applied', 'interviewing', 'offer'].forEach(function (k, i) { if (i) pipe.appendChild(el('li', { class: 'arr', 'aria-hidden': 'true', text: '→' })); pipe.appendChild(el('li', { text: stageLabel(k) + ' ' + n(k) })); });
    w.appendChild(pipe);
    var due = dueList();
    if (due.length) {
      var td = localToday();
      var box = el('section', { class: 'due', 'aria-label': 'Reminders due' }, [el('h3', { text: 'Reminders due (' + due.length + ')' })]);
      due.forEach(function (x) {
        var t = x.t, j = t.job || {}, late = Math.round((Date.parse(td) - Date.parse(t.rem.date)) / 864e5);
        box.appendChild(el('div', { class: 'it' }, [
          el('span', {}, [el('b', { text: t.rem.note || 'Reminder' }), ' · ' + (j.title || 'Job') + (j.company ? ' at ' + j.company : '') + ' · ' + (late <= 0 ? 'today' : late === 1 ? '1 day overdue' : late + ' days overdue')]),
          el('button', { type: 'button', class: 'ghost', text: 'Done', onclick: function () { t.rem.done = true; persist(); render(); } })]));
      });
      w.appendChild(box);
    }
    STATUSES.forEach(function (s) {
      var mine = ids.filter(function (id) { return S.tracker[id].status === s[0]; }).sort(function (a, b) { return String(S.tracker[b].at).localeCompare(String(S.tracker[a].at)); });
      if (!mine.length) return;
      w.appendChild(el('h3', { class: 'st', text: s[1] + ' · ' + mine.length }));
      var ul = el('ul', { class: 'rows', 'aria-label': s[1] });
      mine.forEach(function (id) { ul.appendChild(trackRow(id, S.tracker[id])); });
      w.appendChild(ul);
    });
  }
  function trackRow(id, t) {
    var j = t.job || {}, url = safeUrl(j.url), full = (S.jobs || []).filter(function (x) { return x.id === id; })[0];
    var sel = el('select', { 'aria-label': 'Stage for ' + (j.title || 'job'), onchange: function (e) {
      var v = e.target.value;
      if (v === 'remove') { if (window.confirm('Stop tracking ' + (j.title || 'this job') + '?')) delete S.tracker[id]; persist(); render(); return; }
      t.status = v; t.at = today(); stageDefaults(t); persist(); render(); } },
      STATUSES.map(function (o) { var op = el('option', { value: o[0], text: o[1] }); if (o[0] === t.status) op.selected = true; return op; }).concat([el('option', { value: 'remove', text: 'Remove' })]));
    var top = el('div', { class: 'top' }, [logo(j.company), el('div', { class: 'main' }, [
      el('div', { class: 'l1' }, [el('b', { text: j.company || '' }), j.company ? ' · ' : '', full ? el('button', { type: 'button', class: 'role', text: j.title || 'Job', onclick: function () { openJob(id, [full]); } }) : el('span', { text: j.title || 'Job' })]),
      el('span', { class: 'meta', text: [(j.locations || [])[0], j.type === 'New grad' ? 'Full-time' : j.type ? 'Internship' : '', 'Updated ' + t.at].filter(Boolean).join(' · ') })]),
      el('div', { class: 'act' }, [sel, url ? el('a', { class: 'ghost', href: url, target: '_blank', rel: 'noopener noreferrer', text: 'Posting ↗' }) : null])]);
    var rem = el('div', { class: 'rem' });
    if (t.status === 'interviewing') {
      rem.appendChild(el('label', {}, ['Interview date', el('input', { type: 'date', value: t.iv || '', onchange: function (e) {
        t.iv = e.target.value; if (t.iv && (!t.rem || t.rem.auto || t.rem.done)) t.rem = { date: addD(t.iv, -1), note: 'Interview tomorrow: prepare', auto: true }; persist(); render(); } })]));
    }
    if (t.status !== 'closed') {
      rem.appendChild(el('label', {}, ['Reminder', el('input', { type: 'date', value: (t.rem && t.rem.date) || '', 'aria-label': 'Reminder date for ' + (j.title || 'job'), onchange: function (e) {
        var v = e.target.value; if (!v) delete t.rem; else t.rem = { date: v, note: (t.rem && t.rem.note) || 'Check on this application', auto: false }; persist(); render(); } })]));
      if (t.rem) {
        rem.appendChild(el('input', { type: 'text', maxlength: '120', 'aria-label': 'Reminder note', value: t.rem.note || '', onchange: function (e) { t.rem.note = e.target.value.slice(0, 120); t.rem.auto = false; persist(); render(); } }));
        rem.appendChild(t.rem.done ? el('span', { text: '✓ Done' }) : null);
        rem.appendChild(el('a', { href: remGcal(t), target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Add this reminder to Google Calendar (opens in a new tab)', text: 'Google Calendar' }));
        rem.appendChild(el('button', { type: 'button', class: 'lnk', 'aria-label': 'Add this reminder to Apple Calendar or Outlook (downloads an .ics file)', text: 'Apple / Outlook', onclick: function () { remIcs(t); } }));
      }
    }
    return el('li', { class: 'row trk' }, [top, rem.children.length ? rem : null]);
  }

  function renderInner() {
    if (!S.host) return;
    if (SIMPLE) { renderSimple(); return; }
    var h = S.host; closeBreakdown(false); h.textContent = '';
    h.appendChild(el('style', { text: CSS }));
    var w = el('div', { class: 'jb' }); h.appendChild(w);
    var nTrack = Object.keys(S.tracker).length;
    var SUBH = { internships: 'Internships', fulltime: 'Full-time jobs', oncampus: 'On-campus jobs', myjobs: 'My jobs' };
    w.appendChild(el('div', { class: 'head' }, [
      el('h2', { text: SUBH[S.sub] || 'Job board' }),
      S.sub ? null : el('div', { class: 'tabs', role: 'group', 'aria-label': 'View' }, [
        el('button', { type: 'button', 'aria-pressed': String(S.view === 'search'), text: 'Find jobs', onclick: function () { S.view = 'search'; render(); } }),
        el('button', { type: 'button', 'aria-pressed': String(S.view === 'myjobs'), text: 'My jobs' + (nTrack ? ' (' + nTrack + ')' : ''), onclick: function () { S.view = 'myjobs'; S.open = null; render(); } })
      ])
    ]));
    if (S.view === 'myjobs') { w.appendChild(myJobs()); renderModal(); return; }
    if (S.sub === 'oncampus') { w.appendChild(onCampusSoon()); return; }
    w.appendChild(el('div', { id: 'rf-live', class: 'jx-sr', 'aria-live': 'polite' }));
    S.curatedOn = false;
    if (RM() && !S.browseAll) {
      if (!rp() || !S.resume || S.reup) { w.appendChild(onboarding()); if (!S.reup) w.appendChild(browseLink(false)); renderModal(); return; }
      S.curatedOn = true;
      w.appendChild(resumeBar()); w.appendChild(agentBanner());
      w.appendChild(el('div', { id: 'jb-sub', class: 'sub' }));
      w.appendChild(el('div', { id: 'jb-res', style: 'display:flex;flex-direction:column;gap:14px' }));
      renderCurated(); w.appendChild(browseLink(false)); visaSurfaces(S.host); renderModal(); return;
    }
    if (RM() && S.browseAll) w.appendChild(browseLink(true));
    w.appendChild(promise());
    var hero = el('section', { class: 'hero', 'aria-label': 'Search sponsored jobs' });
    hero.appendChild(searchBar());
    hero.appendChild(el('div', { class: 'row2' }, [workplaceSeg(), el('span', { id: 'jb-count', class: 'muted' })]));
    hero.appendChild(visaChips());
    hero.appendChild(filters());
    w.appendChild(hero);
    if (S.searches.length) w.appendChild(alertsBar());
    var fy = el('div', { class: 'foryou' }); fy.appendChild(profilePanel());
    var ag = agentPanel(); if (ag) fy.appendChild(ag); else { var rec = recommended(); if (rec) fy.appendChild(rec); }
    w.appendChild(fy);
    maybeAutoRun();
    w.appendChild(el('div', { id: 'jb-sub', class: 'sub' }));
    w.appendChild(el('div', { id: 'jb-res', style: 'display:flex;flex-direction:column;gap:14px' }));
    renderResults();
    visaSurfaces(S.host); renderModal();
  }

  // Unique employers (by name) in the loaded jobs that have DOL-certified H-1B filings on record.
  function h1bEmployers() {
    var seen = {}, n = 0;
    S.jobs.forEach(function (j) { var k = String(j.company || '').trim().toLowerCase(); if (k && !seen[k] && (j.h1b || {}).f > 0) { seen[k] = 1; n++; } });
    return n;
  }
  // "Only jobs open to international students" — what the board promises and how it checks.
  function promise() {
    var n = S.jobs.length, ex = S.excluded || 0;
    return el('section', { class: 'promise', 'aria-label': 'About these jobs' }, [
      el('span', { class: 'seal', 'aria-hidden': 'true', text: '✓' }),
      el('div', { class: 'ptxt' }, [el('b', { text: 'Every job here is open to international students' }),
        S.loading ? el('span', { text: 'Loading jobs…' }) : el('span', {}, [
          el('span', { class: 'jx-num', text: n.toLocaleString() }), ' internships and new-grad jobs · ',
          el('span', { class: 'jx-num', text: h1bEmployers().toLocaleString() }), ' employers with DOL H-1B filings. ',
          ex ? ex.toLocaleString() + ' postings that rule out sponsorship were left out.' : ''])]),
      el('details', {}, [el('summary', { text: 'How we check' }), el('ul', {}, [
        el('li', { text: 'A job is listed only if the posting says it sponsors visas or accepts OPT/CPT, or the employer has had H-1B applications (Labor Condition Applications) certified by the U.S. Department of Labor in the last two years (Oct 2024 – Jun 2026).' }),
        el('li', { text: 'Postings that say “no sponsorship”, or require U.S. citizenship, a security clearance or export-control status, are never shown.' }),
        el('li', { text: 'Employers with no H-1B filings are left out, and so are employers whose name we can’t match for certain.' }),
        el('li', { text: 'An employer’s H-1B history shows what it has done before. It isn’t a promise for this role, so confirm with the recruiter.' })
      ])])
    ]);
  }

  // The workplace switch also narrows "Recommended for you" and the job agent's picks (Raj, Nov 1, 2026)
  function workOn() { return Object.keys(S.f.work || {}).filter(function (k) { return S.f.work[k]; }); }
  function workOk(j) { var wk = workOn(); return !wk.length || wk.indexOf(j.workplace || 'On-site') >= 0; }
  function workLabel() { var wk = workOn(); return wk.length ? wk.join(' / ') : ''; }
  // FlexJobs / HiringCafe-style workplace switch: All · Remote · Hybrid · On-site
  function workplaceSeg() {
    var f = S.f, on = Object.keys(f.work).filter(function (k) { return f.work[k]; });
    var cur = on.length === 1 ? on[0] : '';
    return el('div', { class: 'seg', role: 'group', 'aria-label': 'Workplace' }, [['', 'All'], ['Remote', 'Remote'], ['Hybrid', 'Hybrid'], ['On-site', 'On-site']].map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(cur === o[0]), text: o[1], onclick: function () { f.work = {}; if (o[0]) f.work[o[0]] = true; S.shown = 36; render(); } });
    }));
  }

  // ---------- career interests + picks tailored to a search (2026-10-30) ----------
  // When a student searches (e.g. "Data Analyst"), the top of the results shows the jobs from that search that best fit
  // THEM: their career interests, field of study, resume/skills, level and visa evidence, with the reason for each pick.
  var CAREER = [['Software engineering', ['software', 'security']], ['Data & AI', ['data', 'ml']], ['Product & design', ['product', 'design']],
    ['Finance & consulting', ['finance', 'consulting']], ['Hardware & engineering', ['hardware']], ['Research & science', ['science']],
    ['Marketing & sales', ['marketing']], ['Operations & supply chain', ['ops']], ['People & recruiting', ['people']]];
  function famToCareer(f) { for (var i = 0; i < CAREER.length; i++) if (CAREER[i][1].indexOf(f) >= 0) return CAREER[i][0]; return null; }
  function careerFams(list) {
    var o = []; (list || S.interests || []).forEach(function (c) { CAREER.forEach(function (x) { if (x[0] === c) x[1].forEach(function (f) { if (o.indexOf(f) < 0) o.push(f); }); }); });
    return o;
  }
  function profileCareers() {   // what the Caravan profile / resume implies, until the student picks their own
    if (!window.CaravanMatch) return [];
    var P = window.CaravanMatch.profile(S.resume, S.profile, {}), out = [];
    P.targetFams.concat(P.fieldFams.slice(0, 2), P.interestFams, P.pastFams.slice(0, 1)).forEach(function (f) { var c = famToCareer(f); if (c && out.indexOf(c) < 0) out.push(c); });
    return out.slice(0, 3);
  }
  function careers() { return (S.interests && S.interests.length) ? S.interests : profileCareers(); }
  function famsOfText(t) { return window.CaravanMatch && window.CaravanMatch.families ? window.CaravanMatch.families(t) : []; }
  function toggleCareer(c) {
    var cur = careers().slice(), i = cur.indexOf(c);
    if (i >= 0) cur.splice(i, 1); else cur.push(c);
    S.interests = cur; S.sort = 'match'; persist(); render();
  }
  function relatedSearches(terms, fams) {   // other searches that fit this search AND the student's interests
    var qf = famsOfText(terms.join(' | ')), qw = terms.join(' ').toLowerCase().split(/[^a-z]+/).filter(function (w) { return w.length > 2; });
    var have = terms.map(function (t) { return t.toLowerCase(); });
    return roleCounts().filter(function (r) {
      if (have.indexOf(r.k.toLowerCase()) >= 0 || r.n < 2) return false;
      var rf = famsOfText(r.k); if (!rf.some(function (f) { return fams.indexOf(f) >= 0; })) return false;
      return true;
    }).sort(function (a, b) {
      var rel = function (k) { return (famsOfText(k).some(function (f) { return qf.indexOf(f) >= 0; }) ? 2 : 0) + (qw.some(function (w) { return k.toLowerCase().indexOf(w) >= 0; }) ? 1 : 0); };
      var ra = rel(a.k), rb = rel(b.k);
      return rb - ra || b.n - a.n;
    }).slice(0, 6);
  }
  function searchForYou(items) {
    var terms = whatTerms(S.f), q = terms.map(function (t) { return '“' + t + '”'; }).join(' or ');
    var mine = careers(), explicit = !!(S.interests && S.interests.length), fams = careerFams(mine);
    var box = el('section', { class: 'sfy', 'aria-label': 'Recommended for you in this search' });
    var personal = hasProfile() || mine.length;
    box.appendChild(el('h3', { text: personal ? 'Top picks for you in ' + q : 'Make ' + q + ' results personal' }));
    var basis = [];
    if (mine.length) basis.push('your career interests (' + mine.join(', ') + ')');
    if (S.profile.major || S.profile.field) basis.push('your field of study' + (S.profile.major ? ' (' + S.profile.major + ')' : ''));
    if (S.resume) basis.push('your resume and skills'); else if (S.profile.skills.length) basis.push('your skills');
    if (S.profile.grad) basis.push('your graduation date');
    box.appendChild(el('p', { class: 'lede', text: personal ? 'Ranked for you by ' + basis.join(', ') + ', and how strongly each employer sponsors visas.' + (S.sort === 'match' ? ' All results below are sorted the same way.' : '')
      : 'Pick the kinds of work you’re interested in and Caravan will rank this search for you.' }));
    var irow = el('div', { class: 'irow', role: 'group', 'aria-label': 'Your career interests' }, [el('span', { text: explicit ? 'Your career interests' : (mine.length ? 'Career interests (from your profile)' : 'Your career interests') })]);
    CAREER.forEach(function (c) {
      var on = mine.indexOf(c[0]) >= 0;
      irow.appendChild(el('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), text: (on ? '✓ ' : '') + c[0], onclick: function (e) { e.stopPropagation(); toggleCareer(c[0]); } }));
    });
    box.appendChild(irow);
    var picks = [];
    if (!items.length) return { box: box, picks: picks };
    if (personal) {
      var scored = items.map(function (j) { j._m = match(j); return j; })
        .sort(function (a, b) { return b._m.score - a._m.score || String(b.posted || '').localeCompare(String(a.posted || '')); });
      var per = {};
      scored.forEach(function (j) { var c = String(j.company).toLowerCase(); if (picks.length < 4 && j._m.score >= 50 && !per[c]) { per[c] = 1; picks.push(j); } });
      if (picks.length) {
        var g = el('div', { class: 'grid', role: 'list', 'aria-label': 'Top picks for you' });
        picks.forEach(function (j) {
          var why = (j._m.why || []).filter(function (w) { return !/^Posted /.test(w); });
          g.appendChild(card(j, 'For you', picks, why.length ? 'Why you: ' + why.slice(0, 2).join(' · ') : ''));
        });
        box.appendChild(g);
      } else box.appendChild(el('p', { class: 'note', text: 'None of these ' + items.length + ' jobs is a strong fit for your profile yet. Try one of the searches below, or add your resume above for sharper picks.' }));
      if (fams.length) {
        var qf = famsOfText(terms.join(' | '));
        if (qf.length && !qf.some(function (f) { return fams.indexOf(f) >= 0; }))
          box.appendChild(el('p', { class: 'note', text: 'Heads up: this search is outside the career interests you picked, so the picks lean on your skills and level.' }));
      }
    }
    var rel = fams.length ? relatedSearches(terms, fams) : [];
    if (rel.length) {
      var rrow = el('div', { class: 'irow', role: 'group', 'aria-label': 'Searches that fit your interests' }, [el('span', { text: 'Also fits your interests' })]);
      rel.forEach(function (r) {
        rrow.appendChild(el('button', { type: 'button', class: 'chip rel', text: '+ ' + r.k + ' (' + r.n + ')', title: 'Add “' + r.k + '” to this search', onclick: function (e) {
          e.stopPropagation(); S.f.whats.push(r.k); S.shown = 36; renderSearchBar(); renderResults(); } }));
      });
      box.appendChild(rrow);
    }
    return { box: box, picks: picks };
  }

  function recommended() {
    if (!hasProfile() || S.loading || !S.jobs.length) return null;
    var pool = S.jobs.filter(workOk);
    pool.forEach(function (j) { j._m = match(j); });
    var top = pool.filter(function (j) { return j._m.score >= 65; }).sort(function (a, b) { return b._m.score - a._m.score || String(b.posted || '').localeCompare(String(a.posted || '')); });
    if (!top.length) return workLabel() ? el('section', { class: 'rec', 'aria-label': 'Recommended for you' }, [el('h3', { text: 'Recommended for you · ' + workLabel() }), el('p', { class: 'muted', text: 'No strong matches are ' + workLabel().toLowerCase() + ' right now. Switch the workplace filter to All to see every match.' })]) : null;
    var since = S.prevVisit || '';
    var fresh = since ? top.filter(function (j) { return j.posted && j.posted > since; }) : [];
    var show = fresh.slice(0, 3).concat(top.filter(function (j) { return fresh.indexOf(j) < 0; })).slice(0, 4);
    var box = el('section', { class: 'rec', 'aria-label': 'Recommended for you' }, [
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:baseline;justify-content:space-between' }, [
        el('h3', { text: 'Recommended for you' + (workLabel() ? ' · ' + workLabel() : '') }),
        el('span', { class: 'muted', text: top.length + ' strong matches' + (since ? ' · ' + fresh.length + ' new since your last visit' : '') })])
    ]);
    var g = el('div', { class: 'grid' });
    show.forEach(function (j) { g.appendChild(card(j, fresh.indexOf(j) >= 0 ? 'New match' : '', show)); });
    box.appendChild(g);
    return box;
  }

  // ---------- sponsorship evidence (every listed job has some) ----------
  function evidence(j) {
    var h = j.h1b || {}, ef = h.ef || 0, f = h.f || 0;
    if (j.sponsorship === 'yes') return { tier: 3, key: 'says', label: 'Posting says it sponsors', short: 'Says it sponsors visas', dot: '✓' };
    if (ef >= 10) return { tier: 2, key: 'frequent', label: 'Frequent entry-level H-1B sponsor', short: ef.toLocaleString() + ' entry-level H-1B filings in 2 yrs', dot: 'H-1B' };
    return { tier: 1, key: 'history', label: 'Has H-1B history', short: ef ? ef + ' entry-level H-1B filing' + (ef === 1 ? '' : 's') + ' in 2 yrs' : f.toLocaleString() + ' H-1B filing' + (f === 1 ? '' : 's') + ' in 2 yrs', dot: 'H-1B' };
  }
  // ---------- visa signals per job: F-1 · OPT · CPT · H-1B ----------
  // Only what the data holds: the posting's own words (sponsorship + quote) and the employer's DOL H-1B record.
  // 'yes' = the posting or the DOL record says so; 'typ' = generally allowed but not stated; 'no' = nothing indicates it.
  // OPT / CPT are rarely named per posting, so they fall back to the role type for U.S. jobs: OPT covers any U.S. employer
  // that hires students after graduation, CPT covers internships during the degree. That is general rule, not a per-job claim.
  var VISA = [
    ['f1', 'F-1 friendly', 'F-1', 'The posting says it sponsors visas or accepts OPT/CPT.'],
    ['opt', 'OPT', 'OPT', 'The posting mentions OPT. Many other U.S. roles also work on OPT if they relate to your major; they just don’t say so.'],
    ['cpt', 'CPT', 'CPT', 'The posting mentions CPT. Many other U.S. internships and co-ops can also count as CPT; they just don’t say so.'],
    ['h1b', 'H-1B sponsor', 'H-1B', 'The employer has H-1B filings certified by the U.S. Labor Dept. (Oct 2024 – Jun 2026).'],
    ['h1b10', '10+ entry-level H-1Bs', '', 'The employer filed 10+ H-1Bs at entry-level pay in the last 2 years. A track record, not a promise for this role.']
  ];
  var VISA_STATE = {
    f1: { yes: 'the posting says it sponsors or accepts OPT/CPT', typ: 'the posting doesn’t say; listed for the employer’s H-1B record' },
    opt: { yes: 'the posting mentions OPT', typ: 'not stated; F-1 students can usually work U.S. roles related to their major on OPT, during or after their program', no: 'OPT only covers jobs in the U.S.' },
    cpt: { yes: 'the posting mentions CPT', typ: 'not stated; CPT can cover U.S. roles that are part of your program, before you graduate (internships, co-ops)', no: 'CPT only covers jobs in the U.S.' },
    h1b: { yes: 'DOL-certified H-1B filings on record', no: 'no matched DOL H-1B filings' }
  };
  function usJob(j) { var pl = placesOf(j); return !pl.length || pl.some(function (p) { return p.remote || !p.c || p.c === 'United States'; }); }
  function visaSig(j) {
    if (j._vs) return j._vs;
    var h = j.h1b || {}, says = j.sponsorship === 'yes', q = says ? String(j.sponsorship_quote || '') : '', us = usJob(j);
    j._vs = {
      f1: says ? 'yes' : 'typ',
      // Every U.S. posting carries an OPT and a CPT tag (Nov 7, 2026): checked when the posting says so, otherwise "generally allowed".
      // Outside the U.S. neither applies, so those keep the dash.
      opt: (/\bOPT\b/.test(q) || /optional practical training/i.test(q)) ? 'yes' : us ? 'typ' : 'no',
      cpt: (/\bCPT\b/.test(q) || /curricular practical training/i.test(q)) ? 'yes' : us ? 'typ' : 'no',
      h1b: (h.f || 0) > 0 && (h.m === 'exact' || h.m === 'brand') ? 'yes' : 'no',
      f: h.f || 0, ef: h.ef || 0
    };
    return j._vs;
  }
  function visaPass(j, vz) {
    // OPT / CPT filters match the card pills (Nov 10, 2026): only postings that mention them, not 'generally allowed'.
    vz = vz || {}; if (!vz.f1 && !vz.opt && !vz.cpt && !vz.h1b && !vz.h1b10) return true;
    var v = visaSig(j);
    return !((vz.f1 && v.f1 !== 'yes') || (vz.opt && v.opt !== 'yes') || (vz.cpt && v.cpt !== 'yes') || (vz.h1b && v.h1b !== 'yes') || (vz.h1b10 && v.ef < 10));
  }
  // Small inline icons (decorative; the state is also spelled out for screen readers).
  var SVGNS = 'http://www.w3.org/2000/svg';
  function icon(kind, size) {
    var s = document.createElementNS(SVGNS, 'svg'); size = size || 12;
    s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    s.setAttribute('class', 'jx-ico'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    function add(tag, a) { var n = document.createElementNS(SVGNS, tag); Object.keys(a).forEach(function (k) { n.setAttribute(k, a[k]); }); s.appendChild(n); }
    if (kind === 'yes') add('path', { d: 'M3.5 8.5l3 3 6-7', 'stroke-width': '2.2' });
    else if (kind === 'typ') add('circle', { cx: '8', cy: '8', r: '4', 'stroke-width': '1.6' });
    else if (kind === 'no') add('path', { d: 'M4.5 8h7', 'stroke-width': '1.8' });
    else if (kind === 'pin') { add('path', { d: 'M8 14.5s4.5-4.3 4.5-8a4.5 4.5 0 0 0-9 0c0 3.7 4.5 8 4.5 8z', 'stroke-width': '1.5' }); add('circle', { cx: '8', cy: '6.5', r: '1.6', 'stroke-width': '1.5' }); }
    else if (kind === 'down') add('path', { d: 'M4.5 6.5l3.5 3.5 3.5-3.5', 'stroke-width': '1.8' });
    return s;
  }
  function visaTags(j) {
    var v = visaSig(j);
    return el('div', { class: 'jx-tags', role: 'list', 'aria-label': 'Visa evidence' }, VISA.slice(0, 4).map(function (x) {
      var st = v[x[0]], why = VISA_STATE[x[0]][st] || '';
      return el('span', { role: 'listitem', class: 'jx-tag is-' + st, title: x[2] + ': ' + why }, [icon(st), el('span', { text: x[2] }), el('span', { class: 'jx-sr', text: ': ' + why })]);
    }));
  }
  // Card pills (Nov 10, 2026): only the visas this role is confirmed to support ('yes': the posting says so, or DOL H-1B
  // filings on record), placed first in the tag row. 'Generally allowed but not stated' (typ) and 'not indicated' (no)
  // stay off the card; the job's detail view and the filters still explain them.
  var VISA_SHORT = { f1: 'F-1', opt: 'OPT', cpt: 'CPT', h1b: 'H-1B' };
  function visaPills(j) {
    var v = visaSig(j), on = ['f1', 'opt', 'cpt', 'h1b'].filter(function (k) { return v[k] === 'yes'; });
    if (!on.length) return null;
    return el('span', { class: 'jx-vzrow', role: 'list', 'aria-label': 'Visas this role supports', 'data-nx-skip': 'true' }, on.map(function (k) {
      var why = VISA_STATE[k].yes, label = VISA_SHORT[k] + (k === 'h1b' && v.ef >= 10 ? ' · 10+' : '');
      return el('span', { role: 'listitem', class: 'jx-vz', 'data-nx-skip': 'true', title: VISA_SHORT[k] + ' supported: ' + why + (k === 'h1b' && v.ef >= 10 ? ' (10+ entry-level filings in 2 years)' : '') },
        [icon('yes', 13), el('span', { text: label }), el('span', { class: 'jx-sr', text: ' supported: ' + why })]);
    }));
  }
  // ---------- dynamic contrast (WCAG 2.x) ----------
  // Read the card's real background (theme, school colours, custom), then pick a pill fill that stands out from it
  // (>= 3:1, non-text contrast) and text on that fill that reads (>= 4.5:1). Same for the evidence note under the pills.
  function rgbOf(c) { var m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; var p = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  function hexRgb(h) { h = h.replace('#', ''); return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 }; }
  function lum(c) { var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
  function ratio(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function mix(top, under) { var a = top.a; return { r: top.r * a + under.r * (1 - a), g: top.g * a + under.g * (1 - a), b: top.b * a + under.b * (1 - a), a: 1 }; }
  function bgOf(node) {   // composite translucent layers down to the page
    var layers = [];
    for (var n = node; n && n.nodeType === 1; n = n.parentElement) { var c = rgbOf(getComputedStyle(n).backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } }
    var base = layers.length && layers[layers.length - 1].a >= 1 ? layers.pop() : rgbOf(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
    if (base.a < 1) base = mix(base, { r: 255, g: 255, b: 255, a: 1 });
    for (var i = layers.length - 1; i >= 0; i--) base = mix(layers[i], base);
    return base;
  }
  var FILLS = ['#34D399', '#6EE7B7', '#059669', '#047857', '#065F46', '#A7F3D0'];   // greens: "yes" everywhere on Caravan
  var INKS = ['#052E1C', '#FFFFFF', '#000000'], NOTES = ['#D1D5DB', '#9CA3AF', '#57534E', '#3F3F46', '#1F2937', '#F9FAFB'];
  var TUNE = {};
  function paletteFor(bg) {
    var key = Math.round(bg.r) + ',' + Math.round(bg.g) + ',' + Math.round(bg.b);
    if (TUNE[key]) return TUNE[key];
    var fill = FILLS.map(hexRgb).map(function (f, i) { return { f: f, hex: FILLS[i], r: ratio(f, bg) }; }).sort(function (a, b) { return b.r - a.r; }).filter(function (x, i) { return x.r >= 3 || i === 0; })[0];
    var ink = INKS.map(function (h) { return { h: h, r: ratio(hexRgb(h), fill.f) }; }).sort(function (a, b) { return b.r - a.r; })[0];
    var note = NOTES.map(function (h) { return { h: h, r: ratio(hexRgb(h), bg) }; }).filter(function (x) { return x.r >= 4.5; }).sort(function (a, b) { return a.r - b.r; })[0]   // the softest grey that still passes
      || NOTES.map(function (h) { return { h: h, r: ratio(hexRgb(h), bg) }; }).sort(function (a, b) { return b.r - a.r; })[0];
    return (TUNE[key] = { fill: fill.hex, ink: ink.h, ring: ratio(hexRgb(fill.hex), bg) >= 3 ? 'transparent' : (ratio(hexRgb('#000000'), bg) >= ratio(hexRgb('#FFFFFF'), bg) ? '#000000' : '#FFFFFF'), note: note.h, inkRatio: ink.r, fillRatio: fill.r, noteRatio: note.r });
  }
  function tuneVisa(root) {
    [].forEach.call((root || document).querySelectorAll('.jb article.card'), function (c) {
      var p = paletteFor(bgOf(c));
      c.style.setProperty('--vz-fill', p.fill); c.style.setProperty('--vz-ink', p.ink); c.style.setProperty('--vz-ring', p.ring); c.style.setProperty('--vz-note', p.note);
      c.setAttribute('data-vz', [p.inkRatio.toFixed(1), p.fillRatio.toFixed(1), p.noteRatio.toFixed(1)].join('/'));   // ink-on-fill / fill-vs-card / note-vs-card
      // inline !important: no theme stylesheet can override these
      [].forEach.call(c.querySelectorAll('.jx-vz'), function (pill) {
        pill.style.setProperty('background', p.fill, 'important'); pill.style.setProperty('color', p.ink, 'important');
        pill.style.setProperty('-webkit-text-fill-color', p.ink, 'important'); pill.style.setProperty('border-color', p.ring, 'important');
      });
      [].forEach.call(c.querySelectorAll('.jx-vnote'), function (n) { n.style.setProperty('color', p.note, 'important'); n.style.setProperty('-webkit-text-fill-color', p.note, 'important'); });
    });
  }
  var tunePend = false;
  function tuneSoon() { if (tunePend) return; tunePend = true; setTimeout(function () { tunePend = false; TUNE = {}; tuneVisa(S.host); visaSurfaces(S.host); }, 60); }   // timer, not rAF: also runs in background tabs
  new MutationObserver(tuneSoon).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme', 'data-tone', 'class'] });   // theme or school colours changed
  // The dark theme recolours cards after they're drawn (data-nx-* tags, stylesheets loading): re-measure when that happens.
  new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) { var t = ms[i].target; if (t.nodeType === 1 && t.closest && t.closest('.jb')) { tuneSoon(); return; } } })
    .observe(document.body, { attributes: true, subtree: true, attributeFilter: ['data-nx-bg'] });
  window.addEventListener('load', tuneSoon);
  // ---------- visa filters + job modal (Nov 11, 2026): one neutral chip style from caravan-visa.css ----------
  // Each visa block paints its own solid surface; we only decide whether that surface is the dark or light one,
  // from the luminance of what it sits on, so the colours always meet one of two known surfaces.
  (function () { if (document.getElementById('cv-visa-css')) return; var l = document.createElement('link'); l.id = 'cv-visa-css'; l.rel = 'stylesheet'; l.href = 'caravan-visa.css'; (document.head || document.documentElement).appendChild(l); })();
  function themeBg(n) {
    var t = document.createElement(n.tagName); t.className = n.className;
    [].forEach.call(n.attributes, function (a) { if (/^data-nx/.test(a.name)) t.setAttribute(a.name, a.value); });
    t.setAttribute('aria-hidden', 'true'); t.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:1px;height:1px;overflow:hidden';
    n.parentNode.insertBefore(t, n); var c = bgOf(t); n.parentNode.removeChild(t); return c;
  }
  function visaSurfaces(root) {
    root = root || S.host; if (!root) return;
    var nodes = [].slice.call(root.querySelectorAll('.jb .jx-vrow, .jb .modal'));
    nodes.forEach(function (n) {
      var isModal = n.classList.contains('modal');
      // the row: the surface it sits on. The modal: the theme's background for a modal, read from a hidden twin
      // (same classes and theme tags, none of our styling), so the real modal never loses its surface or flickers.
      var tone = lum(isModal ? themeBg(n) : bgOf(n.parentElement)) < 0.3 ? 'dark' : 'light';
      if (n.getAttribute('data-vt') !== tone) n.setAttribute('data-vt', tone);
      if (!isModal) return;
      // bar fill: the school accent only when it clears 3:1 against both the track and the card; otherwise a neutral
      var acc = (getComputedStyle(document.documentElement).getPropertyValue('--accent') || '').trim(), card = tone === 'dark' ? '#111827' : '#FFFFFF', track = tone === 'dark' ? '#6B7280' : '#8B929C';
      if (/^#[0-9a-f]{6}$/i.test(acc) && ratio(hexRgb(acc), hexRgb(track)) >= 3 && ratio(hexRgb(acc), hexRgb(card)) >= 3) n.style.setProperty('--bar-fill', acc); else n.style.removeProperty('--bar-fill');
    });
  }
  function visaChipsFor(j) {   // the job's visa types, as the same coloured chips as the board (read-only)
    var v = visaSig(j), on = VISA.filter(function (x) { var k = x[0]; return k === 'h1b10' ? v.ef >= 10 : v[k] === 'yes'; });
    if (!on.length) return null;
    return el('div', { class: 'jx-vchips', role: 'list', 'aria-label': 'Visa types for this job', 'data-nx-skip': 'true' }, on.map(function (x) {
      return el('span', { role: 'listitem', class: 'jx-chip', 'data-k': x[0], title: x[3] }, [el('span', { text: x[1] })]);
    }));
  }
  function bandIcon(band) {
    var s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 12 12'); s.setAttribute('width', '12'); s.setAttribute('height', '12'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    var c = document.createElementNS(SVGNS, band === 'possible' ? 'path' : 'circle');
    if (band === 'possible') { c.setAttribute('d', 'M6 1a5 5 0 1 0 0 10A5 5 0 0 0 6 1zm0 1.5v7a3.5 3.5 0 0 1 0-7z'); c.setAttribute('stroke', 'none'); }
    else { c.setAttribute('cx', '6'); c.setAttribute('cy', '6'); c.setAttribute('r', band === 'likely' ? '5' : '4.2'); if (band === 'unlikely') { c.setAttribute('fill', 'none'); c.setAttribute('stroke-width', '1.6'); } }
    s.appendChild(c); return s;
  }
  function visaLegend() {
    return el('div', { class: 'jx-legend' }, [
      el('span', {}, [icon('yes'), 'The posting or DOL record says so']), el('span', {}, [icon('typ'), 'Generally allowed, not stated']), el('span', {}, [icon('no'), 'Not indicated'])]);
  }
  // ---------- match score breakdown (factors from caravan-match.js) ----------
  function factorList(m, withText) {
    var F = m.factors || [], tot = F.reduce(function (a, f) { return a + (f.weight || 0); }, 0);
    return el('ul', { class: 'jx-fl', 'aria-label': 'Match factors' }, F.map(function (f) {
      var pct = Math.round((f.value || 0) * 100), wt = tot ? Math.round(100 * (f.weight || 0) / tot) : 0;
      return el('li', { class: 'jx-f' }, [
        el('span', { class: 'jx-fn', text: f.label }), el('span', { class: 'jx-fw', text: wt + '% weight' }), el('span', { class: 'jx-fs', text: String(pct) }),
        el('span', { class: 'jx-bar', role: 'img', 'aria-label': 'Your score: ' + pct + ' of 100' }, [el('span', { style: 'width:' + pct + '%' })]),
        withText && f.text ? el('span', { class: 'jx-ft', text: f.text }) : null
      ]);
    }));
  }
  var BD = null;   // the open breakdown popover: { btn, pop, out, key, scr }
  function closeBreakdown(refocus) {
    if (!BD) return; var b = BD; BD = null;
    document.removeEventListener('mousedown', b.out, true); document.removeEventListener('touchstart', b.out, true);
    document.removeEventListener('keydown', b.key, true); window.removeEventListener('scroll', b.scr, true); window.removeEventListener('resize', b.scr);
    if (b.pop.parentNode) b.pop.parentNode.removeChild(b.pop);
    b.btn.setAttribute('aria-expanded', 'false');
    if (refocus && document.contains(b.btn)) b.btn.focus();
  }
  function openBreakdown(btn, j, m) {
    if (BD && BD.btn === btn) { closeBreakdown(true); return; }
    closeBreakdown(false);
    var w = S.host && S.host.querySelector('.jb'); if (!w) return;
    var x = el('button', { type: 'button', class: 'jx-x', 'aria-label': 'Close match breakdown', text: '×', onclick: function () { closeBreakdown(true); } });
    var pop = el('div', { class: 'jx-pop', id: 'jx-bd', role: 'dialog', 'aria-label': 'How the ' + m.score + '% match is scored', 'data-nx-skip': 'true', onclick: function (e) { e.stopPropagation(); } }, [
      el('div', { class: 'jx-ph' }, [el('div', {}, [el('b', { text: m.score + '% match' }), el('span', { text: (m.label ? m.label + ' · ' : '') + j.company })]), x]),
      factorList(m, false),
      el('p', { class: 'jx-pn', text: 'Each bar is your score on one factor. Weight is its share of the total; role fit and hard limits (degree, language) can cap it.' })
    ]);
    w.appendChild(pop);
    var r = btn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var hd = document.querySelector('header.cv-top'), minTop = (hd ? Math.max(0, hd.getBoundingClientRect().bottom) : 0) + 8;   // stay clear of the sticky header
    var top = r.bottom + 6; if (top + ph > vh - 16) top = Math.max(minTop, r.top - ph - 6); top = Math.max(minTop, top);
    pop.style.top = top + 'px'; pop.style.left = Math.max(16, Math.min(r.left, vw - pw - 16)) + 'px';
    btn.setAttribute('aria-expanded', 'true'); btn.setAttribute('aria-controls', 'jx-bd');
    BD = { btn: btn, pop: pop,
      out: function (e) { if (!pop.contains(e.target) && !btn.contains(e.target)) closeBreakdown(false); },
      key: function (e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeBreakdown(true); }
        else if (e.key === 'Tab' && pop.contains(document.activeElement)) closeBreakdown(true);   // focus goes back to the badge, then Tab moves on from there
      },
      scr: function (e) { if (e && e.target && e.target.nodeType === 1 && pop.contains(e.target)) return; closeBreakdown(false); } };
    document.addEventListener('mousedown', BD.out, true); document.addEventListener('touchstart', BD.out, true);
    document.addEventListener('keydown', BD.key, true); window.addEventListener('scroll', BD.scr, true); window.addEventListener('resize', BD.scr);
    try { x.focus({ preventScroll: true }); } catch (e) { x.focus(); }
  }
  // The "% match" badge: a button that opens the breakdown (a plain tag when there are no factors, e.g. the legacy model).
  function matchBtn(j, m) {
    if (!m.factors || !m.factors.length) return el('span', { class: 'jx-mb is-static', text: m.score + '% match' });
    var b = el('button', { type: 'button', class: 'jx-mb', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': m.score + '% match. Show how it’s scored',
      onclick: function (e) { e.stopPropagation(); openBreakdown(b, j, m); } }, [m.score + '% match', icon('down', 10)]);
    return b;
  }
  function payShort(j) {
    if (j.pay) { var pa = payAnnual(j); return { t: pa ? money(pa) + '/yr' : String(j.pay).length > 18 ? String(j.pay).slice(0, 16) + '…' : String(j.pay), title: String(j.pay) }; }
    var h = j.h1b || {}; if (h.w && h.f >= 5) return { t: '~' + money(h.w), title: 'Not listed. Median pay on this employer’s entry-level H-1B filings.' };
    return null;
  }
  function payAnnual(j) {
    var s = String(j.pay || ''); var m = s.replace(/,/g, '').match(/(\d+(\.\d+)?)\s*(k)?/i); if (!m) return null;
    var v = +m[1] * (m[3] ? 1000 : 1); if (/hour|hr/i.test(s) || v < 300) v *= 2080; else if (/month/i.test(s)) v *= 12; else if (/week/i.test(s)) v *= 52;
    return v >= 15000 && v < 1e6 ? v : null;
  }
  function money(v) { return '$' + Math.round(v / 1000) + 'k'; }
  var LOGO_BG = ['#C2410C', '#334155', '#5A2560', '#7A4B12', '#334155', '#991B1B', '#065F46', '#7C2D12', '#0F5E6E', '#6B3A1E'];
  function logo(name) {
    var s = String(name || '?'), h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    var ini = s.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase() || '?';
    return el('span', { class: 'logo', 'aria-hidden': 'true', style: 'background:' + LOGO_BG[h % LOGO_BG.length], text: ini.slice(0, 2) });
  }

  // ---------- visa filter chips: separate toggles, combined with AND ----------
  function visaChips() {
    var f = S.f, vz = f.visa = f.visa || {};
    var row = el('div', { class: 'jx-vrow', role: 'group', 'aria-label': 'Visa filters', 'data-nx-skip': 'true' }, [el('span', { class: 'jx-vlab', text: 'Visa' })]);
    VISA.forEach(function (x) {
      var k = x[0], on = !!vz[k];
      var n = S.loading ? null : count('', function (g) { g.visa = Object.assign({}, g.visa || {}); g.visa[k] = true; });
      row.appendChild(el('button', { type: 'button', class: 'jx-chip', 'data-k': k, 'aria-pressed': String(on), title: x[3],
        onclick: function () {
          if (vz[k]) delete vz[k]; else vz[k] = true;
          S.shown = 36; S.pill = null; render();
          var nb = S.host && S.host.querySelector('.jx-chip[data-k="' + k + '"]'); if (nb) nb.focus();
        } }, [on ? icon('yes') : null, el('span', { text: x[1] }), n !== null ? el('span', { class: 'jx-cn', 'aria-hidden': 'true', text: n.toLocaleString() }) : null,
        el('span', { class: 'jx-sr', text: '. ' + x[3] + (n !== null ? ' ' + n.toLocaleString() + ' jobs.' : '') })]));
    });
    if (f.ev) {   // a filter from an older saved alert (single "Visa evidence" choice)
      var evL = { says: 'Says it sponsors', h1b: '10+ entry-level H-1Bs', both: 'Says it + H-1B record', frequent: 'Says it or 10+ H-1Bs' };
      row.appendChild(el('button', { type: 'button', class: 'jx-chip', 'aria-pressed': 'true', 'aria-label': 'Remove earlier filter: ' + (evL[f.ev] || f.ev), onclick: function () { f.ev = ''; S.shown = 36; render(); } }, [el('span', { text: (evL[f.ev] || f.ev) + ' ×' })]));
    }
    row.appendChild(el('span', { id: 'jb-vcount', class: 'jx-count', role: 'status', 'aria-live': 'polite' }));
    row.appendChild(visaLegend());
    return row;
  }

  // ---------- filters (chips with pop-overs) ----------
  function filters() {
    var f = S.f, box = el('div', { class: 'pills', role: 'group', 'aria-label': 'Filters' });
    function rer() { S.shown = 36; render(); }
    function pill(key, label, on, body, cls) {
      var open = S.pill === key;
      var b = el('button', { type: 'button', class: 'pill' + (on ? ' on' : '') + (cls ? ' ' + cls : ''), 'aria-expanded': String(open), 'aria-haspopup': 'dialog',
        onclick: function (e) { e.stopPropagation(); S.pill = open ? null : key; render(); } }, [label, el('span', { class: 'car', 'aria-hidden': 'true', text: '▼' })]);
      var wrap = el('div', { style: 'position:relative' }, [b]);
      if (open) {
        var p = el('div', { class: 'pop', role: 'dialog', 'aria-label': label, onclick: function (e) { e.stopPropagation(); } }); body(p); wrap.appendChild(p);
        setTimeout(function () { var r = p.getBoundingClientRect(); if (r.right > window.innerWidth - 8) { p.style.left = 'auto'; p.style.right = '0'; } }, 0);
      }
      return wrap;
    }
    function radio(p, name, opts, val, fn, skip, mod) {
      opts.forEach(function (o) {
        var n = skip ? count(skip, function (g) { mod(g, o[0]); }) : null;
        p.appendChild(el('label', { class: 'opt' }, [el('input', { type: 'radio', name: name, checked: String(val) === String(o[0]), onchange: function () { fn(o[0]); S.pill = null; rer(); } }), el('span', { text: o[1] }), n !== null ? el('small', { text: n.toLocaleString() }) : null]));
      });
    }
    function checks(p, key, opts) {
      var sel = f[key] = f[key] || {};
      opts.forEach(function (o) {
        var n = count(key === 'roles' ? 'role' : 'cat', function (g) { g[key] = {}; g[key][o[0]] = true; g.role = 'all'; g.cat = ''; });
        p.appendChild(el('label', { class: 'opt' }, [el('input', { type: 'checkbox', checked: !!sel[o[0]], onchange: function (e) { sel[o[0]] = e.target.checked; f.role = 'all'; f.cat = ''; rer(); } }), el('span', { text: o[1] }), el('small', { text: n.toLocaleString() })]));
      });
      if (Object.keys(sel).some(function (k) { return sel[k]; })) p.appendChild(el('button', { type: 'button', class: 'chip', style: 'align-self:flex-start;border-style:dashed', text: 'Clear', onclick: function () { f[key] = {}; rer(); } }));
    }
    function picked(key, names) { var k = Object.keys(f[key] || {}).filter(function (x) { return f[key][x]; }); return k.map(function (x) { return names[x] || x; }); }

    // Job type
    var roleN = { Internship: 'Internship / co-op', 'New grad': 'Full-time (new grad)' };
    var rP = picked('roles', roleN); if (!rP.length && f.role && f.role !== 'all') rP = [roleN[f.role]];
    box.appendChild(pill('role', rP.length ? rP.join(' + ') : 'Job type', rP.length > 0, function (p) {
      checks(p, 'roles', [['Internship', 'Internship / co-op'], ['New grad', 'Full-time (new grad)']]);
    }));
    // Department
    var cats = {}; S.jobs.forEach(function (j) { if (j.category) cats[j.category] = 1; });
    var cP = picked('cats', {}); if (!cP.length && f.cat) cP = [f.cat];
    box.appendChild(pill('cat', cP.length ? (cP.length > 1 ? cP[0] + ' +' + (cP.length - 1) : cP[0]) : 'Department', cP.length > 0, function (p) {
      checks(p, 'cats', Object.keys(cats).sort(function (a, b) { return a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b); }).map(function (c) { return [c, c]; }));
    }));
    // Salary
    var payL = { '': 'Salary', listed: 'Pay listed', '60000': '$60k+', '80000': '$80k+', '100000': '$100k+', '120000': '$120k+' };
    box.appendChild(pill('pay', payL[f.pay || ''], !!f.pay, function (p) {
      radio(p, 'jb-pay', [['', 'Any'], ['listed', 'Pay is listed'], ['60000', '$60k+ a year'], ['80000', '$80k+ a year'], ['100000', '$100k+ a year'], ['120000', '$120k+ a year']], f.pay || '', function (v) { f.pay = v; }, 'pay', function (g, v) { g.pay = v; });
      p.appendChild(el('span', { class: 'muted', text: 'Hourly internship pay is counted as a full-time year (× 2,080 hours).' }));
    }));
    // Experience
    var eL = { '': 'Experience', '0': 'No experience', '1': '≤ 1 year', '2': '≤ 2 years', '3': '≤ 3 years' };
    box.appendChild(pill('exp', eL[f.maxYears], f.maxYears !== '', function (p) {
      radio(p, 'jb-exp', [['', 'Any'], ['0', 'No experience required'], ['1', 'Up to 1 year'], ['2', 'Up to 2 years'], ['3', 'Up to 3 years']], f.maxYears, function (v) { f.maxYears = v; }, 'exp', function (g, v) { g.maxYears = v; });
      p.appendChild(el('span', { class: 'muted', text: 'Postings that don’t state years are always included.' }));
    }));
    // Education
    var gL = { '': 'Education', BS: 'Bachelor’s', MS: 'Master’s', PhD: 'PhD' };
    box.appendChild(pill('deg', gL[f.deg], !!f.deg, function (p) {
      radio(p, 'jb-deg', [['', 'Any degree'], ['BS', 'Bachelor’s'], ['MS', 'Master’s'], ['PhD', 'PhD']], f.deg, function (v) { f.deg = v; }, 'deg', function (g, v) { g.deg = v; });
      p.appendChild(el('span', { class: 'muted', text: 'Postings that don’t state a degree are always included.' }));
    }));
    // Skills & languages
    var sk = Object.keys(f.skills).filter(function (k) { return f.skills[k]; });
    box.appendChild(pill('skills', sk.length ? sk[0] + (sk.length > 1 ? ' +' + (sk.length - 1) : '') : 'Skills', sk.length > 0, function (p) {
      var c = {}; S.jobs.forEach(function (j) { (j.skills || []).forEach(function (s) { c[s] = (c[s] || 0) + 1; }); });
      p.appendChild(el('span', { class: 'muted', text: 'Show jobs that ask for all of the selected skills.' }));
      p.appendChild(el('div', { class: 'chips' }, Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 36).map(function (s) {
        return el('button', { type: 'button', class: 'chip', 'aria-pressed': String(!!f.skills[s]), text: s, onclick: function () { f.skills[s] = !f.skills[s]; rer(); } });
      })));
    }));
    // Date posted
    var dL = { '': 'Date posted', '1': 'Past day', '3': 'Past 3 days', '7': 'Past week', '30': 'Past month' };
    box.appendChild(pill('days', dL[f.days], !!f.days, function (p) {
      radio(p, 'jb-days', [['', 'Any time'], ['1', 'Past day'], ['3', 'Past 3 days'], ['7', 'Past week'], ['30', 'Past month']], f.days, function (v) { f.days = v; }, 'days', function (g, v) { g.days = v; });
    }));
    // Company stage
    box.appendChild(el('button', { type: 'button', class: 'pill' + (f.startups ? ' on' : ''), 'aria-pressed': String(f.startups), text: 'Startups (YC)', onclick: function () { f.startups = !f.startups; rer(); } }));
    var keepW = { what: f.what, whats: f.whats || [], where: f.where, country: f.country || '', state: f.state || '', city: f.city || '' };
    var dirty = JSON.stringify(f) !== JSON.stringify(Object.assign(DEFAULT_F(), keepW));
    if (dirty) box.appendChild(el('button', { type: 'button', class: 'pill', style: 'border-style:dashed', text: 'Reset filters', onclick: function () { S.f = Object.assign(DEFAULT_F(), keepW); S.pill = null; rer(); } }));
    return box;
  }

  // ---------- results: card grid ----------
  function renderResults() {
    if (SIMPLE) { if (S.host && S.host.querySelector('#yc-list')) renderYcList(); else render(); return; }
    if (S.curatedOn) { renderCurated(); return; }   // resume-first board: same containers, curated list
    var sub = S.host && S.host.querySelector('#jb-sub'), res = S.host && S.host.querySelector('#jb-res'), cnt = S.host && S.host.querySelector('#jb-count');
    if (!sub || !res) return;
    closeBreakdown(false);
    sub.textContent = ''; res.textContent = '';
    var retry = function () { return el('button', { type: 'button', style: 'min-height: 36px; margin-top: 10px; padding: 0 14px; border: 1px solid currentColor; border-radius: 10px; background: transparent; color: inherit; font: inherit; font-weight: 600; cursor: pointer', text: 'Try again', onclick: function () { location.reload(); } }); };
    if (S.dbMissing) { res.appendChild(el('div', { class: 'empty', role: 'alert' }, [el('div', { text: 'The job board couldn’t connect to Caravan’s job data.' }), retry()])); return; }
    if (S.loading) { res.appendChild(el('div', { class: 'empty', text: 'Loading jobs…' })); return; }
    if (S.loadErr || (!S.jobs.length && (S.partErrs || []).length)) { res.appendChild(el('div', { class: 'empty', role: 'alert' }, [el('div', { text: 'The job board couldn’t load: ' + (S.loadErr || S.partErrs[0]) + '.' }), retry()])); return; }
    if (!S.jobs.length) { res.appendChild(el('div', { class: 'empty', text: 'No jobs loaded yet. The board refreshes every morning by 6am ET.' })); return; }
    var items = results(); S.items = items;
    var vc = S.host.querySelector('#jb-vcount'); if (vc) vc.textContent = items.length.toLocaleString() + (items.length === 1 ? ' job matches' : ' jobs match');
    if (cnt) cnt.textContent = items.length.toLocaleString() + ' of ' + S.jobs.length.toLocaleString() + ' sponsored jobs' + (S.meta && S.meta.updated ? ' · updated ' + new Date(S.meta.updated).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
    var nYes = items.filter(function (j) { return j.sponsorship === 'yes'; }).length;
    sub.appendChild(el('span', {}, [el('b', { text: items.length.toLocaleString() + ' jobs' }), ' · ' + nYes + ' say so in the posting']));
    var sortSel = el('select', { 'aria-label': 'Sort', onchange: function (e) { S.sort = e.target.value; S.shown = 36; renderResults(); } }, [
      ['match', hasProfile() ? 'Best match for you' : 'Strongest visa evidence'], ['recent', 'Newest'], ['pay', 'Highest pay']].map(function (o) { var op = el('option', { value: o[0], text: o[1] }); if (S.sort === o[0]) op.selected = true; return op; }));
    var saveBtn = el('button', { type: 'button', class: 'ghost', text: '🔔 Save as alert', onclick: function () {
      var name = describe(S.f); if (S.searches.some(function (s) { return s.name === name; })) return;
      S.searches.unshift({ name: name, f: JSON.parse(JSON.stringify(S.f)), seen: today(), at: today() }); S.searches = S.searches.slice(0, 8); persist(); render();
    } });
    var seg = el('div', { class: 'jx-seg', role: 'group', 'aria-label': 'Results view', 'data-nx-skip': 'true' }, [['cards', 'Cards'], ['table', 'Table']].map(function (o) {
      return el('button', { type: 'button', 'data-v': o[0], 'aria-pressed': String(S.layout === o[0]), text: o[1], onclick: function () {
        if (S.layout === o[0]) return; S.layout = layoutPref(o[0]); renderResults();
        var nb = S.host && S.host.querySelector('.jx-seg button[data-v="' + o[0] + '"]'); if (nb) nb.focus();
      } });
    }));
    sub.appendChild(el('span', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [seg, el('span', { text: 'Sort by' }), sortSel, saveBtn]));
    var searching = whatTerms(S.f).length > 0, gen = S.host.querySelector('.foryou .rec'); if (gen) gen.style.display = searching ? 'none' : '';
    var fy = searching ? searchForYou(items) : null; if (fy) res.appendChild(fy.box);
    var shownIds = {}; ((fy && fy.picks) || []).forEach(function (j) { shownIds[j.id] = 1; });
    if (!items.length) { res.appendChild(el('div', { class: 'empty', text: 'No sponsored jobs match. Try a broader title, another place, or reset filters.' })); return; }
    var rest = items.filter(function (j) { return !shownIds[j.id]; });
    if (fy && fy.picks.length && rest.length) res.appendChild(el('h3', { class: 'morehd', text: 'More results for this search' }));
    if (S.layout === 'table') res.appendChild(jobTable(rest.slice(0, S.shown), items));
    else {
      var g = el('div', { class: 'grid', role: 'list', 'aria-label': 'Job results' });
      rest.slice(0, S.shown).forEach(function (j) { g.appendChild(card(j, '', items)); });
      res.appendChild(g);
    }
    if (rest.length > S.shown) res.appendChild(el('button', { type: 'button', class: 'more', text: 'Show more jobs (' + (rest.length - S.shown).toLocaleString() + ' left)', onclick: function () { S.shown += 36; renderResults(); } }));
  }

  function card(j, flag, list, why) {
    var d = daysAgo(j.posted), tr = S.tracker[j.id], ev = evidence(j);
    var badges = el('div', { class: 'badges' });
    if (flag) badges.appendChild(el('span', { class: 'b new', text: flag }));
    else if (d !== null && d <= 3) badges.appendChild(el('span', { class: 'b new', text: 'New' }));
    badges.appendChild(el('span', { class: 'b', text: j.type === 'New grad' ? 'Full-time' : 'Internship' + (j.term ? ' · ' + j.term : '') }));
    if (j.workplace && j.workplace !== 'On-site') badges.appendChild(el('span', { class: 'b', text: j.workplace }));
    if (j.pay) badges.appendChild(el('span', { class: 'b pay', text: String(j.pay).length > 26 ? (payAnnual(j) ? money(payAnnual(j)) + '/yr' : String(j.pay).slice(0, 24) + '…') : j.pay }));
    else if (j.h1b && j.h1b.w && j.h1b.f >= 5) badges.appendChild(el('span', { class: 'b pay', title: 'Median pay on this employer’s entry-level H-1B filings', text: '~' + money(j.h1b.w) + ' entry pay' }));
    var mb = hasProfile() && (S.sort === 'match' || why || S.curatedOn) && j._m && j._m.score >= (S.curatedOn ? 50 : 55) ? matchBtn(j, j._m) : null; if (mb) badges.appendChild(mb);
    (j.langs || []).forEach(function (L) { badges.appendChild(el('span', { class: 'b', text: L + ' + English' })); });
    if (tr && tr.status !== 'saved') badges.appendChild(el('span', { class: 'b trk', text: STATUSES.filter(function (s) { return s[0] === tr.status; })[0][1] }));
    var loc = locText(j);
    if (loc) badges.insertBefore(el('span', { class: 'jx-tag', 'data-nx-skip': 'true', title: (j.locations || []).join(' · ') || loc }, [icon('pin'), el('span', { class: 'jx-tt', text: loc }), el('span', { class: 'jx-sr', text: ' (location)' })]), badges.firstChild);
    var vz = visaPills(j); if (vz) badges.insertBefore(vz, badges.firstChild);   // sponsored visas come first, farthest left
    if (mb && S.curatedOn) { badges.insertBefore(mb, badges.firstChild); mb.classList.add('rf-score'); }   // resume-first board: the match score leads
    tuneSoon();
    function open() { openJob(j.id, list); }
    var c = el('article', { class: 'card', role: 'listitem', onclick: function (e) { if (e.target.closest && e.target.closest('.heart, .jx-mb')) return; open(); } }, [
      el('div', { class: 'ctop' }, [logo(j.company), el('div', { class: 'cco' }, [el('b', { text: j.company }), el('span', { text: ago(j.posted) })])]),
      el('button', { type: 'button', class: 'heart', 'aria-pressed': String(!!tr), 'aria-label': (tr ? 'Saved: ' : 'Save ') + j.title + ' at ' + j.company, text: tr ? '♥' : '♡', onclick: function (e) { e.stopPropagation(); setStatus(j, tr ? null : 'saved'); render(); } }),
      el('button', { type: 'button', class: 'ctitle', text: j.title, onclick: function (e) { e.stopPropagation(); open(); } }),
      badges,
      why ? el('p', { class: 'fywhy', text: why }) : null,
      ev.short ? el('div', { class: 'jx-vfoot', 'data-nx-skip': 'true' }, [el('span', { class: 'jx-vnote', text: ev.short })]) : null
    ]);
    return c;
  }
  function locText(j) { var loc = (j.locations || [])[0] || (j.workplace === 'Remote' ? 'Remote' : ''); if ((j.locations || []).length > 1) loc += ' +' + (j.locations.length - 1); return loc; }

  // ---------- results: dense table (same data, same modal) ----------
  function jobTable(rows, list) {
    var prof = hasProfile();
    var cols = [['Role', ''], ['Location', ''], ['Pay', 'num'], ['F-1', 'ctr'], ['OPT', 'ctr'], ['CPT', 'ctr'], ['H-1B', 'ctr'], ['H-1B filings', 'num'], ['Match', ''], ['Posted', ''], ['Save', 'ctr']];
    var body = el('tbody');
    rows.forEach(function (j) {
      var v = visaSig(j), tr0 = S.tracker[j.id], pay = payShort(j), m = prof ? (j._m || (j._m = match(j))) : null, loc = locText(j);
      function vcell(k) { var st = v[k]; return el('td', { class: 'ctr', title: VISA_STATE[k][st] || '' }, [icon(st, 14), el('span', { class: 'jx-sr', text: st === 'yes' ? 'Yes' : st === 'typ' ? 'Generally allowed' : 'No' })]); }
      var save = el('button', { type: 'button', class: 'jx-save', 'aria-pressed': String(!!tr0), 'aria-label': (tr0 ? 'Saved: ' : 'Save ') + j.title + ' at ' + j.company, text: tr0 ? '♥' : '♡',
        onclick: function (e) { e.stopPropagation(); setStatus(j, tr0 ? null : 'saved'); render(); } });
      body.appendChild(el('tr', { onclick: function (e) { if (e.target.closest && e.target.closest('button, a')) return; openJob(j.id, list); } }, [
        el('td', { class: 'rolec' }, [el('button', { type: 'button', class: 'jx-role', text: j.title, onclick: function (e) { e.stopPropagation(); openJob(j.id, list); } }), el('span', { class: 'jx-co', text: j.company + (j.type === 'New grad' ? ' · Full-time' : ' · Internship') })]),
        el('td', { title: (j.locations || []).join(' · ') }, [el('span', { class: 'jx-loc', text: (loc || '–') + (j.workplace && j.workplace !== 'On-site' ? ' · ' + j.workplace : '') })]),
        el('td', { class: 'num' + (pay ? '' : ' dim'), title: pay ? pay.title : 'Pay not listed', text: pay ? pay.t : '–' }),
        vcell('f1'), vcell('opt'), vcell('cpt'), vcell('h1b'),
        el('td', { class: 'num' + (v.f ? '' : ' dim'), title: v.f ? v.ef.toLocaleString() + ' at entry-level pay' : '', text: v.f ? v.f.toLocaleString() : '–' }),
        el('td', { class: m ? '' : 'dim' }, [m ? matchBtn(j, m) : '–']),
        el('td', { text: ago(j.posted) || '–' }),
        el('td', { class: 'ctr savec' }, [save])
      ]));
    });
    return el('div', { class: 'jx-tw', role: 'region', 'aria-label': 'Job results table', tabindex: '0', 'data-nx-skip': 'true' }, [
      el('table', { class: 'jx-t' }, [
        el('caption', { class: 'jx-sr', text: rows.length + ' jobs. Choose a role to open its details.' }),
        el('thead', {}, [el('tr', {}, cols.map(function (c) { return el('th', { scope: 'col', class: c[1] || null, text: c[0] }); }))]),
        body
      ])
    ]);
  }

  // ---------- job details in a modal ----------
  function openJob(id, list) {
    S.open = id; S.openList = (list || S.items || []).map(function (x) { return x.id; });
    if (!S.lastFocus) S.lastFocus = document.activeElement;
    renderModal();
  }
  function closeJob() {
    S.open = null; renderModal();
    try { document.body.style.overflow = S.bodyOverflow || ''; } catch (e) {}
    var f = S.lastFocus; S.lastFocus = null; if (f && f.focus && document.contains(f)) f.focus();
  }
  function renderModal() {
    var w = S.host && S.host.querySelector('.jb'); if (!w) return;
    var old = w.querySelector('.ov'); if (old) old.parentNode.removeChild(old);
    if (!S.open) return;
    var j = null; S.jobs.forEach(function (x) { if (x.id === S.open) j = x; });
    if (!j) { var t = S.tracker[S.open]; if (t && t.job) j = t.job; }
    if (!j) { S.open = null; return; }
    var ids = S.openList || [], i = ids.indexOf(j.id);
    function go(k) { var id = ids[i + k]; if (id) { S.open = id; renderModal(); } }
    var panel = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': j.title + ' at ' + j.company, tabindex: '-1' }, [
      el('div', { class: 'mbar' }, [
        el('div', { class: 'nav' }, [
          el('button', { type: 'button', class: 'mbtn', 'aria-label': 'Previous job', disabled: i <= 0, text: '←', onclick: function () { go(-1); } }),
          el('button', { type: 'button', class: 'mbtn', 'aria-label': 'Next job', disabled: i < 0 || i >= ids.length - 1, text: '→', onclick: function () { go(1); } }),
          i >= 0 ? el('span', { class: 'muted', style: 'align-self:center', text: (i + 1) + ' of ' + ids.length.toLocaleString() }) : null
        ]),
        el('button', { type: 'button', class: 'mbtn', id: 'jb-close', text: 'Close ✕', onclick: closeJob })
      ]),
      detail(j)
    ]);
    panel.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') {
        var f = panel.querySelectorAll('a[href],button:not([disabled]),select,input,[tabindex="0"]'); if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      } else if (e.key === 'ArrowRight' && !/SELECT|INPUT/.test(e.target.tagName)) go(1);
      else if (e.key === 'ArrowLeft' && !/SELECT|INPUT/.test(e.target.tagName)) go(-1);
    });
    var ov = el('div', { class: 'ov', onclick: function (e) { if (e.target === ov) closeJob(); } }, [panel]);
    w.appendChild(ov);
    try { if (document.body.style.overflow !== 'hidden') { S.bodyOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; } } catch (e) {}
    visaSurfaces(S.host);
    var cb = panel.querySelector('#jb-close'); if (cb) cb.focus();
  }

  function detail(j) {
    var url = safeUrl(j.url), tr = S.tracker[j.id], ev = evidence(j), h = j.h1b || {}, full = S.jobs.indexOf(j) >= 0;
    var d = el('section', { class: 'detail' });
    d.appendChild(el('div', { class: 'dhead' }, [logo(j.company), el('div', { style: 'display:flex;flex-direction:column;gap:6px;min-width:0' }, [
      el('span', { style: 'font-size:15px;font-weight:700;color:#C2410C', text: j.company }),
      el('h3', { text: j.title }),
      el('span', { class: 'muted', text: [(j.locations || []).slice(0, 4).join(' · '), j.workplace, j.type === 'New grad' ? 'Full-time (new grad)' : 'Internship / co-op' + (j.term ? ' · ' + j.term : '')].filter(Boolean).join(' · ') }),
      visaChipsFor(j),
      el('span', { class: 'muted', text: [j.pay ? 'Pay: ' + j.pay : null, j.posted ? 'Posted ' + ago(j.posted).toLowerCase() + ' (' + j.posted + ')' : null].filter(Boolean).join(' · ') })
    ])]));
    var acts = el('div', { class: 'acts' });
    if (url) acts.appendChild(el('a', { class: 'apply', href: url, target: '_blank', rel: 'noopener noreferrer', text: (j.source === 'YC' ? 'Apply on YC' : j.source === 'Hacker News' ? 'Open on Hacker News' : 'Apply on company site') + ' ↗', onclick: function () { if (!S.tracker[j.id]) { setStatus(j, 'saved'); render(); } } }));
    acts.appendChild(el('button', { type: 'button', class: 'save', 'aria-pressed': String(!!tr), text: tr ? '♥ Saved' : '♡ Save', onclick: function () { setStatus(j, tr ? null : 'saved'); render(); } }));
    acts.appendChild(el('select', { 'aria-label': 'Application status', onchange: function (e) { setStatus(j, e.target.value || null); render(); } },
      [['', 'Track status…']].concat(STATUSES).map(function (o) { var op = el('option', { value: o[0], text: o[1] }); if ((tr && tr.status) === o[0] || (!tr && !o[0])) op.selected = true; return op; })));
    d.appendChild(acts);

    // Visa sponsorship evidence — the reason this job is on Caravan
    var vb = el('div', { class: 'vbox' + (ev.tier === 1 ? ' t1' : '') }, [el('h4', { text: (ev.tier === 3 ? '✓ ' : '') + ev.label })]);
    if (j.sponsorship === 'yes' && j.sponsorship_quote) vb.appendChild(el('span', {}, ['The posting says: ', el('q', { text: j.sponsorship_quote })]));
    else if (j.sponsorship === 'unclear' && j.sponsorship_quote) vb.appendChild(el('span', {}, ['The posting’s wording is mixed: ', el('q', { text: j.sponsorship_quote }), ' Ask the recruiter.']));
    else if (j.sponsorship !== 'yes') vb.appendChild(el('span', { text: 'The posting doesn’t mention sponsorship. This employer is listed because of its H-1B history below.' }));
    if (h.f) {
      var st = el('div', { class: 'vstats' }, [
        el('div', { class: 'stat' }, [el('b', { text: (h.f || 0).toLocaleString() }), 'H-1B filings certified']),
        el('div', { class: 'stat' }, [el('b', { text: (h.ef || 0).toLocaleString() }), 'at entry-level pay']),
        h.nh ? el('div', { class: 'stat' }, [el('b', { text: h.nh.toLocaleString() }), 'new hires (not transfers)']) : null,
        h.w && h.f >= 5 ? el('div', { class: 'stat' }, [el('b', { text: money(h.w) }), 'median entry-level H-1B pay']) : null,
        h.p ? el('div', { class: 'stat' }, [el('b', { text: h.p.toLocaleString() }), 'green-card (PERM) filings']) : null
      ]);
      vb.appendChild(st);
      var notes = [];
      if (h.fit) notes.push('They have sponsored people in this kind of role.');
      if (h.last) notes.push('Latest filing: ' + h.last + '.');
      if (h.e && h.e.toLowerCase() !== String(j.company).toLowerCase()) notes.push('Labor Dept. employer name: ' + String(h.e).replace(/\.$/, '') + '.');
      if (notes.length) vb.appendChild(el('ul', {}, notes.map(function (n) { return el('li', { text: n }); })));
    }
    vb.appendChild(el('span', { class: 'muted', style: 'font-size:12px;color:inherit;opacity:.85', text: 'H-1B data: U.S. Department of Labor disclosure files, Oct 2024 – Jun 2026. Past filings aren’t a promise for this role, so confirm with the recruiter.' }));
    d.appendChild(vb);
    if (window.CaravanMatch && full) {
      var lk = window.CaravanMatch.sponsorship(j, matchProfile());
      var band = lk.score >= 65 ? 'likely' : lk.score >= 40 ? 'possible' : 'unlikely', word = { likely: 'Likely', possible: 'Possible', unlikely: 'Unlikely' }[band];
      d.appendChild(el('p', { class: 'jx-like', 'data-nx-skip': 'true' }, [el('span', { text: 'Sponsorship likelihood' }),
        el('span', { class: 'jx-lk is-' + band }, [bandIcon(band), el('span', { text: word + ' · ' + lk.score + '/100' })]),
        String(lk.label).toLowerCase() !== word.toLowerCase() ? el('span', { class: 'jx-lkd', text: lk.label }) : null]));
    }

    var m = hasProfile() && full ? (j._m || match(j)) : null;
    if (m && ((m.factors || []).length || m.why.length || m.gaps.length)) {
      d.appendChild(el('div', { class: 'sec' }, [el('h4', { text: 'How it fits you' + (m.score ? ' · ' + m.score + '% match' : '') }),
        (m.factors || []).length ? el('div', { class: 'jx-mbd', 'data-nx-skip': 'true' }, [factorList(m, true)]) : null,
        m.why.length ? el('ul', { class: 'why', style: 'margin:0;padding-left:18px' }, m.why.map(function (w) { return el('li', { text: '✓ ' + w }); })) : null,
        m.gaps.length ? el('ul', { class: 'why', style: 'margin:0;padding-left:18px;color:#991B1B' }, m.gaps.map(function (w) { return el('li', { text: '! ' + w }); })) : null,
        S.resume ? null : el('span', { class: 'muted', text: 'Add your resume for matches based on your experience, skills and languages.' })]));
    }
    var tags = el('div', { class: 'tags' });
    if (j.degrees && j.degrees.length) tags.appendChild(el('span', { class: 'tag', text: 'Degree: ' + j.degrees.join(' / ') }));
    if (j.min_years != null) tags.appendChild(el('span', { class: 'tag', text: j.min_years === 0 ? 'No experience required' : j.min_years + '+ yrs experience' }));
    if (j.category) tags.appendChild(el('span', { class: 'tag', text: j.category }));
    (j.langs || []).forEach(function (L) { tags.appendChild(el('span', { class: 'tag', text: L + ' + English' })); });
    (j.skills || []).forEach(function (s) { tags.appendChild(el('span', { class: 'tag sk', text: s })); });
    d.appendChild(el('div', { class: 'sec' }, [el('h4', { text: 'About the role' }), j.snippet ? el('p', { class: 'muted', style: 'margin:0', text: j.snippet }) : null, tags,
      el('span', { class: 'muted', text: 'Read the full description on the posting before applying.' })]));

    // company: other sponsored roles here
    var co = S.jobs.filter(function (x) { return x.company === j.company; });
    var others = co.filter(function (x) { return x.id !== j.id; }).slice(0, 5);
    var cs = el('div', { class: 'sec' }, [el('h4', { text: j.company + ' on Caravan' }), el('span', { class: 'muted', text: co.length + ' open sponsored role' + (co.length === 1 ? '' : 's') + ' · ' + co.filter(function (x) { return x.pay; }).length + ' list pay' })]);
    if (others.length) cs.appendChild(el('div', { class: 'lnk' }, others.map(function (x) {
      return el('a', { href: '#', text: x.title + (x.sponsorship === 'yes' ? ' · ✓ says it sponsors' : ''), onclick: function (e) { e.preventDefault(); S.openList = co.map(function (y) { return y.id; }); S.open = x.id; renderModal(); } });
    })));
    cs.appendChild(el('div', { class: 'lnk' }, [el('a', { href: 'https://www.glassdoor.com/Search/results.htm?keyword=' + enc(j.company), target: '_blank', rel: 'noopener noreferrer', text: 'Employee reviews & salaries on Glassdoor ↗' })]));
    d.appendChild(cs);

    // network
    var school = S.profile.school;
    var nl = el('div', { class: 'lnk' });
    if (school) nl.appendChild(el('a', { href: 'https://www.linkedin.com/search/results/people/?keywords=' + enc(j.company + ' ' + school), target: '_blank', rel: 'noopener noreferrer', text: school + ' alumni at ' + j.company + ' (LinkedIn) ↗' }));
    nl.appendChild(el('a', { href: 'https://www.linkedin.com/search/results/people/?keywords=' + enc(j.company + ' university recruiter'), target: '_blank', rel: 'noopener noreferrer', text: 'Recruiters at ' + j.company + ' (LinkedIn) ↗' }));
    d.appendChild(el('div', { class: 'sec' }, [el('h4', { text: 'Your network' }), el('span', { class: 'muted', text: 'A referral or a quick chat with someone inside often matters more than the application. Ask about sponsorship early.' }), nl]));
    d.appendChild(el('span', { class: 'muted', style: 'font-size:12px', text: 'Source: ' + srcLabel(j) + (j.checked ? ' · checked ' + j.checked : '') + '.' }));
    return d;
  }

  function describe(f) {
    var parts = [];
    var wt = whatTerms(f); if (wt.length) parts.push(wt.join(' or ')); var pl = placeLabel(f); if (pl) parts.push('in ' + pl);
    var rl = Object.keys(f.roles || {}).filter(function (k) { return f.roles[k]; }); if (!rl.length && f.role && f.role !== 'all') rl = [f.role];
    if (rl.length === 1) parts.push(rl[0] === 'Internship' ? 'internships' : 'full-time');
    if (f.ev === 'says') parts.push('says it sponsors'); else if (f.ev === 'frequent') parts.push('says it sponsors or 10+ entry-level H-1Bs'); else if (f.ev === 'h1b') parts.push('10+ entry-level H-1B filings'); else if (f.ev === 'both') parts.push('says it sponsors and 10+ entry-level H-1Bs');
    var vz = f.visa || {}; VISA.forEach(function (x) { if (vz[x[0]]) parts.push(x[1]); });
    if (f.pay) parts.push(f.pay === 'listed' ? 'pay listed' : money(Number(f.pay)) + '+');
    Object.keys(f.work).forEach(function (k) { if (f.work[k]) parts.push(k.toLowerCase()); });
    var cl = Object.keys(f.cats || {}).filter(function (k) { return f.cats[k]; }); if (cl.length) parts.push(cl.join(' or ')); else if (f.cat) parts.push(f.cat);
    if (f.startups) parts.push('startups');
    return parts.join(' · ') || 'All jobs';
  }
  function newSince(s) { return S.jobs.filter(function (j) { return passes(j, s.f) && j.posted && j.posted > (s.seen || ''); }).length; }
  function alertsBar() {
    return el('div', { class: 'alerts', 'aria-label': 'Saved searches' }, [el('span', { class: 'muted', text: '🔔 Job alerts:' })].concat(S.searches.map(function (s, i) {
      var n = newSince(s);
      return el('span', { class: 'alert' }, [
        el('button', { type: 'button', title: 'Run this search', onclick: function () { S.f = JSON.parse(JSON.stringify(s.f)); s.seen = today(); persist(); S.sel = null; render(); } },
          [s.name, n ? el('span', { class: 'new', text: n + ' new' }) : null]),
        el('button', { type: 'button', 'aria-label': 'Delete alert ' + s.name, text: '×', onclick: function () { S.searches.splice(i, 1); persist(); render(); } })
      ]);
    })));
  }

  function myJobs() {
    var wrap = el('div', { style: 'display:flex;flex-direction:column;gap:12px' });
    var ids = Object.keys(S.tracker);
    wrap.appendChild(el('span', { class: 'muted', text: S.uid ? 'Your tracker is saved privately to your account.' : 'Your tracker is saved in this browser.' }));
    if (!ids.length) { wrap.appendChild(el('div', { class: 'empty', text: 'Save jobs or mark them Applied from the job details, and they’ll show up here so you can track every application.' })); return wrap; }
    var board = el('div', { class: 'board' });
    STATUSES.forEach(function (s) {
      var mine = ids.filter(function (id) { return S.tracker[id].status === s[0]; }).sort(function (a, b) { return String(S.tracker[b].at).localeCompare(String(S.tracker[a].at)); });
      var col = el('div', { class: 'col' }, [el('h4', { text: s[1] + ' · ' + mine.length })]);
      mine.forEach(function (id) {
        var t = S.tracker[id], j = t.job || {}, url = safeUrl(j.url);
        var sel = el('select', { 'aria-label': 'Status for ' + j.title, onchange: function (e) { if (e.target.value === 'remove') delete S.tracker[id]; else { t.status = e.target.value; t.at = today(); } persist(); render(); } },
          STATUSES.map(function (o) { var op = el('option', { value: o[0], text: o[1] }); if (o[0] === t.status) op.selected = true; return op; }).concat([el('option', { value: 'remove', text: 'Remove' })]));
        col.appendChild(el('div', { class: 'tk' }, [
          el('b', { text: j.title || 'Job' }), el('span', { class: 'muted', text: [j.company, (j.locations || [])[0]].filter(Boolean).join(' · ') }),
          j.sponsorship === 'yes' ? el('span', { class: 'b yes', style: 'align-self:flex-start', text: '✓ Sponsors' }) : null,
          el('span', { class: 'muted', style: 'font-size:12px', text: 'Updated ' + t.at }),
          url ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', style: 'font-weight:600;color:#C2410C', text: 'Open posting ↗' }) : null, sel
        ]));
      });
      board.appendChild(col);
    });
    wrap.appendChild(board);
    return wrap;
  }

  // ---------- data ----------
  function merge() {
    var all = [], seen = {};
    Object.keys(S.parts).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (k) {
      (S.parts[k] || []).forEach(function (j) { if (j && j.id && !seen[j.id]) { seen[j.id] = 1; all.push(j); } });
    });
    S.jobs = all.filter(eligible);   // the refresh already drops these; this keeps older data safe too
    S.excluded = (S.meta && S.meta.excluded) || (all.length - S.jobs.length);
  }
  function subscribeParts(n) {
    S.unsubs.forEach(function (u) { try { u(); } catch (e) {} }); S.unsubs = []; S.parts = {}; S.partErrs = [];
    var got = 0;
    if (!n) { S.loading = false; render(); return; }
    for (var i = 1; i <= n; i++) (function (i) {
      S.unsubs.push(S.db.doc('jobsets/p' + i).onSnapshot(function (snap) {
        var d = snap.exists ? thaw(snap.data()) : null;
        S.parts[i] = d && Array.isArray(d.jobs) ? d.jobs : [];
        if (++got >= n) S.loading = false;
        merge(); if (!S.loading) render();
      }, function (err) {   // a real failure (not a missing file): keep it so the board can say what failed
        S.partErrs.push((err && err.message) || String(err)); console.error('Caravan Jobs error (jobsets/p' + i + '):', err);
        if (++got >= n) { S.loading = false; render(); } }));
    })(i);
  }
  function connect() {
    var saved = local(); if (saved) { S.tracker = saved.tracker || {}; S.searches = saved.searches || []; S.resume = saved.resume || null; S.interests = saved.interests || null; S.agent = saved.agent || null; S.prevVisit = saved.lastVisit || ''; }
    S.lastVisit = today();
    if (!window.claude || !window.claude.use) {   // website: caravan-static-db.js must be the page's first script
      console.error('Caravan Jobs error: no page database (window.claude). On the website, caravan-static-db.js must load before the other scripts.');
      S.dbMissing = true; S.loading = false; render(); return; }
    window.claude.use('db').then(function (db) {
      if (!db) { console.error('Caravan Jobs error: the page database is not available.'); S.dbMissing = true; S.loading = false; render(); return; }
      S.db = db;
      var lastN = -1;
      db.doc('settings/jobs_meta').onSnapshot(function (snap) {
        S.meta = snap.exists ? thaw(snap.data()) : null; S.loadErr = '';
        if (!snap.exists) { S.loadErr = 'the job index (settings/jobs_meta) wasn’t found'; console.error('Caravan Jobs error: settings/jobs_meta is missing, so no job pages can be listed.'); }
        var n = S.meta && S.meta.parts ? Number(S.meta.parts) : 0;
        if (n !== lastN) { lastN = n; subscribeParts(n); } else renderResults();
      }, function (err) { S.loadErr = (err && err.message) || String(err); console.error('Caravan Jobs error (settings/jobs_meta):', err); S.loading = false; render(); });
      window.claude.use('user').then(function (u) {
        if (!u || !u.id) return;
        Promise.resolve(u.id()).then(function (id) {
          if (!id) return; S.uid = id;
          db.doc('data/users/' + id + '/jobboard').get().then(function (snap) {
            var d = snap && snap.exists ? thaw(snap.data()) : null;
            if (d) { S.tracker = Object.assign({}, d.tracker || {}, S.tracker); S.searches = (d.searches && d.searches.length) ? d.searches : S.searches;
              S.resume = d.resume || S.resume; S.interests = d.interests || S.interests; S.agent = d.agent || S.agent; if (d.lastVisit && d.lastVisit !== today()) S.prevVisit = d.lastVisit; persist(); }
            else if (Object.keys(S.tracker).length || S.searches.length) persist();
            render();
          }).catch(function () {});
        });
      });
    });
  }

  function readProfile(root) {
    var sub = root.getAttribute('data-sub') || '';
    // Nov 13, 2026: Internships and Full-time are one "Sponsored jobs" tab with a type switch; old addresses still work.
    if (SIMPLE && (sub === 'internships' || sub === 'fulltime' || sub === '')) { if (sub !== S.rawSub) S.jtype = sub === 'internships' ? 'Internship' : sub === 'fulltime' ? 'New grad' : (S.jtype || ''); S.rawSub = sub; sub = 'sponsored'; }
    else S.rawSub = sub;
    if (sub !== S.sub) { S.sub = sub; if (sub) S.view = sub === 'myjobs' ? 'myjobs' : 'search'; S.shown = 36; S.open = null; }
    S.profile = { school: root.getAttribute('data-school') || '', major: root.getAttribute('data-major') || '', field: root.getAttribute('data-field') || '',
      degree: root.getAttribute('data-degree') || '', grad: root.getAttribute('data-grad') || '',
      skills: (root.getAttribute('data-skills') || '').split('|').map(function (s) { return s.trim(); }).filter(Boolean) };
  }
  function attach() {
    var root = document.getElementById('caravan-jobs-root');
    if (!root) { S.root = null; return; }
    if (!S.host) S.host = document.createElement('div');
    if (root !== S.root) {
      S.root = root; readProfile(root);
      new MutationObserver(function () { readProfile(root); render(); }).observe(root, { attributes: true, attributeFilter: ['data-sub', 'data-school', 'data-major', 'data-field', 'data-degree', 'data-grad', 'data-skills'] });
      render();
    }
    if (S.host.parentNode !== root) root.appendChild(S.host);
  }
  // Caravan Agent (caravan-agent.js): read the job list and the tracker; save or mark a job (same storage as the page)
  window.CaravanJobs = {
    list: function () { return S.jobs || []; },
    tracker: function () { return S.tracker || {}; },
    resume: function () { return S.resume || null; },
    setStatus: function (id, status) {
      var j = (S.jobs || []).filter(function (x) { return x.id === id; })[0] || (S.tracker[id] && S.tracker[id].job);
      if (!j) return false;
      setStatus(j, status); try { render(); } catch (e) {} return true;
    }
  };
  var started = false;
  function boot() {
    if (!started) {
      started = true; connect();
      document.addEventListener('click', function () { if (S.pill) { S.pill = null; render(); } });
      document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (S.open) closeJob(); else if (S.pill) { S.pill = null; render(); } });
    }
    attach();
    new MutationObserver(attach).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
