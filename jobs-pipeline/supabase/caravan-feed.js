/* Caravan Feed tab: popular YouTube Shorts, Instagram posts and reels, student picks and headlines,
   matched to the student's home country, school and interests.
   Mounts into #caravan-feed-root (data-country, data-school, data-hobbies, data-major, data-segment).
   - Shorts / Instagram / headlines come from Caravan's "feed" server function (official YouTube Data API,
     Meta's Instagram API, public RSS). Nothing is scraped. Without it (e.g. the claude.ai preview) the tab shows
     a saved snapshot of headlines and explains what turns on when the APIs are connected.
   - Student picks: students share Instagram and YouTube Shorts links (feed.sql); others like them.
   Players: YouTube's own embed (youtube-nocookie.com, loaded only when you press play) and Instagram's official embed.
   Search (2026-10-29): the Feed's search bar asks the feed function for YouTube + Instagram content on the words typed
   (Enter, or a pause after 3+ letters), and topics the student asks about in Ask Caravan become "Because you asked about…"
   content. Only a few keywords from each question are kept (this browser, caravan.feed.asked) and sent; never the question.
   All text is set with textContent. */
(function () {
  'use strict';
  var COUNTRY = {"Afghanistan":["AF","asia"],"Albania":["AL","europe"],"Algeria":["DZ","africa"],"Andorra":["AD","europe"],"Angola":["AO","africa"],"Antigua and Barbuda":["AG","latin_america"],"Argentina":["AR","latin_america"],"Armenia":["AM","europe"],"Australia":["AU","australia"],"Austria":["AT","europe"],"Azerbaijan":["AZ","europe"],"Bahamas":["BS","latin_america"],"Bahrain":["BH","middle_east"],"Bangladesh":["BD","asia"],"Barbados":["BB","latin_america"],"Belarus":["BY","europe"],"Belgium":["BE","europe"],"Belize":["BZ","latin_america"],"Benin":["BJ","africa"],"Bhutan":["BT","asia"],"Bolivia":["BO","latin_america"],"Bosnia and Herzegovina":["BA","europe"],"Botswana":["BW","africa"],"Brazil":["BR","latin_america"],"Brunei":["BN","asia"],"Bulgaria":["BG","europe"],"Burkina Faso":["BF","africa"],"Burundi":["BI","africa"],"Cabo Verde":["CV","africa"],"Cambodia":["KH","asia"],"Cameroon":["CM","africa"],"Canada":["CA","us_and_canada"],"Central African Republic":["CF","africa"],"Chad":["TD","africa"],"Chile":["CL","latin_america"],"China":["CN","asia"],"Colombia":["CO","latin_america"],"Comoros":["KM","africa"],"Congo":["CG","africa"],"Costa Rica":["CR","latin_america"],"Croatia":["HR","europe"],"Cuba":["CU","latin_america"],"Cyprus":["CY","europe"],"Czechia":["CZ","europe"],"Democratic Republic of the Congo":["CD","africa"],"Denmark":["DK","europe"],"Djibouti":["DJ","africa"],"Dominica":["DM","latin_america"],"Dominican Republic":["DO","latin_america"],"Ecuador":["EC","latin_america"],"Egypt":["EG","middle_east"],"El Salvador":["SV","latin_america"],"Equatorial Guinea":["GQ","africa"],"Eritrea":["ER","africa"],"Estonia":["EE","europe"],"Eswatini":["SZ","africa"],"Ethiopia":["ET","africa"],"Fiji":["FJ","australia"],"Finland":["FI","europe"],"France":["FR","europe"],"Gabon":["GA","africa"],"Gambia":["GM","africa"],"Georgia":["GE","europe"],"Germany":["DE","europe"],"Ghana":["GH","africa"],"Greece":["GR","europe"],"Grenada":["GD","latin_america"],"Guatemala":["GT","latin_america"],"Guinea":["GN","africa"],"Guinea-Bissau":["GW","africa"],"Guyana":["GY","latin_america"],"Haiti":["HT","latin_america"],"Honduras":["HN","latin_america"],"Hong Kong":["HK","asia"],"Hungary":["HU","europe"],"Iceland":["IS","europe"],"India":["IN","asia"],"Indonesia":["ID","asia"],"Iran":["IR","middle_east"],"Iraq":["IQ","middle_east"],"Ireland":["IE","europe"],"Israel":["IL","middle_east"],"Italy":["IT","europe"],"Jamaica":["JM","latin_america"],"Japan":["JP","asia"],"Jordan":["JO","middle_east"],"Kazakhstan":["KZ","asia"],"Kenya":["KE","africa"],"Kiribati":["KI","australia"],"Kosovo":["XK","europe"],"Kuwait":["KW","middle_east"],"Kyrgyzstan":["KG","asia"],"Laos":["LA","asia"],"Latvia":["LV","europe"],"Lebanon":["LB","middle_east"],"Lesotho":["LS","africa"],"Liberia":["LR","africa"],"Libya":["LY","africa"],"Liechtenstein":["LI","europe"],"Lithuania":["LT","europe"],"Luxembourg":["LU","europe"],"Macau":["MO","asia"],"Madagascar":["MG","africa"],"Malawi":["MW","africa"],"Malaysia":["MY","asia"],"Maldives":["MV","asia"],"Mali":["ML","africa"],"Malta":["MT","europe"],"Marshall Islands":["MH","australia"],"Mauritania":["MR","africa"],"Mauritius":["MU","africa"],"Mexico":["MX","latin_america"],"Micronesia":["FM","australia"],"Moldova":["MD","europe"],"Monaco":["MC","europe"],"Mongolia":["MN","asia"],"Montenegro":["ME","europe"],"Morocco":["MA","africa"],"Mozambique":["MZ","africa"],"Myanmar":["MM","asia"],"Namibia":["NA","africa"],"Nauru":["NR","australia"],"Nepal":["NP","asia"],"Netherlands":["NL","europe"],"New Zealand":["NZ","australia"],"Nicaragua":["NI","latin_america"],"Niger":["NE","africa"],"Nigeria":["NG","africa"],"North Korea":["KP","asia"],"North Macedonia":["MK","europe"],"Norway":["NO","europe"],"Oman":["OM","middle_east"],"Pakistan":["PK","asia"],"Palau":["PW","australia"],"Palestine":["PS","middle_east"],"Panama":["PA","latin_america"],"Papua New Guinea":["PG","australia"],"Paraguay":["PY","latin_america"],"Peru":["PE","latin_america"],"Philippines":["PH","asia"],"Poland":["PL","europe"],"Portugal":["PT","europe"],"Qatar":["QA","middle_east"],"Romania":["RO","europe"],"Russia":["RU","europe"],"Rwanda":["RW","africa"],"Saint Kitts and Nevis":["KN","latin_america"],"Saint Lucia":["LC","latin_america"],"Saint Vincent and the Grenadines":["VC","latin_america"],"Samoa":["WS","australia"],"San Marino":["SM","europe"],"São Tomé and Príncipe":["ST","africa"],"Saudi Arabia":["SA","middle_east"],"Senegal":["SN","africa"],"Serbia":["RS","europe"],"Seychelles":["SC","africa"],"Sierra Leone":["SL","africa"],"Singapore":["SG","asia"],"Slovakia":["SK","europe"],"Slovenia":["SI","europe"],"Solomon Islands":["SB","australia"],"Somalia":["SO","africa"],"South Africa":["ZA","africa"],"South Korea":["KR","asia"],"South Sudan":["SS","africa"],"Spain":["ES","europe"],"Sri Lanka":["LK","asia"],"Sudan":["SD","africa"],"Suriname":["SR","latin_america"],"Sweden":["SE","europe"],"Switzerland":["CH","europe"],"Syria":["SY","middle_east"],"Taiwan":["TW","asia"],"Tajikistan":["TJ","asia"],"Tanzania":["TZ","africa"],"Thailand":["TH","asia"],"Timor-Leste":["TL","asia"],"Togo":["TG","africa"],"Tonga":["TO","australia"],"Trinidad and Tobago":["TT","latin_america"],"Tunisia":["TN","africa"],"Turkey":["TR","middle_east"],"Turkmenistan":["TM","asia"],"Tuvalu":["TV","australia"],"Uganda":["UG","africa"],"Ukraine":["UA","europe"],"United Arab Emirates":["AE","middle_east"],"United Kingdom":["GB","europe"],"United States":["US","us_and_canada"],"Uruguay":["UY","latin_america"],"Uzbekistan":["UZ","asia"],"Vanuatu":["VU","australia"],"Vatican City":["VA","europe"],"Venezuela":["VE","latin_america"],"Vietnam":["VN","asia"],"Yemen":["YE","middle_east"],"Zambia":["ZM","africa"],"Zimbabwe":["ZW","africa"],"Côte d’Ivoire":["CI","africa"]};   // country -> [ISO code for YouTube, news region]
  var SCHOOLS = {"University of Georgia":["University of Georgia",["university of georgia"]],"Princeton University":["Princeton University",["princeton university"]],"Barnard College":["Barnard College",["barnard","barnard college"]],"Georgetown University":["Georgetown University",["georgetown","georgetown university"]],"Swarthmore College":["Swarthmore College",["swarthmore college","swat"]],"Tufts University":["Tufts University",["tufts university"]],"Johns Hopkins University":["Johns Hopkins University",["johns hopkins","johns hopkins university"]],"Northwestern University":["Northwestern University",["northwestern university"]],"Pomona College":["Pomona College",["pomona college"]],"Georgia State University":["Georgia State University",["georgia state university"]],"University of Pennsylvania":["Penn",["penn","university of pennsylvania","upenn"]],"Massachusetts Institute of Technology":["MIT",["massachusetts institute of technology","mit"]],"Emory University":["Emory University",["emory university"]],"Brown University":["Brown University",["brown university"]],"Davidson College":["Davidson College",["davidson college"]],"Harvey Mudd College":["Harvey Mudd College",["harvey mudd college","hmc","mudd"]],"Claremont McKenna College":["Claremont McKenna College",["claremont mckenna college"]],"Rice University":["Rice University",["rice university"]],"University of North Carolina at Chapel Hill":["UNC",["unc","unc chapel hill","university of north carolina at chapel hill"]],"Carnegie Mellon University":["CMU",["carnegie mellon","carnegie mellon university","cmu"]],"California Institute of Technology":["Caltech",["california institute of technology","caltech"]],"University of Chicago":["University of Chicago",["university of chicago"]],"Vanderbilt University":["Vanderbilt University",["vanderbilt university"]],"University of Florida":["UF",["university of florida"]],"Washington University in St. Louis":["WashU",["washington university in st louis","washington university in st. louis","washu"]],"Wellesley College":["Wellesley College",["wellesley college"]],"Harvard University":["Harvard University",["harvard university"]],"Middlebury College":["Middlebury College",["middlebury college"]],"Amherst College":["Amherst College",["amherst college"]],"Yale University":["Yale University",["yale university"]],"Dartmouth College":["Dartmouth College",["big green","dartmouth","dartmouth college"]],"Georgia Institute of Technology":["Georgia Tech",["georgia institute of technology","georgia tech"]],"Stanford University":["Stanford University",["stanford university"]],"Columbia University":["Columbia University",["columbia university"]],"Duke University":["Duke University",["duke university"]],"University of California - Los Angeles":["UCLA",["ucla","university of california, los angeles"]],"University of Michigan - Ann Arbor":["University of Michigan",["university of michigan"]],"Cornell University":["Cornell University",["cornell university"]],"University of Texas - Austin":["UT Austin",["the university of texas at austin","university of texas at austin","ut austin"]],"University of Illinois Urbana-Champaign":["UIUC",["uiuc"]],"University of Southern California":["USC",["university of southern california","usc"]],"Boston University":["BU",["boston university"]],"University of California - Berkeley":["UC Berkeley",["uc berkeley","university of california, berkeley"]],"University of Wisconsin-Madison":["University of Wisconsin-Madison",[]],"University of California - San Diego":["UCSD",["uc san diego","ucsd","university of california, san diego"]],"Northeastern University":["Northeastern University",["northeastern university"]],"University of California - Davis":["UC Davis",["uc davis","university of california, davis"]],"University of Washington":["UW",["university of washington"]],"New York University":["NYU",["new york university","nyu"]],"The Ohio State University":["Ohio State",["ohio state","ohio state university","the ohio state university"]],"Virginia Tech":["Virginia Tech",["virginia polytechnic institute and state university","virginia tech"]],"Penn State":["Penn State",["penn state","penn state university park","pennsylvania state university"]]};   // college -> [short name, other names] (from Ask Caravan's school list)
  var COL_KEY = 'caravan.feed.colleges', COL_KEY2 = 'caravan.feed.colleges.v2', INT_KEY = 'caravan.feed.interests';
  var S = { vtopic: 'all', viewer: null, adding: false, root: null, props: '', tab: 'foryou', data: null, loading: false, err: '', picks: [], picksErr: '', sbIn: false,
    seg: '', composer: false, form: { url: '', caption: '', tags: {} }, formErr: '', formOk: '', sending: false, playing: {}, sortPicks: 'popular', fq: '', fint: [] };

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'value') e.value = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function sb() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function signedIn() {
    var c = sb(); if (!c || !c.auth) return Promise.resolve(false);
    return c.auth.getSession().then(function (r) { return !!(r && r.data && r.data.session); }).catch(function () { return false; });
  }
  function P() {
    var r = S.root, split = function (k) { return (r.getAttribute(k) || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean); };
    return { country: r.getAttribute('data-country') || '', school: r.getAttribute('data-school') || '', hobbies: split('data-hobbies'),
      major: r.getAttribute('data-major') || '', segment: r.getAttribute('data-segment') || '', chatSchool: r.getAttribute('data-chat-school') || '' };
  }
  // ---------- colleges (up to 3; starts with the student's own school, and any of them can be removed) ----------
  // v2 keeps the student's whole list, own school included, so removing it sticks. Older saves (v1) held only the
  // extra colleges, with the own school always added on top: they're read once as own school + those.
  function readList(k) { try { var a = JSON.parse(localStorage.getItem(k) || 'null'); return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : null; } catch (e) { return null; } }
  function store(a) { try { localStorage.setItem(COL_KEY2, JSON.stringify(a)); } catch (e) {} }
  function myColleges(p) {
    var v2 = readList(COL_KEY2);
    if (v2 !== null) return v2.slice(0, 3);
    var own = p.segment !== 'prospective' && p.school ? [p.school] : [];
    var more = readList(COL_KEY);
    if (more === null) more = p.segment === 'prospective' && p.chatSchool ? [p.chatSchool] : [];
    return own.concat(more.filter(function (x) { return own.indexOf(x) < 0; })).slice(0, 3);
  }
  function shortOf(name) { var v = SCHOOLS[name]; return v ? v[0] : name; }
  function schoolQuery(name) {
    var v = SCHOOLS[name], short = v ? v[0] : name;
    var mention = [name.toLowerCase(), short.toLowerCase()].concat(v ? v[1] : []).filter(function (m, i, a) { return m.length >= 4 && a.indexOf(m) === i; });   // short names like "MIT" would match "submit"
    return { name: name, q: short.length >= 4 ? short : name, mention: mention };
  }
  function setColleges(list) { store(list.slice(0, 3)); load(); }
  function interests(p) { var a = p.hobbies.slice(0, 3); if (!a.length && p.major) a.push(p.major); return a; }
  function ago(t) {
    var d = (Date.now() - new Date(t).getTime()) / 60000;
    if (!(d >= 0)) return '';
    return d < 60 ? Math.max(1, Math.floor(d)) + 'm ago' : d < 1440 ? Math.floor(d / 60) + 'h ago' : d < 43200 ? Math.floor(d / 1440) + 'd ago' : new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  function num(n) { return n >= 1e9 ? (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n || 0); }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }

  // ---------- links students share ----------
  function normalize(raw) {
    var u = String(raw || '').trim(), m;
    if ((m = /^https?:\/\/(?:www\.|m\.)?instagram\.com\/(p|reels?|tv)\/([A-Za-z0-9_-]{5,40})/i.exec(u))) return { platform: 'instagram', url: 'https://www.instagram.com/' + (m[1].toLowerCase() === 'reels' ? 'reel' : m[1].toLowerCase()) + '/' + m[2] + '/' };
    if ((m = /^https?:\/\/(?:www\.|m\.)?youtube\.com\/shorts\/([A-Za-z0-9_-]{11})/i.exec(u))) return { platform: 'youtube', url: 'https://www.youtube.com/shorts/' + m[1], id: m[1] };
    if ((m = /^https?:\/\/(?:www\.|m\.)?youtube\.com\/watch\?(?:.*&)?v=([A-Za-z0-9_-]{11})/i.exec(u))) return { platform: 'youtube', url: 'https://www.youtube.com/watch?v=' + m[1], id: m[1] };
    if ((m = /^https?:\/\/youtu\.be\/([A-Za-z0-9_-]{11})/i.exec(u))) return { platform: 'youtube', url: 'https://youtu.be/' + m[1], id: m[1] };
    return null;
  }
  function ytId(u) { var m = /(?:shorts\/|v=|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(u || ''); return m ? m[1] : ''; }

  // ---------- data ----------
  // ---------- what the student searches for: Ask Caravan questions → a few keywords ----------
  var ASK_KEY = 'caravan.feed.asked';
  var STOPW = ('a an and are as at be but by can could do does for from get got have how i if in into is it its me my of on or our should so than that the their ' +
    'them then there these they this to up us was we what when where which who why will with would you your about after before during need want know tell ' +
    'help please any some more most much many also just like really getting go going im ive dont cant am being been did doing has had here hi hello thanks thank ' +
    'ok okay yes no not way best good find give explain mean anyone someone something things thing').split(' ');
  function kw(text) {   // "How do I apply for OPT after graduation?" → "apply opt graduation"
    var raw = String(text || '');
    if (/@|https?:|\d{5,}/i.test(raw)) return '';   // skip anything with an email, link or ID-like number
    var out = [];
    raw.toLowerCase().replace(/[^a-z0-9&+\-' ]/g, ' ').split(/\s+/).forEach(function (w) {
      w = w.replace(/^['\-]+|['\-]+$/g, '');
      if (w.length > 1 && STOPW.indexOf(w) < 0 && out.indexOf(w) < 0) out.push(w);
    });
    return out.slice(0, 4).join(' ');
  }
  function askedList() { try { var a = JSON.parse(localStorage.getItem(ASK_KEY) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return x && typeof x.k === 'string'; }) : []; } catch (e) { return []; } }
  function askedPhrases() { return askedList().map(function (x) { return x.k; }); }
  function noteQuestion(q) {
    var k = kw(q); if (!k || k.split(' ').length > 6) return;
    if (S.lastAsk && S.lastAsk.k === k && Date.now() - S.lastAsk.t < 5000) return;   // the chat hook and the page listener can both fire
    S.lastAsk = { k: k, t: Date.now() };
    var list = askedList().filter(function (x) { return x.k !== k; });
    list.unshift({ k: k, at: new Date().toISOString().slice(0, 10) });
    try { localStorage.setItem(ASK_KEY, JSON.stringify(list.slice(0, 6))); } catch (e) {}
    S.askedDirty = true;   // reload the feed next time the Feed tab is shown
  }
  function forgetAsked(k) { try { localStorage.setItem(ASK_KEY, JSON.stringify(askedList().filter(function (x) { return x.k !== k; }))); } catch (e) {} load(); }
  // Fallback for pages whose chat doesn't call CaravanFeed.noteQuestion: watch the Ask Caravan box itself.
  document.addEventListener('keydown', function (e) { var t = e.target; if (e.key === 'Enter' && !e.shiftKey && t && t.id === 'chat-input') noteQuestion(t.value); }, true);
  document.addEventListener('submit', function (e) { var i = e.target && e.target.querySelector && e.target.querySelector('#chat-input'); if (i) noteQuestion(i.value); }, true);

  // ---------- live search: YouTube + Instagram for the words in the search bar ----------
  var SR = {};   // phrase → result, for this visit
  function liveSearch(text) {
    var k = kw(text); if (!k || k.length < 2) return;
    if (S.sres && S.sres.k === k) return;
    if (SR[k]) { S.sres = SR[k]; render(); return; }
    var c = sb();
    if (!c || !c.functions) { S.sres = { k: k, live: false, videos: [], instagram: [] }; render(); return; }
    if ((S.nSearch = (S.nSearch || 0) + 1) > 25) { S.sres = { k: k, live: true, videos: [], instagram: [], status: { youtube: 'budget' } }; render(); return; }
    S.sres = { k: k, loading: true, videos: [], instagram: [] }; render();
    c.functions.invoke('feed', { body: { search: k } }).then(function (r) {
      if (r.error || !r.data) throw r.error || new Error('no data');
      var d = r.data; SR[k] = { k: k, live: true, videos: d.videos || [], instagram: d.instagram || [], status: d.status || {} };
      if (S.sres && S.sres.k === k) { S.sres = SR[k]; render(); }
    }).catch(function () { if (S.sres && S.sres.k === k) { S.sres = { k: k, live: true, failed: true, videos: [], instagram: [] }; render(); } });
  }
  function searchSection(p) {
    var r = S.sres; if (!r || !S.fq.trim() || kw(S.fq) !== r.k) return null;
    var head = el('div', { class: 'sechead' }, [el('h2', { text: 'YouTube & Instagram for “' + r.k + '”' })]);
    if (r.loading) return el('section', { class: 'sec srch', 'aria-busy': 'true' }, [head, el('p', { class: 'muted', role: 'status', text: 'Searching YouTube and Instagram…' })]);
    if (!r.live) return el('section', { class: 'sec srch' }, [head, el('div', { class: 'note', text: 'Live YouTube and Instagram search runs on the Caravan website. Here in the preview, the matches below come from your saved feed.' })]);
    var st = r.status || {}, kids = [head];
    var vids = ranked(r.videos || [], p), ig = ranked(r.instagram || [], p);
    if (vids.length) kids.push(el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn', text: '▶ Watch ' + vids.length, onclick: function () { openViewer(vids, 0); } })]),
      el('div', { class: 'rail' }, vids.map(function (x, i) { return videoCard(x, p, vids, i); })));
    if (ig.length) kids.push(el('div', { class: 'pgrid' }, ig.slice(0, 6).map(function (x) { return igCard(x, p); })));
    var notes = [];
    if (r.failed) notes.push('Search isn’t reachable right now. Try again in a minute.');
    if (st.youtube === 'budget') notes.push('Caravan has used today’s YouTube searches. New searches work again after midnight Pacific; earlier searches still show.');
    if (st.youtube === 'not_configured') notes.push('YouTube isn’t connected yet.');
    if (st.instagram === 'not_configured') notes.push('Instagram search turns on once Caravan’s Meta app keys are added.');
    if (st.instagram_search === 'hashtag_not_approved') notes.push('Instagram hashtag search needs Meta’s approval, so these are from the accounts Caravan follows.');
    if (!vids.length && !ig.length && !r.failed && st.youtube !== 'budget') notes.push('No YouTube or Instagram results for that. Try fewer or different words.');
    notes.forEach(function (n) { kids.push(el('p', { class: 'muted', text: n })); });
    return el('section', { class: 'sec srch' }, kids);
  }

  function load() {
    var p = P(), cm = COUNTRY[p.country] || ['', ''];
    S.loading = true; S.err = ''; S.askedDirty = false; render();
    var c = sb();
    var live = c && c.functions ? c.functions.invoke('feed', { body: { country: p.country, region: cm[0], newsRegion: cm[1], school: myColleges(p).indexOf(p.school) >= 0 ? p.school : '', interests: interests(p), schools: myColleges(p).map(schoolQuery), asked: askedPhrases().slice(0, 3) } })
      .then(function (r) { if (r.error || !r.data) throw r.error || new Error('no data'); return r.data; }) : Promise.reject(new Error('offline'));
    live.then(function (d) { S.data = d; S.data.live = true; }, function () { S.data = snapshot(p, cm[1]); })
      .then(function () { S.loading = false; render(); });
    loadPicks();
  }
  function snapshot(p, region) {   // saved headlines for the preview / before the server function is deployed
    var snap = window.CARAVAN_FEED_SNAPSHOT || { at: '', intl_student: [], countries: {}, regions: {} };
    var news = [].concat(snap.intl_student || []);
    var own = (snap.countries || {})[p.country] || [];
    news = news.concat(own.length ? own : ((snap.regions || {})[region] || (snap.regions || {}).world || []));
    var cols = myColleges(p);
    return { videos: (snap.videos || []).filter(function (x) { return !x.school || cols.indexOf(x.school) >= 0; }), instagram: [], news: news, status: { youtube: (snap.videos || []).length ? 'snapshot' : 'offline', instagram: 'offline', news: news.length ? 'snapshot' : 'empty' }, at: snap.at, live: false };
  }
  function loadPicks() {
    signedIn().then(function (yes) {
      S.sbIn = yes;
      if (!yes) { S.picks = []; render(); return; }
      sb().rpc('feed_posts_list', { p_limit: 120 }).then(function (r) {
        if (r.error) { S.picksErr = /schema cache|feed_posts_list/.test(r.error.message || '') ? 'Student picks aren’t set up in Caravan’s database yet (run feed.sql in Supabase).' : 'Couldn’t load student picks.'; S.picks = []; }
        else { S.picksErr = ''; S.picks = r.data || []; }
        render();
      }, function () { S.picksErr = 'Couldn’t load student picks.'; render(); });
    });
  }

  // ---------- "Show me" filter: a search box + interest chips that keep the feed to what the student wants ----------
  // Chosen interests are saved in this browser, so the feed stays filtered on the next visit. The search text isn't saved.
  var INTS = [
    ['Visa', /\bvisas?\b|\bf-?1\b|\bj-?1\b|i-20|sevis|consulate|embassy|visa interview|travel ban|immigration/],
    ['OPT & CPT', /\bopt\b|\bcpt\b|stem opt|h-?1b|work permit|work authori[sz]ation|green card/],
    ['Admissions', /admission|apply(ing)? to|application|essay|\bsat\b|\bact\b|toefl|ielts|duolingo english|accept(ed|ance)|decision day|early decision|common app/],
    ['Scholarships', /scholarship|financial aid|funding|tuition|\bgrants?\b|fellowship|afford/],
    ['Student life', /student life|campus|dorm|vlog|day in (the|my) life|roommate|freshman|move-?in|college life|clubs?\b/],
    ['Careers', /career|\bjobs?\b|internship|\bintern\b|resume|interview tips|networking|recruit/],
    ['Culture', /culture|cultural|festival|diwali|lunar new year|eid\b|holi\b|food|homesick|heritage|traditional/],
    ['Your colleges', null]
  ];
  var TOPIC_INT = { 'Visa': 'Visa', 'Visa policy': 'Visa', 'OPT & CPT': 'OPT & CPT', 'Admissions': 'Admissions', 'Scholarships': 'Scholarships', 'Student life': 'Student life' };
  function savedInts() { try { var a = JSON.parse(localStorage.getItem(INT_KEY) || '[]'); return Array.isArray(a) ? a.filter(function (k) { return INTS.some(function (i) { return i[0] === k; }); }) : []; } catch (e) { return []; } }
  S.fint = savedInts();   // INTS is defined above, so read the saved topics now
  function storeInts() { try { localStorage.setItem(INT_KEY, JSON.stringify(S.fint)); } catch (e) {} }
  function hasInt(x, k, p) {
    if (TOPIC_INT[x.topic] === k) return true;
    if (k === 'Culture' && /^From /.test(x.topic || '')) return true;
    var t = textOf(x) + ' ' + String(x.topic || '').toLowerCase() + ' ' + String(x.source || '').toLowerCase();
    if (k === 'Your colleges') {
      if (x.school && myColleges(p).indexOf(x.school) >= 0) return true;
      return myColleges(p).some(function (n) { return schoolQuery(n).mention.some(function (m) { return t.indexOf(m) >= 0; }); });
    }
    if (k === 'Culture' && p.country && t.indexOf(p.country.toLowerCase()) >= 0) return true;
    var rx = null; INTS.forEach(function (i) { if (i[0] === k) rx = i[1]; });
    return !!(rx && rx.test(t));
  }
  // The topics actually in force: "Your colleges" only counts while the student has colleges (its chip disappears
  // when they remove them all, and a hidden filter must not keep hiding everything).
  function activeInts(p) { var has = myColleges(p).length > 0; return S.fint.filter(function (k) { return k !== 'Your colleges' || has; }); }
  function keep(x, p) {
    if (x.search) return true;   // live search results already match the search words
    var ints = activeInts(p);
    // featured Instagram posts carry no caption to classify, so topic chips don't hide them (the search box still can)
    var untagged = x.kind === 'instagram' && x.featured && !String(x.caption || '').trim();
    if (ints.length && !untagged && !ints.some(function (k) { return hasInt(x, k, p); })) return false;
    var q = S.fq.trim().toLowerCase();
    if (q) { var t = textOf(x) + ' ' + String(x.topic || '').toLowerCase() + ' ' + String(x.source || '').toLowerCase() + ' ' + String(x.school || '').toLowerCase() + ' ' + String(x.author || '').toLowerCase();
      t += ' ' + String(x.from || '').toLowerCase();
      if (!q.split(/\s+/).every(function (w) { return t.indexOf(w) >= 0; })) return false; }
    return true;
  }
  function filtering() { return !!(activeInts(P()).length || S.fq.trim()); }
  function filterBar(p, shown, total) {
    var t;
    var input = el('input', { id: 'cvf-q', type: 'search', placeholder: 'Search YouTube & Instagram, e.g. OPT, scholarships, Georgia Tech', 'aria-label': 'Search your feed', value: S.fq, autocomplete: 'off',
      oninput: function (e) { S.fq = e.target.value; clearTimeout(S.fqT); S.fqT = setTimeout(render, 200); clearTimeout(S.lsT); var v = S.fq; if (kw(v).length >= 3) S.lsT = setTimeout(function () { liveSearch(v); }, 900); },
      onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(S.lsT); liveSearch(S.fq); } } });
    void t;
    var chips = INTS.filter(function (i) { return i[0] !== 'Your colleges' || myColleges(p).length; }).map(function (i) {
      var on = S.fint.indexOf(i[0]) >= 0;
      return el('button', { type: 'button', class: 'fchip', 'aria-pressed': String(on), text: (on ? '✓ ' : '') + i[0], onclick: function () {
        S.fint = on ? S.fint.filter(function (k) { return k !== i[0]; }) : S.fint.concat([i[0]]); storeInts(); render(); } });
    });
    return el('section', { class: 'fbar', 'aria-label': 'Filter your feed' }, [
      el('label', { class: 'fsearch' }, [el('span', { 'aria-hidden': 'true', text: '🔍' }), input]),
      el('div', { class: 'fchips', role: 'group', 'aria-label': 'Show me' }, [el('span', { class: 'muted', text: 'Show me:' })].concat(chips)),
      filtering() ? el('div', { class: 'row', role: 'status' }, [el('span', { class: 'muted', text: 'Showing ' + shown + ' of ' + total + ' items' + (activeInts(p).length ? ' · your topics are saved for next time' : '') + '.' }),
        el('button', { type: 'button', class: 'lnk', text: 'Show everything', onclick: function () { S.fint = []; S.fq = ''; storeInts(); render(); } })]) : null
    ]);
  }

  // ---------- ranking ----------
  function textOf(x) { return ((x.title || '') + ' ' + (x.caption || '') + ' ' + (x.channel || '') + ' ' + (x.why || '') + ' ' + (x.tags || []).join(' ')).toLowerCase(); }
  function personal(x, p) {
    var t = textOf(x), s = 0, why = [];
    if (p.country && t.indexOf(p.country.toLowerCase()) >= 0) { s += 0.6; why.push('From ' + p.country); }
    if (x.country && x.country === p.country) { s += 0.6; if (why.indexOf('From ' + p.country) < 0) why.push('Shared by a student from ' + p.country); }
    if (x.kind === 'video') {
      if (x.school && myColleges(p).indexOf(x.school) >= 0) { s += 0.9; why.push(shortOf(x.school)); }
      var boost = { prospective: ['Admissions', 'Scholarships', 'Visa'], incoming: ['Visa', 'Student life', 'Visa policy'], current: ['OPT & CPT', 'Visa policy', 'Student life'] }[p.segment] || [];
      if (boost.indexOf(x.topic) >= 0) s += 0.5;
      if (x.topic && x.topic !== 'Your colleges' && why.indexOf(x.topic) < 0) why.push(x.topic);
      return { s: s, why: why };
    }
    if (x.school && x.school === p.school && myColleges(p).indexOf(p.school) >= 0) { s += 0.4; why.push('Shared at ' + p.school); }
    interests(p).forEach(function (i) { if (i && t.indexOf(i.toLowerCase()) >= 0) { s += 0.4; why.push(i); } });
    return { s: s, why: why };
  }
  function score(x, p) {
    var age = Math.max(0, (Date.now() - new Date(x.published || x.created_at || 0).getTime()) / 864e5) || 30;
    var pop = x.kind === 'video' || x.kind === 'short' ? Math.log10((x.views || 0) + 10) / 7 : x.kind === 'instagram' ? Math.log10((x.likes || 0) + 10) / 5
      : x.kind === 'pick' ? Math.log10((x.likes || 0) * 10 + 10) / 2 : 0.3;
    return pop + personal(x, p).s + (x.asked ? 0.7 : 0) + Math.exp(-age / 14) * 0.5;
  }
  function ranked(list, p) {
    var seen = {};
    return list.filter(function (x) { var k = x.url; if (!k || seen[k]) return false; seen[k] = 1; return true; })
      .map(function (x) { return { x: x, sc: score(x, p) }; }).sort(function (a, b) { return b.sc - a.sc; }).map(function (o) { return o.x; });
  }
  function picksAsItems() {
    return S.picks.map(function (r) { return { kind: 'pick', id: r.id, url: r.url, platform: r.platform, caption: r.caption, tags: r.tags || [], country: r.country,
      school: r.school, author: r.author, created_at: r.created_at, published: r.created_at, likes: r.likes || 0, liked: !!r.liked, mine: !!r.mine }; });
  }

  // ---------- players ----------
  var igLoaded = false, io = null;
  function igProcess() { try { if (window.instgrm && window.instgrm.Embeds) window.instgrm.Embeds.process(); } catch (e) {} }
  function igEmbed(box, url) {
    if (box.getAttribute('data-done')) return; box.setAttribute('data-done', '1');
    var bq = el('blockquote', { class: 'instagram-media', 'data-instgrm-permalink': url, 'data-instgrm-version': '14', style: 'margin:0;width:100%;min-width:0;max-width:540px' },
      [el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: 'View this post on Instagram' })]);
    box.textContent = ''; box.appendChild(bq);
    if (!igLoaded) { igLoaded = true; var sc = document.createElement('script'); sc.async = true; sc.src = 'https://www.instagram.com/embed.js'; sc.onload = igProcess; document.body.appendChild(sc); }
    else igProcess();
  }
  function watchIg(box, url) {   // load Instagram's embed only when the card is about to scroll into view
    if (!('IntersectionObserver' in window)) { igEmbed(box, url); return; }
    if (!io) io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); igEmbed(e.target, e.target.getAttribute('data-url')); } }); }, { rootMargin: '400px' });
    box.setAttribute('data-url', url); io.observe(box);
  }
  // Instagram's official embed page for one public post or reel (instagram.com/<p|reel>/<code>/embed/). The video plays
  // inside Instagram's own player on Caravan, credited to the creator, with a link back to the original.
  function igEmbedSrc(url) {
    var m = /^https:\/\/(?:www\.)?instagram\.com\/(p|reels?|tv)\/([A-Za-z0-9_-]{5,40})/i.exec(url || '');
    return m ? 'https://www.instagram.com/' + (/^reel/i.test(m[1]) ? 'reel' : m[1].toLowerCase()) + '/' + m[2] + '/embed/captioned/' : '';
  }
  function isReel(x) { return x && x.kind === 'instagram' && (x.type === 'reel' || /\/reels?\//.test(x.url || '')) && !!igEmbedSrc(x.url); }
  function ytPlayer(id, title) {
    return el('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0&modestbranding=1', title: title || 'YouTube Short',
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, loading: 'lazy', referrerpolicy: 'strict-origin-when-cross-origin' });
  }

  // ---------- cards ----------
  function whyTags(x, p) {
    var w = personal(x, p).why.slice(0, 2);
    if (!w.length && x.why) w = [x.why];
    return el('div', { class: 'why' }, w.map(function (t) { return el('span', { text: '★ ' + t }); }));
  }
  function dur(sec) { if (!sec) return ''; var m = Math.floor(sec / 60), r = sec % 60; return m + ':' + (r < 10 ? '0' : '') + r; }
  function thumbOf(x) { return x.thumb || ('https://i.ytimg.com/vi/' + (x.id || ytId(x.url)) + '/hqdefault.jpg'); }
  function videoCard(x, p, list, i) {
    var open = function () { openViewer(list, i); };
    return el('article', { class: 'short' + (x.vertical ? '' : ' wide') }, [
      el('div', { class: 'vframe' + (x.vertical ? '' : ' land') }, [el('button', { type: 'button', class: 'play', 'aria-label': 'Play ' + (x.title || 'video'), onclick: open }, [
        el('img', { src: thumbOf(x), alt: '', loading: 'lazy' }),
        el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' }),
        x.views ? el('span', { class: 'views', text: num(x.views) + ' views' }) : null,
        !x.vertical && x.seconds ? el('span', { class: 'dur', text: dur(x.seconds) }) : null])]),
      el('div', { class: 'sbody' }, [
        el('button', { type: 'button', class: 'stitle', text: x.title || 'YouTube video', onclick: open }),
        el('span', { class: 'muted', text: [x.channel, x.published ? ago(x.published) : ''].filter(Boolean).join(' · ') }),
        whyTags(x, p)])]);
  }

  // ---------- full-screen vertical viewer (swipe/scroll up and down, like Shorts) ----------
  var V = null;
  function openViewer(list, start) {
    if (!list.length) return;
    closeViewer(true);
    var last = document.activeElement;
    var ov = el('div', { class: 'cvv', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Videos' });
    var track = el('div', { class: 'track' });
    var count = el('span', { class: 'count', 'aria-live': 'polite' });
    var close = el('button', { type: 'button', class: 'x', 'aria-label': 'Close videos', text: '✕', onclick: function () { closeViewer(); } });
    var slides = list.map(function (x, i) {
      var ig = x.kind === 'instagram';
      var media = el('div', { class: 'media' + (ig ? ' tall ig' : x.vertical ? ' tall' : ' land') });
      var sl = el('section', { class: 'slide', 'data-i': String(i), 'aria-label': (i + 1) + ' of ' + list.length + ': ' + (ig ? 'Instagram reel from ' + (x.from || 'a creator') : (x.title || 'video')) }, [media,
        el('div', { class: 'info' }, [
          el('b', { text: ig ? (x.caption || 'Instagram reel') : (x.title || 'YouTube video') }),
          el('span', { text: (ig ? [x.creator ? 'International student creator' : '', x.from, x.likes ? num(x.likes) + ' likes' : '', x.published ? ago(x.published) : '']
            : [x.channel, x.views ? num(x.views) + ' views' : '', x.published ? ago(x.published) : '']).filter(Boolean).join(' · ') }),
          el('div', { class: 'why' }, personal(x, P()).why.slice(0, 3).map(function (t) { return el('span', { text: '★ ' + t }); })),
          el('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer', text: ig ? 'Watch on Instagram ↗' : 'Watch on YouTube ↗' })])]);
      sl._x = x; sl._media = media; poster(sl);
      track.appendChild(sl); return sl;
    });
    ov.appendChild(el('div', { class: 'top' }, [count, close]));
    ov.appendChild(track);
    ov.appendChild(el('div', { class: 'nav' }, [
      el('button', { type: 'button', 'aria-label': 'Previous video', text: '▲', onclick: function () { go(-1); } }),
      el('button', { type: 'button', 'aria-label': 'Next video', text: '▼', onclick: function () { go(1); } })]));
    document.body.appendChild(ov);
    V = { ov: ov, track: track, slides: slides, cur: -1, last: last, unmuted: start, count: count, list: list,
      prevOverflow: document.documentElement.style.overflow };
    document.documentElement.style.overflow = 'hidden';
    V.io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting && e.intersectionRatio >= 0.6) activate(Number(e.target.getAttribute('data-i'))); });
    }, { root: track, threshold: [0.6] });
    slides.forEach(function (sl) { V.io.observe(sl); });
    slides[start].scrollIntoView({ block: 'start' });
    activate(start);
    close.focus();
  }
  function poster(sl) {
    var x = sl._x; sl._media.textContent = '';
    var ig = x.kind === 'instagram';
    sl._media.appendChild(el('button', { type: 'button', class: 'poster' + (ig ? ' igp' : ''), 'aria-label': 'Play ' + (ig ? 'Instagram reel from ' + (x.from || 'a creator') : (x.title || 'video')), onclick: function () { V.unmuted = Number(sl.getAttribute('data-i')); play(sl); } }, [
      ig ? el('span', { class: 'igph', text: (x.from || 'Instagram') + (x.caption ? '\n' + x.caption.slice(0, 120) : '') }) : el('img', { src: thumbOf(x), alt: '' }),
      el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' })]));
  }
  function play(sl) {
    var x = sl._x, id = x.id || ytId(x.url), i = Number(sl.getAttribute('data-i'));
    sl._media.textContent = '';
    if (x.kind === 'instagram') {   // Instagram's own embedded player (tap ▶ inside it; Instagram doesn't allow autoplay in embeds)
      sl._media.appendChild(el('iframe', { src: igEmbedSrc(x.url), title: 'Instagram reel from ' + (x.from || 'a creator'), allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
        allowfullscreen: true, scrolling: 'no', referrerpolicy: 'strict-origin-when-cross-origin' }));
      return;
    }
    // sound for the video the student tapped; videos reached by scrolling start muted (browsers block sound without a tap)
    sl._media.appendChild(el('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0&modestbranding=1' + (V.unmuted === i ? '' : '&mute=1'),
      title: x.title || 'YouTube video', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' }));
  }
  function activate(i) {
    if (!V || i === V.cur) return;
    if (V.cur >= 0 && V.slides[V.cur]) poster(V.slides[V.cur]);   // stop the one scrolled away from
    V.cur = i; V.count.textContent = (i + 1) + ' / ' + V.slides.length;
    play(V.slides[i]);
  }
  function go(d) { if (!V) return; var n = Math.max(0, Math.min(V.slides.length - 1, V.cur + d)); V.slides[n].scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  function closeViewer(quiet) {
    if (!V) return;
    try { V.io.disconnect(); } catch (e) {}
    if (V.ov.parentNode) V.ov.parentNode.removeChild(V.ov);
    document.documentElement.style.overflow = V.prevOverflow || '';
    var last = V.last; V = null;
    if (!quiet && last && last.focus) try { last.focus(); } catch (e) {}
  }
  document.addEventListener('keydown', function (e) {
    if (!V) return;
    if (e.key === 'Escape') { e.preventDefault(); closeViewer(); }
    else if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
  });
  // A creator reel as a tall tile; tapping opens the full-screen viewer, where it plays in Instagram's embedded player.
  function reelCard(x, p, list, i) {
    var open = function () { openViewer(list, i); };
    return el('article', { class: 'short reel' }, [
      el('div', { class: 'vframe igv' }, [el('button', { type: 'button', class: 'play', 'aria-label': 'Play Instagram reel from ' + (x.from || 'a creator'), onclick: open }, [
        el('span', { class: 'igtile' }, [el('span', { class: 'plat ig', text: 'Reel' }), el('span', { class: 'igcap', text: x.caption || 'Instagram reel' })]),
        el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' }),
        x.likes ? el('span', { class: 'views', text: num(x.likes) + ' likes' }) : null])]),
      el('div', { class: 'sbody' }, [
        el('button', { type: 'button', class: 'stitle', text: x.from || 'Instagram creator', onclick: open }),
        el('span', { class: 'muted', text: [x.creator ? 'Student creator' : (x.featured ? 'Featured by Caravan' : ''), x.published ? ago(x.published) : ''].filter(Boolean).join(' · ') }),
        whyTags(x, p)])]);
  }
  function reelsSection(p, ig, title, max) {
    var reels = ig.filter(isReel).slice(0, max || 24);
    if (!reels.length) return null;
    return section(title || 'Reels from international student creators', '', el('div', { class: 'sec' }, [
      el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn', text: '▶ Watch ' + reels.length + ' reels', onclick: function () { openViewer(reels, 0); } }),
        el('span', { class: 'muted', text: 'Plays here on Caravan in Instagram’s player, credited to each creator. Swipe up for the next one.' })]),
      el('div', { class: 'rail' }, reels.map(function (x, i) { return reelCard(x, p, reels, i); }))]));
  }
  function igCard(x, p) {
    var box = el('div', { class: 'igbox' }, [
      el('span', { class: 'muted', text: (x.type === 'reel' ? 'Reel' : 'Post') + ' from ' + (x.from || 'Instagram') }),
      x.caption ? el('p', { class: 'cap', text: x.caption }) : null,
      el('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer', text: 'Open on Instagram ↗' })]);
    watchIg(box, x.url);
    return el('article', { class: 'post' }, [
      el('div', { class: 'phead' }, [el('span', { class: 'plat ig', text: 'Instagram' }), el('b', { text: x.from || '' }),
        el('span', { class: 'muted', text: [x.likes ? num(x.likes) + ' likes' : '', x.published ? ago(x.published) : ''].filter(Boolean).join(' · ') })]),
      box, whyTags(x, p)]);
  }
  function pickCard(x, p) {
    var media;
    if (x.platform === 'youtube') {
      var id = ytId(x.url), key = 'p:' + x.id;
      media = el('div', { class: 'vframe wide' + (/shorts\//.test(x.url) ? ' tall' : '') });
      if (S.playing[key]) media.appendChild(ytPlayer(id));
      else media.appendChild(el('button', { type: 'button', class: 'play', 'aria-label': 'Play video shared by ' + x.author, onclick: function () { S.playing[key] = 1; media.textContent = ''; media.appendChild(ytPlayer(id)); } }, [
        el('img', { src: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg', alt: '', loading: 'lazy' }), el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' })]));
    } else {
      media = el('div', { class: 'igbox' }, [el('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer', text: 'Open on Instagram ↗' })]);
      watchIg(media, x.url);
    }
    var acts = el('div', { class: 'pacts' }, [
      el('button', { type: 'button', class: 'like' + (x.liked ? ' on' : ''), 'aria-pressed': String(x.liked), disabled: !S.sbIn,
        'aria-label': (x.liked ? 'Unlike' : 'Like') + ' (' + x.likes + ' likes)', text: (x.liked ? '♥ ' : '♡ ') + x.likes, onclick: function () { like(x); } }),
      x.mine ? el('button', { type: 'button', class: 'lnk', text: 'Delete', onclick: function () { del(x); } })
        : el('button', { type: 'button', class: 'lnk', text: 'Report', onclick: function () { report(x); } })]);
    return el('article', { class: 'post' }, [
      el('div', { class: 'phead' }, [el('span', { class: 'plat ' + (x.platform === 'youtube' ? 'yt' : 'ig'), text: x.platform === 'youtube' ? 'YouTube' : 'Instagram' }),
        el('b', { text: x.author || 'A Caravan student' }), el('span', { class: 'muted', text: [x.school, ago(x.created_at)].filter(Boolean).join(' · ') })]),
      x.caption ? el('p', { class: 'cap', text: x.caption }) : null,
      media,
      (x.tags || []).length ? el('div', { class: 'why' }, x.tags.map(function (t) { return el('span', { class: 'tg', text: '#' + t }); })) : null,
      acts]);
  }
  function newsCard(x, p) {
    return el('article', { class: 'news' }, [
      x.thumb ? el('img', { src: x.thumb, alt: '', loading: 'lazy' }) : null,
      el('div', null, [
        el('span', { class: 'muted', text: [x.source, x.published ? ago(x.published) : ''].filter(Boolean).join(' · ') }),
        el('a', { class: 'ntitle', href: x.url, target: '_blank', rel: 'noopener noreferrer', text: x.title }),
        whyTags(x, p)])]);
  }

  // ---------- actions ----------
  function like(x) {
    if (!S.sbIn) return;
    x.liked = !x.liked; x.likes += x.liked ? 1 : -1;
    S.picks.forEach(function (r) { if (r.id === x.id) { r.liked = x.liked; r.likes = x.likes; } }); render();
    sb().rpc('toggle_feed_like', { p_id: x.id }).then(function (r) { if (!r.error) S.picks.forEach(function (q) { if (q.id === x.id) q.likes = r.data; }); render(); });
  }
  function report(x) {
    sb().rpc('report_feed_post', { p_id: x.id, p_reason: 'reported' }).then(function () {
      S.picks = S.picks.filter(function (r) { return r.id !== x.id; }); S.formOk = 'Thanks. The post is hidden for you, and the Caravan team will review it.'; render();
    });
  }
  function del(x) {
    sb().rpc('delete_feed_post', { p_id: x.id }).then(function () { S.picks = S.picks.filter(function (r) { return r.id !== x.id; }); render(); });
  }
  function share(e) {
    if (e) e.preventDefault();
    var n = normalize(S.form.url), p = P();
    S.formErr = ''; S.formOk = '';
    if (!n) { S.formErr = 'Paste a link to a public Instagram post or reel, or a YouTube Short (for example https://www.instagram.com/reel/… or https://youtube.com/shorts/…).'; render(); return; }
    var tags = Object.keys(S.form.tags).filter(function (k) { return S.form.tags[k]; });
    S.sending = true; render();
    sb().rpc('share_feed_post', { p_url: n.url, p_caption: S.form.caption.trim(), p_tags: tags }).then(function (r) {
      S.sending = false;
      if (r.error) {
        var m = r.error.message || '';
        S.formErr = /not_allowed/.test(m) ? 'Only incoming and current students can share posts.' : /bad_link/.test(m) ? 'That link isn’t a public Instagram post/reel or YouTube Short.'
          : /too_many/.test(m) ? 'You’ve shared 10 posts today. Try again tomorrow.' : /schema cache|share_feed_post/.test(m) ? 'Sharing isn’t set up in Caravan’s database yet (run feed.sql in Supabase).' : 'Couldn’t share that. Try again.';
        render(); return;
      }
      S.form = { url: '', caption: '', tags: {} }; S.composer = false; S.formOk = 'Shared! It’s in Student picks.'; S.tab = 'picks'; S.sortPicks = 'new'; loadPicks();
    }, function () { S.sending = false; S.formErr = 'Couldn’t share that. Try again.'; render(); });
    void p;
  }

  // ---------- render ----------
  var CSS = '' +
    '.cvf{font-family:Figtree,system-ui,sans-serif;color:#13261F;display:flex;flex-direction:column;gap:18px;padding:8px 16px 40px;box-sizing:border-box}' +
    '.cvf h1{margin:0;font-family:"Bricolage Grotesque",sans-serif;font-size:30px;letter-spacing:-.02em}.cvf h2{margin:0;font-family:"Bricolage Grotesque",sans-serif;font-size:20px}' +
    '.cvf .lead{margin:4px 0 0;color:#4A5F57;font-size:15px;line-height:1.5}.cvf .muted{color:#4A5F57;font-size:13px}' +
    '.cvf .chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:13px}.cvf .chips span.c{padding:3px 10px;border-radius:999px;background:#E4F0EA;color:#0E4A3D;font-weight:600}' +
    '.cvf .tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px}.cvf .tabs button{flex:0 0 auto;min-height:40px;padding:0 14px;border-radius:999px;border:1px solid #B9C7C0;background:#fff;font:inherit;font-size:14px;font-weight:600;color:#13261F;cursor:pointer}' +
    '.cvf .tabs button[aria-selected="true"]{background:#12352C;border-color:#12352C;color:#fff}' +
    '.cvf button:focus-visible,.cvf a:focus-visible,.cvf input:focus-visible,.cvf textarea:focus-visible{outline:3px solid #F2B544;outline-offset:2px}' +
    '.cvf .sec{display:flex;flex-direction:column;gap:10px}.cvf .sechead{display:flex;align-items:baseline;justify-content:space-between;gap:10px}' +
    '.cvf .more{border:0;background:none;color:#0E5A4A;font:inherit;font-size:14px;font-weight:600;cursor:pointer;min-height:36px}' +
    '.cvf .rail{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(170px,200px);gap:12px;overflow-x:auto;padding-bottom:6px;scroll-snap-type:x mandatory}.cvf .rail>*{scroll-snap-align:start}' +
    '.cvf .sgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px}' +
    '.cvf .pgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;align-items:start}' +
    '.cvf .short{display:flex;flex-direction:column;gap:6px;min-width:0}' +
    '.cvf .vframe{position:relative;aspect-ratio:9/16;border-radius:14px;overflow:hidden;background:#12352C}.cvf .vframe.wide{aspect-ratio:16/9}.cvf .vframe.wide.tall{aspect-ratio:9/16;width:100%;max-width:280px;align-self:center}' +
    '.cvf .vframe iframe{position:absolute;inset:0;width:100%;height:100%;border:0}' +
    '.cvf .vframe.igv .play{background:linear-gradient(160deg,#833AB4,#E1306C 55%,#F77737)}.cvf .igtile{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;padding:10px 10px 38px;text-align:left}' +
    '.cvf .igcap{color:#fff;font-size:13px;font-weight:600;line-height:1.35;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}' +
    '.cvf .play{position:absolute;inset:0;width:100%;height:100%;padding:0;border:0;background:#12352C;cursor:pointer}.cvf .play img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.cvf .pbtn{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:52px;height:52px;border-radius:50%;background:rgba(18,53,44,.82);color:#fff;font-size:20px;display:flex;align-items:center;justify-content:center}' +
    '.cvf .views{position:absolute;left:8px;bottom:8px;padding:2px 8px;border-radius:999px;background:rgba(0,0,0,.6);color:#fff;font-size:12px;font-weight:600}' +
    '.cvf .stitle{font-size:14px;font-weight:600;line-height:1.35;color:#13261F;text-decoration:none;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.cvf .why{display:flex;flex-wrap:wrap;gap:4px}.cvf .why span{padding:2px 8px;border-radius:999px;background:#FBF1DE;color:#5C3F0B;font-size:12px;font-weight:600}.cvf .why span.tg{background:#ECEFED;color:#3E4F48}' +
    '.cvf .post{background:#fff;border:1px solid #DCE4DF;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px;min-width:0}' +
    '.cvf .phead{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;font-size:14px}.cvf .plat{padding:2px 8px;border-radius:6px;font-size:11px;font-weight:700;letter-spacing:.03em;text-transform:uppercase}' +
    '.cvf .plat.ig{background:#FCE7F3;color:#86198F}.cvf .plat.yt{background:#FEE2E2;color:#991B1B}' +
    '.cvf .cap{margin:0;font-size:14px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}' +
    '.cvf .igbox{display:flex;flex-direction:column;gap:6px;min-height:80px;font-size:14px}.cvf .igbox a{color:#0E5A4A;font-weight:600}' +
    '.cvf .pacts{display:flex;gap:8px;align-items:center}.cvf .like{min-height:36px;padding:0 14px;border-radius:999px;border:1px solid #B9C7C0;background:#fff;font:inherit;font-size:14px;font-weight:600;cursor:pointer;color:#13261F}' +
    '.cvf .like.on{background:#FCE7F3;border-color:#DB2777;color:#9D174D}.cvf .like:disabled{opacity:.6;cursor:default}.cvf .lnk{border:0;background:none;color:#4A5F57;font:inherit;font-size:13px;text-decoration:underline;cursor:pointer;min-height:36px}' +
    '.cvf .news{display:flex;gap:12px;align-items:flex-start;background:#fff;border:1px solid #DCE4DF;border-radius:12px;padding:12px}.cvf .news img{flex:0 0 96px;width:96px;height:64px;object-fit:cover;border-radius:8px}' +
    '.cvf .news>div{display:flex;flex-direction:column;gap:4px;min-width:0}.cvf .ntitle{font-size:15px;font-weight:600;line-height:1.35;color:#13261F}' +
    '.cvf .nlist{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:10px}' +
    '.cvf .note{padding:12px 14px;border-radius:12px;background:#F3F5F2;border:1px solid #E3E9E5;font-size:14px;line-height:1.5;color:#3E4F48}' +
    '.cvf .ok{padding:10px 12px;border-radius:10px;background:#E4F0EA;color:#0E4A3D;font-size:14px}.cvf .bad{padding:10px 12px;border-radius:10px;background:#FBE9E3;color:#7A2A12;font-size:14px}' +
    '.cvf .btn{min-height:44px;padding:0 18px;border:0;border-radius:10px;background:#0E5A4A;color:#fff;font:inherit;font-size:14px;font-weight:600;cursor:pointer}.cvf .ghost{min-height:44px;padding:0 16px;border:1px solid #B9C7C0;border-radius:10px;background:#fff;color:#13261F;font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.cvf form.share{display:flex;flex-direction:column;gap:10px;background:#fff;border:1px solid #DCE4DF;border-radius:14px;padding:16px}' +
    '.cvf form.share input,.cvf form.share textarea{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #B9C7C0;border-radius:10px;font:inherit;font-size:15px}.cvf form.share textarea{min-height:70px;resize:vertical}' +
    '.cvf form.share label{font-size:13px;font-weight:600;color:#3E4F48;display:flex;flex-direction:column;gap:4px}' +
    '.cvf .tagpick{display:flex;flex-wrap:wrap;gap:6px}.cvf .tagpick button{min-height:34px;padding:0 12px;border-radius:999px;border:1px solid #B9C7C0;background:#fff;font:inherit;font-size:13px;cursor:pointer}.cvf .tagpick button[aria-pressed="true"]{background:#E4F0EA;border-color:#0E5A4A;color:#0E4A3D;font-weight:600}' +
    '.cvf .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}' +
    '.cvf .fbar{display:flex;flex-direction:column;gap:10px;padding:12px;background:#fff;border:1px solid #DCE4DF;border-radius:14px}' +
    '.cvf .fsearch{display:flex;align-items:center;gap:8px;min-height:46px;padding:0 12px;border:1px solid #B9C7C0;border-radius:12px;background:#fff}.cvf .fsearch:focus-within{border-color:#0E5A4A;box-shadow:0 0 0 3px #D5E8DF}' +
    '.cvf .fsearch input{flex:1;min-width:0;height:44px;border:0;outline:none;background:transparent;font:inherit;font-size:16px;color:#13261F}.cvf .fsearch input:focus-visible{outline:none}' +
    '.cvf .fchips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.cvf .fchip{min-height:36px;padding:0 13px;border-radius:999px;border:1px solid #B9C7C0;background:#fff;font:inherit;font-size:13px;font-weight:600;color:#13261F;cursor:pointer}' +
    '.cvf .fchip[aria-pressed="true"]{background:#12352C;border-color:#12352C;color:#fff}' +
    '.cvf .short.wide{grid-column:span 2}.cvf .rail .short.wide{width:300px}.cvf .vframe.land{aspect-ratio:16/9}' +
    '.cvf .dur{position:absolute;right:8px;bottom:8px;padding:2px 6px;border-radius:6px;background:rgba(0,0,0,.75);color:#fff;font-size:12px;font-weight:600}' +
    '.cvf button.stitle{border:0;background:none;padding:0;text-align:left;font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.cvf .cols .col{display:inline-flex;align-items:center;gap:4px;padding:3px 4px 3px 10px;border-radius:999px;background:#12352C;color:#fff;font-weight:600}' +
    '.cvf .cols .col button{width:24px;height:24px;border:0;border-radius:50%;background:rgba(255,255,255,.15);color:#fff;cursor:pointer;font-size:11px}' +
    '.cvf .addc{min-height:32px;padding:0 12px;border:1px dashed #0E5A4A;border-radius:999px;background:#fff;color:#0E5A4A;font:inherit;font-size:13px;font-weight:600;cursor:pointer}' +
    '.cvf .cols .undo{border:0;background:none;padding:0 2px;color:#0E5A4A;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;min-height:32px}' +
    '.cvf .cols select{min-height:36px;padding:0 10px;border:1px solid #B9C7C0;border-radius:10px;font:inherit;font-size:14px;max-width:100%}' +
    '.cvv{position:fixed;inset:0;z-index:5000;background:#000;color:#fff;font-family:Figtree,system-ui,sans-serif}' +
    '.cvv .track{position:absolute;inset:0;overflow-y:auto;scroll-snap-type:y mandatory;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}' +
    '.cvv .slide{position:relative;height:100%;height:100dvh;scroll-snap-align:start;scroll-snap-stop:always;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:56px 12px 12px;box-sizing:border-box;gap:10px}' +
    '.cvv .media{position:relative;width:100%;background:#111;border-radius:14px;overflow:hidden;flex:0 1 auto}' +
    '.cvv .media.ig{background:#fff}.cvv .poster.igp{background:linear-gradient(160deg,#833AB4,#E1306C 55%,#F77737)}.cvv .igph{position:absolute;inset:0;display:flex;align-items:flex-end;padding:16px;white-space:pre-line;text-align:left;font-size:14px;line-height:1.4;color:#fff;font-weight:600}' +
    '.cvv .media.tall{aspect-ratio:9/16;height:calc(100dvh - 210px);width:auto;max-width:100%}.cvv .media.land{aspect-ratio:16/9;max-width:min(960px,100%)}' +
    '.cvv .media iframe,.cvv .poster{position:absolute;inset:0;width:100%;height:100%;border:0;padding:0;background:#111;cursor:pointer}.cvv .poster img{width:100%;height:100%;object-fit:cover;display:block;opacity:.85}' +
    '.cvv .pbtn{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:60px;height:60px;border-radius:50%;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;font-size:22px;color:#fff}' +
    '.cvv .info{width:100%;max-width:min(560px,100%);display:flex;flex-direction:column;gap:4px;font-size:13px;color:#D6DED9}.cvv .info b{font-size:15px;color:#fff;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.cvv .info a{color:#F2C46A;font-weight:600;align-self:flex-start;min-height:32px;display:inline-flex;align-items:center}.cvv .why{display:flex;flex-wrap:wrap;gap:4px}.cvv .why span{padding:2px 8px;border-radius:999px;background:rgba(242,181,68,.2);color:#F7D58C;font-size:12px;font-weight:600}' +
    '.cvv .top{position:absolute;top:0;left:0;right:0;z-index:2;display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:linear-gradient(#000c,#0000);pointer-events:none}' +
    '.cvv .top>*{pointer-events:auto}.cvv .count{font-size:14px;font-weight:600}.cvv .x{width:44px;height:44px;border:0;border-radius:50%;background:rgba(255,255,255,.15);color:#fff;font-size:18px;cursor:pointer}' +
    '.cvv .nav{position:absolute;right:14px;top:50%;transform:translateY(-50%);z-index:2;display:flex;flex-direction:column;gap:10px}.cvv .nav button{width:44px;height:44px;border:0;border-radius:50%;background:rgba(255,255,255,.15);color:#fff;font-size:16px;cursor:pointer}' +
    '.cvv button:focus-visible,.cvv a:focus-visible{outline:3px solid #F2B544;outline-offset:2px}' +
    '@media (max-width:640px){.cvv .nav{display:none}.cvv .slide{padding:52px 8px 10px}.cvv .media.tall{height:calc(100dvh - 190px)}.cvf .short.wide{grid-column:span 2}}' +
    '@media (max-width:640px){.cvf h1{font-size:26px}.cvf .pgrid,.cvf .nlist{grid-template-columns:1fr}.cvf .sgrid{grid-template-columns:repeat(2,minmax(0,1fr))}}';

  function statusNote(kind) {
    var st = (S.data && S.data.status) || {};
    var v = st[kind];
    if (kind === 'youtube') return v === 'ok' || v === 'snapshot' ? null : el('div', { class: 'note', text: v === 'not_configured' || v === 'offline' ? 'Videos show up here on Caravan’s website: U.S. creators on colleges, visas and admissions, plus videos about your colleges.' : 'No videos found right now. Check back later.' });
    if (kind === 'instagram') return v === 'ok' ? null : el('div', { class: 'note', text: v === 'not_configured' || v === 'offline' ? 'Instagram posts and reels from university, cultural and student accounts show up here once Caravan connects its Instagram account. Until then, see what students share in Student picks.' : v === 'no_sources' ? 'The Caravan team hasn’t picked Instagram accounts for your feed yet. See what students share in Student picks.' : 'No Instagram posts right now. Check back later.' });
    return null;
  }
  function composer(p) {
    if (!S.sbIn) return el('div', { class: 'note', text: 'Log in to your Caravan account to share Instagram posts and YouTube Shorts with other students and like their picks.' });
    if (p.segment === 'prospective') return null;
    if (!S.composer) return el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn', text: '+ Share a post', onclick: function () { S.composer = true; S.formOk = ''; render(); var i = document.getElementById('cvf-url'); if (i) i.focus(); } }),
      el('span', { class: 'muted', text: 'Share a public Instagram post or reel, or a YouTube Short, with Caravan students.' })]);
    var tagOpts = [p.country].concat(interests(p)).filter(Boolean).concat(['Food', 'Festivals', 'Campus life', 'Music', 'Travel', 'Career']).filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 10);
    return el('form', { class: 'share', onsubmit: share, 'aria-label': 'Share a post' }, [
      el('h2', { text: 'Share a post' }),
      el('label', null, ['Link to a public Instagram post or reel, or a YouTube Short',
        el('input', { id: 'cvf-url', type: 'url', inputmode: 'url', placeholder: 'https://www.instagram.com/reel/…', value: S.form.url, oninput: function (e) { S.form.url = e.target.value; } })]),
      el('label', null, ['Say something (optional)',
        el('textarea', { maxlength: '300', placeholder: 'e.g. Best Diwali celebration on campus!', value: S.form.caption, oninput: function (e) { S.form.caption = e.target.value; } })]),
      el('div', null, [el('span', { class: 'muted', text: 'Tags (helps the right students see it)' }),
        el('div', { class: 'tagpick' }, tagOpts.map(function (t) { return el('button', { type: 'button', 'aria-pressed': String(!!S.form.tags[t]), text: t, onclick: function () { S.form.tags[t] = !S.form.tags[t]; render(); } }); }))]),
      el('p', { class: 'muted', style: 'margin:0', text: 'Only share posts that are public. Others see your first name, last initial and school with the post.' }),
      S.formErr ? el('div', { class: 'bad', role: 'alert', text: S.formErr }) : null,
      el('div', { class: 'row' }, [el('button', { type: 'submit', class: 'btn', disabled: S.sending, text: S.sending ? 'Sharing…' : 'Share' }),
        el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: function () { S.composer = false; S.formErr = ''; render(); } })])]);
  }
  function collegeBar(p) {
    var list = myColleges(p), own = p.segment !== 'prospective' && p.school ? p.school : '';
    if (S.removed && list.indexOf(S.removed) < 0) {
      // just removed: offer Undo (the student's own school is easy to lose by accident)
      var gone = S.removed;
      kids0 = el('span', { class: 'muted', role: 'status' }, ['Removed ' + shortOf(gone) + '. ',
        el('button', { type: 'button', class: 'undo', text: 'Undo', onclick: function () { S.removed = ''; setColleges([gone].concat(list)); } })]);
    } else var kids0 = null;
    var kids = [el('span', { class: 'muted', text: p.segment === 'prospective' ? 'Colleges you’re interested in' : 'Your colleges' })];
    list.forEach(function (n) {
      kids.push(el('span', { class: 'col', title: n === own ? n + ' (your school)' : n }, [shortOf(n), el('button', { type: 'button', 'aria-label': 'Remove ' + n + ' from your feed', text: '✕', onclick: function () { S.removed = n; setColleges(list.filter(function (x) { return x !== n; })); } })]));
    });
    if (kids0) kids.push(kids0);
    if (list.length < 3) {
      if (!S.adding) kids.push(el('button', { type: 'button', class: 'addc', text: '+ Add a college', onclick: function () { S.adding = true; render(); var x = document.getElementById('cvf-addc'); if (x) x.focus(); } }));
      else {
        var names = Object.keys(SCHOOLS).filter(function (n) { return list.indexOf(n) < 0; }).sort();
        if (own && list.indexOf(own) < 0) names = [own].concat(names.filter(function (n) { return n !== own; }));   // your own school first, to add it back
        kids.push(el('select', { id: 'cvf-addc', 'aria-label': 'Add a college to your feed', onchange: function (e) { var v = e.target.value; S.adding = false; if (v) setColleges(list.concat([v])); else render(); } },
          [el('option', { value: '', text: 'Choose a college…' })].concat(names.map(function (n) { return el('option', { value: n, text: n }); }))));
      }
    }
    if (!list.length && !kids0) kids.push(el('span', { class: 'muted', text: 'No colleges chosen. Add one to see videos about it.' }));
    return el('div', { class: 'chips cols' }, kids);
  }
  function section(title, more, body) {
    return el('section', { class: 'sec', 'aria-label': title }, [el('div', { class: 'sechead' }, [el('h2', { text: title }),
      more ? el('button', { type: 'button', class: 'more', text: 'See all ›', onclick: function () { S.tab = more; render(); window.scrollTo(0, S.root.getBoundingClientRect().top + window.scrollY - 80); } }) : null]), body]);
  }
  // "Because you asked about…": topics from Ask Caravan, with their videos and posts (live), or snapshot matches (preview)
  function askedSection(p, shorts, ig, d) {
    var list = askedPhrases().slice(0, 3); if (!list.length) return null;
    var words = function (k) { return k.split(' ').filter(function (w) { return w.length >= 3; }); };
    var hit = function (x, k) { if (x.asked) return x.asked === k; var t = textOf(x); var w = words(k); return w.length > 0 && w.some(function (q) { return new RegExp('\\b' + q.replace(/[^a-z0-9]/g, '') + '\\b').test(t); }); };
    var items = [];
    shorts.concat(ig).forEach(function (x) { if (list.some(function (k) { return hit(x, k); }) && items.indexOf(x) < 0) items.push(x); });
    items.sort(function (a, b) { return (b.asked ? 1 : 0) - (a.asked ? 1 : 0); });
    var vids = items.filter(function (x) { return x.kind === 'video'; }).slice(0, 12), posts = items.filter(function (x) { return x.kind === 'instagram'; }).slice(0, 4);
    var chips = el('div', { class: 'chips' }, [el('span', { class: 'muted', text: 'From your questions in Ask Caravan:' })].concat(list.map(function (k) {
      return el('span', { class: 'c' }, [k + ' ', el('button', { type: 'button', class: 'lnk', style: 'min-height:24px;text-decoration:none', 'aria-label': 'Stop showing ' + k, text: '✕', onclick: function () { forgetAsked(k); } })]);
    })));
    var kids = [chips];
    if (vids.length) kids.push(el('div', { class: 'rail' }, vids.map(function (x, i) { return videoCard(x, p, vids, i); })));
    if (posts.length) kids.push(el('div', { class: 'pgrid' }, posts.map(function (x) { return igCard(x, p); })));
    if (!vids.length && !posts.length) kids.push(el('div', { class: 'note', text: d.live ? 'No videos or posts for these yet. Check back soon.' : 'Videos and Instagram posts for these questions show up on the Caravan website.' }));
    return section('Because you asked about…', '', el('div', { class: 'sec' }, kids));
  }
  function render() {
    if (!S.root) return;
    if (!document.getElementById('cvf-css')) document.head.appendChild(el('style', { id: 'cvf-css', text: CSS }));
    var p = P(), d = S.data || { videos: [], instagram: [], news: [], status: {} };
    var root = S.root, keepFocus = document.activeElement && root.contains(document.activeElement) ? document.activeElement.id : '';
    root.textContent = '';
    var box = el('div', { class: 'cvf' });
    var tailored = [p.country ? 'From ' + p.country : '', myColleges(p).indexOf(p.school) >= 0 ? p.school : ''].concat(interests(p)).filter(Boolean);   // a school removed from Your colleges isn't shown here either
    box.appendChild(el('div', null, [el('h1', { text: 'Feed' }),
      el('p', { class: 'lead', text: 'Videos from U.S. creators on colleges, visas and admissions, Instagram posts, student picks and headlines, picked for you.' })]));
    if (tailored.length) box.appendChild(el('div', { class: 'chips' }, [el('span', { class: 'muted', text: 'Tailored to' })].concat(tailored.map(function (t) { return el('span', { class: 'c', text: t }); }))));
    var tabs = [['foryou', 'For you'], ['videos', 'Videos'], ['instagram', 'Instagram'], ['picks', 'Student picks'], ['news', 'Headlines']];
    var tabsEl = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Feed sections' }, tabs.map(function (t) {
      return el('button', { type: 'button', role: 'tab', 'aria-selected': String(S.tab === t[0]), text: t[1], onclick: function () { S.tab = t[0]; render(); } });
    }));
    box.appendChild(tabsEl);
    if (S.formOk) box.appendChild(el('div', { class: 'ok', role: 'status', text: S.formOk }));
    if (S.loading && !S.data) { box.appendChild(el('p', { class: 'muted', text: 'Loading your feed…' })); root.appendChild(box); return; }

    var shorts = ranked(d.videos || d.shorts || [], p), ig = ranked(d.instagram || [], p), news = ranked(d.news || [], p);
    var picks = picksAsItems();
    var total = shorts.length + ig.length + news.length + picks.length;
    if (filtering()) { var kf = function (x) { return keep(x, p); }; shorts = shorts.filter(kf); ig = ig.filter(kf); news = news.filter(kf); picks = picks.filter(kf); }
    box.insertBefore(filterBar(p, shorts.length + ig.length + news.length + picks.length, total), tabsEl);
    var srs = searchSection(p); if (srs) box.insertBefore(srs, tabsEl);
    var nomatch = function () { return el('div', { class: 'note', text: 'Nothing here matches your search or topics. Try another word, or tap “Show everything”.' }); };
    var picksPop = ranked(picks, p), picksNew = picks.slice().sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
    var grid = function (list, fn, cls) { return el('div', { class: cls }, list.map(function (x) { return fn(x, p); })); };
    var empty = function (t) { return el('div', { class: 'note', text: t }); };

    if (S.tab === 'foryou') {
      var asec = askedSection(p, shorts, ig, d); if (asec) box.appendChild(asec);
      box.appendChild(composer(p));
      box.appendChild(collegeBar(p));
      var top = shorts.slice(0, 14);
      box.appendChild(section('Videos for you', shorts.length ? 'videos' : '', shorts.length ? el('div', { class: 'sec' }, [
        el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn', text: '▶ Watch', onclick: function () { openViewer(top, 0); } }),
          el('span', { class: 'muted', text: 'Plays here on Caravan. Scroll or swipe up for the next one.' })]),
        el('div', { class: 'rail' }, top.map(function (x, i) { return videoCard(x, p, top, i); }))]) : (filtering() ? nomatch() : statusNote('youtube'))));
      var picksTop = picksPop.slice(0, 4);
      box.appendChild(section('Popular with students', picks.length ? 'picks' : '', picksTop.length ? grid(picksTop, pickCard, 'pgrid')
        : (S.picksErr ? el('div', { class: 'bad', text: S.picksErr }) : filtering() ? nomatch() : empty(S.sbIn ? 'No student picks yet. Be the first to share an Instagram post or YouTube Short!' : 'Log in to see the Instagram posts and Shorts students share.'))));
      var rs = reelsSection(p, ig, '', 12); if (rs) box.appendChild(rs);
      var igPosts = ig.filter(function (x) { return !isReel(x); });
      if (igPosts.length || !rs) box.appendChild(section('On Instagram', ig.length ? 'instagram' : '', igPosts.length ? grid(igPosts.slice(0, 4), igCard, 'pgrid') : (filtering() ? nomatch() : statusNote('instagram'))));
      box.appendChild(section('Headlines', news.length ? 'news' : '', news.length ? grid(news.slice(0, 6), newsCard, 'nlist') : (filtering() ? nomatch() : empty('No headlines right now.'))));
    } else if (S.tab === 'videos') {
      box.appendChild(collegeBar(p));
      var topics = ['all'];
      shorts.forEach(function (x) { var t = x.school ? 'colleges' : x.topic; if (t && topics.indexOf(t) < 0) topics.push(t); });
      if (topics.indexOf(S.vtopic) < 0) S.vtopic = 'all';
      var shown = shorts.filter(function (x) { return S.vtopic === 'all' || (S.vtopic === 'colleges' ? !!x.school : x.topic === S.vtopic); });
      box.appendChild(section('Videos', '', shorts.length ? el('div', { class: 'sec' }, [
        el('div', { class: 'tabs', role: 'group', 'aria-label': 'Video topics' }, topics.map(function (t) {
          return el('button', { type: 'button', 'aria-pressed': String(S.vtopic === t), 'aria-selected': String(S.vtopic === t), text: t === 'all' ? 'All' : t === 'colleges' ? 'Your colleges' : t, onclick: function () { S.vtopic = t; render(); } });
        })),
        el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn', text: '▶ Watch ' + shown.length + ' videos', onclick: function () { openViewer(shown, 0); } })]),
        el('div', { class: 'sgrid' }, shown.map(function (x, i) { return videoCard(x, p, shown, i); }))]) : (filtering() ? nomatch() : statusNote('youtube'))));
    } else if (S.tab === 'instagram') {
      var rs2 = reelsSection(p, ig, 'Reels', 60); if (rs2) box.appendChild(rs2);
      var cst = (d.status || {}).instagram_creators;
      if (d.live && cst === 'hashtag_not_approved') box.appendChild(el('div', { class: 'note', text: 'Reels from international student creators turn on once Meta approves Caravan’s Instagram Public Content Access. Featured reels picked by the Caravan team show above.' }));
      var posts2 = ig.filter(function (x) { return !isReel(x); });
      if (posts2.length || !rs2) box.appendChild(section(rs2 ? 'Posts' : 'Instagram', '', posts2.length ? grid(posts2, igCard, 'pgrid') : (filtering() ? nomatch() : statusNote('instagram'))));
    } else if (S.tab === 'picks') {
      box.appendChild(composer(p));
      var sorter = el('div', { class: 'tabs', role: 'group', 'aria-label': 'Sort student picks' }, [['popular', 'Popular'], ['new', 'Newest']].map(function (o) {
        return el('button', { type: 'button', 'aria-pressed': String(S.sortPicks === o[0]), 'aria-selected': String(S.sortPicks === o[0]), text: o[1], onclick: function () { S.sortPicks = o[0]; render(); } });
      }));
      var list = S.sortPicks === 'new' ? picksNew : picksPop;
      box.appendChild(section('Student picks', '', el('div', { class: 'sec' }, [sorter, list.length ? grid(list, pickCard, 'pgrid')
        : (S.picksErr ? el('div', { class: 'bad', text: S.picksErr }) : filtering() ? nomatch() : empty(S.sbIn ? 'No student picks yet. Be the first to share an Instagram post or YouTube Short!' : 'Log in to see the Instagram posts and Shorts students share.'))])));
    } else {
      box.appendChild(section('Headlines', '', news.length ? grid(news, newsCard, 'nlist') : (filtering() ? nomatch() : empty('No headlines right now.'))));
    }
    var sources = 'Videos: YouTube Data API, played in YouTube’s own player. Instagram: Meta’s Instagram API and official embeds. Headlines: publishers’ public RSS feeds; each links to the original article.';
    box.appendChild(el('p', { class: 'muted', text: (d.live ? '' : (d.at ? 'Headlines saved ' + new Date(d.at).toLocaleDateString([], { month: 'short', day: 'numeric' }) + '. ' : '')) + sources }));
    root.appendChild(box);
    if (keepFocus) { var f = document.getElementById(keepFocus); if (f) { f.focus(); if (f.id === 'cvf-q' && f.setSelectionRange) { var n = f.value.length; try { f.setSelectionRange(n, n); } catch (e) {} } } }
  }

  // ---------- mount ----------
  function attach() {
    var root = document.getElementById('caravan-feed-root');
    if (!root) { S.root = null; return; }
    var props = ['data-country', 'data-school', 'data-hobbies', 'data-major', 'data-segment', 'data-chat-school'].map(function (k) { return root.getAttribute(k) || ''; }).join('§');
    if (root !== S.root || props !== S.props) { S.root = root; S.props = props; S.playing = {}; load(); }
  }
  function boot() {
    attach();
    new MutationObserver(attach).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-country', 'data-school', 'data-hobbies', 'data-major', 'data-segment', 'data-chat-school'] });
    try { if (window.CaravanAuth && window.CaravanAuth.onChange) window.CaravanAuth.onChange(function () { if (S.root) loadPicks(); }); } catch (e) {}
  }
  window.CaravanFeed = { refresh: function () { if (S.root) load(); }, noteQuestion: noteQuestion };
  setInterval(function () { if (S.askedDirty && S.root && document.body.contains(S.root) && S.root.offsetParent !== null && !S.loading) load(); }, 1500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
