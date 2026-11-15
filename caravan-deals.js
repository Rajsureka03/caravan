/* Caravan Deals: restaurant deals near a student's campus.
   Mounts into #caravan-deals-root (data-school, data-verified). All text is set with textContent.
   Kinds: 'partner' = Caravan-exclusive codes (verified .edu students only; staff scan the QR on redeem.html when the deal
   has a restaurant), 'listed' = restaurants' own student-ID discounts, 'instagram' = today's offers read from restaurants'
   public Instagram posts by the deals-instagram Edge Function (website only).

   Where deals come from (Caravan never invents a coupon):
     - Caravan codes: deals the team agreed with a restaurant (deals collection / Supabase deals kind='partner').
     - Student-ID discounts: restaurants' own advertised student discounts found on official university pages or the
       restaurant's site by the daily refresh (dealsets/<school> in the preview, kind='listed' in Supabase); each shows its
       source and the date it was last confirmed, and disappears after 10 days without confirmation. Until deals exist the tab says so and invites students to suggest places.
     - Caravan website: Supabase (deals.sql): public `deals` table; claims through claim_deal / start_deal_claim /
       use_deal_claim, which create a unique code per student on the server and enforce one-per-student limits.
     - claude.ai preview: the page's database: deals/<id> (team writes), dealwallet/<student> (their claims),
       dealideas/<student> (suggestions). The team adds deals with the form on the tab.
   Redeeming: "Save" puts a deal in My deals. "Redeem" opens the code screen; for timed deals the student starts it at
   the counter and gets a QR code, a unique Caravan code, a live clock (so a screenshot can't pass) and a countdown.
   Apple/Google Wallet passes need a signed-pass server (not built), so codes live in the Caravan wallet. */
(function () {
  'use strict';
  // Campus locations (U.S. Department of Education College Scorecard, Oct 2026): [lat, lon, city, state, names]
  var CAMPUS = [[37.87192,-122.26046,"Berkeley","CA",["UC Berkeley","University of California, Berkeley","University of California-Berkeley","berkeley","cal","ucb"]],[36.00113,-78.93762,"Durham","NC",["Duke","Duke University","duke"]],[33.77242,-84.39483,"Atlanta","GA",["Georgia Institute of Technology","Georgia Institute of Technology-Main Campus","Georgia Tech","gatech","georgia institute","georgia tech","gt"]],[40.7965,-77.86285,"University Park","PA",["Penn State","Penn State University Park","Pennsylvania State University-Main Campus","penn state","pennstate","psu"]],[37.42943,-122.16736,"Stanford","CA",["Stanford","Stanford University","stanford"]],[37.22901,-80.42368,"Blacksburg","VA",["Virginia Polytechnic Institute and State University","Virginia Tech","hokies","virginia tech","vt","vtech"]],[40.72945,-73.99726,"New York","NY",["NYU","New York University","new york university","nyu"]],[33.41772,-111.93438,"Tempe","AZ",["Arizona State","Arizona State University (Tempe)","Arizona State University Campus Immersion","arizona state","asu"]],[40.10472,-88.22911,"Champaign","IL",["UIUC","University of Illinois Urbana-Champaign","illinois urbana","uiuc","urbana-champaign"]],[40.42821,-86.91443,"West Lafayette","IN",["Purdue","Purdue University","Purdue University-Main Campus","purdue"]],[38.53967,-121.74957,"Davis","CA",["UC Davis","University of California, Davis","University of California-Davis","uc davis","ucdavis"]],[32.87775,-117.23587,"La Jolla","CA",["UC San Diego","University of California, San Diego","University of California-San Diego","uc san diego","ucsd"]],[42.35112,-71.10794,"Boston","MA",["Boston University","boston university","bu"]],[43.07541,-89.4041,"Madison","WI",["UW–Madison","University of Wisconsin-Madison","University of Wisconsin–Madison","uw madison","uw-madison","wisconsin madison"]],[47.65538,-122.30514,"Seattle","WA",["University of Washington","University of Washington, Seattle","University of Washington-Seattle Campus","university of washington","uw seattle"]],[33.64843,-117.84125,"Irvine","CA",["UC Irvine","University of California, Irvine","University of California-Irvine","uc irvine","uci"]],[39.9998,-83.00753,"Columbus","OH",["Ohio State","Ohio State University-Main Campus","The Ohio State University","ohio state","osu"]],[28.06146,-82.41323,"Tampa","FL",["USF","University of South Florida","south florida","usf"]],[40.49877,-74.44625,"New Brunswick","NJ",["Rutgers","Rutgers University-New Brunswick","Rutgers University–New Brunswick","rutgers"]],[34.02128,-118.28417,"Los Angeles","CA",["USC","University of Southern California","southern california","usc"]],[25.75732,-80.37393,"Miami","FL",["FIU","Florida International University","fiu","florida international"]],[42.27837,-83.73481,"Ann Arbor","MI",["Michigan","University of Michigan, Ann Arbor","University of Michigan-Ann Arbor","umich","university of michigan"]],[34.07178,-118.44218,"Los Angeles","CA",["UCLA","University of California, Los Angeles","University of California-Los Angeles","ucla"]],[42.34665,-71.0894,"Boston","MA",["Berklee","Berklee College of Music","berklee"]],[42.33999,-71.08878,"Boston","MA",["Northeastern","Northeastern University","neu","northeastern"]],[43.00094,-78.78946,"Buffalo","NY",["University at Buffalo","University at Buffalo (SUNY)","buffalo","ub"]],[40.73551,-73.99711,"New York","NY",["The New School","new school","parsons"]],[32.07296,-81.09395,"Savannah","GA",["SCAD","Savannah College of Art and Design","savannah college","scad"]],[29.72039,-95.34354,"Houston","TX",["University of Houston","university of houston"]],[42.73212,-84.47611,"East Lansing","MI",["Michigan State","Michigan State University","michigan state","msu"]],[34.4163,-119.84643,"Santa Barbara","CA",["UC Santa Barbara","University of California, Santa Barbara","University of California-Santa Barbara","uc santa barbara","ucsb"]],[44.97285,-93.23546,"Minneapolis","MN",["Minnesota","University of Minnesota Twin Cities","University of Minnesota-Twin Cities","umn","university of minnesota"]],[30.28282,-97.73827,"Austin","TX",["The University of Texas at Austin","UT Austin","texas at austin","ut austin","utexas"]],[42.386,-72.52673,"Amherst","MA",["UMass Amherst","University of Massachusetts Amherst","University of Massachusetts-Amherst","massachusetts amherst","umass"]],[40.80829,-73.96188,"New York","NY",["Columbia","Columbia University","Columbia University in the City of New York","columbia"]],[21.64207,-157.92659,"Laie","HI",["BYU–Hawaii","Brigham Young University-Hawaii","Brigham Young University–Hawaii","byu hawaii","byu-hawaii","byuh"]],[40.91476,-73.12046,"Stony Brook","NY",["Stony Brook","Stony Brook University","stony brook","stonybrook"]],[28.60216,-81.20089,"Orlando","FL",["UCF","University of Central Florida","central florida","ucf"]],[39.16609,-86.52656,"Bloomington","IN",["Indiana University","Indiana University Bloomington","Indiana University-Bloomington","indiana university","iu","iu bloomington"]],[41.87184,-87.6505,"Chicago","IL",["UIC","University of Illinois Chicago","illinois chicago","uic"]],[32.23267,-110.95082,"Tucson","AZ",["University of Arizona","uarizona","university of arizona"]],[40.73881,-73.98236,"New York","NY",["SVA","School of Visual Arts","school of visual arts","sva"]],[39.13116,-84.51428,"Cincinnati","OH",["Cincinnati","University of Cincinnati","University of Cincinnati-Main Campus","uc cincinnati","university of cincinnati"]],[42.4472,-76.48308,"Ithaca","NY",["Cornell","Cornell University","cornell"]],[32.72972,-97.11296,"Arlington","TX",["The University of Texas at Arlington","UT Arlington","texas at arlington","ut arlington","uta"]],[40.76248,-111.84604,"Salt Lake City","UT",["University of Utah","university of utah","uofu"]],[38.83195,-77.30706,"Fairfax","VA",["George Mason","George Mason University","george mason","gmu"]],[43.1264,-77.6312,"Rochester","NY",["Rochester","University of Rochester","rochester","university of rochester"]],[43.03664,-76.13399,"Syracuse","NY",["Syracuse","Syracuse University","syracuse"]],[42.35924,-71.09323,"Cambridge","MA",["MIT","Massachusetts Institute of Technology","massachusetts institute of technology","mit"]],[39.95093,-75.19391,"Philadelphia","PA",["Penn","University of Pennsylvania","penn","university of pennsylvania","upenn"]],[40.44357,-79.94199,"Pittsburgh","PA",["CMU","Carnegie Mellon University","carnegie mellon","cmu"]],[41.31116,-72.92669,"New Haven","CT",["Yale University","yale university"]],[42.37447,-71.11831,"Cambridge","MA",["Harvard University","harvard university"]],[40.34873,-74.65936,"Princeton","NJ",["Princeton University","princeton university"]],[34.13735,-118.12588,"Pasadena","CA",["California Institute of Technology","california institute of technology","caltech"]],[36.14659,-86.80337,"Nashville","TN",["Vanderbilt University","vanderbilt university"]],[43.70412,-72.28995,"Hanover","NH",["Dartmouth College","big green","dartmouth","dartmouth college"]],[29.7179,-95.40203,"Houston","TX",["Rice University","rice university"]],[41.82617,-71.40385,"Providence","RI",["Brown University","brown university"]],[38.64793,-90.3106,"St. Louis","MO",["Washington University in St Louis","Washington University in St. Louis","washington university in st. louis","washu"]],[34.10652,-117.70984,"Claremont","CA",["Harvey Mudd College","harvey mudd college","hmc","mudd"]],[41.78799,-87.59954,"Chicago","IL",["University of Chicago","university of chicago"]],[39.32898,-76.62159,"Baltimore","MD",["Johns Hopkins University","johns hopkins","johns hopkins university"]],[34.09903,-117.71456,"Claremont","CA",["Pomona College","pomona college"]],[34.10215,-117.71119,"Claremont","CA",["Claremont McKenna College","claremont mckenna college"]],[38.90881,-77.07346,"Washington","DC",["Georgetown University","georgetown","georgetown university","gu"]],[42.05036,-87.67986,"Evanston","IL",["Northwestern University","northwestern university"]],[29.64629,-82.34791,"Gainesville","FL",["University of Florida","university of florida"]],[33.79018,-84.32551,"Atlanta","GA",["Emory University","emory university"]],[39.90516,-75.35428,"Swarthmore","PA",["Swarthmore College","swarthmore college","swat"]],[35.91177,-79.05097,"Chapel Hill","NC",["University of North Carolina at Chapel Hill","university of north carolina at chapel hill"]],[35.49977,-80.84398,"Davidson","NC",["Davidson College","davidson college"]],[44.00912,-73.17607,"Middlebury","VT",["Middlebury College","middlebury college"]],[42.37246,-72.51849,"Amherst","MA",["Amherst College","amherst college"]],[42.40855,-71.11829,"Medford","MA",["Tufts University","tufts university"]],[42.29155,-71.30661,"Wellesley","MA",["Wellesley College","wellesley college"]],[40.8101,-73.96335,"New York","NY",["Barnard College","barnard","barnard college"]],[33.7527,-84.38667,"Atlanta","GA",["Georgia State University","georgia state university"]],[33.95626,-83.37404,"Athens","GA",["University of Georgia","university of georgia"]]];
  var CATS = [
    { id: 'coffee', label: 'Coffee & Snacks', icon: '☕' }, { id: 'late', label: 'Late Night', icon: '🌙' },
    { id: 'sitdown', label: 'Sit-Down', icon: '🍽️' }, { id: 'group', label: 'Group Deals', icon: '👥' },
    { id: 'fast', label: 'Fast Casual', icon: '🥡' },
    // Nov 13, 2026: nightlife. Bar and club deals are 21+; the page shows an ID note whenever they're on screen.
    { id: 'bar', label: 'Bars & Happy Hour', icon: '🍻', adult: true }, { id: 'club', label: 'Clubs & Nightlife', icon: '🪩', adult: true }];
  function isAdult(d) { return (d.cats || []).some(function (c) { var k = catOf(c); return k && k.adult; }); }
  var RADII = [0.5, 1, 2, 5, 10];
  var S = {
    root: null, host: null, modalHost: null, school: '', center: null, campus: null, geo: '', radius: 2, cat: '', view: 'grid',
    deals: [], listed: [], loaded: false, loadErr: '', mode: '', db: null, uid: '', sbIn: false, canEdit: false, wallet: {},
    modal: null, drawer: false, sel: '', sample: false, msg: '', err: '', busy: false, form: null, ideaOpen: false, idea: '', place: null, locOpen: false, locQ: '', locBusy: false, locErr: '', gen: 0, unsubs: [], timer: null, lastFocus: null
  };
  try { var r0 = parseFloat(localStorage.getItem('caravan.deals.radius')); if (RADII.indexOf(r0) >= 0) S.radius = r0; var v0 = localStorage.getItem('caravan.deals.view'); if (v0 === 'map' || v0 === 'grid') S.view = v0; } catch (e) {}
  try { var p0 = JSON.parse(sessionStorage.getItem('caravan.deals.place') || 'null'); if (p0 && isFinite(p0.lat) && isFinite(p0.lon) && p0.name) { S.place = p0; S.geo = 'place'; S.center = { lat: +p0.lat, lon: +p0.lon }; } } catch (e) {}

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'text') e.textContent = v;
      else if (k === 'value') e.value = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var NS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, kids) { var e = document.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]); }); (kids || []).forEach(function (c) { if (c) e.appendChild(c); }); return e; }

  // ---------- places ----------
  function norm(s) { return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/\bthe\b/g, ' ').replace(/-?\s*main campus/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); }
  var BYNAME = {}; CAMPUS.forEach(function (c) { c[4].forEach(function (n) { BYNAME[norm(n)] = c; }); });
  function campusFor(name) { return BYNAME[norm(name)] || null; }
  function miles(a, b) {
    var R = 3958.8, t = Math.PI / 180, dLa = (b.lat - a.lat) * t, dLo = (b.lon - a.lon) * t;
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function fmtMi(m) { return m < 0.1 ? 'Right here' : m < 10 ? m.toFixed(1) + ' mi' : Math.round(m) + ' mi'; }
  function mapsLink(d) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(d.address ? d.restaurant + ', ' + d.address : d.lat + ',' + d.lon); }

  // ---------- deals and claims ----------
  function normDeal(x, id) {
    var cats = (Array.isArray(x.cats) ? x.cats : String(x.cats || '').split(/[|,]/)).map(function (c) { return String(c).trim(); }).filter(function (c) { return CATS.some(function (k) { return k.id === c; }); });
    var mins = x.redeem_minutes != null ? x.redeem_minutes : x.minutes;
    return { id: String(id || x.id || ''), restaurant: String(x.restaurant || '').slice(0, 120), title: String(x.title || '').slice(0, 140), details: String(x.details || '').slice(0, 600),
      cats: cats, address: String(x.address || '').slice(0, 200), lat: +x.lat, lon: +x.lon, code: String(x.partner_code != null ? x.partner_code : x.code || '').slice(0, 40),
      terms: String(x.terms || '').slice(0, 800), minutes: Math.max(0, Math.min(240, parseInt(mins == null ? 15 : mins, 10) || 0)),
      per: ['once', 'daily', 'unlimited'].indexOf(x.per_student || x.per) >= 0 ? (x.per_student || x.per) : 'once',
      until: String(x.valid_until || x.until || '').slice(0, 10), url: /^https:\/\//.test(x.url || '') ? String(x.url).slice(0, 300) : '', active: x.active !== false, sample: !!x.sample,
      kind: x.kind === 'listed' || x.kind === 'instagram' ? x.kind : 'partner', ig: String(x.ig_handle || x.ig || '').replace(/[^a-z0-9._]/gi, '').slice(0, 30), thumb: /^https:\/\//.test(x.thumb || '') ? String(x.thumb).slice(0, 1000) : '',
      staffScan: !!(x.restaurant_id || x.staff_scan || x.staffScan), exclusive: x.exclusive !== false, source: /^https:\/\//.test(x.source_url || x.source || '') ? String(x.source_url || x.source).slice(0, 400) : '',
      sourceName: String(x.source_name || x.sourceName || '').slice(0, 120), checked: String(x.checked || '').slice(0, 10), how: String(x.how || '').slice(0, 200), school: String(x.school_key || x.school || '').slice(0, 40) };
  }
  var LISTED_DAYS = 10;   // a listed (advertised) discount disappears if the daily check hasn't confirmed it for this long
  function isSaved(d) { return d.kind === 'listed' || d.kind === 'instagram'; }
  function fresh(d) { if (d.kind !== 'listed') return true; var c = Date.parse(d.checked); return isFinite(c) && Date.now() - c < (LISTED_DAYS + 1) * 864e5; }
  function live(d) { return d.active && isFinite(d.lat) && isFinite(d.lon) && d.restaurant && d.title && (!d.until || d.until >= today()) && fresh(d); }
  function checkedText(d) { if (!d.checked) return ''; var p = d.checked.split('-'); return 'checked ' + new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString([], { month: 'short', day: 'numeric' }); }
  function today() { var n = new Date(); return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'); }
  function untilText(d) { if (!d.until) return ''; var p = d.until.split('-'); var dt = new Date(+p[0], +p[1] - 1, +p[2]); return 'Valid until ' + dt.toLocaleDateString([], { month: 'short', day: 'numeric', year: dt.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined }); }
  function perText(d) { return d.per === 'once' ? 'Once per student' : d.per === 'daily' ? 'Once a day' : 'Use it any time'; }
  function snap(d) { return { restaurant: d.restaurant, title: d.title, details: d.details, address: d.address, lat: d.lat, lon: d.lon, code: d.code, terms: d.terms, minutes: d.minutes, per: d.per, until: d.until, cats: d.cats, url: d.url, kind: d.kind, source: d.source, sourceName: d.sourceName, checked: d.checked, how: d.how, ig: d.ig, thumb: d.thumb, staffScan: d.staffScan, exclusive: d.exclusive }; }
  // A claim: {id, deal, code, claimedAt, startedAt, usedAt, snap}. Status: ready | active | used | expired
  function status(c) {
    if (!c) return '';
    if (c.usedAt) return 'used';
    if (isSaved(c.snap)) return 'ready';   // a saved student-ID discount: nothing to start
    if (c.startedAt && c.snap.minutes > 0 && Date.now() > Date.parse(c.startedAt) + c.snap.minutes * 60000) return 'expired';
    return c.startedAt || c.snap.minutes === 0 ? 'active' : 'ready';
  }
  function left(c) { return Math.max(0, Date.parse(c.startedAt) + c.snap.minutes * 60000 - Date.now()); }
  function claimFor(id) { return S.wallet[id] || null; }
  function canClaimAgain(d, c) {
    var st = status(c); if (!c || st === 'ready' || st === 'active' || isSaved(d)) return true;
    if (d.per === 'once') return false;
    if (d.per === 'daily') return String(c.claimedAt).slice(0, 10) !== new Date().toISOString().slice(0, 10);
    return true;
  }
  function newCode() {
    var A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', b = new Uint8Array(8), out = '';
    (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(b) : b.forEach(function (_, i) { b[i] = Math.floor(Math.random() * 256); });
    for (var i = 0; i < 8; i++) out += A[b[i] % A.length];
    return 'CRV-' + out.slice(0, 4) + '-' + out.slice(4);
  }

  // ---------- storage ----------
  function auth() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function sbSignedIn() { var sb = auth(); if (!sb) return Promise.resolve(false); return sb.auth.getSession().then(function (r) { return !!(r && r.data && r.data.session); }).catch(function () { return false; }); }
  function sbClaim(row) { if (!row || !row.id) return null; var s = row.snapshot || {}; return { id: row.id, deal: row.deal_id, code: row.code, claimedAt: row.claimed_at, startedAt: row.started_at, usedAt: row.used_at, snap: normDeal(s) }; }
  function sbErr(m) { m = m || ''; return /already_used/.test(m) ? 'You’ve already used this deal. It’s one per student.' : /used_today/.test(m) ? 'You’ve used this deal today. Come back tomorrow.' : /deal_unavailable/.test(m) ? 'This deal has ended.' : /too_many/.test(m) ? 'You’ve claimed a lot of deals today. Try again tomorrow.' : /not_verified/.test(m) ? 'Caravan codes are only for students who confirmed their school .edu email. Confirm yours on My profile.' : /not_signed_in/.test(m) ? 'Log in to redeem deals.' : 'Couldn’t do that. Check your connection and try again.'; }

  // Website: the Supabase client is created a moment after this script runs (supabase-js loads from a CDN). Wait for it
  // (up to 8 s) instead of falling back to the preview database, which is empty on the website.
  function sbReady() {
    return new Promise(function (res) { var n = 0, t = setInterval(function () { var c = window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); if (c || ++n > 53) { clearInterval(t); res(c || null); } }, 150); });
  }
  function connect() {
    if (window.CARAVAN_WEBSITE === true && !(window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client()) && !S.sbWaited) { S.sbWaited = true; S.loaded = false; render(); sbReady().then(function () { connect(); }); return; }
    var gen = ++S.gen; S.unsubs.forEach(function (u) { try { u(); } catch (e) {} }); S.unsubs = [];
    S.loaded = false; S.loadErr = ''; S.mode = ''; S.wallet = {}; render();
    var giveUp = setTimeout(function () { if (gen === S.gen && !S.loaded) { S.loaded = true; S.loadErr = 'Deals are taking too long to load. Check your connection.'; render(); } }, 10000);
    var sb = auth();
    var trySb = sb ? sb.from('deals').select('*').limit(500).then(function (r) { return r; }, function () { return { error: { message: 'network' } }; }) : Promise.resolve(null);
    trySb.then(function (r) {
      if (gen !== S.gen) return;
      if (r && !r.error) {   // Caravan website: Supabase
        S.mode = 'sb'; S.deals = (r.data || []).map(function (x) { return normDeal(x); }).filter(live); S.loaded = true; clearTimeout(giveUp); render();
        return sbSignedIn().then(function (yes) {
          if (gen !== S.gen) return; S.sbIn = yes; if (!yes) { render(); return; }
          return sb.rpc('my_deal_claims').then(function (q) {
            if (gen !== S.gen || q.error) return;
            var w = {}; (q.data || []).forEach(function (row) { var c = sbClaim(row); if (c && c.deal && !w[c.deal]) w[c.deal] = c; }); S.wallet = w; render();
          });
        });
      }
      if (r && r.error && /deals|schema cache|relation/.test(r.error.message || '') && !/network|fetch/i.test(r.error.message || '')) {
        clearTimeout(giveUp); S.loaded = true; S.loadErr = 'Deals aren’t set up in Caravan’s database yet (run deals.sql in Supabase).'; render(); return;
      }
      return connectDb(gen, giveUp);   // claude.ai preview: the page's own database
    });
  }
  function connectDb(gen, giveUp) {
    if (!window.claude || !window.claude.use) { clearTimeout(giveUp); S.loaded = true; S.loadErr = 'Deals aren’t available here.'; render(); return; }
    return Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1];
      if (gen !== S.gen) return;
      if (!db) { clearTimeout(giveUp); S.loaded = true; S.loadErr = 'Log in to see deals.'; render(); return; }
      S.db = db; S.mode = 'db';
      S.canEdit = false; if (user && user.canEdit) Promise.resolve(user.canEdit()).then(function (v) { if (gen === S.gen) { S.canEdit = v === true; render(); } }, function () {});
      S.unsubs.push(db.collection('dealsets').onSnapshot(function (snap) {   // advertised student discounts, refreshed daily per school
        var out = []; snap.docs.forEach(function (doc) { var v = doc.data() || {}; (v.items || []).forEach(function (x, i) { out.push(normDeal(Object.assign({ kind: 'listed', school: doc.id, checked: v.checked }, x), x.id || (doc.id + '-' + i))); }); });
        S.listed = out; render();
      }, function () {}));
      S.unsubs.push(db.collection('deals').onSnapshot(function (snap) {
        S.deals = snap.docs.map(function (d) { return normDeal(d.data() || {}, d.id); });
        S.loaded = true; clearTimeout(giveUp); render();
      }, function () { S.loaded = true; clearTimeout(giveUp); S.loadErr = 'Couldn’t load deals.'; render(); }));
      if (!user || !user.id) return;
      return user.id().then(function (uid) {
        if (!uid || gen !== S.gen) return; S.uid = uid; S.sbIn = true;
        S.unsubs.push(db.doc('dealwallet/' + uid).onSnapshot(function (s) {
          var d = s.exists ? s.data() || {} : {}, w = {};
          Object.keys(d.claims || {}).forEach(function (k) { var c = d.claims[k]; if (c && c.code) w[k] = { id: k, deal: k, code: c.code, claimedAt: c.claimedAt, startedAt: c.startedAt || null, usedAt: c.usedAt || null, snap: normDeal(c.snap || {}) }; });
          S.wallet = w; render(); if (S.modal) renderModal();
        }, function () {}));
      });
    }).catch(function () { clearTimeout(giveUp); S.loaded = true; S.loadErr = 'Couldn’t load deals.'; render(); });
  }
  var writing = Promise.resolve();
  function saveWallet() {   // preview: one document per student, one write at a time
    var claims = {}; Object.keys(S.wallet).forEach(function (k) { var c = S.wallet[k]; claims[k] = { code: c.code, claimedAt: c.claimedAt, startedAt: c.startedAt || null, usedAt: c.usedAt || null, snap: snap(c.snap) }; });
    writing = writing.then(function () { return S.db.doc('dealwallet/' + S.uid).set({ claims: claims, updated: new Date().toISOString() }); })
      .catch(function () { S.err = 'Couldn’t save that. Check your connection and try again.'; render(); });
    return writing;
  }

  // claim (save to My deals), start (timer begins), use (done)
  function claim(d) {
    if (d.sample) { S.msg = 'Sample deals are for previewing the design and can’t be saved.'; render(); return Promise.resolve(null); }
    var c = claimFor(d.id);
    if (c && (status(c) === 'ready' || status(c) === 'active')) return Promise.resolve(c);
    if (!S.sbIn) { S.err = 'Log in to save and redeem deals.'; render(); return Promise.resolve(null); }
    if (d.kind === 'partner' && d.exclusive && !S.verified) { S.err = 'Caravan codes are only for students who confirmed their school .edu email. Confirm yours on My profile.'; render(); return Promise.resolve(null); }
    if (c && !canClaimAgain(d, c)) { S.err = d.per === 'once' ? 'You’ve already used this deal. It’s one per student.' : 'You’ve used this deal today. Come back tomorrow.'; render(); return Promise.resolve(null); }
    S.err = '';
    if (S.mode === 'sb') {
      S.busy = true; render();
      return auth().rpc('claim_deal', { p_deal: d.id }).then(function (r) {
        S.busy = false; if (r.error) { S.err = sbErr(r.error.message); render(); return null; }
        var row = Array.isArray(r.data) ? r.data[0] : r.data, nc = sbClaim(row); if (!nc) { S.err = sbErr(''); render(); return null; } S.wallet[d.id] = nc; render(); return nc;
      });
    }
    var n = { id: d.id, deal: d.id, code: isSaved(d) ? 'SAVED' : newCode(), claimedAt: new Date().toISOString(), startedAt: d.minutes === 0 && !isSaved(d) ? new Date().toISOString() : null, usedAt: null, snap: normDeal(snap(d)) };
    S.wallet[d.id] = n; render(); saveWallet(); return Promise.resolve(n);
  }
  function start(c) {
    if (S.mode === 'sb') return auth().rpc('start_deal_claim', { p_claim: c.id }).then(function (r) { if (r.error) { S.err = sbErr(r.error.message); render(); return; } var nc = sbClaim(Array.isArray(r.data) ? r.data[0] : r.data); if (!nc) { S.err = 'That code isn’t active any more.'; render(); return; } S.wallet[c.deal] = nc; render(); renderModal(); });
    c.startedAt = new Date().toISOString(); render(); renderModal(); return saveWallet();
  }
  function useUp(c) {
    if (S.mode === 'sb') return auth().rpc('use_deal_claim', { p_claim: c.id }).then(function (r) { if (r.error) { S.err = sbErr(r.error.message); render(); return; } var nc = sbClaim(Array.isArray(r.data) ? r.data[0] : r.data); if (!nc) { S.err = 'That code isn’t active any more.'; render(); return; } S.wallet[c.deal] = nc; render(); renderModal(); });
    c.usedAt = new Date().toISOString(); render(); renderModal(); return saveWallet();
  }

  // ---------- team: add / edit deals (preview database) ----------
  function blankForm() { return { id: '', restaurant: '', title: '', details: '', cats: [], address: '', where: '', code: '', terms: 'One per student. Show this screen before you pay. Not valid with other offers.', minutes: 15, per: 'once', until: '', url: '', staffScan: true }; }
  function parseWhere(s) {
    s = String(s || '');
    var m = /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/.exec(s) || /[?&](?:q|query|ll)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/.exec(s) || /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/.exec(s) || /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/.exec(s);
    if (!m) return null; var lat = +m[1], lon = +m[2];
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat: lat, lon: lon } : null;
  }
  function saveDeal(e) {
    e.preventDefault();
    var f = S.form, ll = parseWhere(f.where);
    if (!f.restaurant.trim() || !f.title.trim()) { S.err = 'Add the restaurant and what the deal is.'; render(); return; }
    if (!ll) { S.err = 'Add the location: paste a Google Maps link to the restaurant, or type its coordinates like 33.7766, -84.3897.'; render(); return; }
    if (!f.cats.length) { S.err = 'Pick at least one category.'; render(); return; }
    var id = f.id || ('d' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    var doc = { restaurant: f.restaurant.trim(), title: f.title.trim(), details: f.details.trim(), cats: f.cats, address: f.address.trim(), lat: ll.lat, lon: ll.lon, code: f.code.trim(),
      terms: f.terms.trim(), minutes: Math.max(0, Math.min(240, parseInt(f.minutes, 10) || 0)), per: f.per, until: f.until, url: /^https:\/\//.test(f.url.trim()) ? f.url.trim() : '', staffScan: !!f.staffScan, active: true, updated: new Date().toISOString() };
    S.busy = true; render();
    S.db.doc('deals/' + id).set(doc).then(function () { S.busy = false; S.form = null; S.msg = 'Deal saved. Students near ' + doc.restaurant + ' can see it now.'; render(); },
      function () { S.busy = false; S.err = 'Couldn’t save the deal. Only the Caravan team can add deals.'; render(); });
  }
  function editDeal(d) { S.form = { id: d.id, restaurant: d.restaurant, title: d.title, details: d.details, cats: d.cats.slice(), address: d.address, where: d.lat + ', ' + d.lon, code: d.code, terms: d.terms, minutes: d.minutes, per: d.per, until: d.until, url: d.url, staffScan: d.staffScan }; S.err = ''; S.msg = ''; render(); var t = document.getElementById('cvd-f-rest'); if (t) t.focus(); }
  function setActive(d, on) { S.db.doc('deals/' + d.id).update({ active: on, updated: new Date().toISOString() }).catch(function () { S.err = 'Couldn’t change that deal.'; render(); }); }
  function removeDeal(d) { if (!window.confirm('Delete “' + d.title + '” from ' + d.restaurant + '? Students who saved it keep their copy until it ends.')) return; S.db.doc('deals/' + d.id).delete().catch(function () { S.err = 'Couldn’t delete that deal.'; render(); }); }

  function sendIdea(e) {
    e.preventDefault(); var t = S.idea.trim(); if (t.length < 3) return;
    var done = function () { S.idea = ''; S.ideaOpen = false; S.msg = 'Thanks! The Caravan team will reach out to them.'; render(); };
    var fail = function () { S.err = 'Couldn’t send that. Try again.'; render(); };
    if (S.mode === 'sb' && S.sbIn) { auth().from('deal_suggestions').insert({ text: t.slice(0, 300), school: S.school.slice(0, 120) }).then(function (r) { r.error ? fail() : done(); }); return; }
    if (S.mode === 'db' && S.uid) {
      var ref = S.db.doc('dealideas/' + S.uid);
      ref.get().then(function (s) { var items = (s.exists && (s.data() || {}).items) || []; items = items.concat([{ text: t.slice(0, 300), school: S.school.slice(0, 120), ts: Date.now() }]).slice(-20); return ref.set({ items: items }); }).then(done, fail);
      return;
    }
    S.err = 'Log in to suggest a place.'; render();
  }

  // Preview only, team only: clearly fictional deals around the campus so the layout can be judged before real deals exist.
  function sampleDeals() {
    var c = S.center || { lat: 33.7756, lon: -84.3963 };
    var off = function (dLat, dLon) { return { lat: c.lat + dLat, lon: c.lon + dLon }; };
    return [
      Object.assign(normDeal({ restaurant: 'Sample Café', title: 'Free pastry with any coffee', cats: ['coffee'], minutes: 15, per: 'daily', terms: 'SAMPLE ONLY. Not a real offer.', details: 'A made-up deal to preview the design.' }, 'sample1'), off(0.004, 0.003)),
      Object.assign(normDeal({ restaurant: 'Sample Noodle Bar', title: '20% off for groups of 4+', cats: ['group', 'sitdown'], minutes: 30, per: 'once', terms: 'SAMPLE ONLY. Not a real offer.' }, 'sample2'), off(-0.008, 0.009)),
      Object.assign(normDeal({ restaurant: 'Sample Late Slice', title: '$2 off any pizza after 10 pm', cats: ['late', 'fast'], minutes: 15, per: 'daily', terms: 'SAMPLE ONLY. Not a real offer.' }, 'sample3'), off(0.012, -0.011)),
      Object.assign(normDeal({ restaurant: 'Sample Taco Stand', title: 'Student combo $7', cats: ['fast'], minutes: 0, per: 'unlimited', code: 'SAMPLE', terms: 'SAMPLE ONLY. Not a real offer.' }, 'sample4'), off(-0.02, -0.018))
    ].map(function (d) { d.sample = true; return d; });
  }

  // ---------- view helpers ----------
  function catOf(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i]; return null; }
  function visible() {
    var list = (S.sample ? sampleDeals() : S.deals.concat(S.listed).filter(live));
    return list.map(function (d) { return { d: d, mi: S.center ? miles(S.center, d) : null }; })
      .filter(function (x) { return (x.mi == null || x.mi <= S.radius) && (!S.cat || x.d.cats.indexOf(S.cat) >= 0); })
      .sort(function (a, b) { return (a.mi || 0) - (b.mi || 0); });
  }
  function walletList() { return Object.keys(S.wallet).map(function (k) { return S.wallet[k]; }).sort(function (a, b) { var o = { active: 0, ready: 1, used: 2, expired: 2 }; return (o[status(a)] - o[status(b)]) || String(b.claimedAt).localeCompare(String(a.claimedAt)); }); }
  function openCount() { return walletList().filter(function (c) { var s = status(c); return s === 'ready' || s === 'active'; }).length; }

  function dealCard(x, compact) {
    var d = x.d, c = claimFor(d.id), st = status(c), mine = st === 'ready' || st === 'active';
    var done = c && !mine && !canClaimAgain(d, c);
    return el('article', { class: 'card' + (S.sel === d.id ? ' sel' : '') + (d.sample ? ' sample' : ''), id: 'cvd-card-' + d.id }, [
      el('div', { class: 'ctop' }, [
        el('span', { class: 'cav', 'aria-hidden': 'true', text: (catOf(d.cats[0]) || { icon: '🏷️' }).icon }),
        el('div', { class: 'cwho' }, [el('b', { text: d.restaurant }), el('span', { class: 'muted', text: [x.mi != null ? fmtMi(x.mi) : '', d.address.split(',')[0]].filter(Boolean).join(' · ') })]),
        d.sample ? el('span', { class: 'tag samp', text: 'Sample' }) : d.kind === 'listed' ? el('span', { class: 'tag sid', text: viaApp(d) ? '📲 Member offer' : '🎓 Student ID' }) : d.kind === 'instagram' ? el('span', { class: 'tag sid', text: '📸 Today on Instagram' }) : el('span', { class: 'tag cvd-code', text: 'Caravan exclusive' })]),
      isAdult(d) ? el('span', { class: 'tag', style: 'align-self:flex-start', text: '21+ · bring your passport' }) : null,
      el('h3', { class: 'ctitle', text: d.title }),
      d.kind === 'instagram' ? el('span', { class: 'muted small', text: 'From @' + d.ig + '’s Instagram post · checked today' }) : null,
      d.kind === 'instagram' && d.thumb && !compact ? el('img', { src: d.thumb, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', style: 'width:100%;max-height:180px;object-fit:cover;border-radius:12px', onerror: function (e) { e.target.remove(); } }) : null,
      d.kind === 'listed' ? el('span', { class: 'muted small', text: (viaApp(d) ? 'A member perk your school gives you' : 'The restaurant’s own student discount') + (d.sourceName ? ', listed by ' + d.sourceName : '') + (d.checked ? ' · ' + checkedText(d) : '') }) : null,
      !compact && d.details ? el('p', { class: 'desc', text: d.details }) : null,
      el('div', { class: 'tags' }, d.cats.map(function (k) { var cc = catOf(k); return el('span', { class: 'tag', text: cc.label }); })
        .concat([isSaved(d) ? null : el('span', { class: 'tag soft', text: perText(d) }), d.until ? el('span', { class: 'tag soft', text: untilText(d) }) : null])),
      el('div', { class: 'acts' }, [
        el('button', { type: 'button', class: 'btn', disabled: done || false, onclick: function (e) { openModal(d, e.currentTarget); }, text: done ? (d.per === 'once' ? 'Used' : 'Used today') : isSaved(d) ? 'How to get it' : st === 'active' ? 'Show my code' : 'Redeem' }),
        el('button', { type: 'button', class: 'ghost', 'aria-pressed': String(mine), disabled: done || false, text: mine ? '✓ In My deals' : '+ Save', onclick: function () { if (!mine) claim(d).then(function (n) { if (n) { S.msg = 'Saved to My deals. Open it at the counter.'; render(); } }); } }),
        el('a', { class: 'link', href: mapsLink(d), target: '_blank', rel: 'noopener noreferrer', text: 'Directions ↗' })])
    ]);
  }

  function mapView(list) {
    var W = 640, H = 400, cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.44, c = S.center;
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'map', role: 'group', 'aria-label': 'Map of deals within ' + S.radius + ' miles of ' + (S.geo === 'place' && S.place ? S.place.name : S.geo === 'device' ? 'you' : S.campus ? S.campus.name : 'you') });
    svg.appendChild(sv('rect', { x: 0, y: 0, width: W, height: H, rx: 18, fill: '#FBF7F0' }));
    for (var gx = 40; gx < W; gx += 40) svg.appendChild(sv('line', { x1: gx, y1: 0, x2: gx, y2: H, stroke: '#F0E6D6', 'stroke-width': 1 }));
    for (var gy = 40; gy < H; gy += 40) svg.appendChild(sv('line', { x1: 0, y1: gy, x2: W, y2: gy, stroke: '#F0E6D6', 'stroke-width': 1 }));
    [1, 0.5].forEach(function (f) {
      svg.appendChild(sv('circle', { cx: cx, cy: cy, r: R * f, fill: f === 1 ? 'rgba(217,119,6,.05)' : 'none', stroke: '#E7C9A0', 'stroke-dasharray': '5 6', 'stroke-width': 1.5 }));
      svg.appendChild(sv('text', { x: cx + 6, y: cy - R * f + 16, fill: '#B45309', 'font-size': 12, 'font-weight': 700, text: (S.radius * f) + ' mi' }));
    });
    svg.appendChild(sv('text', { x: W - 18, y: 26, fill: '#A8A29E', 'font-size': 13, 'font-weight': 700, 'text-anchor': 'end', text: 'N ↑' }));
    svg.appendChild(sv('circle', { cx: cx, cy: cy, r: 9, fill: '#1E293B', stroke: '#fff', 'stroke-width': 3 }));
    svg.appendChild(sv('text', { x: cx, y: cy + 26, fill: '#1E293B', 'font-size': 13, 'font-weight': 700, 'text-anchor': 'middle', text: S.geo === 'device' ? 'You' : S.geo === 'place' && S.place ? S.place.short : (S.campus ? S.campus.short : 'Campus') }));
    var kx = Math.cos(c.lat * Math.PI / 180);
    list.forEach(function (x) {
      var d = x.d, dx = (d.lon - c.lon) * kx * 69.17, dy = (d.lat - c.lat) * 69.17;
      var px = cx + dx / S.radius * R, py = cy - dy / S.radius * R, on = S.sel === d.id;
      var g = sv('g', { class: 'pin' + (on ? ' on' : ''), tabindex: 0, role: 'button', 'aria-label': d.restaurant + ': ' + d.title + ', ' + fmtMi(x.mi),
        onclick: function () { S.sel = d.id; render(); }, onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); S.sel = d.id; render(); } } });
      g.appendChild(sv('path', { d: 'M' + px + ' ' + py + ' l-11 -18 a13 13 0 1 1 22 0 z', fill: on ? '#9A3412' : '#C2410C', stroke: '#fff', 'stroke-width': 2 }));
      g.appendChild(sv('text', { x: px, y: py - 22, 'font-size': 12, 'text-anchor': 'middle', text: (catOf(d.cats[0]) || { icon: '🏷️' }).icon }));
      svg.appendChild(g);
    });
    var pick = null; list.forEach(function (x) { if (x.d.id === S.sel) pick = x; });
    return el('div', { class: 'mapwrap' }, [svg, el('p', { class: 'muted small', text: 'Pins are placed by distance and direction from ' + (S.geo === 'device' ? 'where you are' : S.geo === 'place' && S.place ? S.place.short : 'campus') + '. Tap one to see the deal.' }), pick ? dealCard(pick) : null]);
  }

  // ---------- page ----------
  var CSS = '' +
    '.cvd .locform{display:flex;flex-direction:column;gap:10px;padding-top:12px;border-top:1px solid #F3E2CC}.cvd .locform .acts,.cvd .locacts{margin-top:0}.cvd .locform .bad,.cvd .locform .small{margin:0}' +
    '.cvd{display:flex;flex-direction:column;gap:18px;font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '.cvd h1{margin:0;font-family:Newsreader,Georgia,serif;font-weight:600;font-size:38px;line-height:1.1}.cvd h2{margin:0;font-family:Newsreader,Georgia,serif;font-weight:600;font-size:22px}' +
    '.cvd .lead{margin:6px 0 0;font-size:16px;line-height:1.6;color:#57534E;max-width:680px}.cvd .muted{color:#78716C;font-size:13.5px}.cvd .small{font-size:12.5px;margin:0}' +
    '.cvd .head{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;justify-content:space-between}' +
    '.cvd .btn{min-height:42px;padding:0 18px;border:0;border-radius:999px;background:#C2410C;color:#fff;font:inherit;font-weight:700;font-size:14px;cursor:pointer}.cvd .btn:hover{background:#9A3412}.cvd .btn[disabled]{background:#D6CCBD;cursor:not-allowed}' +
    '.cvd .ghost{min-height:42px;padding:0 16px;border:1px solid #E5DCCD;border-radius:999px;background:#fff;color:#44403C;font:inherit;font-weight:600;font-size:14px;cursor:pointer}.cvd .ghost[aria-pressed=true]{background:#ECFDF5;border-color:#A7F3D0;color:#065F46}.cvd .ghost[disabled]{opacity:.55;cursor:not-allowed}' +
    '.cvd .link{color:#9A3412;font-weight:600;font-size:14px;text-decoration:none;align-self:center}.cvd .link:hover{text-decoration:underline}' +
    '.cvd .wbtn{position:relative;display:inline-flex;align-items:center;gap:8px}.cvd .badge{min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:#C2410C;color:#fff;font-size:12px;display:inline-flex;align-items:center;justify-content:center}' +
    '.cvd .loc{display:flex;flex-direction:column;gap:12px;padding:16px 18px;border-radius:18px;background:linear-gradient(160deg,#FFF7ED,#FFFDF8 70%);border:1px solid #F3E2CC}' +
    '.cvd .locrow{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:space-between}.cvd .where{display:flex;align-items:center;gap:10px;font-size:15px}.cvd .where b{font-size:16px}' +
    '.cvd .rad{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.cvd .rad label{font-weight:700;font-size:14px;min-width:150px}.cvd .rad input{flex:1;min-width:180px;accent-color:#C2410C}' +
    '.cvd .ticks{display:flex;justify-content:space-between;font-size:12px;color:#A8A29E;padding:0 2px;margin-top:-6px}' +
    '.cvd .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}.cvd .pills{display:flex;flex-wrap:wrap;gap:8px}' +
    '.cvd .pill{min-height:38px;padding:0 14px;border:1px solid #E5DCCD;border-radius:999px;background:#fff;color:#44403C;font:inherit;font-size:14px;font-weight:600;cursor:pointer}.cvd .pill[aria-pressed=true]{background:#1E293B;border-color:#1E293B;color:#fff}' +
    '.cvd .seg{display:inline-flex;border:1px solid #E5DCCD;border-radius:999px;overflow:hidden;background:#fff}.cvd .seg button{min-height:38px;padding:0 16px;border:0;background:none;font:inherit;font-size:14px;font-weight:600;color:#44403C;cursor:pointer}.cvd .seg button[aria-pressed=true]{background:#FFEDD5;color:#9A3412}' +
    '.cvd .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px}' +
    '.cvd .card{display:flex;flex-direction:column;gap:10px;padding:16px;border-radius:18px;background:#fff;border:1px solid #EDE4D6;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);transition:box-shadow .15s,transform .15s}.cvd .card:hover{box-shadow:0 2px 4px rgba(120,72,28,.06),0 14px 32px rgba(120,72,28,.10);transform:translateY(-1px)}.cvd .card.sel{border-color:#C2410C}' +
    '.cvd .card.sample{background:repeating-linear-gradient(135deg,#fff,#fff 14px,#FBF7F0 14px,#FBF7F0 28px)}' +
    '.cvd .ctop{display:flex;gap:6px 10px;align-items:center;flex-wrap:wrap}.cvd .cav{flex:0 0 40px;width:40px;height:40px;border-radius:12px;background:#FFF7ED;border:1px solid #FED7AA;display:inline-flex;align-items:center;justify-content:center;font-size:20px}' +
    '.cvd .cwho{display:flex;flex-direction:column;min-width:0;flex:1 1 150px}.ctop .tag{white-space:nowrap}.cvd .cwho b{font-size:15px}.cvd .ctitle{margin:0;font-family:Newsreader,Georgia,serif;font-size:21px;font-weight:600;line-height:1.25}.cvd .desc{margin:0;font-size:14px;line-height:1.55;color:#44403C}' +
    '.cvd .tag.sid{background:#ECFDF5!important;color:#065F46!important}.cvd .tag.cvd-code{background:#FFEDD5!important;color:#9A3412!important}' +
    '.cvd .tags{display:flex;flex-wrap:wrap;gap:6px}.cvd .tag{padding:2px 9px;border-radius:999px;background:#FEF3C7;color:#92400E;font-size:12px;font-weight:600}.cvd .tag.soft{background:#F5F0E8;color:#57534E}.cvd .tag.samp{background:#1E293B;color:#fff}' +
    '.cvd .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto}' +
    '.cvd .mapwrap{display:flex;flex-direction:column;gap:10px;max-width:820px;width:100%;margin:0 auto}.cvd svg.map{width:100%;height:auto;border-radius:18px;border:1px solid #EDE4D6;display:block}.cvd .pin{cursor:pointer}.cvd .pin:focus{outline:none}.cvd .pin:focus path,.cvd .pin.on path{stroke:#1E293B;stroke-width:3}' +
    '.cvd .skel{height:180px;border-radius:18px;background:linear-gradient(90deg,#F5F0E8 25%,#FBF7F0 50%,#F5F0E8 75%);background-size:200% 100%;animation:cvdsh 1.2s infinite}@keyframes cvdsh{to{background-position:-200% 0}}' +
    '.cvd .empty{padding:26px;border-radius:18px;border:1px dashed #D6CCBD;background:#FFFDF8;display:flex;flex-direction:column;gap:10px;align-items:flex-start}.cvd .empty p{margin:0;line-height:1.6;color:#44403C}' +
    '.cvd .ok{padding:10px 14px;border-radius:12px;background:#ECFDF5;color:#065F46;font-size:14px}.cvd .bad{padding:10px 14px;border-radius:12px;background:#FEF2F2;color:#991B1B;font-size:14px}' +
    '.cvd form{display:flex;flex-direction:column;gap:10px}.cvd .field{display:flex;flex-direction:column;gap:5px;font-size:13.5px;font-weight:600;color:#44403C}' +
    '.cvd input[type=text],.cvd input[type=url],.cvd input[type=date],.cvd input[type=number],.cvd textarea,.cvd select{min-height:42px;padding:8px 12px;border:1px solid #D6CCBD;border-radius:10px;font:inherit;font-size:14px;font-weight:400;background:#fff;color:#1E293B;box-sizing:border-box;width:100%}.cvd textarea{min-height:70px;resize:vertical}' +
    '.cvd .teamwrap>summary{cursor:pointer;font-weight:700;font-size:14px;color:#475569;padding:10px 14px;border:1px dashed #CBD5E1;border-radius:14px;background:#F8FAFC}.cvd .teamwrap[open]>summary{margin-bottom:10px}' +
    '.cvd .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}.cvd .team{padding:16px 18px;border-radius:18px;background:#F8FAFC;border:1px solid #E2E8F0;display:flex;flex-direction:column;gap:12px}' +
    '.cvd .tlist{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}.cvd .tlist li{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:12px;background:#fff;border:1px solid #E2E8F0;font-size:14px}' +
    '.cvd button:focus-visible,.cvd a:focus-visible,.cvd input:focus-visible,.cvdm button:focus-visible,.cvdm a:focus-visible{outline:3px solid #D97706;outline-offset:2px}' +
    '@media (max-width:640px){.cvd h1{font-size:30px}.cvd .two{grid-template-columns:1fr}.cvd .grid{grid-template-columns:1fr}}' +
    // modal + drawer (mounted on <body>)
    '.cvdm{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(30,41,59,.55);font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '.cvdm .box{width:100%;max-width:440px;max-height:calc(100vh - 32px);overflow:auto;background:#FFFDF8;border-radius:22px;box-shadow:0 20px 60px rgba(0,0,0,.3);padding:22px;display:flex;flex-direction:column;gap:14px;box-sizing:border-box}' +
    '.cvdm.drawer{justify-content:flex-end;padding:0}.cvdm.drawer .box{max-width:420px;height:100%;max-height:none;border-radius:22px 0 0 22px}' +
    '.cvdm h2{margin:0;font-family:Newsreader,Georgia,serif;font-weight:600;font-size:24px;line-height:1.2}.cvdm p{margin:0;line-height:1.55;font-size:14.5px}.cvdm .muted{color:#78716C;font-size:13.5px}' +
    '.cvdm .x{align-self:flex-end;min-height:40px;min-width:40px;border:1px solid #E5DCCD;border-radius:999px;background:#fff;font-size:18px;cursor:pointer}' +
    '.cvdm .btn{min-height:48px;padding:0 18px;border:0;border-radius:999px;background:#C2410C;color:#fff;font:inherit;font-weight:700;font-size:15px;cursor:pointer}.cvdm .btn:hover{background:#9A3412}' +
    '.cvdm .ghost{min-height:44px;padding:0 16px;border:1px solid #E5DCCD;border-radius:999px;background:#fff;color:#44403C;font:inherit;font-weight:600;font-size:14px;cursor:pointer}' +
    '.cvdm .ticket{position:relative;display:flex;flex-direction:column;align-items:center;gap:10px;padding:18px;border-radius:18px;background:#fff;border:2px solid #C2410C}' +
    '.cvdm .qr{width:200px;height:200px}.cvdm .qr svg{width:100%;height:100%;display:block}.cvdm .code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:26px;font-weight:800;letter-spacing:.08em}' +
    '.cvdm .pcode{font-size:14px;color:#44403C}.cvdm .pcode b{font-family:ui-monospace,Menlo,monospace;font-size:16px}' +
    '.cvdm .liveclock{display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px;color:#065F46}.cvdm .dot{width:10px;height:10px;border-radius:50%;background:#10B981;animation:cvdp 1s infinite}@keyframes cvdp{50%{opacity:.25;transform:scale(1.5)}}' +
    '.cvdm .count{font-size:34px;font-weight:800;font-variant-numeric:tabular-nums;color:#9A3412}.cvdm .prog{width:100%;height:8px;border-radius:999px;background:#F5F0E8;overflow:hidden}.cvdm .prog i{display:block;height:100%;background:linear-gradient(90deg,#C2410C,#D97706)}' +
    '.cvdm .ticket.done{border-color:#D6CCBD;background:#FBF7F0}.cvdm .ticket.done .code{color:#A8A29E;text-decoration:line-through;font-size:22px}.cvdm .stamp{padding:4px 14px;border-radius:999px;background:#F1F5F9;color:#475569;font-size:13px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}' +
    '.cvdm ol{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;font-size:14.5px;line-height:1.5}.cvdm .terms{font-size:13px;color:#57534E;line-height:1.55;padding:10px 12px;border-radius:12px;background:#F5F0E8}' +
    '.cvdm .wallet{display:flex;flex-direction:column;gap:6px;font-size:13px;color:#57534E}.cvdm .ok{padding:8px 12px;border-radius:12px;background:#ECFDF5;color:#065F46;font-size:13.5px;font-weight:600}' +
    '.cvdm ul.wl{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}.cvdm ul.wl li{display:flex;flex-direction:column;gap:6px;padding:12px 14px;border-radius:14px;background:#fff;border:1px solid #EDE4D6}' +
    '.cvdm .st{align-self:flex-start;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:700}.cvdm .st.active{background:#DCFCE7;color:#166534}.cvdm .st.ready{background:#FEF3C7;color:#92400E}.cvdm .st.used,.cvdm .st.expired{background:#F1F5F9;color:#475569}' +
    '.cvdm .samp{padding:6px 10px;border-radius:10px;background:#1E293B;color:#fff;font-size:13px;font-weight:700;text-align:center}' +
    '@media (max-width:640px){.cvdm{align-items:flex-end;padding:0}.cvdm .box{max-width:none;border-radius:22px 22px 0 0;max-height:92vh}.cvdm.drawer .box{max-width:none;height:auto;max-height:88vh;border-radius:22px 22px 0 0}}' +
    '@media (prefers-reduced-motion:reduce){.cvd .skel,.cvdm .dot{animation:none}.cvd .card{transition:none}}';

  function render() {
    if (!S.host) return;
    if (!document.getElementById('cvd-css')) document.head.appendChild(el('style', { id: 'cvd-css', text: CSS }));
    var ae = document.activeElement, keepId = ae && S.host.contains(ae) ? ae.id : '';
    S.host.textContent = '';
    var page = el('div', { class: 'cvd' }); S.host.appendChild(page);
    var n = openCount();
    page.appendChild(el('div', { class: 'head' }, [
      el('div', null, [el('h1', { text: 'Caravan Deals' }), el('p', { class: 'lead', text: 'Student deals near ' + nearShort() + ': Caravan codes agreed with restaurants, student-ID discounts, and today’s offers from restaurants’ Instagram posts.' })]),
      el('button', { type: 'button', class: 'ghost wbtn', id: 'cvd-wallet-btn', 'aria-haspopup': 'dialog', onclick: function (e) { S.lastFocus = e.currentTarget; S.drawer = true; renderModal(); } },
        [el('span', { 'aria-hidden': 'true', text: '🎟️' }), 'My deals', n ? el('span', { class: 'badge', 'aria-label': n + ' ready to use', text: String(n) }) : null])]));

    // location + radius
    var loc = el('section', { class: 'loc', 'aria-label': 'Location and distance' }); page.appendChild(loc);
    var whereTxt = S.geo === 'device' ? 'Near you' : S.geo === 'place' && S.place ? 'Near ' + S.place.name : S.campus ? 'Near ' + S.campus.name : 'Pick your school in My profile, or choose a location';
    var subTxt = S.geo === 'locating' ? 'Finding you…' : S.geo === 'place' && S.place ? S.place.sub || '' : S.campus && S.geo !== 'device' ? S.campus.city + ', ' + S.campus.state : '';
    var away = S.geo === 'device' || S.geo === 'place';
    loc.appendChild(el('div', { class: 'locrow' }, [
      el('div', { class: 'where' }, [el('span', { 'aria-hidden': 'true', text: '📍' }), el('div', null, [el('b', { text: whereTxt }), subTxt ? el('div', { class: 'muted', role: S.geo === 'locating' ? 'status' : null, text: subTxt }) : null])]),
      el('div', { class: 'acts locacts' }, [
        el('button', { type: 'button', class: 'ghost', id: 'cvd-loc-change', 'aria-expanded': String(!!S.locOpen), 'aria-controls': 'cvd-loc-form', text: '✏️ Change location',
          onclick: function () { S.locOpen = !S.locOpen; S.locErr = ''; render(); if (S.locOpen) { var t = document.getElementById('cvd-loc-q'); if (t) t.focus(); } } }),
        away && (S.campus || S.geo === 'place') ? el('button', { type: 'button', class: 'ghost', id: 'cvd-loc-back', text: S.campus ? 'Back to ' + S.campus.short : 'Clear location', onclick: backToCampus }) : null,
        S.geo !== 'device' && geoAllowed() ? el('button', { type: 'button', class: 'ghost', id: 'cvd-loc-me', text: S.geo === 'locating' ? 'Locating…' : 'Use my location', onclick: locate }) : null])]));
    if (S.locOpen) loc.appendChild(locForm());
    if (S.geo === 'denied') loc.appendChild(el('p', { class: 'muted small', role: 'status', text: 'Location isn’t available, so distances are from ' + (S.campus ? 'campus' : 'the place you pick') + '.' }));
    var ri = Math.max(0, RADII.indexOf(S.radius));
    var slider = el('input', { type: 'range', id: 'cvd-radius', min: '0', max: String(RADII.length - 1), step: '1', value: String(ri), 'aria-valuetext': 'Within ' + S.radius + (S.radius === 1 ? ' mile' : ' miles'),
      oninput: function (e) { S.radius = RADII[+e.target.value]; try { localStorage.setItem('caravan.deals.radius', String(S.radius)); } catch (x) {} render(); } });
    loc.appendChild(el('div', { class: 'rad' }, [el('label', { for: 'cvd-radius', text: 'Within ' + S.radius + (S.radius === 1 ? ' mile' : ' miles') }), slider]));
    loc.appendChild(el('div', { class: 'ticks', 'aria-hidden': 'true' }, RADII.map(function (r) { return el('span', { text: r + ' mi' }); })));

    // filters + view toggle
    page.appendChild(el('div', { class: 'bar' }, [
      el('div', { class: 'pills', role: 'group', 'aria-label': 'Categories' }, [el('button', { type: 'button', class: 'pill', id: 'cvd-cat-all', 'aria-pressed': String(!S.cat), text: 'All', onclick: function () { S.cat = ''; render(); } })]
        .concat(CATS.map(function (c) { return el('button', { type: 'button', class: 'pill', id: 'cvd-cat-' + c.id, 'aria-pressed': String(S.cat === c.id), text: c.icon + ' ' + c.label, onclick: function () { S.cat = S.cat === c.id ? '' : c.id; render(); } }); }))),
      el('div', { class: 'seg', role: 'group', 'aria-label': 'View' }, ['grid', 'map'].map(function (v) {
        return el('button', { type: 'button', id: 'cvd-view-' + v, 'aria-pressed': String(S.view === v), text: v === 'grid' ? '▦ Cards' : '🗺 Map', onclick: function () { S.view = v; try { localStorage.setItem('caravan.deals.view', v); } catch (x) {} render(); } });
      }))]));

    if (S.msg) page.appendChild(el('div', { class: 'ok', role: 'status', text: S.msg }));
    if (S.err) page.appendChild(el('div', { class: 'bad', role: 'alert', text: S.err }));

    // results
    if (!S.loaded) page.appendChild(el('div', { class: 'grid', 'aria-busy': 'true', 'aria-label': 'Loading deals' }, [0, 1, 2].map(function () { return el('div', { class: 'skel' }); })));
    else if (S.loadErr && !S.sample) page.appendChild(el('div', { class: 'empty' }, [el('p', { text: S.loadErr })]));
    else {
      var list = visible(), all = S.sample ? sampleDeals() : S.deals.concat(S.listed).filter(live);
      if (S.sample) page.appendChild(el('div', { class: 'bad', role: 'status', text: 'You’re previewing made-up SAMPLE deals (only the Caravan team sees this). They aren’t real and can’t be redeemed.' }));
      if (!all.length) page.appendChild(emptyState());
      else if (!list.length) page.appendChild(el('div', { class: 'empty' }, [el('p', { text: 'No deals within ' + S.radius + (S.radius === 1 ? ' mile' : ' miles') + (S.cat ? ' in ' + catOf(S.cat).label : '') + '.' }),
        el('div', { class: 'acts' }, [S.radius < 10 ? el('button', { type: 'button', class: 'ghost', text: 'Look farther', onclick: function () { S.radius = RADII[Math.min(RADII.length - 1, RADII.indexOf(S.radius) + 1)]; render(); } }) : null,
          S.cat ? el('button', { type: 'button', class: 'ghost', text: 'All categories', onclick: function () { S.cat = ''; render(); } }) : null])]));
      else {
        page.appendChild(el('p', { class: 'muted small', role: 'status', text: list.length + (list.length === 1 ? ' deal' : ' deals') + ' within ' + S.radius + (S.radius === 1 ? ' mile' : ' miles') }));
        if (list.some(function (x) { return isAdult(x.d); })) page.appendChild(el('div', { class: 'empty', style: 'text-align:left', role: 'note' }, [el('b', { text: 'Bars and clubs: 21+ with ID' }), el('p', { style: 'margin:6px 0 0', text: 'In the US you must be 21 to drink, and bars and clubs check ID at the door. Bring your passport: many places don’t accept foreign ID cards or driver’s licenses. Keep an eye on your drink, and plan your ride home.' })]));
        page.appendChild(S.view === 'map' && S.center ? mapView(list) : el('div', { class: 'grid' }, list.map(function (x) { return dealCard(x); })));
      }
    }

    // suggest a place
    page.appendChild(ideaBox());
    if (S.canEdit && S.mode === 'db') {   // the Caravan team only (editors of this app); students never see these tools
      var tools = el('details', { class: 'teamwrap' }, [el('summary', { text: '🛡️ Caravan team tools · students don’t see this' }), teamPanel()]);
      if (S.teamOpen || S.form) tools.open = true;
      tools.addEventListener('toggle', function () { S.teamOpen = tools.open; });
      page.appendChild(tools);
    }
    if (keepId) { var k = document.getElementById(keepId); if (k) k.focus(); }
  }
  function emptyState() {
    return el('div', { class: 'empty' }, [
      el('h2', { text: S.geo === 'place' && S.place ? 'No deals near ' + S.place.short + ' yet' : 'Deals are coming to ' + (S.campus ? S.campus.short : 'your campus') }),
      el('p', { text: 'Caravan checks student discounts near every campus each week, and is asking restaurants for Caravan-only codes. Nothing here yet within this distance. Know a place students love? Suggest it below.' }),
      S.canEdit && S.mode === 'db' ? el('button', { type: 'button', class: 'ghost', text: 'Preview with sample deals (team only)', onclick: function () { S.sample = true; render(); } }) : null]);
  }
  function ideaBox() {
    if (!S.ideaOpen) return el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'ghost', id: 'cvd-idea-open', text: '💡 Suggest a restaurant for a student deal', onclick: function () { S.ideaOpen = true; render(); var t = document.getElementById('cvd-idea'); if (t) t.focus(); } }),
      S.sample ? el('button', { type: 'button', class: 'ghost', text: 'Hide sample deals', onclick: function () { S.sample = false; render(); } }) : null]);
    var t = el('input', { type: 'text', id: 'cvd-idea', maxlength: '300', placeholder: 'e.g. Rocky Mountain Pizza on 5th St. Everyone goes there after labs', value: S.idea });
    t.addEventListener('input', function (e) { S.idea = e.target.value; });
    return el('form', { onsubmit: sendIdea }, [el('label', { class: 'field', for: 'cvd-idea' }, ['Which restaurant should Caravan ask for a student deal?', t]),
      el('div', { class: 'acts' }, [el('button', { type: 'submit', class: 'btn', text: 'Send suggestion' }), el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: function () { S.ideaOpen = false; render(); } })])]);
  }
  // Preview stand-in for the restaurant staff page (redeem.html on the website): the team types or pastes a student's code.
  function scannerBox() {
    var inp = el('input', { type: 'text', placeholder: 'CRV-XXXX-XXXX', 'aria-label': 'Student code', style: 'max-width:220px' }), out = el('p', { class: 'muted small', role: 'status', text: S.scanMsg || '' });
    function say(t) { S.scanMsg = t; out.textContent = t; }
    function go(e) {
      e.preventDefault(); var code = (/(CRV-[A-Z0-9]{4}-[A-Z0-9]{4})/i.exec(inp.value) || [])[1]; if (!code) { say('Type the code shown under the QR.'); return; }
      code = code.toUpperCase(); say('Checking…');
      S.db.collection('dealwallet').get().then(function (snap) {
        var hit = null; snap.docs.forEach(function (doc) { var cl = (doc.data() || {}).claims || {}; Object.keys(cl).forEach(function (k) { if (cl[k] && cl[k].code === code) hit = { doc: doc, key: k, c: cl[k] }; }); });
        if (!hit) { say('✗ No student has that code.'); return; }
        var c = hit.c, mins = (c.snap || {}).minutes || 0;
        if (c.usedAt) { say('✗ Already used ' + new Date(c.usedAt).toLocaleString()); return; }
        if (mins > 0 && (!c.startedAt || Date.now() > Date.parse(c.startedAt) + mins * 60000)) { say(c.startedAt ? '✗ This code expired. The student can start a new one.' : '✗ The student hasn’t started this code yet.'); return; }
        var all = Object.assign({}, (hit.doc.data() || {}).claims); all[hit.key] = Object.assign({}, c, { usedAt: new Date().toISOString(), scanned: true });
        return S.db.doc('dealwallet/' + hit.doc.id).set({ claims: all, updated: new Date().toISOString() }).then(function () { say('✓ Applied: ' + ((c.snap || {}).title || 'deal') + '. The student’s screen now shows Used.'); inp.value = ''; });
      }).catch(function () { say('Couldn’t check that code.'); });
    }
    return el('form', { onsubmit: go, style: 'display:flex;flex-direction:column;gap:6px;margin-top:10px' }, [el('b', { text: 'Restaurant staff check (test here)' }),
      el('span', { class: 'muted small', text: 'On the website, each partner restaurant gets its own staff link (redeem.html) that scans the QR with the phone camera.' }),
      el('div', { class: 'acts' }, [inp, el('button', { type: 'submit', class: 'btn', text: 'Apply code' })]), out]);
  }
  function teamPanel() {
    var box = el('section', { class: 'team', 'aria-labelledby': 'cvd-team-h' }, [el('h2', { id: 'cvd-team-h', text: 'Caravan team: deals' }),
      el('p', { class: 'muted small', text: 'Only add a deal the restaurant has agreed to. Students see it within the distance they pick from their campus.' })]);
    if (!S.form) {
      box.appendChild(el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'btn', id: 'cvd-add', text: '+ Add a deal', onclick: function () { S.form = blankForm(); S.err = ''; S.msg = ''; render(); var t = document.getElementById('cvd-f-rest'); if (t) t.focus(); } }),
        !S.deals.length ? el('button', { type: 'button', class: 'ghost', text: S.sample ? 'Hide sample deals' : 'Preview with sample deals', onclick: function () { S.sample = !S.sample; render(); } }) : null]));
      if (S.deals.length) box.appendChild(el('ul', { class: 'tlist' }, S.deals.map(function (d) {
        return el('li', null, [el('span', null, [el('b', { text: d.restaurant }), ' · ' + d.title + (d.active ? '' : ' (paused)') + (d.until && d.until < today() ? ' (ended)' : '')]),
          el('span', { class: 'acts' }, [el('button', { type: 'button', class: 'ghost', text: 'Edit', onclick: function () { editDeal(d); } }),
            el('button', { type: 'button', class: 'ghost', text: d.active ? 'Pause' : 'Resume', onclick: function () { setActive(d, !d.active); } }),
            el('button', { type: 'button', class: 'ghost', text: 'Delete', onclick: function () { removeDeal(d); } })])]);
      })));
      box.appendChild(scannerBox());
      return box;
    }
    var f = S.form;
    function inp(id, label, key, type, ph) { var i = el(type === 'area' ? 'textarea' : 'input', { id: id, type: type === 'area' ? null : type, value: f[key], placeholder: ph || '' }); i.addEventListener('input', function (e) { f[key] = e.target.value; }); return el('label', { class: 'field', for: id }, [label, i]); }
    var per = el('select', { id: 'cvd-f-per' }, [['once', 'Once per student'], ['daily', 'Once a day'], ['unlimited', 'Any time (e.g. show student ID)']].map(function (o) { var op = el('option', { value: o[0], text: o[1] }); if (f.per === o[0]) op.selected = true; return op; }));
    per.addEventListener('change', function (e) { f.per = e.target.value; });
    box.appendChild(el('form', { onsubmit: saveDeal }, [
      el('div', { class: 'two' }, [inp('cvd-f-rest', 'Restaurant', 'restaurant', 'text', 'e.g. Rocky Mountain Pizza'), inp('cvd-f-title', 'The deal', 'title', 'text', 'e.g. 15% off with a Caravan code')]),
      inp('cvd-f-where', 'Location: Google Maps link or coordinates', 'where', 'text', 'Paste the restaurant’s Google Maps link, or 33.7766, -84.3897'),
      el('div', { class: 'two' }, [inp('cvd-f-addr', 'Address (shown to students)', 'address', 'text', '1005 Hemphill Ave NW'), inp('cvd-f-url', 'Restaurant website (optional)', 'url', 'url', 'https://')]),
      el('fieldset', { style: 'border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:6px' }, [el('legend', { class: 'field', text: 'Categories' }),
        el('div', { class: 'pills' }, CATS.map(function (c) { var on = f.cats.indexOf(c.id) >= 0; return el('button', { type: 'button', class: 'pill', 'aria-pressed': String(on), text: c.icon + ' ' + c.label, onclick: function () { if (on) f.cats.splice(f.cats.indexOf(c.id), 1); else f.cats.push(c.id); render(); } }); }))]),
      inp('cvd-f-det', 'Details (optional)', 'details', 'area', 'What’s included, hours it works, etc.'),
      el('div', { class: 'two' }, [inp('cvd-f-code', 'Restaurant’s own code (optional)', 'code', 'text', 'e.g. STUDENT15'), inp('cvd-f-until', 'Valid until (optional)', 'until', 'date')]),
      el('div', { class: 'two' }, [inp('cvd-f-min', 'Minutes the code stays live after “start” (0 = no timer)', 'minutes', 'number'), el('label', { class: 'field', for: 'cvd-f-per' }, ['How often a student can use it', per])]),
      inp('cvd-f-terms', 'Terms students see', 'terms', 'area'),
      el('label', { class: 'field', style: 'flex-direction:row;align-items:center;gap:10px' }, [el('input', { type: 'checkbox', checked: f.staffScan ? true : null, onchange: function (e) { f.staffScan = e.target.checked; } }), 'Restaurant staff scan the student’s QR to apply it (students can’t mark it used themselves)']),
      el('div', { class: 'acts' }, [el('button', { type: 'submit', class: 'btn', text: S.busy ? 'Saving…' : (f.id ? 'Save changes' : 'Publish deal') }), el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: function () { S.form = null; S.err = ''; render(); } })])]));
    return box;
  }

  // ---------- redemption modal + My deals drawer ----------
  function openModal(d, from) { S.lastFocus = from || null; S.modal = { deal: d }; S.err = ''; renderModal(); }
  function closeModal() { S.modal = null; S.drawer = false; renderModal(); render(); if (S.lastFocus && document.body.contains(S.lastFocus)) S.lastFocus.focus(); else { var b = document.getElementById('cvd-wallet-btn'); if (b) b.focus(); } }
  function qrSvg(text) {
    if (typeof window.qrcode !== 'function') return el('div', { class: 'muted', text: 'QR code unavailable' });
    var q = window.qrcode(0, 'M'); q.addData(String(text).replace(/[^A-Z0-9|:-]/gi, '')); q.make();
    var n = q.getModuleCount(), m = 2, size = n + m * 2, path = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) path += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
    return sv('svg', { viewBox: '0 0 ' + size + ' ' + size, role: 'img', 'aria-label': 'QR code for your deal code', 'shape-rendering': 'crispEdges' }, [sv('rect', { width: size, height: size, fill: '#fff' }), sv('path', { d: path, fill: '#1E293B' })]);
  }
  function renderModal() {
    if (!S.modalHost) { S.modalHost = el('div', { id: 'cvd-modal-host' }); document.body.appendChild(S.modalHost); }
    S.modalHost.textContent = '';
    clearInterval(S.timer); S.timer = null;
    if (!S.modal && !S.drawer) { document.removeEventListener('keydown', onKey); return; }
    document.addEventListener('keydown', onKey);
    var wrap = el('div', { class: 'cvdm' + (S.drawer && !S.modal ? ' drawer' : ''), onclick: function (e) { if (e.target === wrap) closeModal(); } });
    var box = el('div', { class: 'box', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cvd-m-h' });
    wrap.appendChild(box); S.modalHost.appendChild(wrap);
    box.appendChild(el('button', { type: 'button', class: 'x', 'aria-label': 'Close', text: '✕', onclick: closeModal }));
    if (S.modal) modalBody(box); else drawerBody(box);
    if (S.err) box.appendChild(el('div', { class: 'bad', role: 'alert', style: 'padding:8px 12px;border-radius:12px;background:#FEF2F2;color:#991B1B;font-size:13.5px', text: S.err }));
    var first = box.querySelector('.btn') || box.querySelector('button'); if (first) first.focus();
    S.timer = setInterval(tick, 1000); tick();
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); if (S.modal && S.drawer) { S.modal = null; renderModal(); } else closeModal(); return; }
    if (e.key !== 'Tab' || !S.modalHost) return;
    var f = S.modalHost.querySelectorAll('button:not([disabled]),a[href],input,select,textarea'); if (!f.length) return;
    var a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function tick() {
    if (!S.modalHost) return;
    S.modalHost.querySelectorAll('[data-clock]').forEach(function (n) { n.textContent = 'Live · ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }); });
    var expired = false;
    S.modalHost.querySelectorAll('[data-left]').forEach(function (n) {
      var c = S.wallet[n.getAttribute('data-left')]; if (!c) return; var ms = left(c), t = Math.ceil(ms / 1000);
      n.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
      var bar = n.parentNode.querySelector('.prog i'); if (bar) bar.style.width = (100 * ms / (c.snap.minutes * 60000)) + '%';
      if (ms <= 0) expired = true;
    });
    if (expired) { render(); renderModal(); }
  }
  function modalBody(box) {
    var d = S.modal.deal, c = claimFor(d.id), st = status(c), mi = S.center ? miles(S.center, d) : null;
    box.appendChild(el('div', null, [el('div', { class: 'muted', text: [d.restaurant, mi != null ? fmtMi(mi) : '', d.address].filter(Boolean).join(' · ') }), el('h2', { id: 'cvd-m-h', text: d.title })]));
    if (d.sample) box.appendChild(el('div', { class: 'samp', text: 'SAMPLE ONLY · not a real offer · can’t be redeemed' }));
    if (d.kind === 'listed') { listedBody(box, d, c); return; }
    if (d.kind === 'instagram') { igBody(box, d, c); return; }
    if (!d.sample && d.exclusive && !S.verified && !(c && (st === 'active' || st === 'used'))) {
      box.appendChild(el('div', { class: 'ticket', style: 'align-items:stretch' }, [el('div', { class: 'st active', text: '🔒 Caravan exclusive' }),
        el('p', { text: 'Caravan codes are only for students who confirmed their school .edu email, so each code goes to a real student.' }),
        el('p', { class: 'muted', text: 'Confirm your school email on My profile (it takes a minute), then come back to redeem.' })]));
      if (d.details) box.appendChild(el('p', { class: 'muted', text: d.details }));
      return;
    }
    if (st === 'active' && c) {
      var ticket = el('div', { class: 'ticket' }, [
        el('div', { class: 'liveclock' }, [el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', { 'data-clock': '1', text: 'Live' })]),
        el('div', { class: 'qr' }, [qrSvg('CARAVAN|' + c.code + (c.snap.code ? '|' + c.snap.code : ''))]),
        el('div', { class: 'code', 'aria-label': 'Your code ' + c.code.split('').join(' '), text: c.code }),
        c.snap.code ? el('div', { class: 'pcode' }, ['Restaurant code: ', el('b', { text: c.snap.code })]) : null,
        c.snap.minutes > 0 ? el('div', { style: 'width:100%;display:flex;flex-direction:column;align-items:center;gap:6px' }, [el('span', { class: 'muted', text: 'Time left to show the cashier' }), el('span', { class: 'count', 'data-left': d.id, role: 'timer', 'aria-live': 'off', text: '' }), el('div', { class: 'prog' }, [el('i')])]) : el('span', { class: 'muted', text: perText(c.snap) })]);
      box.appendChild(ticket);
      if (c.snap.staffScan) { box.appendChild(el('p', { class: 'ok', role: 'status', text: 'Show this screen to the staff. They scan the QR with Caravan’s staff page, and it turns to Used here automatically.' })); watchClaim(c); }
      else box.appendChild(el('button', { type: 'button', class: 'btn', text: 'The cashier applied it · Mark as used', onclick: function () { useUp(c); } }));
    } else if (st === 'used' || st === 'expired') {
      var t2 = el('div', { class: 'ticket done' }, [el('div', { class: 'stamp', text: st === 'used' ? 'Used ' + new Date(c.usedAt).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'Code expired' }), el('div', { class: 'code', text: c.code })]);
      box.appendChild(t2);
      box.appendChild(el('p', { class: 'muted', text: canClaimAgain(d, c) ? 'You can use this deal again. Start a new code when you’re at the counter.' : d.per === 'once' ? 'This deal was one per student.' : 'You can use this deal again tomorrow.' }));
      if (canClaimAgain(d, c)) box.appendChild(el('button', { type: 'button', class: 'btn', text: 'Get a new code', onclick: function () { claim(d).then(function (n) { if (n) renderModal(); }); } }));
    } else {
      box.appendChild(el('ol', null, [
        el('li', { text: d.minutes > 0 ? 'Order at ' + d.restaurant + '. Wait until you’re at the counter or the cashier asks.' : 'Order at ' + d.restaurant + '.' }),
        el('li', { text: d.minutes > 0 ? 'Tap “Start my code”. Your code and QR stay live for ' + d.minutes + ' minutes, with a live clock so the cashier knows it isn’t a screenshot.' : 'Show your code and QR to the cashier before you pay.' }),
        el('li', { text: d.staffScan ? 'Show the screen before you pay. The staff scan your QR code to apply it.' : 'Show the screen before you pay. When the cashier has applied it, tap “Mark as used”.' })]));
      if (d.minutes > 0) box.appendChild(el('button', { type: 'button', class: 'btn', disabled: d.sample || false, text: d.sample ? 'Sample deal' : 'I’m at the counter · Start my ' + d.minutes + '-minute code',
        onclick: function () { claim(d).then(function (n) { if (n) start(n); }); } }));
      else box.appendChild(el('button', { type: 'button', class: 'btn', disabled: d.sample || false, text: 'Show my code', onclick: function () { claim(d).then(function (n) { if (n) renderModal(); }); } }));
    }
    var wallet = el('div', { class: 'wallet' });
    if (c && (st === 'ready' || st === 'active')) wallet.appendChild(el('div', { class: 'ok', text: '✓ Saved in your Caravan wallet (My deals). Open it from the Deals tab while you’re in line.' }));
    else if (!d.sample && (!c || canClaimAgain(d, c))) wallet.appendChild(el('button', { type: 'button', class: 'ghost', text: '🎟️ Save to Caravan wallet', onclick: function () { claim(d).then(function (n) { if (n) renderModal(); }); } }));
    wallet.appendChild(el('span', { text: 'Apple Wallet and Google Wallet passes aren’t available yet. Your code is always in My deals.' }));
    box.appendChild(wallet);
    box.appendChild(el('div', { class: 'terms' }, [el('b', { text: 'Terms. ' }), (c ? c.snap.terms : d.terms) || 'One per student. Not valid with other offers.', d.until ? ' ' + untilText(d) + '.' : '', ' ' + perText(d) + '.']));
    box.appendChild(el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, [el('a', { class: 'ghost', style: 'display:inline-flex;align-items:center;text-decoration:none', href: mapsLink(d), target: '_blank', rel: 'noopener noreferrer', text: 'Directions ↗' }),
      d.url ? el('a', { class: 'ghost', style: 'display:inline-flex;align-items:center;text-decoration:none', href: d.url, target: '_blank', rel: 'noopener noreferrer', text: 'Restaurant website ↗' }) : null,
      S.drawer ? el('button', { type: 'button', class: 'ghost', text: '← My deals', onclick: function () { S.modal = null; renderModal(); } }) : null]));
  }
  function igBody(box, d, c) {
    if (d.thumb) box.appendChild(el('img', { src: d.thumb, alt: 'Instagram post from @' + d.ig, referrerpolicy: 'no-referrer', style: 'width:100%;max-height:320px;object-fit:cover;border-radius:14px', onerror: function (e) { e.target.remove(); } }));
    box.appendChild(el('div', { class: 'ticket', style: 'border-color:#FBCFE8;align-items:stretch' }, [
      el('div', { class: 'st active', text: '📸 Today’s offer from @' + d.ig }),
      el('p', { text: d.how || 'Mention the post when you order.' }),
      d.details ? el('p', { class: 'muted', text: d.details }) : null]));
    box.appendChild(el('ol', null, [el('li', { text: 'Open the post to check the details and times.' }), el('li', { text: 'Go to ' + d.restaurant + (d.address ? ' (' + d.address + ')' : '') + ' and ' + (d.how ? d.how.charAt(0).toLowerCase() + d.how.slice(1) : 'mention the post') + '.' }),
      el('li', { text: 'This is the restaurant’s own offer, so they set the rules. Caravan read it from their Instagram today.' })]));
    var wallet = el('div', { class: 'wallet' });
    if (c && status(c) === 'ready') wallet.appendChild(el('div', { class: 'ok', text: '✓ Saved in My deals' }));
    else wallet.appendChild(el('button', { type: 'button', class: 'ghost', text: '🎟️ Save to My deals', onclick: function () { claim(d).then(function (n) { if (n) renderModal(); }); } }));
    box.appendChild(wallet);
    box.appendChild(el('div', { class: 'terms' }, [el('b', { text: 'Where this comes from. ' }), 'A public post by @' + d.ig + ' on Instagram, read by Caravan ' + (d.checked ? checkedText(d) : 'today') + '. Not a Caravan offer.']));
    box.appendChild(el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, [
      d.source ? el('a', { class: 'btn', style: 'display:inline-flex;align-items:center;text-decoration:none', href: d.source, target: '_blank', rel: 'noopener noreferrer', text: 'See the Instagram post ↗' }) : null,
      el('a', { class: 'ghost', style: 'display:inline-flex;align-items:center;text-decoration:none', href: mapsLink(d), target: '_blank', rel: 'noopener noreferrer', text: 'Directions ↗' }),
      S.drawer ? el('button', { type: 'button', class: 'ghost', text: '← My deals', onclick: function () { S.modal = null; renderModal(); } }) : null]));
  }
  // Staff-scanned codes: the restaurant marks them used; keep checking while the code is on screen (website). The preview
  // gets the change through the wallet document's live updates.
  var watching = null;
  function watchClaim(c) {
    if (S.mode !== 'sb' || watching) return;
    watching = setInterval(function () {
      var cur = S.wallet[c.deal];
      if (!S.modalHost || !cur || status(cur) !== 'active') { clearInterval(watching); watching = null; return; }
      auth().rpc('my_deal_claims').then(function (q) {
        if (q.error) return;
        var row = (q.data || []).filter(function (r) { return r.id === c.id; })[0], nc = sbClaim(row);
        if (nc && nc.usedAt) { S.wallet[c.deal] = nc; S.msg = 'Applied by ' + (nc.snap.restaurant || 'the restaurant') + '. Enjoy!'; clearInterval(watching); watching = null; render(); renderModal(); }
      });
    }, 4000);
  }
  // A listed offer redeemed through an app (e.g. a district member-perks app the school belongs to) rather than a student ID.
  function viaApp(d) { return /\bapp\b/i.test(d.how || '') && !/student id|campus card/i.test(d.how || ''); }
  function listedBody(box, d, c) {
    box.appendChild(el('div', { class: 'ticket', style: 'border-color:#A7F3D0;align-items:stretch' }, [
      el('div', { class: 'st active', text: viaApp(d) ? '📲 Show the app offer' : '🎓 Show your student ID' }),
      el('p', { text: d.how || 'Show your student ID (your campus card) when you order, before you pay.' }),
      d.details ? el('p', { class: 'muted', text: d.details }) : null]));
    box.appendChild(el('ol', null, [el('li', { text: 'Go to ' + d.restaurant + (d.address ? ' (' + d.address + ')' : '') + '.' }), el('li', { text: viaApp(d) ? 'Before you pay, show the offer in the app (the steps are above).' : 'Tell the cashier you’re a student and show your student ID before you pay.' }),
      el('li', { text: 'This is the restaurant’s own discount, so they decide the details. If it’s changed, tell us with “Suggest a restaurant”.' })]));
    var wallet = el('div', { class: 'wallet' });
    if (c && status(c) === 'ready') wallet.appendChild(el('div', { class: 'ok', text: '✓ Saved in My deals' }));
    else wallet.appendChild(el('button', { type: 'button', class: 'ghost', text: '🎟️ Save to My deals', onclick: function () { claim(d).then(function (n) { if (n) renderModal(); }); } }));
    box.appendChild(wallet);
    box.appendChild(el('div', { class: 'terms' }, [el('b', { text: 'Where this comes from. ' }), 'Listed ' + (d.sourceName ? 'by ' + d.sourceName : 'publicly') + (d.checked ? '; Caravan ' + checkedText(d) : '') + '. Not a Caravan offer: the restaurant sets it and can change it.', d.until ? ' ' + untilText(d) + '.' : '']));
    box.appendChild(el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, [
      d.source ? el('a', { class: 'ghost', style: 'display:inline-flex;align-items:center;text-decoration:none', href: d.source, target: '_blank', rel: 'noopener noreferrer', text: 'See the source ↗' }) : null,
      el('a', { class: 'ghost', style: 'display:inline-flex;align-items:center;text-decoration:none', href: mapsLink(d), target: '_blank', rel: 'noopener noreferrer', text: 'Directions ↗' }),
      S.drawer ? el('button', { type: 'button', class: 'ghost', text: '← My deals', onclick: function () { S.modal = null; renderModal(); } }) : null]));
  }
  function drawerBody(box) {
    box.appendChild(el('h2', { id: 'cvd-m-h', text: 'My deals' }));
    var list = walletList();
    if (!S.sbIn) { box.appendChild(el('p', { class: 'muted', text: 'Log in to save deals and keep your codes here.' })); return; }
    if (!list.length) { box.appendChild(el('p', { class: 'muted', text: 'Deals you save or redeem show up here, so your code is one tap away when you’re in line.' })); return; }
    var labels = { active: 'Ready to show', ready: 'Saved', used: 'Used', expired: 'Expired' };
    box.appendChild(el('ul', { class: 'wl' }, list.slice(0, 30).map(function (c) {
      var st = status(c), d = Object.assign({}, c.snap, { id: c.deal });
      var cur = null; S.deals.concat(S.listed).forEach(function (x) { if (x.id === c.deal) cur = x; });
      return el('li', null, [el('span', { class: 'st ' + st, text: labels[st] }), el('b', { text: c.snap.restaurant }), el('span', { text: c.snap.title }),
        st === 'active' && c.snap.minutes > 0 ? el('span', { class: 'muted' }, ['Code live: ', el('span', { 'data-left': c.deal, text: '' })]) : null,
        st === 'ready' || st === 'active' ? el('button', { type: 'button', class: 'btn', text: isSaved(c.snap) ? 'How to get it' : st === 'active' ? 'Show my code' : 'Use it now', onclick: function () { S.modal = { deal: cur || normDeal(d, c.deal) }; renderModal(); } })
          : el('span', { class: 'muted', text: (st === 'used' ? 'Used ' : 'Expired ') + new Date(c.usedAt || c.startedAt).toLocaleDateString([], { month: 'short', day: 'numeric' }) })]);
    })));
  }

  // ---------- location ----------
  function geoAllowed() {
    if (!navigator.geolocation) return false;
    try { var fp = document.permissionsPolicy || document.featurePolicy; if (fp && fp.allowsFeature && !fp.allowsFeature('geolocation')) return false; } catch (e) {}
    return true;
  }
  function locate() {
    S.geo = 'locating'; S.locOpen = false; render();
    navigator.geolocation.getCurrentPosition(function (p) { forgetPlace(); S.center = { lat: p.coords.latitude, lon: p.coords.longitude }; S.geo = 'device'; S.sel = ''; render(); },
      function () { forgetPlace(); S.center = S.campus ? { lat: S.campus.lat, lon: S.campus.lon } : null; S.geo = 'denied'; render(); }, { timeout: 10000, maximumAge: 300000 });
  }
  // Searching somewhere else: one of Caravan's campuses (instant) or any U.S. place (OpenStreetMap). Remembered for this tab only.
  function nearShort() { return S.geo === 'device' ? 'you' : S.geo === 'place' && S.place ? S.place.short : S.campus ? S.campus.short : 'your campus'; }
  function forgetPlace() { S.place = null; try { sessionStorage.removeItem('caravan.deals.place'); } catch (e) {} }
  function setPlace(p) {
    S.place = p; S.geo = 'place'; S.center = { lat: p.lat, lon: p.lon }; S.locOpen = false; S.locErr = ''; S.locQ = ''; S.sel = '';
    try { sessionStorage.setItem('caravan.deals.place', JSON.stringify(p)); } catch (e) {}
    S.msg = 'Showing deals near ' + p.name + '.'; S.err = ''; render();
    var b = document.getElementById('cvd-loc-change'); if (b) b.focus();
  }
  function backToCampus() { forgetPlace(); S.geo = ''; S.sel = ''; S.msg = ''; S.center = S.campus ? { lat: S.campus.lat, lon: S.campus.lon } : null; render(); var b = document.getElementById('cvd-loc-change'); if (b) b.focus(); }
  function campusMatch(q) {
    var c = campusFor(q); if (c) return c;
    var n = norm(q); if (n.length < 3) return null;
    var hits = CAMPUS.filter(function (x) { return x[4].some(function (nm) { return norm(nm).indexOf(n) >= 0; }); });
    return hits.length === 1 ? hits[0] : null;
  }
  function findPlace(e) {
    e.preventDefault(); if (S.locBusy) return;
    var q = S.locQ.trim();
    if (q.length < 2) { S.locErr = 'Type a campus, city, neighborhood or address.'; render(); return; }
    var c = campusMatch(q);
    if (c) { setPlace({ lat: c[0], lon: c[1], name: c[4][0], short: shortName(c[4][0], c), sub: c[2] + ', ' + c[3] }); return; }
    S.locBusy = true; S.locErr = ''; render();
    fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q=' + encodeURIComponent(q.slice(0, 120)), { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('http')); })
      .then(function (a) {
        S.locBusy = false; var h = Array.isArray(a) && a[0];
        if (!h || !isFinite(+h.lat) || !isFinite(+h.lon)) { S.locErr = 'Couldn’t find “' + q + '”. Try a city, a neighborhood with its city, or a full address.'; render(); return; }
        var parts = String(h.display_name || q).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        var short = String(h.name || parts[0] || q).slice(0, 60), rest = parts.filter(function (x) { return x !== short && !/^\d{5}(-\d{4})?$/.test(x) && x !== 'United States'; });
        setPlace({ lat: +h.lat, lon: +h.lon, name: short + (rest[0] ? ', ' + rest[0] : ''), short: short, sub: rest.slice(1, 3).join(', ').slice(0, 80) });
      })
      .catch(function () { S.locBusy = false; S.locErr = 'Couldn’t look that place up right now. Pick a campus from the list, or try again in a moment.'; render(); });
  }
  function locForm() {
    var inp = el('input', { type: 'text', id: 'cvd-loc-q', list: 'cvd-loc-list', autocomplete: 'off', maxlength: '120', placeholder: 'e.g. UCLA, Midtown Atlanta, or 75 5th St NW, Atlanta', value: S.locQ });
    inp.addEventListener('input', function (e) { S.locQ = e.target.value; });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); S.locOpen = false; S.locErr = ''; render(); var b = document.getElementById('cvd-loc-change'); if (b) b.focus(); } });
    return el('form', { id: 'cvd-loc-form', class: 'locform', role: 'search', onsubmit: findPlace }, [
      el('label', { class: 'field', for: 'cvd-loc-q' }, ['Find deals near…', inp]),
      el('datalist', { id: 'cvd-loc-list' }, CAMPUS.map(function (c) { return el('option', { value: c[4][0] }); })),
      el('div', { class: 'acts' }, [el('button', { type: 'submit', class: 'btn', disabled: S.locBusy || false, text: S.locBusy ? 'Finding…' : 'Show deals here' }),
        el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: function () { S.locOpen = false; S.locErr = ''; render(); var b = document.getElementById('cvd-loc-change'); if (b) b.focus(); } })]),
      S.locErr ? el('p', { class: 'bad', role: 'alert', text: S.locErr }) : el('p', { class: 'muted small', text: 'Pick one of Caravan’s campuses from the list, or type any U.S. city, neighborhood or address.' })]);
  }
  function setSchool(name) {
    S.school = name; var c = campusFor(name);
    S.campus = c ? { lat: c[0], lon: c[1], city: c[2], state: c[3], name: name, short: shortName(name, c) } : null;
    if (S.geo !== 'device' && S.geo !== 'place') S.center = S.campus ? { lat: S.campus.lat, lon: S.campus.lon } : null;
  }
  function shortName(name, c) { var best = name; c[4].forEach(function (n) { if (n.length >= 4 && n.length < best.length && /[A-Z]/.test(n)) best = n; }); return best; }

  // ---------- mount ----------
  function attach() {
    var root = document.getElementById('caravan-deals-root');
    if (!root) { if (S.root) { S.root = null; } return; }
    if (!S.host) S.host = document.createElement('div');
    var sch = root.getAttribute('data-school') || '';
    var ver = root.getAttribute('data-verified') === '1'; if (ver !== S.verified) { S.verified = ver; if (S.root === root) render(); }
    if (root !== S.root) { S.root = root; setSchool(sch); if (!S.loaded && !S.mode) connect(); render(); }
    else if (sch !== S.school) { setSchool(sch); render(); }
    if (S.host.parentNode !== root) root.appendChild(S.host);
  }
  function boot() { attach(); new MutationObserver(attach).observe(document.body, { childList: true, subtree: true }); }
  window.CaravanDeals = { refresh: connect, _debug: { campusFor: campusFor, miles: miles, parseWhere: parseWhere, status: status } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
