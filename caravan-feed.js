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
  var SCHOOLS = {"University of Georgia":["University of Georgia",["university of georgia"]],"Princeton University":["Princeton University",["princeton university"]],"Barnard College":["Barnard College",["barnard","barnard college"]],"Georgetown University":["Georgetown University",["georgetown","georgetown university"]],"Swarthmore College":["Swarthmore College",["swarthmore college","swat"]],"Tufts University":["Tufts University",["tufts university"]],"Johns Hopkins University":["Johns Hopkins University",["johns hopkins","johns hopkins university"]],"Northwestern University":["Northwestern University",["northwestern university"]],"Pomona College":["Pomona College",["pomona college"]],"Georgia State University":["Georgia State University",["georgia state university"]],"University of Pennsylvania":["Penn",["penn","university of pennsylvania","upenn"]],"Massachusetts Institute of Technology":["MIT",["massachusetts institute of technology","mit"]],"Emory University":["Emory University",["emory university"]],"Brown University":["Brown University",["brown university"]],"Davidson College":["Davidson College",["davidson college"]],"Harvey Mudd College":["Harvey Mudd College",["harvey mudd college","hmc","mudd"]],"Claremont McKenna College":["Claremont McKenna College",["claremont mckenna college"]],"Rice University":["Rice University",["rice university"]],"University of North Carolina at Chapel Hill":["UNC",["unc","unc chapel hill","university of north carolina at chapel hill"]],"Carnegie Mellon University":["CMU",["carnegie mellon","carnegie mellon university","cmu"]],"California Institute of Technology":["Caltech",["california institute of technology","caltech"]],"University of Chicago":["University of Chicago",["university of chicago"]],"Vanderbilt University":["Vanderbilt University",["vanderbilt university"]],"University of Florida":["UF",["university of florida"]],"Washington University in St. Louis":["WashU",["washington university in st louis","washington university in st. louis","washu"]],"Wellesley College":["Wellesley College",["wellesley college"]],"Harvard University":["Harvard University",["harvard university"]],"Middlebury College":["Middlebury College",["middlebury college"]],"Amherst College":["Amherst College",["amherst college"]],"Yale University":["Yale University",["yale university"]],"Dartmouth College":["Dartmouth College",["big green","dartmouth","dartmouth college"]],"Georgia Institute of Technology":["Georgia Tech",["georgia institute of technology","georgia tech"]],"Stanford University":["Stanford University",["stanford university"]],"Columbia University":["Columbia University",["columbia university"]],"Duke University":["Duke University",["duke university"]],"University of California - Los Angeles":["UCLA",["ucla","university of california, los angeles"]],"University of Michigan - Ann Arbor":["University of Michigan",["university of michigan"]],"Cornell University":["Cornell University",["cornell university"]],"University of Texas - Austin":["UT Austin",["the university of texas at austin","university of texas at austin","ut austin"]],"University of Illinois Urbana-Champaign":["UIUC",["uiuc"]],"University of Southern California":["USC",["university of southern california","usc"]],"Boston University":["BU",["boston university"]],"University of California - Berkeley":["UC Berkeley",["uc berkeley","university of california, berkeley"]],"University of Wisconsin-Madison":["University of Wisconsin-Madison",[]],"University of California - San Diego":["UCSD",["uc san diego","ucsd","university of california, san diego"]],"Northeastern University":["Northeastern University",["northeastern university"]],"University of California - Davis":["UC Davis",["uc davis","university of california, davis"]],"University of Washington":["UW",["university of washington"]],"New York University":["NYU",["new york university","nyu"]],"The Ohio State University":["Ohio State",["ohio state","ohio state university","the ohio state university"]],"Virginia Tech":["Virginia Tech",["virginia polytechnic institute and state university","virginia tech"]],"Penn State":["Penn State",["penn state","penn state university park","pennsylvania state university"]],"University of Arizona":["Arizona", []],"Arizona State University":["ASU", []],"Berklee College of Music":["Berklee", []],"University at Buffalo":["UB", []],"Brigham Young University-Hawaii":["BYU–Hawaii", []],"Florida International University":["FIU", []],"George Mason University":["George Mason", []],"Indiana University Bloomington":["IU", []],"Michigan State University":["Michigan State", []],"The New School":["The New School", []],"Purdue University":["Purdue", []],"University of Rochester":["Rochester", []],"Rutgers University":["Rutgers", []],"Savannah College of Art and Design":["SCAD", []],"Stony Brook University":["Stony Brook", []],"School of Visual Arts":["SVA", []],"Syracuse University":["Syracuse", []],"University of Central Florida":["UCF", []],"University of California - Irvine":["UC Irvine", []],"University of Cincinnati":["Cincinnati", []],"University of California - Santa Barbara":["UCSB", []],"University of Houston":["UH", []],"University of Illinois Chicago":["UIC", []],"University of Massachusetts Amherst":["UMass Amherst", []],"University of Minnesota":["UMN", []],"University of South Florida":["USF", []],"University of Texas at Arlington":["UT Arlington", []],"University of Utah":["Utah", []]};   // college -> [short name, other names] (from Ask Caravan's school list)
  var COL_KEY = 'caravan.feed.colleges', COL_KEY2 = 'caravan.feed.colleges.v2', INT_KEY = 'caravan.feed.interests';
  var S = { vtopic: 'all', viewer: null, adding: false, root: null, props: '', tab: 'short', data: null, loading: false, err: '', picks: [], picksErr: '', sbIn: false,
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
  // ---------- does a video or post reference a college? (same rule as the feed server: college_refs.py) ----------
  // Per college: [phrases (whole words, any case), acronyms (exact case: MIT, USC…), hashtag prefixes, phrases removed first].
  // The server tags each item with `refs` (it also counts @mentions of a college's accounts); this copy covers student
  // picks, the saved preview videos and anything from an older server.
  var CREFS = {"Amherst College":[["amherst college"],[],["amherstcollege"],[]],"Arizona State University":[["arizona state","sun devils?"],["ASU"],["arizonastate","sundevil","forksup"],[]],"Barnard College":[["barnard"],[],["barnard"],[]],"Berklee College of Music":[["berklee"],[],["berklee"],[]],"Boston University":[["boston university"],["BU"],["bostonuniversity","buterriers"],[]],"Brigham Young University-Hawaii":[["byu[- ]?hawai'?i","byu[- ]h","brigham young university[- ]?hawai'?i"],["BYUH"],["byuh"],[]],"Brown University":[["brown university","brown u"],[],["brownuniversity","brownu"],[]],"California Institute of Technology":[["caltech","california institute of technology"],[],["caltech"],[]],"Carnegie Mellon University":[["carnegie mellon"],["CMU"],["carnegiemellon"],[]],"Claremont McKenna College":[["claremont mckenna"],["CMC"],["claremontmckenna"],[]],"Columbia University":[["columbia university","columbia"],[],["columbiauniversity","columbiau","columbiasipa","columbiabusiness","columbiaengineering"],["british columbia","district of columbia","columbia,? (sc|mo|md|south carolina|missouri|maryland)","columbia college chicago","columbia sportswear","columbia pictures","columbia records"]],"Cornell University":[["cornell"],[],["cornell"],[]],"Dartmouth College":[["dartmouth"],[],["dartmouth"],["umass dartmouth","dartmouth,? (ns|nova scotia|ma)"]],"Davidson College":[["davidson college"],[],["davidsoncollege","davidsonwildcats"],[]],"Duke University":[["duke university","blue devils","at duke","duke students?","duke campus"],[],["dukeuniversity","dukeu","goduke","dukeblue"],["duke kunshan","duke energy"]],"Emory University":[["emory"],[],["emory"],[]],"Florida International University":[["florida international university"],["FIU"],["fiu","floridainternational"],[]],"George Mason University":[["george mason"],["GMU"],["georgemason","gmu"],[]],"Georgetown University":[["georgetown"],[],["georgetown","hoyas","hoyasaxa"],["georgetown,? (tx|texas|ky|kentucky|guyana)","georgetown college"]],"Georgia Institute of Technology":[["georgia tech","georgia institute of technology","gatech"],[],["georgiatech","gatech"],[]],"Georgia State University":[["georgia state"],["GSU"],["georgiastate"],[]],"Harvard University":[["harvard"],[],["harvard"],[]],"Harvey Mudd College":[["harvey mudd"],["HMC"],["harveymudd"],[]],"Indiana University Bloomington":[["indiana university","iu bloomington"],["IU","IUB"],["indianauniversity","iubloomington","iuhoosiers","gohoosiers"],[]],"Johns Hopkins University":[["johns hopkins"],["JHU"],["johnshopkins","jhu"],[]],"Massachusetts Institute of Technology":[["massachusetts institute of technology"],["MIT"],["mitadmissions","massachusettsinstituteoftechnology"],[]],"Michigan State University":[["michigan state"],["MSU"],["michiganstate"],[]],"Middlebury College":[["middlebury"],[],["middlebury"],[]],"New York University":[["new york university","nyu"],["NYU"],["nyu"],[]],"Northeastern University":[["northeastern university","at northeastern","northeastern students?","northeastern'?s"],["NEU"],["northeastern","nuhuskies"],["northeastern illinois","northeastern state"]],"Northwestern University":[["northwestern university","northwestern"],[],["northwestern","nuwildcats"],["northwestern (us|united states|states|region|ontario)","pacific northwest\\w*","northwestern state","northwestern mutual"]],"Penn State":[["penn state","pennsylvania state university"],["PSU"],["pennstate","wearepennstate"],["portland state"]],"Pomona College":[["pomona college"],[],["pomonacollege","pomonasagehens"],["cal poly pomona"]],"Princeton University":[["princeton"],[],["princeton"],["princeton review"]],"Purdue University":[["purdue"],[],["purdue","boilerup"],[]],"Rice University":[["rice university","rice owls","at rice","rice students?"],[],["riceuniversity","riceu","riceowls"],[]],"Rutgers University":[["rutgers"],[],["rutgers"],[]],"Savannah College of Art and Design":[["savannah college of art and design","scad"],["SCAD"],["scad"],[]],"School of Visual Arts":[["school of visual arts"],["SVA"],["svanyc","schoolofvisualarts"],[]],"Stanford University":[["stanford"],[],["stanford"],[]],"Stony Brook University":[["stony brook"],["SBU"],["stonybrook"],[]],"Swarthmore College":[["swarthmore"],[],["swarthmore"],[]],"Syracuse University":[["syracuse"],[],["syracuse","cuse","orangenation"],[]],"The New School":[["the new school","parsons school of design","parsons nyc","parsons new school","eugene lang"],[],["thenewschool","newschool","parsonsnyc","parsonsschoolofdesign"],["new school (year|semester|term|supplies|day|week)"]],"The Ohio State University":[["ohio state","buckeyes"],["OSU"],["ohiostate","gobucks","buckeyes"],["oregon state","oklahoma state"]],"Tufts University":[["tufts"],[],["tufts"],[]],"University at Buffalo":[["university at buffalo","suny buffalo","ub bulls","ubuffalo"],["UB"],["ubuffalo","universityatbuffalo","ubbulls"],[]],"University of Arizona":[["university of arizona","uarizona","arizona wildcats"],[],["uarizona","universityofarizona"],["arizona state","northern arizona"]],"University of California - Berkeley":[["uc berkeley","cal berkeley","university of california,? berkeley","berkeley"],["UCB"],["ucberkeley","berkeley","calbears","gobears"],["berkeley college","berklee"]],"University of California - Davis":[["uc davis","university of california,? davis"],[],["ucdavis","aggiepride"],[]],"University of California - Irvine":[["uc irvine","university of california,? irvine"],["UCI"],["ucirvine","zotzot"],[]],"University of California - Los Angeles":[["ucla","university of california,? los angeles"],[],["ucla","gobruins"],[]],"University of California - San Diego":[["uc san diego","ucsd","university of california,? san diego"],[],["ucsd","ucsandiego"],[]],"University of California - Santa Barbara":[["uc santa barbara","ucsb","university of california,? santa barbara"],[],["ucsb","ucsantabarbara"],[]],"University of Central Florida":[["university of central florida"],["UCF"],["ucf","chargeon"],[]],"University of Chicago":[["university of chicago","uchicago","u of chicago"],[],["uchicago","universityofchicago"],[]],"University of Cincinnati":[["university of cincinnati","uofcincy","uc bearcats"],[],["uofcincy","ucincinnati","uofcincinnati","bearcats"],[]],"University of Florida":[["university of florida","uf gators","uflorida"],["UF"],["uflorida","ufl","gogators","universityofflorida"],[]],"University of Georgia":[["university of georgia"],["UGA"],["universityofgeorgia","godawgs","ugadawgs"],[]],"University of Houston":[["university of houston","uh cougars"],[],["uofh","universityofhouston","uhcougars","gocoogs"],[]],"University of Illinois Chicago":[["university of illinois (at )?chicago"],["UIC"],["uicflames"],[]],"University of Illinois Urbana-Champaign":[["uiuc","university of illinois (at )?urbana[- ]champaign","illinois urbana[- ]champaign","urbana[- ]champaign"],["UIUC"],["uiuc","illini"],[]],"University of Massachusetts Amherst":[["umass amherst","umass","university of massachusetts( amherst)?"],[],["umassamherst","umass"],["umass (boston|lowell|dartmouth|medical|chan)","university of massachusetts (boston|lowell|dartmouth|medical|chan)"]],"University of Michigan - Ann Arbor":[["university of michigan","umich","ann arbor","michigan wolverines"],["UMich"],["umich","goblue","annarbor","universityofmichigan"],["michigan state","university of michigan[- ](dearborn|flint)"]],"University of Minnesota":[["university of minnesota","umn","minnesota gophers"],["UMN"],["umn","gophers","skiumah","universityofminnesota"],[]],"University of North Carolina at Chapel Hill":[["unc[- ]chapel hill","university of north carolina at chapel hill","chapel hill","tar ?heels?"],["UNC"],["uncch","goheels","tarheel","chapelhill"],["unc (charlotte|greensboro|wilmington|asheville|pembroke)"]],"University of Pennsylvania":[["university of pennsylvania","upenn","penn","wharton"],["UPenn"],["upenn","wharton","pennquakers"],["penn state","pennsylvania state","penn station","sean penn","penn (and|&) teller","penn quarter"]],"University of Rochester":[["university of rochester","u of rochester","urochester"],["UofR"],["uofrochester","urochester","universityofrochester"],["rochester institute of technology","rochester,? mn"]],"University of South Florida":[["university of south florida"],["USF"],["usfbulls","usftampa","gobulls"],["university of san francisco","usfca"]],"University of Southern California":[["university of southern california","trojan family"],["USC"],["fighton","trojanfamily","usctrojans","uscedu"],[]],"University of Texas - Austin":[["ut austin","ut-austin","university of texas at austin","utaustin","longhorns","hook ?'?em"],[],["utaustin","hookem","longhorns"],[]],"University of Texas at Arlington":[["ut arlington","university of texas at arlington","utarlington"],["UTA"],["utarlington","utamavericks","utamavs"],[]],"University of Utah":[["university of utah","uofu","u of u","utah utes"],["UofU"],["uofu","universityofutah","goutes"],["utah state","utah valley","utah tech"]],"University of Washington":[["university of washington","uw seattle","udub","uw huskies"],[],["uwseattle","udub","uwhuskies","universityofwashington"],["washington university","washington state"]],"University of Wisconsin-Madison":[["uw[- ]madison","university of wisconsin([- ]madison)?","uwmadison","wisconsin[- ]madison","wisconsin badgers"],[],["uwmadison","onwisconsin","uwbadgers","wisconsinbadgers"],["university of wisconsin[- ](milwaukee|eau claire|la crosse|green bay|stout|whitewater|oshkosh|stevens point|platteville|river falls|parkside|superior)"]],"Vanderbilt University":[["vanderbilt","vandy"],[],["vanderbilt","vandy","anchordown"],[]],"Virginia Tech":[["virginia tech","hokies","virginia polytechnic"],[],["virginiatech","hokies","gohokies"],[]],"Washington University in St. Louis":[["washington university in st\\.? ?louis","washu","wash u","wustl"],["WashU","WUSTL"],["washu","wustl"],[]],"Wellesley College":[["wellesley"],[],["wellesley"],[]],"Yale University":[["yale"],[],["yale"],[]]};
  var CRX = Object.keys(CREFS).map(function (name) {
    var t = CREFS[name], tags = t[2].concat(t[1].map(function (a) { return a.toLowerCase() + '(?![a-z])'; }));
    return { name: name, ci: t[0].length ? new RegExp('(?:^|[^a-z0-9])(?:' + t[0].join('|') + ')(?![a-z])', 'i') : null,
      cs: t[1].length ? new RegExp('(?:^|[^A-Za-z0-9])(?:' + t[1].join('|') + ')(?![A-Za-z])') : null,
      tag: tags.length ? new RegExp('#(?:' + tags.join('|') + ')', 'i') : null, not: t[3].length ? new RegExp('(?:' + t[3].join('|') + ')', 'gi') : null };
  });
  function collegeRefs(text) {
    text = String(text || ''); if (!text) return [];
    return CRX.filter(function (r) { var t = r.not ? text.replace(r.not, ' ') : text; return (r.ci && r.ci.test(t)) || (r.cs && r.cs.test(t)) || (r.tag && r.tag.test(t)); }).map(function (r) { return r.name; });
  }
  // the colleges an item is about: named in its title/caption/description, or (Instagram) posted by that college's own account
  function refsOf(x) {
    if (Array.isArray(x.refs)) return x.refs;
    if (!x._refs) {
      var r = collegeRefs([x.title, x.caption, x.channel, x.description, x.summary].filter(Boolean).join(' '));
      if (x.kind === 'instagram' && x.school && r.indexOf(x.school) < 0) r.unshift(x.school);
      x._refs = r;
    }
    return x._refs;
  }
  function aboutCollege(x, name) { return refsOf(x).some(function (r) { return sameSchool(r, name); }); }
  function collegeLabel(x) { var m = aboutMine(x, P()), r = refsOf(x); return m.length ? shortOf(m[0]) : x.school ? shortOf(x.school) : r.length ? shortOf(r[0]) : ''; }
  function aboutMine(x, p) { return myColleges(p).filter(function (c) { return aboutCollege(x, c); }); }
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
    if ((m = /^https?:\/\/(?:www\.|m\.)?tiktok\.com\/@([A-Za-z0-9._]{2,24})\/video\/(\d{8,25})/i.exec(u))) return { platform: 'tiktok', url: 'https://www.tiktok.com/@' + m[1] + '/video/' + m[2], id: m[2] };
    return null;
  }
  function ttId(u) { var m = /tiktok\.com\/@[A-Za-z0-9._]+\/video\/(\d{8,25})/.exec(u || ''); return m ? m[1] : ''; }
  function ttHandle(u) { var m = /tiktok\.com\/@([A-Za-z0-9._]+)/.exec(u || ''); return m ? '@' + m[1] : 'TikTok'; }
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

  // Website: the Supabase client is created a moment after this script runs (supabase-js loads from a CDN). Wait for it
  // (up to 8 s) instead of falling back to the preview database, which is empty on the website.
  function sbReady() {
    return new Promise(function (res) { var n = 0, t = setInterval(function () { var c = window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); if (c || ++n > 53) { clearInterval(t); res(c || null); } }, 150); });
  }
  function load() {
    if (window.CARAVAN_WEBSITE === true && !(window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client()) && !S.sbWaited) { S.sbWaited = true; S.loading = true; render(); sbReady().then(function () { load(); }); return; }
    var p = P(), cm = COUNTRY[p.country] || ['', ''];
    S.loading = true; S.err = ''; S.askedDirty = false; render();
    var c = sb();
    var live = c && c.functions ? c.functions.invoke('feed', { body: { collegeId: slugOf(targetCollege(p)), categories: SHORT_CATS.map(function (c) { return c.id; }), day: new Date().toISOString().slice(0, 10), country: p.country, region: cm[0], newsRegion: cm[1], school: myColleges(p).indexOf(p.school) >= 0 ? p.school : '', interests: interests(p), schools: myColleges(p).map(schoolQuery), asked: askedPhrases().slice(0, 3) } })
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
    return { videos: (snap.videos || []).filter(function (x) { return !x.school || cols.some(function (c) { return aboutCollege(x, c); }); }), instagram: [], news: news, status: { youtube: (snap.videos || []).length ? 'snapshot' : 'offline', instagram: 'offline', news: news.length ? 'snapshot' : 'empty' }, at: snap.at, live: false };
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
      return aboutMine(x, p).length > 0;   // named in it, or from that college's own Instagram account
    }
    if (k === 'Culture' && p.country && t.indexOf(p.country.toLowerCase()) >= 0) return true;
    var rx = null; INTS.forEach(function (i) { if (i[0] === k) rx = i[1]; });
    return !!(rx && rx.test(t));
  }
  // The topics actually in force: "Your colleges" only counts while the student has colleges (its chip disappears
  // when they remove them all, and a hidden filter must not keep hiding everything).
  function activeInts(p) { var has = myColleges(p).length > 0; return S.fint.filter(function (k) { return k !== 'Your colleges' || has; }); }
  // The college the student tapped in "Your colleges" (S.fcol): only content about it, from its own accounts or naming it.
  function fcol(p) { return S.fcol && myColleges(p).indexOf(S.fcol) >= 0 ? S.fcol : ''; }
  // A search that names a college ("NYU housing"): that college must be referenced; the other words still must match.
  function searchColleges(q) {
    var hit = collegeRefs(q); if (!hit.length) return { cols: [], rest: q };
    var rest = q;
    hit.forEach(function (n) {
      var t = CREFS[n], names = [n, shortOf(n)].concat(t[0], t[1]);
      names.forEach(function (w) { try { rest = rest.replace(new RegExp('(^|[^a-z0-9#@])#?(?:' + w + ')(?![a-z])', 'gi'), ' '); } catch (e) {} });   // the aliases are regex fragments
    });
    return { cols: hit, rest: rest.replace(/\s+/g, ' ').trim() };
  }
  function keep(x, p) {
    var fc = fcol(p);
    if (fc && !aboutCollege(x, fc)) return false;
    if (x.search) return true;   // live search results already match the search words
    var ints = activeInts(p);
    // featured Instagram posts carry no caption to classify, so topic chips don't hide them (the search box still can)
    var untagged = x.kind === 'instagram' && x.featured && !String(x.caption || '').trim();
    if (ints.length && !untagged && !ints.some(function (k) { return hasInt(x, k, p); })) return false;
    var q = S.fq.trim().toLowerCase(), sq = q ? searchColleges(S.fq.trim()) : null;
    if (sq && sq.cols.length) { if (!sq.cols.some(function (c) { return aboutCollege(x, c); })) return false; q = sq.rest.toLowerCase(); }
    if (q) { var t = textOf(x) + ' ' + String(x.topic || '').toLowerCase() + ' ' + String(x.source || '').toLowerCase() + ' ' + String(x.school || '').toLowerCase() + ' ' + String(x.author || '').toLowerCase();
      t += ' ' + String(x.from || '').toLowerCase();
      if (!q.split(/\s+/).every(function (w) { return t.indexOf(w) >= 0; })) return false; }
    return true;
  }
  function filtering() { var p = P(); return !!(activeInts(p).length || S.fq.trim() || fcol(p)); }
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
        el('button', { type: 'button', class: 'lnk', text: 'Show everything', onclick: function () { S.fint = []; S.fq = ''; S.fcol = ''; storeInts(); render(); } })]) : null
    ]);
  }

  // ---------- ranking ----------
  function textOf(x) { return ((x.title || '') + ' ' + (x.caption || '') + ' ' + (x.channel || '') + ' ' + (x.why || '') + ' ' + (x.tags || []).join(' ')).toLowerCase(); }
  function normSchool(n) { return String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|of|at|in)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
  function sameSchool(a, b) { a = normSchool(a); b = normSchool(b); return !!a && !!b && (a === b || a.indexOf(b) === 0 || b.indexOf(a) === 0); }
  function personal(x, p) {
    var t = textOf(x), s = 0, why = [];
    if (p.country && t.indexOf(p.country.toLowerCase()) >= 0) { s += 0.6; why.push('From ' + p.country); }
    if (x.country && x.country === p.country) { s += 0.6; if (why.indexOf('From ' + p.country) < 0) why.push('Shared by a student from ' + p.country); }
    if (x.kind === 'video') {
      var vm = aboutMine(x, p); if (vm.length) { s += 0.9; why.push(shortOf(vm[0])); }
      var boost = { prospective: ['Admissions', 'Scholarships', 'Visa'], incoming: ['Visa', 'Student life', 'Visa policy'], current: ['OPT & CPT', 'Visa policy', 'Student life'] }[p.segment] || [];
      if (boost.indexOf(x.topic) >= 0) s += 0.5;
      if (x.topic && x.topic !== 'Your colleges' && why.indexOf(x.topic) < 0) why.push(x.topic);
      return { s: s, why: why };
    }
    var im = x.kind !== 'pick' ? aboutMine(x, p) : [];
    if (im.length) { s += 0.9; why.push(shortOf(im[0])); }
    else if (x.school && x.school === p.school && myColleges(p).indexOf(p.school) >= 0) { s += 0.4; why.push('Shared at ' + p.school); }
    interests(p).forEach(function (i) { if (i && t.indexOf(i.toLowerCase()) >= 0) { s += 0.4; why.push(i); } });
    return { s: s, why: why };
  }
  function score(x, p) {
    var age = Math.max(0, (Date.now() - new Date(x.published || x.created_at || 0).getTime()) / 864e5) || 30;
    var pop = x.kind === 'video' || x.kind === 'short' ? Math.log10((x.views || 0) + 10) / 7 : x.kind === 'instagram' ? Math.log10((x.likes || 0) + 10) / 5
      : x.kind === 'pick' ? Math.log10((x.likes || 0) * 10 + 10) / 2 : 0.3;
    return pop + personal(x, p).s + (x.asked ? 0.7 : 0) + Math.exp(-age / 14) * 0.5 + rxBoost(x);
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

  // ---------- student reactions: heart (key 'like'), like (key 'rec'), save (any video, reel, post or pick) ----------
  // Two places to keep them, whichever this page can reach:
  //  - Caravan website (Netlify): Supabase, feed_reactions.sql. Each reaction is a row; the page reads the student's own
  //    reactions and per-item totals (no names), and sets one reaction at a time through set_feed_reaction.
  //  - claude.ai preview: the page's shared database, one document per student (feedreact/<their id>); totals are counted here.
  // Totals push popular items up the feed (a like counts double).
  var RX = { mode: '', db: null, uid: '', ready: false, docs: {}, counts: {}, base: { like: {}, rec: {}, save: {} }, mine: { like: {}, rec: {}, save: {} },
    bars: [], timer: null, writing: false, again: false, unsub: null, poll: null, err: '', gen: 0,
    peer: {}, peerVer: 0, sim: null, simVer: -1, noSource: false, peerShown: false };
  function rxKey(x) {
    var u = String(x.url || x.id || ''), h = 5381;
    for (var i = 0; i < u.length; i++) h = ((h * 33) ^ u.charCodeAt(i)) >>> 0;
    return 'k' + h.toString(36) + u.length.toString(36);
  }
  function rxCounts(x) {
    var k = rxKey(x), c = { like: 0, rec: 0, save: 0 };
    if (RX.mode === 'sb') {   // server totals, corrected for what this student changed since they were loaded
      var s = RX.counts[k] || {};
      ['like', 'rec', 'save'].forEach(function (t) { c[t] = Math.max(0, (s[t] || 0) - (RX.base[t][k] ? 1 : 0) + (RX.mine[t][k] ? 1 : 0)); });
      return c;
    }
    Object.keys(RX.docs).forEach(function (id) {
      var d = id === RX.uid ? RX.mine : RX.docs[id];
      if (!d) return;
      ['like', 'rec', 'save'].forEach(function (t) { if (d[t] && d[t][k]) c[t]++; });
    });
    return c;
  }
  function rxBoost(x) {
    var c = rxCounts(x), n = c.like + 2 * c.rec + c.save, b = n ? Math.log10(1 + n) * 0.9 : 0;
    var peer = RX.peer[rxKey(x)] || 0;   // reactions from students at the same school or in the same field
    if (peer) b += Math.log10(1 + peer) * 1.2;
    return b + simBoost(x);
  }
  // "More like this": items that share a channel / creator or title keywords with what similar students reacted to.
  function simTerms(x) {
    var t = [], who = String(x.channel || x.from || x.author || '').toLowerCase().trim();
    if (who) t.push('@' + who);
    kw(x.title || x.caption || x.name || '').split(' ').forEach(function (w) { if (w.length >= 4) t.push(w); });
    if (x.topic) t.push('#' + String(x.topic).toLowerCase());
    return t;
  }
  function simBoost(x) {
    if (!S.data || !Object.keys(RX.peer).length) return 0;
    if (RX.simVer !== RX.peerVer) {   // rebuild the term weights once per peer refresh
      RX.simVer = RX.peerVer; RX.sim = {};
      (S.data.videos || []).concat(S.data.instagram || []).forEach(function (y) {
        var w = RX.peer[rxKey(y)]; if (!w) return;
        simTerms(y).forEach(function (t) { RX.sim[t] = (RX.sim[t] || 0) + w; });
      });
    }
    if (RX.peer[rxKey(x)]) return 0;   // already boosted directly
    var hit = 0; simTerms(x).forEach(function (t) { if (RX.sim[t]) hit += t.charAt(0) === '@' ? 2 : 1; });
    return Math.min(hit, 4) * 0.12;
  }
  function rxOn(x, t) { return !!(RX.mine[t] && RX.mine[t][rxKey(x)]); }
  function rxMeta(x) {   // just enough to show a saved item again in the Saved tab
    var m = {}; ['kind', 'url', 'id', 'title', 'channel', 'thumb', 'vertical', 'seconds', 'views', 'from', 'name', 'avatar', 'caption', 'type', 'platform', 'author', 'school', 'published', 'topic', 'likes', 'creator']
      .forEach(function (f) { var v = x[f]; if (v != null && v !== '') m[f] = typeof v === 'string' ? v.slice(0, 400) : v; });
    m.savedAt = new Date().toISOString(); return m;
  }
  function rxSource(btn, x) {   // which feed section the click came from: asked / videos / instagram / picks (+ the tab)
    var sec = btn && btn.closest ? btn.closest('section') : null, lbl = sec ? sec.getAttribute('aria-label') || '' : '';
    var where = /asked about/i.test(lbl) ? 'asked' : x.kind === 'instagram' ? 'instagram' : x.kind === 'pick' ? 'picks' : 'videos';
    return (where + ':' + (S.tab || 'foryou')).replace(/[^a-z:_-]/g, '').slice(0, 40);
  }
  function rxToggle(x, t, btn) {
    if (!RX.ready) return;
    var k = rxKey(x), on = !rxOn(x, t), src = rxSource(btn, x);
    if (btn && on) { btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop'); }
    try { window.dispatchEvent(new CustomEvent('caravan-feed-reaction', { detail: { key: k, kind: t, on: on, source: src, item: { kind: x.kind, url: x.url, title: x.title || x.caption || '' } } })); } catch (e) {}
    RX.mine[t] = RX.mine[t] || {};
    if (on) RX.mine[t][k] = t === 'save' ? rxMeta(x) : 1; else delete RX.mine[t][k];
    if (t === 'save' && on) {   // keep the newest 150 saves (one document holds them all)
      var ks = Object.keys(RX.mine.save).sort(function (a, b) { return String(RX.mine.save[b].savedAt).localeCompare(String(RX.mine.save[a].savedAt)); });
      ks.slice(150).forEach(function (o) { delete RX.mine.save[o]; });
    }
    if (RX.mode === 'sb') {
      rxPaint(); if (t === 'save' && S.tab === 'saved') render();
      var args = { p_key: k, p_kind: t, p_on: on, p_meta: on && t === 'save' ? RX.mine.save[k] : null };
      if (!RX.noSource) args.p_source = src;   // the section, for the recommendation signal (needs feed_reactions.sql v2)
      sb().rpc('set_feed_reaction', args).then(function (r) {
        if (r.error && args.p_source && /p_source|schema cache|function/i.test(r.error.message || '')) {   // older SQL: send without it
          RX.noSource = true; delete args.p_source; return sb().rpc('set_feed_reaction', args);
        }
        return r;
      }).then(function (r) {
        if (!r.error) { RX.err = ''; rxPaint(); return; }
        if (on) delete RX.mine[t][k]; else RX.mine[t][k] = 1;   // undo on the page
        RX.err = /too_many/.test(r.error.message || '') ? 'You’ve reacted a lot today. Try again tomorrow.' : 'Couldn’t save that. Check your connection and try again.';
        rxPaint(); if (t === 'save' && S.tab === 'saved') render();
      });
      return;
    }
    RX.docs[RX.uid] = RX.mine;
    rxPaint();
    if (t === 'save' && S.tab === 'saved') render();
    clearTimeout(RX.timer); RX.timer = setTimeout(rxWrite, 400);
  }
  function rxWrite() {   // one write at a time; a change made meanwhile is sent right after
    if (RX.writing) { RX.again = true; return; }
    RX.writing = true;
    RX.db.doc('feedreact/' + RX.uid).set({ like: RX.mine.like, rec: RX.mine.rec, save: RX.mine.save, updated: new Date().toISOString() })
      .then(function () { RX.err = ''; }, function () { RX.err = 'Couldn’t save that. Check your connection and try again.'; rxPaint(); })
      .then(function () { RX.writing = false; if (RX.again) { RX.again = false; rxWrite(); } });
  }
  function rxBar(x, dark, noLike) {
    var bar = el('div', { class: 'rx' + (dark ? ' dk' : ''), role: 'group', 'aria-label': 'React to this' });
    bar._x = x; bar._noLike = !!noLike; RX.bars.push(bar); rxFill(bar);
    return bar;
  }
  function rxFill(bar) {
    var x = bar._x, c = rxCounts(x), off = !RX.ready;
    var why = off ? (RX.err || 'Log in to Caravan to heart, like and save videos') : '';
    var b = function (t, onTxt, offTxt, label) {
      var on = rxOn(x, t), n = c[t];
      return el('button', { type: 'button', class: 'rxb ' + t + (on ? ' on' : ''), 'aria-pressed': String(on), disabled: off, title: why || label,
        'aria-label': label + (n ? ' (' + n + ')' : ''), onclick: function (e) { e.stopPropagation(); rxToggle(x, t, e.currentTarget); } },
        [el('span', { 'aria-hidden': 'true', text: on ? onTxt : offTxt }), t === 'save' ? el('span', { class: 'w', text: on ? 'Saved' : 'Save' }) : n ? el('span', { text: String(n) }) : el('span', { class: 'w', text: t === 'rec' ? 'Like' : 'Heart' })]);
    };
    bar.textContent = '';
    if (!bar._noLike) bar.appendChild(b('like', '♥', '♡', rxOn(x, 'like') ? 'Remove your heart' : 'Heart this'));
    bar.appendChild(b('rec', '👍', '👍', rxOn(x, 'rec') ? 'Remove your like' : 'Like (helps other students find it)'));
    bar.appendChild(b('save', '🔖', '🔖', rxOn(x, 'save') ? 'Remove from Saved' : 'Save for later'));
    if (x.url && window.CaravanShare) bar.appendChild(el('button', { type: 'button', class: 'rxb share', 'aria-label': 'Share ' + (x.title || x.caption || 'this post'),
      onclick: function (e) { e.stopPropagation(); window.CaravanShare.open({ url: x.url, title: x.title || x.caption || (x.from ? 'Post from ' + x.from : 'A post on Caravan'), source: x.channel || x.source || x.from || '', kind: x.kind || '' }, e.currentTarget); } },
      [el('span', { 'aria-hidden': 'true', text: '↗' }), el('span', { class: 'w', text: 'Share' })]));
  }
  function rxPaint() {   // refresh every reaction bar on screen in place (cards keep their spot; ranking updates on the next render)
    RX.bars = RX.bars.filter(function (b) { return document.body.contains(b); });
    RX.bars.forEach(rxFill);
    var t = document.getElementById('cvf-rxerr'); if (t) t.textContent = RX.err || '';
  }
  function rxReset() {
    RX.gen++; RX.ready = false; RX.mode = ''; RX.docs = {}; RX.counts = {}; RX.err = ''; RX.peer = {}; RX.peerVer++; RX.peerShown = false;
    RX.base = { like: {}, rec: {}, save: {} }; RX.mine = { like: {}, rec: {}, save: {} };
    if (RX.unsub) { try { RX.unsub(); } catch (e) {} RX.unsub = null; }
    clearInterval(RX.poll); RX.poll = null;
  }
  function rxSbCounts(gen) {
    return sb().rpc('feed_reaction_counts').then(function (r) {
      if (gen !== RX.gen || r.error) return;
      var m = {}; (r.data || []).forEach(function (row) { m[row.item_key] = { like: row.likes || 0, rec: row.recs || 0, save: row.saves || 0 }; });
      RX.counts = m;
      ['like', 'rec', 'save'].forEach(function (t) { RX.base[t] = {}; Object.keys(RX.mine[t]).forEach(function (k) { RX.base[t][k] = 1; }); });   // totals now include this student's reactions
      rxPaint();
      return sb().rpc('feed_reaction_counts_peers').then(function (q) {   // needs feed_reactions.sql v2; skipped quietly before that
        if (gen !== RX.gen || q.error) return;
        var pm = {}; (q.data || []).forEach(function (row) { pm[row.item_key] = row.score || 0; });
        RX.peer = pm; RX.peerVer++;
        if (!RX.peerShown && Object.keys(pm).length && window.scrollY < 300 && !V) { RX.peerShown = true; render(); }   // re-rank once, before the student scrolls
      });
    });
  }
  function rxConnect() {
    rxReset(); rxPaint();
    var gen = RX.gen;
    signedIn().then(function (yes) {
      if (gen !== RX.gen) return;
      if (!yes) { rxConnectPreview(gen); return; }
      return sb().rpc('my_feed_reactions').then(function (r) {
        if (gen !== RX.gen) return;
        if (r.error) {
          if (/schema cache|my_feed_reactions/.test(r.error.message || '')) {   // not set up in Supabase yet: buttons off, with a note
            RX.err = 'Likes and saves aren’t set up in Caravan’s database yet (run feed_reactions.sql in Supabase).'; rxPaint(); return;
          }
          rxConnectPreview(gen); return;   // Supabase not reachable (e.g. the claude.ai preview): use the page's own database
        }
        var mine = { like: {}, rec: {}, save: {} };
        (r.data || []).forEach(function (row) { if (mine[row.kind]) mine[row.kind][row.item_key] = row.kind === 'save' ? (row.meta || {}) : 1; });
        RX.mine = mine; RX.mode = 'sb'; RX.ready = true;
        ['like', 'rec', 'save'].forEach(function (t) { Object.keys(mine[t]).forEach(function (k) { RX.base[t][k] = 1; }); });
        rxPaint(); if (S.tab === 'saved') render();
        rxSbCounts(gen);
        RX.poll = setInterval(function () { if (document.visibilityState === 'visible' && S.root && document.body.contains(S.root)) rxSbCounts(gen); }, 120000);
      }, function () { if (gen === RX.gen) rxConnectPreview(gen); });
    }).catch(function () {});
  }
  function rxConnectPreview(gen) {
    if (!window.claude || !window.claude.use) return;
    Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1]; if (!db || !user || !user.id) return;
      return user.id().then(function (uid) {
        if (!uid || gen !== RX.gen) return;
        RX.db = db; RX.uid = uid; RX.mode = 'db';
        return db.doc('feedreact/' + uid).get().then(function (s) {
          var d = s.exists ? s.data() || {} : {};
          RX.mine = { like: d.like || {}, rec: d.rec || {}, save: d.save || {} };
          RX.docs[uid] = RX.mine; RX.ready = true; rxPaint();
          RX.unsub = db.collection('feedreact').limit(1000).onSnapshot(function (snap) {
            var docs = {}; snap.docs.forEach(function (doc) { docs[doc.id] = doc.data() || {}; });
            docs[RX.uid] = RX.mine; RX.docs = docs; rxPaint();
          }, function () {});
        }, function () { if (gen === RX.gen) { RX.err = 'Hearts, likes and saves aren’t switched on for this page yet.'; rxPaint(); } });
      });
    }).catch(function () {});
  }
  function savedItems() {
    var s = RX.mine.save || {};
    return Object.keys(s).map(function (k) { return s[k]; }).filter(function (m) { return m && m.url; })
      .sort(function (a, b) { return String(b.savedAt).localeCompare(String(a.savedAt)); });
  }
  function trending(list) {   // items students reacted to, most reactions first
    return list.map(function (x) { var c = rxCounts(x); return { x: x, n: c.like + 2 * c.rec + c.save }; })
      .filter(function (o) { return o.n > 0; }).sort(function (a, b) { return b.n - a.n; }).map(function (o) { return o.x; });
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
  function safeImg(u) { return /^https:\/\/[^\s"'<>]+$/.test(u || '') ? u : ''; }
  function igAvatar(x, cls) {   // the creator's profile photo, or their initials
    var a = safeImg(x.avatar), n = String(x.name || x.from || 'IG').replace(/^[@#]/, '');
    var ini = n.split(/[\s._]+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join('') || 'IG';
    return a ? el('img', { class: cls || 'igav', src: a, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: function (e) { e.target.replaceWith(el('span', { class: (cls || 'igav') + ' ini', text: ini })); } })
      : el('span', { class: (cls || 'igav') + ' ini', text: ini });
  }
  function igCover(x) {   // the post's own preview picture (video cover or photo); falls back to the creator's photo on a gradient
    var t = safeImg(x.thumb), a = safeImg(x.avatar);
    if (t) return el('img', { class: 'igthumb', src: t, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: function (e) { e.target.replaceWith(a ? el('img', { class: 'igthumb blur', src: a, alt: '', referrerpolicy: 'no-referrer' }) : el('span')); } });
    return a ? el('img', { class: 'igthumb blur', src: a, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : null;
  }
  // every Instagram reel or post Caravan can embed gets a picture tile and plays/opens in the swipe-up viewer
  function isReel(x) { return x && x.kind === 'instagram' && !!igEmbedSrc(x.url); }
  function ytPlayer(id, title) {
    return el('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0&modestbranding=1', title: title || 'YouTube Short',
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, loading: 'lazy', referrerpolicy: 'strict-origin-when-cross-origin' });
  }

  // ---------- cards ----------
  function whyTags(x, p) {
    var w = personal(x, p).why.slice(0, 2);
    if (!w.length && x.why) w = [x.why];
    return el('div', { class: 'why' }, w.map(function (t) { return el('span', { text: '★ ' + t, title: t }); }));
  }
  function dur(sec) { if (!sec) return ''; var m = Math.floor(sec / 60), r = sec % 60; return m + ':' + (r < 10 ? '0' : '') + r; }
  var PREVIEW = window.CARAVAN_WEBSITE !== true;   // the claude.ai preview: no outside images or players
  function thumbOf(x) {
    var id = x.id || ytId(x.url);
    if (PREVIEW && id && window.CARAVAN_FEED_THUMBS && window.CARAVAN_FEED_THUMBS[id]) return './feed-thumbs/' + id + '.jpg';
    if (PREVIEW) return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#1F2937"/></svg>');   // no outside images in the preview
    return x.thumb || ('https://i.ytimg.com/vi/' + id + '/hqdefault.jpg');
  }
  // Play control: a button that opens the in-page player, or (preview) a link that opens the video on YouTube in a new tab.
  function playCtl(x, attrs, kids, open) {
    if (PREVIEW && x.url) return el('a', Object.assign({ href: x.url, target: '_blank', rel: 'noopener noreferrer' }, attrs, { 'aria-label': (attrs['aria-label'] || 'Play') + ' (opens on YouTube)' }), kids);
    return el('button', Object.assign({ type: 'button', onclick: open }, attrs), kids);
  }
  function videoCard(x, p, list, i) {
    var open = function () { openViewer(list, i); };
    return el('article', { class: 'short' + (x.vertical ? '' : ' wide') }, [
      el('div', { class: 'vframe' + (x.vertical ? '' : ' land') }, [playCtl(x, { class: 'play', 'aria-label': 'Play ' + (x.title || 'video') }, [
        el('img', { src: thumbOf(x), alt: '', loading: 'lazy' }),
        el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' }),
        x.views ? el('span', { class: 'views', text: num(x.views) + ' views' }) : null,
        !x.vertical && x.seconds ? el('span', { class: 'dur', text: dur(x.seconds) }) : null])]),
      el('div', { class: 'sbody' }, [
        playCtl(x, { class: 'stitle', title: x.title || '' }, [el('span', { class: 'tl', text: x.title || 'YouTube video' })], open),
        el('span', { class: 'muted meta', text: [x.channel, x.published ? ago(x.published) : ''].filter(Boolean).join(' · ') }),
        whyTags(x, p), rxBar(x)])]);
  }

  // An editorial highlight: the top pick for this student, large, with why it was picked.
  function heroCard(x, p, list, i) {
    var open = function () { openViewer(list, i); };
    var why = personal(x, p).why.slice(0, 3);
    return el('article', { class: 'hero' }, [
      el('div', { class: 'hmedia' + (x.vertical ? ' tall' : '') }, [el('button', { type: 'button', class: 'play', 'aria-label': 'Play ' + (x.title || 'video'), onclick: open }, [
        el('img', { src: thumbOf(x), alt: '', loading: 'lazy' }), el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' }),
        x.views ? el('span', { class: 'views', text: num(x.views) + ' views' }) : null])]),
      el('div', { class: 'hbody' }, [
        el('span', { class: 'kicker', text: 'Picked for you today' }),
        el('button', { type: 'button', class: 'htitle', text: x.title || 'YouTube video', onclick: open }),
        el('span', { class: 'muted', text: [x.channel, x.published ? ago(x.published) : ''].filter(Boolean).join(' · ') }),
        why.length ? el('p', { class: 'hwhy', text: 'Why you’re seeing this: ' + why.join(', ') + '.' }) : null,
        rxBar(x),
        el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn', text: '▶ Watch now', onclick: open }),
          el('span', { class: 'muted', text: 'Plays here, in YouTube’s own player.' })])])]);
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
      var ig = x.kind === 'instagram', tt = x.kind === 'tiktok';
      var media = el('div', { class: 'media' + (ig ? ' tall ig' : tt || x.vertical ? ' tall' : ' land') });
      var sl = el('section', { class: 'slide', 'data-i': String(i), 'aria-label': (i + 1) + ' of ' + list.length + ': ' + (ig ? 'Instagram reel from ' + (x.from || 'a creator') : (x.title || 'video')) }, [media,
        el('div', { class: 'info' }, [
          el('b', { text: ig ? (x.caption || 'Instagram reel') : (x.title || 'YouTube video') }),
          el('span', { text: (ig ? [x.creator ? 'International student creator' : '', x.from, x.likes ? num(x.likes) + ' likes' : '', x.published ? ago(x.published) : '']
            : [x.channel, x.views ? num(x.views) + ' views' : '', x.published ? ago(x.published) : '']).filter(Boolean).join(' · ') }),
          el('div', { class: 'why' }, personal(x, P()).why.slice(0, 3).map(function (t) { return el('span', { text: '★ ' + t }); })),
          rxBar(x, true),
          el('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer', text: ig ? 'Watch on Instagram ↗' : tt ? 'Watch on TikTok ↗' : 'Watch on YouTube ↗' })])]);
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
    if (x.kind === 'tiktok') { sl._media.appendChild(el('button', { type: 'button', class: 'poster', 'aria-label': 'Play TikTok ' + ttHandle(x.url), onclick: function () { play(sl); } }, [ttTile(x), el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' })])); return; }
    sl._media.appendChild(el('button', { type: 'button', class: 'poster' + (ig ? ' igp' : ''), 'aria-label': 'Play ' + (ig ? 'Instagram reel from ' + (x.from || 'a creator') : (x.title || 'video')), onclick: function () { V.unmuted = Number(sl.getAttribute('data-i')); play(sl); } }, [
      ig ? igCover(x) : el('img', { src: thumbOf(x), alt: '' }),
      ig ? el('span', { class: 'igph' + (x.thumb || x.avatar ? ' shade' : '') }, [el('span', { class: 'igtop' }, [igAvatar(x), el('span', { class: 'ighandle', text: (x.name && x.name !== x.from ? x.name + ' · ' : '') + (x.from || 'Instagram') })]),
        el('span', { text: (x.caption || '').slice(0, 140) })]) : null,
      el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' })]));
  }
  function play(sl) {
    var x = sl._x, id = x.id || ytId(x.url), i = Number(sl.getAttribute('data-i'));
    sl._media.textContent = '';
    if (x.kind === 'tiktok') { sl._media.appendChild(ttPlayer(ttId(x.url), x.caption)); return; }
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
  // ---------- TikTok: only links students share (TikTok has no public search API); played in TikTok's official embed player ----------
  function ttPlayer(id, title) {
    return el('iframe', { src: 'https://www.tiktok.com/player/v1/' + id + '?autoplay=1&rel=0&description=1', title: title || 'TikTok video',
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' });
  }
  function ttTile(x) {
    return el('span', { class: 'igtile tt' }, [el('span', { class: 'igtop' }, [el('span', { class: 'ighandle', text: ttHandle(x.url) }), el('span', { class: 'plat tt', text: 'TikTok' })]),
      el('span', { class: 'igcap', text: x.caption || 'TikTok video shared by ' + (x.author || 'a Caravan student') })]);
  }
  function ttCard(x, p, list, i) {
    var open = function () { openViewer(list, i); };
    return el('article', { class: 'short reel' }, [
      el('div', { class: 'vframe ttv' }, [el('button', { type: 'button', class: 'play', 'aria-label': 'Play TikTok ' + ttHandle(x.url), onclick: open }, [ttTile(x), el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' })])]),
      el('div', { class: 'sbody' }, [
        el('button', { type: 'button', class: 'stitle', onclick: open }, [el('span', { class: 'tl', text: x.caption || ttHandle(x.url) })]),
        el('span', { class: 'muted meta', text: ['Shared by ' + (x.author || 'a Caravan student'), x.created_at ? ago(x.created_at) : ''].filter(Boolean).join(' · ') }),
        rxBar(x)])]);
  }
  // Student picks as feed items: YouTube links become videos (Shorts are vertical), TikToks are short videos.
  function picksAsMedia() {
    return picksAsItems().map(function (x) {
      if (x.platform === 'tiktok') return Object.assign({}, x, { kind: 'tiktok', id: ttId(x.url), vertical: true, title: x.caption });
      if (x.platform === 'youtube') return Object.assign({}, x, { kind: 'video', id: ytId(x.url), vertical: /shorts\//.test(x.url), title: x.caption || 'Shared by ' + (x.author || 'a Caravan student'), channel: 'Shared by ' + (x.author || 'a Caravan student') });
      return null;
    }).filter(Boolean);
  }
  function isShortForm(x) { return x.kind === 'tiktok' || (x.kind === 'instagram' && isReel(x)) || (x.kind === 'video' && (x.vertical || /\/shorts\//.test(x.url || ''))); }
  function shortCard(x, p, list, i) { return x.kind === 'tiktok' ? ttCard(x, p, list, i) : x.kind === 'instagram' ? reelCard(x, p, list, i) : videoCard(Object.assign(x, { vertical: true }), p, list, i); }
  // Short-form (vertical 9:16) on top of the Feed, long-form (widescreen 16:9) below it (Raj, Nov 6, 2026).
  function shortSection(p, list, title, max, asGrid) {
    var items = list.slice(0, max || 30);
    return section(title, '', items.length ? el('div', { class: 'sec' }, [
      PREVIEW ? el('span', { class: 'muted', text: 'YouTube Shorts, Instagram Reels and TikToks. In this preview, tapping one opens it on YouTube.' })
        : el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn', text: '▶ Watch ' + items.length + ' short videos', onclick: function () { openViewer(items, 0); } }),
        el('span', { class: 'muted', text: 'YouTube Shorts, Instagram Reels and TikToks. Tap one, then swipe up for the next.' })]),
      el('div', { class: (asGrid ? 'sgrid' : 'rail') + ' srail' }, items.map(function (x, i) { return shortCard(x, p, items, i); }))]) : (filtering() ? el('div', { class: 'note', text: 'No short videos match your search or topics.' }) : statusNote('youtube')));
  }
  // ---------- Shorts & Reels by category, tailored to one college (Nov 10, 2026) ----------
  // Four rows instead of one carousel. Each short gets one record in the shape the feed server returns from now on:
  //   { id, url, platform: 'youtube'|'instagram'|'tiktok', title, handle, thumb, views, likes,
  //     collegeId: 'georgia-institute-of-technology' | null (null = general, for any international student),
  //     category: 'visa'|'admissions'|'aid'|'life', publishedAt: ISO, lastUpdated: ISO (when the server last refreshed the set) }
  // queryShorts(records, { collegeId, category }) applies the same filter the server does with those request parameters:
  // the college's own videos first, then general ones; videos about other colleges never show.
  var SHORT_CATS = [
    { id: 'visa', icon: '🌐', title: 'Immigration & Visa Guidance', pill: 'Visa', topics: ['Visa', 'Visa policy', 'OPT & CPT'],
      rx: /\bvisas?\b|\bf-?1\b|\bj-?1\b|\bopt\b|\bcpt\b|stem opt|h-?1b|sevis|i-20|consulate|embassy|immigration|green card|work permit|international (student|scholar)s? (office|services)|\biss[so]?\b/ },
    { id: 'admissions', icon: '🎓', title: 'Admissions & Application Insights', pill: 'Admissions', topics: ['Admissions'],
      rx: /admission|apply(ing)?\b|application|essay|campus tour|\btour\b|\bmajors?\b|decision|accepted|acceptance|\bsat\b|\bact\b|toefl|ielts|common app|deferr?ed|waitlist/ },
    { id: 'aid', icon: '💰', title: 'Scholarships & Financial Aid', pill: 'Aid', topics: ['Scholarships'],
      rx: /scholarship|financial aid|funding|funded|assistantship|\bgr?a\b|\bgta\b|\bgra\b|\bgrants?\b|stipend|tuition|fellowship|afford|cost of attendance|\bfafsa\b/ },
    { id: 'life', icon: '🐝', title: 'Student Life & Campus Culture', pill: 'Campus life', topics: ['Student life'],
      rx: /student life|campus|dorm|dining|food|vlog|day in (the|my) life|move-?in|roommate|freshman|clubs?\b|student org|game ?day|football|atlanta|athens|culture|festival|housing/ }
  ];
  function slugOf(n) { return String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  // the college the rows are about: the one tapped in "Your colleges", else your own school, else your first college
  function targetCollege(p) { var mine = myColleges(p); return fcol(p) || (mine.indexOf(p.school) >= 0 ? p.school : '') || mine[0] || p.school || ''; }
  function catOf(x, about) {
    if (x.category && SHORT_CATS.some(function (c) { return c.id === x.category; })) return x.category;
    var hit = SHORT_CATS.filter(function (c) { return c.topics.indexOf(x.topic) >= 0; })[0];
    if (hit) return hit.id;
    var t = textOf(x) + ' ' + String(x.topic || '').toLowerCase();
    hit = SHORT_CATS.filter(function (c) { return c.rx.test(t); })[0];
    return hit ? hit.id : about ? 'life' : '';   // campus news about your school with no clearer topic goes to Student life
  }
  function handleOf(x) {
    if (x.kind === 'tiktok') return ttHandle(x.url);
    var h = String(x.kind === 'instagram' ? (x.from || x.name || '') : (x.channel || '')).trim();
    return h ? (h.charAt(0) === '@' || /\s/.test(h) ? h : '@' + h) : '';
  }
  function shortRecord(x, college, d) {
    var about = !!(college && aboutCollege(x, college)), other = !about && refsOf(x).length > 0;
    return { item: x, id: x.id || x.url, url: x.url, platform: x.kind === 'tiktok' ? 'tiktok' : x.kind === 'instagram' ? 'instagram' : 'youtube',
      title: x.title || x.caption || '', handle: handleOf(x), views: x.views || 0, likes: x.likes || 0,
      collegeId: about ? slugOf(college) : other ? 'other' : null, category: catOf(x, about),
      publishedAt: x.publishedAt || x.published || x.created_at || '', lastUpdated: x.lastUpdated || (d && (d.videos_at || d.at)) || '' };
  }
  function queryShorts(records, q) {
    var cat = SHORT_CATS.filter(function (c) { return c.id === q.category; })[0];
    // within each group: videos whose own words match the row (e.g. "F-1", "OPT") before ones only broadly tagged; stable otherwise
    var own = function (x) { return [x.title, x.caption, x.description].filter(Boolean).join(' ').toLowerCase(); };   // not x.why / x.topic: those are the server's broad tags
    var strong = function (r) { return cat && cat.rx.test(own(r.item)) ? 0 : 1; };
    var order = function (list) { return list.map(function (r, i) { return [strong(r), i, r]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (z) { return z[2]; }); };
    var mine = records.filter(function (r) { return r.collegeId && r.collegeId === q.collegeId && (!q.category || r.category === q.category); });
    var gen = records.filter(function (r) { return r.collegeId === null && (!q.category || r.category === q.category); });
    return order(mine).concat(order(gen));
  }
  function dayLabel(t) {
    var d = new Date(t); if (!(d.getTime() > 0)) return '';
    var days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
    return days <= 0 ? 'Updated today' : days === 1 ? 'Yesterday' : days < 7 ? days + 'd ago' : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  function catCard(r, rowList, i, college, cat) {
    var x = r.item, open = function () { openViewer(rowList.map(function (z) { return z.item; }), i); };
    var when = dayLabel(r.publishedAt), cover = x.kind === 'instagram' ? igCover(x) : x.kind === 'tiktok' ? ttTile(x) : el('img', { src: thumbOf(x), alt: '', loading: 'lazy' });
    var label = (r.title || 'Short video') + (r.handle ? ', from ' + r.handle : '');
    var kids = [cover, el('span', { class: 'cvr-shade', 'aria-hidden': 'true' }),
      el('span', { class: 'cvr-pills', 'aria-hidden': 'true' }, [r.collegeId ? el('span', { class: 'cvr-pill school', text: '★ ' + shortOf(college) }) : null, el('span', { class: 'cvr-pill cat', text: '★ ' + cat.pill })]),
      when ? el('span', { class: 'cvr-when' + (when === 'Updated today' ? ' today' : ''), 'aria-hidden': 'true', text: when }) : null,
      el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' }),
      el('span', { class: 'cvr-foot', 'aria-hidden': 'true' }, [r.handle ? el('span', { class: 'cvr-handle', text: r.handle }) : null,
        el('span', { class: 'cvr-views', text: r.views ? num(r.views) + ' views' : r.likes ? num(r.likes) + ' likes' : '' })])];
    var attrs = { class: 'play', 'aria-label': 'Play ' + label + (r.collegeId ? ', about ' + shortOf(college) : '') + (when ? ', ' + when : '') };
    var media = x.kind === 'video' || !x.kind ? playCtl(x, attrs, kids, open) : el('button', Object.assign({ type: 'button', onclick: open }, attrs), kids);
    return el('article', { class: 'short cvr-card', role: 'listitem' }, [el('div', { class: 'vframe cvr-frame', 'data-nx-skip': '' }, [media])   /* overlays keep their own colours over any thumbnail (the theme recolourer skips them) */,
      el('div', { class: 'sbody' }, [x.kind === 'video' || !x.kind ? playCtl(x, { class: 'stitle', title: r.title }, [el('span', { class: 'tl', text: r.title || 'Short video' })], open)
        : el('button', { type: 'button', class: 'stitle', onclick: open }, [el('span', { class: 'tl', text: r.title || 'Short video' })])])]);
  }
  // Refresh one row: the website asks the feed server for that college + category again (it re-pulls YouTube Shorts,
  // Instagram Reels and TikToks once a day and returns the newest); the preview has only the saved snapshot.
  function refreshRow(cat, p, college) {
    S.rowBusy = S.rowBusy || {}; S.rowNote = S.rowNote || {};
    var c = sb(), d = S.data || {};
    if (!(d.live && c && c.functions)) {
      S.rowNote[cat.id] = 'Live refresh runs on the Caravan website. Here you’re seeing the saved snapshot' + (d.videos_at || d.at ? ' from ' + new Date(d.videos_at || d.at).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '') + '.';
      render(); return;
    }
    S.rowBusy[cat.id] = true; S.rowNote[cat.id] = ''; render();
    c.functions.invoke('feed', { body: { shortsOnly: true, refresh: true, collegeId: slugOf(college), college: college, category: cat.id, country: p.country } })
      .then(function (r) {
        if (r.error || !r.data) throw r.error || new Error('no data');
        var have = {}, now = new Date().toISOString(); (d.videos || []).forEach(function (v) { have[v.id || v.url] = 1; });
        var fresh = (r.data.videos || r.data.shorts || []).filter(function (v) { return !have[v.id || v.url]; });
        d.videos = fresh.map(function (v) { return Object.assign({ category: cat.id, lastUpdated: r.data.lastUpdated || now }, v); }).concat(d.videos || []);
        S.rowNote[cat.id] = fresh.length ? fresh.length + ' new' : 'Up to date';
      })
      .catch(function () { S.rowNote[cat.id] = 'Couldn’t refresh right now. Try again in a minute.'; })
      .then(function () { S.rowBusy[cat.id] = false; render(); });
  }
  function categorizedShorts(p, list) {
    var college = targetCollege(p), d = S.data || {}, cid = slugOf(college);
    var records = list.map(function (x) { return shortRecord(x, college, d); }).filter(function (r) { return r.category && r.collegeId !== 'other'; });
    S.rowAll = S.rowAll || {}; S.rowBusy = S.rowBusy || {}; S.rowNote = S.rowNote || {};
    var at = d.videos_at || d.at || '';
    var rows = SHORT_CATS.map(function (cat) {
      var rowCat = cat.id === 'life' && !/georgia institute of technology/i.test(college) ? Object.assign({}, cat, { icon: '🏫' }) : cat;
      var items = queryShorts(records, { collegeId: cid, category: cat.id }).slice(0, S.rowAll[cat.id] ? 60 : 20);
      if (!items.length) return null;
      var mineN = items.filter(function (r) { return r.collegeId; }).length, hid = 'cvr-h-' + cat.id, all = !!S.rowAll[cat.id];
      return el('section', { class: 'cvr-row', 'aria-labelledby': hid }, [
        el('div', { class: 'cvr-head' }, [
          el('span', { class: 'cvr-ic', 'aria-hidden': 'true', text: rowCat.icon }),
          el('div', { class: 'cvr-ht' }, [el('h3', { id: hid, text: cat.title }),
            el('span', { class: 'cvr-sub', text: (mineN ? mineN + ' about ' + shortOf(college) + ' · ' : '') + items.length + ' videos' + (at && dayLabel(at) ? ' · updated ' + ({ 'Updated today': 'today', 'Yesterday': 'yesterday' }[dayLabel(at)] || dayLabel(at)) : '') })]),
          el('div', { class: 'cvr-acts' }, [
            el('button', { type: 'button', class: 'cvr-btn', 'aria-pressed': String(all), 'aria-controls': 'cvr-l-' + cat.id, text: all ? 'Show less' : 'View all', onclick: function () { S.rowAll[cat.id] = !all; render(); } }),
            el('button', { type: 'button', class: 'cvr-btn', disabled: S.rowBusy[cat.id] ? true : null, 'aria-label': 'Refresh ' + cat.title, onclick: function () { refreshRow(cat, p, college); } }, [el('span', { 'aria-hidden': 'true', text: '↻ ' }), S.rowBusy[cat.id] ? 'Refreshing…' : 'Refresh'])])]),
        S.rowNote[cat.id] ? el('p', { class: 'cvr-note', role: 'status', text: S.rowNote[cat.id] }) : null,
        el('div', { id: 'cvr-l-' + cat.id, class: all ? 'cvr-grid' : 'cvr-rail', role: 'list', 'aria-label': cat.title, tabindex: all ? null : '0' },
          items.map(function (r, i) { return catCard(r, items, i, college, cat); }))]);
    }).filter(Boolean);
    var head = el('div', { class: 'sechead' }, [el('h2', { text: 'Shorts and Reels' })]);
    var sub = el('span', { class: 'muted', text: (college ? 'For ' + shortOf(college) + ': its own videos first (★ ' + shortOf(college) + '), then ones for every international student. ' : '') + (PREVIEW ? 'In this preview, tapping one opens it on YouTube.' : 'Tap one to play it here.') });
    if (!rows.length) return el('section', { class: 'sec', 'aria-label': 'Shorts and Reels' }, [head, filtering() ? el('div', { class: 'note', text: 'No short videos match your search or topics.' }) : statusNote('youtube')]);
    return el('section', { class: 'sec cvr', 'aria-label': 'Shorts and Reels' }, [head, sub].concat(rows));
  }
  var CSS_ROWS = '' +
    '.cvf .cvr{gap:6px}.cvf .cvr-row{display:flex;flex-direction:column;gap:10px;margin-top:18px}' +
    '.cvf .cvr-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap}' +
    '.cvf .cvr-ic{flex:0 0 36px;width:36px;height:36px;display:grid;place-items:center;border-radius:50%;background:#F4EEE4;border:1px solid #E7DCCB;font-size:18px;line-height:1}' +
    '.cvf .cvr-ht{flex:1 1 220px;min-width:0;display:flex;flex-direction:column;gap:1px}.cvf .cvr-ht h3{margin:0;font-size:17px;line-height:1.25;font-weight:700}' +
    '.cvf .cvr-sub{font-size:12.5px;color:#57534E}' +
    '.cvf .cvr-acts{display:flex;gap:6px;flex:0 0 auto}' +
    '.cvf .cvr-btn{min-height:32px;padding:0 12px;border-radius:999px;border:1px solid #D6CCBD;background:transparent;color:#1E293B;font:600 13px/1 inherit;cursor:pointer}.cvf .cvr-btn:hover{background:#F4EEE4}.cvf .cvr-btn:disabled{opacity:.6;cursor:default}' +
    '.cvf .cvr-note{margin:0;font-size:13px;color:#57534E}' +
    '.cvf .cvr-rail{display:grid;grid-auto-flow:column;grid-auto-columns:clamp(150px,17vw,196px);gap:12px;overflow-x:auto;overscroll-behavior-x:contain;padding:2px 2px 10px;scroll-snap-type:x proximity;scrollbar-width:thin;scrollbar-color:#B8A992 transparent}' +
    '.cvf .cvr-rail>*{scroll-snap-align:start}.cvf .cvr-rail::-webkit-scrollbar{height:8px}.cvf .cvr-rail::-webkit-scrollbar-thumb{background:#B8A992;border-radius:8px}.cvf .cvr-rail::-webkit-scrollbar-track{background:transparent}' +
    '.cvf .cvr-rail:focus-visible{outline:2px solid #C2410C;outline-offset:4px;border-radius:12px}' +
    '.cvf .cvr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}' +
    '.cvf .cvr-card{gap:6px}.cvf .cvr-frame{aspect-ratio:9/16!important}.cvf .cvr-frame .play{position:absolute;inset:0;display:block;width:100%;height:100%;padding:0;border:0;background:none;cursor:pointer;color:inherit;text-decoration:none}' +
    '.cvf .cvr-frame img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.cvf .cvr-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.55) 0,rgba(0,0,0,0) 30%,rgba(0,0,0,0) 55%,rgba(0,0,0,.78) 100%);pointer-events:none}' +
    '.cvf .cvr-pills{position:absolute;left:8px;right:8px;top:8px;display:flex;flex-wrap:wrap;gap:4px}' +
    '.cvf .cvr-pill{padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;line-height:1.5;white-space:nowrap}' +
    '.cvf .cvr-pill.school{background:#FDE68A;color:#422006}.cvf .cvr-pill.cat{background:rgba(15,23,42,.86);color:#F8FAFC;border:1px solid rgba(255,255,255,.18)}' +
    '.cvf .cvr-when{position:absolute;right:8px;top:52px;padding:2px 7px;border-radius:999px;background:rgba(0,0,0,.72);color:#F3F4F6;font-size:11px;font-weight:600}.cvf .cvr-when.today{background:#065F46;color:#ECFDF5}' +
    '.cvf .cvr-foot{position:absolute;left:8px;right:8px;bottom:8px;display:flex;flex-direction:column;gap:3px;align-items:flex-start}' +
    '.cvf .cvr-handle{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:700;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.6)}' +
    '.cvf .cvr-views{padding:2px 8px;border-radius:999px;background:rgba(0,0,0,.72);color:#fff;font-size:11.5px;font-weight:600}.cvf .cvr-views:empty{display:none}' +
    '.cvf .cvr-card .stitle .tl{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13.5px;line-height:1.35}' +
    'html[data-tone=dusk] .cvf .cvr-ic{background:#1F2937;border-color:#374151}' +
    'html[data-tone=dusk] .cvf .cvr-ht h3{color:#fff}html[data-tone=dusk] .cvf .cvr-sub,html[data-tone=dusk] .cvf .cvr-note{color:#9CA3AF}' +
    'html[data-tone=dusk] .cvf .cvr-btn{border-color:#4B5563;color:#F3F4F6}html[data-tone=dusk] .cvf .cvr-btn:hover{background:#1F2937}' +
    'html[data-tone=dusk] .cvf .cvr-rail{scrollbar-color:#4B5563 transparent}html[data-tone=dusk] .cvf .cvr-rail::-webkit-scrollbar-thumb{background:#4B5563}html[data-tone=dusk] .cvf .cvr-rail:focus-visible{outline-color:var(--hc-coral,#FDE68A)}' +
    '@media (max-width:640px){.cvf .cvr-rail{grid-auto-columns:min(42vw,180px)}.cvf .cvr-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.cvf .cvr-acts{width:100%}}';
  function longSection(p, list, title, max) {
    var items = list.slice(0, max || 24);
    if (!items.length) return null;
    return section(title, '', el('div', { class: 'sec' }, [
      el('span', { class: 'muted', text: 'Full-length YouTube videos: explainers, campus tours and student vlogs.' }),
      el('div', { class: 'lgrid' }, items.map(function (x, i) { return videoCard(Object.assign(x, { vertical: false }), p, items, i); }))]));
  }

  // A creator reel as a tall tile; tapping opens the full-screen viewer, where it plays in Instagram's embedded player.
  function reelCard(x, p, list, i) {
    var open = function () { openViewer(list, i); };
    return el('article', { class: 'short reel' }, [
      el('div', { class: 'vframe igv' }, [el('button', { type: 'button', class: 'play', 'aria-label': 'Play Instagram reel from ' + (x.from || 'a creator'), onclick: open }, [
        igCover(x),
        el('span', { class: 'igtile' + (x.thumb || x.avatar ? ' shade' : '') }, [el('span', { class: 'igtop' }, [igAvatar(x), el('span', { class: 'ighandle', text: x.from || 'Instagram' }), el('span', { class: 'plat ig', text: x.type === 'reel' ? 'Reel' : 'Post' })]),
          el('span', { class: 'igcap', text: x.caption || 'Instagram reel' })]),
        el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' }),
        x.likes ? el('span', { class: 'views', text: num(x.likes) + ' likes' }) : null])]),
      el('div', { class: 'sbody' }, [
        el('button', { type: 'button', class: 'stitle', onclick: open }, [el('span', { class: 'tl', text: x.name && x.name !== x.from ? x.name + ' · ' + x.from : (x.from || 'Instagram creator') })]),
        el('span', { class: 'muted meta', text: [collegeLabel(x), x.kindOf && x.kindOf !== 'Featured' ? x.kindOf : x.creator ? 'Creator' : (x.featured ? 'Featured by Caravan' : ''), x.published ? ago(x.published) : ''].filter(Boolean).join(' · ') }),
        whyTags(x, p), rxBar(x)])]);
  }
  function reelsSection(p, ig, title, max) {
    var reels = ig.filter(isReel).slice(0, max || 24);
    if (!title) title = reels.some(function (x) { return refsOf(x).length; }) ? 'Instagram from your colleges and student creators' : 'Reels from international student creators';
    if (!reels.length) return null;
    return section(title, '', el('div', { class: 'sec' }, [
      el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn', text: '▶ Watch ' + reels.length, onclick: function () { openViewer(reels, 0); } }),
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
      box, whyTags(x, p), rxBar(x)]);
  }
  function pickCard(x, p) {
    var media;
    if (x.platform === 'youtube') {
      var id = ytId(x.url), key = 'p:' + x.id;
      media = el('div', { class: 'vframe wide' + (/shorts\//.test(x.url) ? ' tall' : '') });
      if (S.playing[key]) media.appendChild(ytPlayer(id));
      else media.appendChild(el('button', { type: 'button', class: 'play', 'aria-label': 'Play video shared by ' + x.author, onclick: function () { S.playing[key] = 1; media.textContent = ''; media.appendChild(ytPlayer(id)); } }, [
        el('img', { src: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg', alt: '', loading: 'lazy' }), el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' })]));
    } else if (x.platform === 'tiktok') {
      var tkey = 'p:' + x.id, tid = ttId(x.url);
      media = el('div', { class: 'vframe ttv', style: 'max-width:280px;align-self:center;width:100%' });
      var ttPlay = function () { S.playing[tkey] = 1; media.textContent = ''; media.appendChild(ttPlayer(tid, x.caption)); };
      if (S.playing[tkey]) media.appendChild(ttPlayer(tid, x.caption));
      else media.appendChild(el('button', { type: 'button', class: 'play', 'aria-label': 'Play TikTok shared by ' + x.author, onclick: ttPlay }, [ttTile(x), el('span', { class: 'pbtn', 'aria-hidden': 'true', text: '▶' })]));
    } else {
      media = el('div', { class: 'igbox' }, [el('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer', text: 'Open on Instagram ↗' })]);
      watchIg(media, x.url);
    }
    var acts = el('div', { class: 'pacts' }, [
      el('button', { type: 'button', class: 'like' + (x.liked ? ' on' : ''), 'aria-pressed': String(x.liked), disabled: !S.sbIn,
        'aria-label': (x.liked ? 'Unlike' : 'Like') + ' (' + x.likes + ' likes)', text: (x.liked ? '♥ ' : '♡ ') + x.likes, onclick: function () { like(x); } }),
      rxBar(x, false, true),
      x.mine ? el('button', { type: 'button', class: 'lnk', text: 'Delete', onclick: function () { del(x); } })
        : el('button', { type: 'button', class: 'lnk', text: 'Report', onclick: function () { report(x); } })]);
    return el('article', { class: 'post' }, [
      el('div', { class: 'phead' }, [el('span', { class: 'pav', 'aria-hidden': 'true', text: String(x.author || 'C').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join('') }),
        el('div', { class: 'pwho' }, [el('b', { text: x.author || 'A Caravan student' }), el('span', { class: 'muted', text: ['Shared ' + ago(x.created_at), x.school].filter(Boolean).join(' · ') })]),
        el('span', { class: 'plat ' + (x.platform === 'youtube' ? 'yt' : x.platform === 'tiktok' ? 'tt' : 'ig'), text: x.platform === 'youtube' ? 'YouTube' : x.platform === 'tiktok' ? 'TikTok' : 'Instagram' })]),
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
        whyTags(x, p), rxBar(Object.assign(x, { kind: 'news' }))])]);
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
    if (window.CaravanVerify && window.CaravanVerify.blocked()) { S.formErr = window.CaravanVerify.reason(); render(); return; }   // current students must finish verifying (caravan-verify.js)
    if (!n) { S.formErr = 'Paste a link to a public Instagram post or reel, a YouTube video or Short, or a TikTok video (for example https://www.instagram.com/reel/…, https://youtube.com/shorts/… or https://www.tiktok.com/@name/video/…). For TikTok, open the video and copy the full link from your browser.'; render(); return; }
    var tags = Object.keys(S.form.tags).filter(function (k) { return S.form.tags[k]; });
    S.sending = true; render();
    sb().rpc('share_feed_post', { p_url: n.url, p_caption: S.form.caption.trim(), p_tags: tags }).then(function (r) {
      S.sending = false;
      if (r.error) {
        var m = r.error.message || '';
        S.formErr = /not_allowed/.test(m) ? 'Only incoming and current students can share posts.' : /bad_link/.test(m) ? 'That link isn’t a public Instagram post/reel, YouTube video or TikTok video.'
          : /too_many/.test(m) ? 'You’ve shared 10 posts today. Try again tomorrow.' : /schema cache|share_feed_post/.test(m) ? 'Sharing isn’t set up in Caravan’s database yet (run feed.sql in Supabase).' : 'Couldn’t share that. Try again.';
        render(); return;
      }
      S.form = { url: '', caption: '', tags: {} }; S.composer = false; S.formOk = 'Shared! It’s in Student picks.'; S.tab = 'picks'; S.sortPicks = 'new'; loadPicks();
    }, function () { S.sending = false; S.formErr = 'Couldn’t share that. Try again.'; render(); });
    void p;
  }

  // ---------- render ----------
  var CSS = '' +
    '.cvf .srail .vframe,.cvf .srail .vframe.land,.cvf .srail .vframe.wide{aspect-ratio:9/16!important}.cvf .srail .short.wide{grid-column:auto;width:auto}' +
    '.cvf .lgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;align-items:stretch}.cvf .lgrid .vframe{aspect-ratio:16/9!important}.cvf .lgrid .short.wide{grid-column:auto}' +
    '.cvv .igtile.tt{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;gap:10px;padding:18px 16px 56px;background:linear-gradient(160deg,#111,#1b1b1b 60%,#0f3b3a);color:#fff;text-align:left;font-size:15px;line-height:1.4}.cvv .igtile.tt .ighandle{font-weight:700}.cvv .igtile.tt .plat.tt{padding:2px 8px;border-radius:6px;font-size:11px;font-weight:700;background:#000;color:#fff;border:1px solid #444}' +
    '.cvf .vframe.ttv{aspect-ratio:9/16;background:#000}.cvf .igtile.tt{background:linear-gradient(160deg,#111 0%,#1b1b1b 60%,#25F4EE33 100%);color:#fff}.cvf .plat.tt{background:#000;color:#fff}' +
    '.cvf{font-family:Figtree,system-ui,sans-serif;color:#1E293B;display:flex;flex-direction:column;gap:18px;padding:8px 16px 40px;box-sizing:border-box}' +
    '.cvf h1{margin:0;font-family:Newsreader,Georgia,serif;font-size:30px;letter-spacing:-.02em}.cvf h2{margin:0;font-family:Newsreader,Georgia,serif;font-size:20px}' +
    '.cvf .lead{margin:4px 0 0;color:#57534E;font-size:15px;line-height:1.5}.cvf .muted{color:#57534E;font-size:13px}' +
    '.cvf .chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:13px}.cvf .chips span.c{padding:3px 10px;border-radius:999px;background:#FDF1E7;color:#9A3412;font-weight:600}' +
    '.cvf .tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px}.cvf .tabs button{flex:0 0 auto;min-height:40px;padding:0 14px;border-radius:999px;border:1px solid #D6CCBD;background:#fff;font:inherit;font-size:14px;font-weight:600;color:#1E293B;cursor:pointer}' +
    '.cvf .tabs button[aria-selected="true"]{background:#1E293B;border-color:#1E293B;color:#fff}' +
    '.cvf button:focus-visible,.cvf a:focus-visible,.cvf input:focus-visible,.cvf textarea:focus-visible{outline:3px solid #D97706;outline-offset:2px}' +
    '.cvf .sec{display:flex;flex-direction:column;gap:10px}.cvf .sechead{display:flex;align-items:baseline;justify-content:space-between;gap:10px}' +
    '.cvf .more{border:0;background:none;color:#C2410C;font:inherit;font-size:14px;font-weight:600;cursor:pointer;min-height:36px}' +
    '.cvf .rail{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(170px,200px);gap:12px;overflow-x:auto;padding-bottom:6px;scroll-snap-type:x mandatory}.cvf .rail>*{scroll-snap-align:start}' +
    '.cvf .sgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px}' +
    '.cvf .pgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;align-items:start}' +
    '.cvf .short{display:flex;flex-direction:column;gap:6px;min-width:0}' +
    '.cvf .vframe{position:relative;aspect-ratio:9/16;border-radius:14px;overflow:hidden;background:#1E293B}.cvf .vframe.wide{aspect-ratio:16/9}.cvf .vframe.wide.tall{aspect-ratio:9/16;width:100%;max-width:280px;align-self:center}' +
    '.cvf .vframe iframe{position:absolute;inset:0;width:100%;height:100%;border:0}' +
    '.cvf .vframe.igv .play{background:linear-gradient(160deg,#833AB4,#E1306C 55%,#F77737)}.cvf .igtile{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;padding:10px 10px 38px;text-align:left}' +
    '.cvf .igthumb,.cvv .igthumb{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}.cvf .igthumb.blur,.cvv .igthumb.blur{filter:blur(18px) saturate(1.2);transform:scale(1.2);opacity:.85}' +
    '.cvf .igtile.shade,.cvv .igph.shade{background:linear-gradient(180deg,rgba(0,0,0,.45),rgba(0,0,0,0) 30%,rgba(0,0,0,0) 55%,rgba(0,0,0,.7))}' +
    '.cvf .igtop,.cvv .igtop{display:flex;align-items:center;gap:6px;max-width:100%;min-width:0}.cvf .ighandle,.cvv .ighandle{color:#fff;font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1}' +
    '.cvf .igav,.cvv .igav{flex:0 0 26px;width:26px;height:26px;border-radius:50%;object-fit:cover;border:2px solid #fff;background:#fff}.cvf .igav.ini,.cvv .igav.ini{display:inline-flex;align-items:center;justify-content:center;background:#fff;color:#C13584;font-size:10px;font-weight:800}' +
    '.cvf .igcap{color:#fff;font-size:13px;font-weight:600;line-height:1.35;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}' +
    '.cvf .play{position:absolute;inset:0;width:100%;height:100%;padding:0;border:0;background:#1E293B;cursor:pointer}.cvf .play img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.cvf .pbtn{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:52px;height:52px;border-radius:50%;background:rgba(120,72,28,.82);color:#fff;font-size:20px;display:flex;align-items:center;justify-content:center}' +
    '.cvf .views{position:absolute;left:8px;bottom:8px;padding:2px 8px;border-radius:999px;background:rgba(0,0,0,.6);color:#fff;font-size:12px;font-weight:600}' +
    '.cvf .stitle{font-size:14px;font-weight:600;line-height:1.35;color:#1E293B;text-decoration:none;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.cvf .why{display:flex;flex-wrap:wrap;gap:4px}.cvf .why span{padding:2px 8px;border-radius:999px;background:#FBF1DE;color:#5C3F0B;font-size:12px;font-weight:600}.cvf .why span.tg{background:#F4EEE4;color:#44403C}' +
    '.cvf .post{background:#fff;border:1px solid #EDE4D6;border-radius:14px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);padding:14px;display:flex;flex-direction:column;gap:10px;min-width:0}' +
    '.cvf .phead{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;font-size:14px}.cvf .plat{padding:2px 8px;border-radius:6px;font-size:11px;font-weight:700;letter-spacing:.03em;text-transform:uppercase}' +
    '.cvf .plat.ig{background:#FCE7F3;color:#86198F}.cvf .plat.yt{background:#FEE2E2;color:#991B1B}' +
    '.cvf .cap{margin:0;font-size:14px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}' +
    '.cvf .igbox{display:flex;flex-direction:column;gap:6px;min-height:80px;font-size:14px}.cvf .igbox a{color:#C2410C;font-weight:600}' +
    '.cvf .pacts{display:flex;gap:8px;align-items:center}.cvf .like{min-height:36px;padding:0 14px;border-radius:999px;border:1px solid #D6CCBD;background:#fff;font:inherit;font-size:14px;font-weight:600;cursor:pointer;color:#1E293B}' +
    '.cvf .like.on{background:#FCE7F3;border-color:#DB2777;color:#9D174D}.cvf .like:disabled{opacity:.6;cursor:default}.cvf .lnk{border:0;background:none;color:#57534E;font:inherit;font-size:13px;text-decoration:underline;cursor:pointer;min-height:36px}' +
    '.cvf .news{display:flex;gap:12px;align-items:flex-start;background:#fff;border:1px solid #EDE4D6;border-radius:14px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);padding:12px}.cvf .news img{flex:0 0 96px;width:96px;height:64px;object-fit:cover;border-radius:8px}' +
    '.cvf .news>div{display:flex;flex-direction:column;gap:4px;min-width:0}.cvf .ntitle{font-size:15px;font-weight:600;line-height:1.35;color:#1E293B}' +
    '.cvf .nlist{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:10px}' +
    '.cvf .note{padding:12px 14px;border-radius:12px;background:#FDFBF7;border:1px solid #F0E9DD;font-size:14px;line-height:1.5;color:#44403C}' +
    '.cvf .ok{padding:10px 12px;border-radius:10px;background:#FDF1E7;color:#9A3412;font-size:14px}.cvf .bad{padding:10px 12px;border-radius:10px;background:#FEF2F2;color:#991B1B;font-size:14px}' +
    '.cvf .btn{min-height:44px;padding:0 18px;border:0;border-radius:10px;background:#C2410C;color:#fff;font:inherit;font-size:14px;font-weight:600;cursor:pointer}.cvf .ghost{min-height:44px;padding:0 16px;border:1px solid #D6CCBD;border-radius:10px;background:#fff;color:#1E293B;font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.cvf form.share{display:flex;flex-direction:column;gap:10px;background:#fff;border:1px solid #EDE4D6;border-radius:14px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);padding:16px}' +
    '.cvf form.share input,.cvf form.share textarea{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #D6CCBD;border-radius:10px;font:inherit;font-size:15px}.cvf form.share textarea{min-height:70px;resize:vertical}' +
    '.cvf form.share label{font-size:13px;font-weight:600;color:#44403C;display:flex;flex-direction:column;gap:4px}' +
    '.cvf .tagpick{display:flex;flex-wrap:wrap;gap:6px}.cvf .tagpick button{min-height:34px;padding:0 12px;border-radius:999px;border:1px solid #D6CCBD;background:#fff;font:inherit;font-size:13px;cursor:pointer}.cvf .tagpick button[aria-pressed="true"]{background:#FDF1E7;border-color:#C2410C;color:#9A3412;font-weight:600}' +
    '.cvf .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}' +
    '.cvf h1{font-size:38px;line-height:1.1}.cvf .lead{font-size:16px;line-height:1.6;max-width:680px}' +
    '.cvf section.sec>.sechead{padding-top:20px;border-top:1px solid #EDE4D6}.cvf .sechead h2{font-size:24px}' +
    '.cvf .hero{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:22px;align-items:center;padding:18px;border-radius:20px;background:linear-gradient(135deg,#FFF7ED 0%,#FFFFFF 60%);border:1px solid #F3E2CC;box-shadow:0 1px 2px rgba(120,72,28,.05),0 10px 30px rgba(120,72,28,.08)}' +
    '.cvf .hmedia{position:relative;aspect-ratio:16/9;border-radius:16px;overflow:hidden;background:#1E293B}.cvf .hmedia.tall{aspect-ratio:4/5;max-height:420px}' +
    '.cvf .hbody{display:flex;flex-direction:column;gap:10px;min-width:0}' +
    '.cvf .kicker{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#B45309}' +
    '.cvf .htitle{border:0;background:none;padding:0;text-align:left;cursor:pointer;font-family:Newsreader,Georgia,serif;font-weight:600;font-size:26px;line-height:1.2;color:#1E293B}.cvf .htitle:hover{color:#9A3412}' +
    '.cvf .hwhy{margin:0;font-size:14.5px;line-height:1.55;color:#44403C}' +
    '.cvf .pav{flex:0 0 36px;width:36px;height:36px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:#FED7AA;color:#7C2D12;font-weight:700;font-size:13px}' +
    '.cvf .pwho{display:flex;flex-direction:column;min-width:0;flex:1}.cvf .pwho b{font-size:14.5px}' +
    '.cvf .post{border-radius:18px}.cvf .short .vframe{box-shadow:0 4px 14px rgba(120,72,28,.10)}' +
    '@media (max-width:760px){.cvf .hero{grid-template-columns:1fr}.cvf .htitle{font-size:22px}}' +
    '.rx{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.rx .rxb{display:inline-flex;align-items:center;gap:5px;min-height:34px;padding:0 11px;border-radius:999px;border:1px solid #D6CCBD;background:#fff;color:#1E293B;font:inherit;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap}' +
    '.rx .rxb:disabled{opacity:.55;cursor:default}.rx .rxb.like.on{background:#FCE7F3;border-color:#DB2777;color:#9D174D}.rx .rxb.rec.on{background:#FDF1E7;border-color:#C2410C;color:#9A3412}.rx .rxb.save.on{background:#FBF1DE;border-color:#B7791F;color:#5C3F0B}' +
    '.rx.dk .rxb{background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.3);color:#fff}.rx.dk .rxb.on{background:#fff;color:#1E293B;border-color:#fff}' +
    '.rx .rxb:focus-visible{outline:3px solid #D97706;outline-offset:2px}.cvf .short .rx{flex-wrap:nowrap;gap:5px}.cvf .short .rx .rxb{min-height:32px;min-width:40px;justify-content:center;padding:0 9px;font-size:12px}.cvf .short .rx .w{display:none}' +
    '.cvf .fbar{display:flex;flex-direction:column;gap:10px;padding:12px;background:#fff;border:1px solid #EDE4D6;border-radius:14px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07)}' +
    '.cvf .fsearch{display:flex;align-items:center;gap:8px;min-height:46px;padding:0 12px;border:1px solid #D6CCBD;border-radius:12px;background:#fff}.cvf .fsearch:focus-within{border-color:#C2410C;box-shadow:0 0 0 3px #FDF1E7}' +
    '.cvf .fsearch input{flex:1;min-width:0;height:44px;border:0;outline:none;background:transparent;font:inherit;font-size:16px;color:#1E293B}.cvf .fsearch input:focus-visible{outline:none}' +
    '.cvf .fchips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.cvf .fchip{min-height:36px;padding:0 13px;border-radius:999px;border:1px solid #D6CCBD;background:#fff;font:inherit;font-size:13px;font-weight:600;color:#1E293B;cursor:pointer}' +
    '.cvf .fchip[aria-pressed="true"]{background:#1E293B;border-color:#1E293B;color:#fff}' +
    '.cvf .short.wide{grid-column:span 2}.cvf .rail .short.wide{width:300px}.cvf .vframe.land{aspect-ratio:16/9}' +
    '.cvf .dur{position:absolute;right:8px;bottom:8px;padding:2px 6px;border-radius:6px;background:rgba(0,0,0,.75);color:#fff;font-size:12px;font-weight:600}' +
    '.cvf button.stitle{border:0;background:none;padding:0;text-align:left;font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.cvf .cols .col{display:inline-flex;align-items:center;gap:4px;padding:3px 4px 3px 10px;border-radius:999px;background:#1E293B;color:#fff;font-weight:600}' +
    '.cvf .cols .col button{width:24px;height:24px;border:0;border-radius:50%;background:rgba(255,255,255,.15);color:#fff;cursor:pointer;font-size:11px}' +
    '.cvf .cols .col button.colpick{width:auto;height:auto;min-height:32px;padding:0 4px;border-radius:999px;background:none;font:inherit;font-weight:600;font-size:inherit}' +
    '.cvf .cols .col.on{background:#C2410C;box-shadow:0 0 0 2px #D97706}' +
    '.cvf .small{font-size:13px;margin:4px 0 0}' +
    '.cvf .addc{min-height:32px;padding:0 12px;border:1px dashed #C2410C;border-radius:999px;background:#fff;color:#C2410C;font:inherit;font-size:13px;font-weight:600;cursor:pointer}' +
    '.cvf .cols .undo{border:0;background:none;padding:0 2px;color:#C2410C;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;min-height:32px}' +
    '.cvf .cols select{min-height:36px;padding:0 10px;border:1px solid #D6CCBD;border-radius:10px;font:inherit;font-size:14px;max-width:100%}' +
    '.cvv{position:fixed;inset:0;z-index:5000;background:#000;color:#fff;font-family:Figtree,system-ui,sans-serif}' +
    '.cvv .track{position:absolute;inset:0;overflow-y:auto;scroll-snap-type:y mandatory;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}' +
    '.cvv .slide{position:relative;height:100%;height:100dvh;scroll-snap-align:start;scroll-snap-stop:always;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:56px 12px 12px;box-sizing:border-box;gap:10px}' +
    '.cvv .media{position:relative;width:100%;background:#111;border-radius:14px;overflow:hidden;flex:0 1 auto}' +
    '.cvv .media.ig{background:#fff}.cvv .poster.igp{background:linear-gradient(160deg,#833AB4,#E1306C 55%,#F77737)}.cvv .igph{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;gap:8px;padding:16px;white-space:pre-line;text-align:left;font-size:14px;line-height:1.4;color:#fff;font-weight:600}' +
    '.cvv .media.tall{aspect-ratio:9/16;height:calc(100dvh - 210px);width:auto;max-width:100%}.cvv .media.land{aspect-ratio:16/9;max-width:min(960px,100%)}' +
    '.cvv .media iframe,.cvv .poster{position:absolute;inset:0;width:100%;height:100%;border:0;padding:0;background:#111;cursor:pointer}.cvv .poster img{width:100%;height:100%;object-fit:cover;display:block;opacity:.85}' +
    '.cvv .pbtn{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:60px;height:60px;border-radius:50%;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;font-size:22px;color:#fff}' +
    '.cvv .info{width:100%;max-width:min(560px,100%);display:flex;flex-direction:column;gap:4px;font-size:13px;color:#EDE4D6}.cvv .info b{font-size:15px;color:#fff;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.cvv .info a{color:#F2C46A;font-weight:600;align-self:flex-start;min-height:32px;display:inline-flex;align-items:center}.cvv .why{display:flex;flex-wrap:wrap;gap:4px}.cvv .why span{padding:2px 8px;border-radius:999px;background:rgba(242,181,68,.2);color:#F7D58C;font-size:12px;font-weight:600}' +
    '.cvv .top{position:absolute;top:0;left:0;right:0;z-index:2;display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:linear-gradient(#000c,#0000);pointer-events:none}' +
    '.cvv .top>*{pointer-events:auto}.cvv .count{font-size:14px;font-weight:600}.cvv .x{width:44px;height:44px;border:0;border-radius:50%;background:rgba(255,255,255,.15);color:#fff;font-size:18px;cursor:pointer}' +
    '.cvv .nav{position:absolute;right:14px;top:50%;transform:translateY(-50%);z-index:2;display:flex;flex-direction:column;gap:10px}.cvv .nav button{width:44px;height:44px;border:0;border-radius:50%;background:rgba(255,255,255,.15);color:#fff;font-size:16px;cursor:pointer}' +
    '.cvv button:focus-visible,.cvv a:focus-visible{outline:3px solid #D97706;outline-offset:2px}' +
    '@media (max-width:640px){.cvv .nav{display:none}.cvv .slide{padding:52px 8px 10px}.cvv .media.tall{height:calc(100dvh - 190px)}.cvf .short.wide{grid-column:span 2}}' +
    '@media (max-width:640px){.cvf h1{font-size:26px}.cvf .pgrid,.cvf .nlist{grid-template-columns:1fr}.cvf .sgrid{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
    /* ---- card layout v2 (2026-11-02): fixed card boxes, clamped text, action bar pinned to the bottom ---- */
    '.cvf .rail{grid-auto-columns:clamp(200px,22vw,248px);align-items:stretch}' +
    '.cvf .rail>.short,.cvf .rail>.short.wide{width:auto;grid-column:auto}' +
    '.cvf .rail:has(>.short:not(.reel)) .vframe,.cvf .rail .vframe.land{aspect-ratio:16/9}.cvf .rail:has(>.short:not(.reel)) .igcap{-webkit-line-clamp:2}.cvf .rail:has(>.short:not(.reel)) .igtile{padding-bottom:28px}' +   /* mixed rows: one media shape for every card (16:9 also crops YouTube's letterbox bars) */
    '.cvf .short{position:relative;height:100%;min-width:0}' +
    '.cvf .short .sbody{display:flex;flex-direction:column;gap:6px;flex:1 1 auto;min-width:0}' +
    '.cvf .stitle{display:block;width:100%;min-width:0}' +
    '.cvf .stitle .tl{display:-webkit-box;-webkit-line-clamp:2;line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;line-height:1.35;min-height:2.7em}' +
    '.cvf .short .meta{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}' +
    '.cvf .short .why{flex-wrap:nowrap;flex-direction:column;align-items:flex-start;min-width:0}' +
    '.cvf .why span{max-width:100%;min-width:0;box-sizing:border-box;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.cvf .short .rx{margin-top:auto;padding-top:4px;flex:0 0 auto;min-height:36px;align-items:center}' +
    '.cvf .post{min-width:0;overflow-wrap:anywhere}.cvf .post>.rx,.cvf .post .pacts{margin-top:auto;flex:0 0 auto}' +
    '.cvf .post .cap{display:-webkit-box;-webkit-line-clamp:6;line-clamp:6;-webkit-box-orient:vertical;overflow:hidden}' +
    '.cvf .sgrid{align-items:stretch}' +
    /* micro-interactions: press, toggle pop, smooth on/off */
    '.rx .rxb{transition:background-color .18s ease,border-color .18s ease,color .18s ease,transform .12s ease}' +
    '.rx .rxb:not(:disabled):hover{border-color:#B8A992}.rx .rxb:not(:disabled):active{transform:scale(.94)}' +
    '.rx .rxb.pop>span:first-child{display:inline-block;animation:cvfpop .32s ease}' +
    '@keyframes cvfpop{0%{transform:scale(1)}40%{transform:scale(1.35)}100%{transform:scale(1)}}' +
    '@media (prefers-reduced-motion:reduce){.rx .rxb,.rx .rxb.pop>span:first-child{transition:none;animation:none}}' +
    '@media (max-width:640px){.cvf .rail{grid-auto-columns:min(72vw,240px)}}';

  function statusNote(kind) {
    var st = (S.data && S.data.status) || {};
    var v = st[kind];
    if (kind === 'youtube') return v === 'ok' || v === 'snapshot' ? null : el('div', { class: 'note', text: v === 'not_configured' || v === 'offline' ? 'Videos show up here on Caravan’s website: U.S. creators on colleges, visas and admissions, plus videos about your colleges.' : 'No videos found right now. Check back later.' });
    if (kind === 'instagram') return v === 'ok' ? null : el('div', { class: 'note', text: v === 'not_configured' || v === 'offline' ? 'Instagram posts and reels from university, cultural and student accounts show up here once Caravan connects its Instagram account. Until then, see what students share in Student picks.' : v === 'no_sources' ? 'The Caravan team hasn’t picked Instagram accounts for your feed yet. See what students share in Student picks.' : 'No Instagram posts right now. Check back later.' });
    return null;
  }
  // Nov 11, 2026: "+ Share a post" and its explanation sit in the toolbar at the top of the Feed, on the same row as the
  // Short-form / Long-form / Saved tabs (right side; under the tabs on narrow screens). The form opens just below it.
  // toolbar: one row (tabs left, share right) from 720px; below that the share block drops under the tabs.
  // The explanation uses the Feed's own muted text colour (readable at 4.5:1), just smaller, not lowered opacity.
  var CSS_TOOL =
    '.cvf .ftool{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:nowrap}' +
    '.cvf .ftool>.tabs{flex:0 1 auto;min-width:0;margin:0}' +
    '.cvf .fshare{display:flex;align-items:center;justify-content:flex-end;gap:12px;flex:0 1 auto;min-width:0}' +
    '.cvf .fshare .fhint{font-size:.85rem;line-height:1.35;max-width:46ch;text-align:right}' +
    '.cvf .fshare .btn{flex:none;white-space:nowrap}' +
    '@media (max-width:720px){.cvf .ftool{flex-direction:column;align-items:stretch;gap:10px}.cvf .fshare{justify-content:space-between}.cvf .fshare .fhint{text-align:left;max-width:none}}';
  function shareTrigger(p) {
    if (!S.sbIn || p.segment === 'prospective') return null;
    var hint = el('span', { class: 'muted fhint', id: 'cvf-share-hint', text: 'Share a public Instagram post or reel, a YouTube video or Short, or a TikTok, with Caravan students.' });
    return el('div', { class: 'fshare' }, [hint,
      el('button', { type: 'button', class: 'btn', id: 'cvf-share-btn', 'aria-describedby': 'cvf-share-hint', 'aria-expanded': String(!!S.composer), 'aria-controls': 'cvf-share-form', text: '+ Share a post',
        onclick: function () { S.composer = !S.composer; S.formOk = ''; render(); var i = document.getElementById(S.composer ? 'cvf-url' : 'cvf-share-btn'); if (i) i.focus(); } })]);
  }
  function composer(p) {
    if (!S.sbIn) return el('div', { class: 'note', text: 'Log in to your Caravan account to share Instagram posts, YouTube videos and TikToks with other students and like their picks.' });
    if (p.segment === 'prospective') return null;
    if (!S.composer) return null;   // closed: the "+ Share a post" button sits in the top toolbar (shareTrigger)
    var tagOpts = [p.country].concat(interests(p)).filter(Boolean).concat(['Food', 'Festivals', 'Campus life', 'Music', 'Travel', 'Career']).filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 10);
    return el('form', { class: 'share', id: 'cvf-share-form', onsubmit: share, 'aria-label': 'Share a post' }, [
      el('h2', { text: 'Share a post' }),
      el('label', null, ['Link to a public Instagram post or reel, a YouTube video or Short, or a TikTok',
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
    var on = fcol(p);
    list.forEach(function (n) {
      var pick = el('button', { type: 'button', class: 'colpick', 'aria-pressed': String(on === n), title: on === n ? 'Showing only content about ' + n + '. Tap to show all your colleges.' : 'Show only content about ' + n,
        text: (on === n ? '✓ ' : '') + shortOf(n), onclick: function () { S.fcol = on === n ? '' : n; render(); } });
      kids.push(el('span', { class: 'col' + (on === n ? ' on' : ''), title: n === own ? n + ' (your school)' : n }, [pick, el('button', { type: 'button', 'aria-label': 'Remove ' + n + ' from your feed', text: '✕', onclick: function () { S.removed = n; if (S.fcol === n) S.fcol = ''; setColleges(list.filter(function (x) { return x !== n; })); } })]));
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
    var bar = el('div', { class: 'chips cols' }, kids);
    if (!on) return list.length ? el('div', null, [bar, el('p', { class: 'muted small', text: 'Tap a college to see only videos and posts about it.' })]) : bar;
    return el('div', null, [bar, el('div', { class: 'row', role: 'status' }, [el('span', { class: 'muted', text: 'Only showing content about ' + shortOf(on) + ': posts from ' + shortOf(on) + '’s own accounts, and videos and posts that name it.' }),
      el('button', { type: 'button', class: 'lnk', text: 'Show all colleges', onclick: function () { S.fcol = ''; render(); } })])]);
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
    if (!document.getElementById('cvf-rows-css')) document.head.appendChild(el('style', { id: 'cvf-rows-css', text: CSS_ROWS + CSS_TOOL }));
    var p = P(), d = S.data || { videos: [], instagram: [], news: [], status: {} };
    var root = S.root, keepFocus = document.activeElement && root.contains(document.activeElement) ? document.activeElement.id : '';
    root.textContent = '';
    var box = el('div', { class: 'cvf' });
    var tailored = [p.country ? 'From ' + p.country : '', myColleges(p).indexOf(p.school) >= 0 ? p.school : ''].concat(interests(p)).filter(Boolean);   // a school removed from Your colleges isn't shown here either
    box.appendChild(el('div', null, [el('h1', { text: 'Feed' }),
      el('p', { class: 'lead', text: 'Short-form: Shorts, Reels and what students share. Long-form: full videos and articles. Pick topics to narrow both.' })]));
    if (tailored.length) box.appendChild(el('div', { class: 'chips' }, [el('span', { class: 'muted', text: 'Tailored to' })].concat(tailored.map(function (t) { return el('span', { class: 'c', text: t }); }))));
    // Nov 8, 2026: two areas, Short-form and Long-form, plus Saved. Older tab names land in the right one.
    if (['foryou', 'videos', 'instagram', 'picks'].indexOf(S.tab) >= 0) S.tab = 'short'; else if (S.tab === 'news') S.tab = 'long';
    var tabs = [['short', 'Short-form'], ['long', 'Long-form'], ['saved', 'Saved' + (RX.ready && savedItems().length ? ' (' + savedItems().length + ')' : '')]];
    var tabsEl = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Feed sections' }, tabs.map(function (t) {
      return el('button', { type: 'button', role: 'tab', 'aria-selected': String(S.tab === t[0]), text: t[1], onclick: function () { S.tab = t[0]; render(); } });
    }));
    var toolbar = el('div', { class: 'ftool' }, [tabsEl, shareTrigger(p)]);
    box.appendChild(toolbar);
    var form = S.sbIn && S.composer ? composer(p) : null; if (form) box.appendChild(form);
    box.appendChild(el('div', { id: 'cvf-rxerr', class: 'muted', role: 'status', 'aria-live': 'polite', text: RX.err || '' }));
    if (S.formOk) box.appendChild(el('div', { class: 'ok', role: 'status', text: S.formOk }));
    if (S.loading && !S.data) { box.appendChild(el('p', { class: 'muted', text: 'Loading your feed…' })); root.appendChild(box); return; }

    var shorts = ranked(d.videos || d.shorts || [], p), ig = ranked(d.instagram || [], p), news = ranked(d.news || [], p);
    var picks = picksAsItems(), pmedia = picksAsMedia();
    var total = shorts.length + ig.length + news.length + picks.length;
    if (filtering()) { var kf = function (x) { return keep(x, p); }; shorts = shorts.filter(kf); ig = ig.filter(kf); news = news.filter(kf); picks = picks.filter(kf); pmedia = pmedia.filter(kf); }
    var allVids = ranked(shorts.concat(pmedia.filter(function (x) { return x.kind === 'video'; })), p);
    var shortList = ranked(allVids.filter(isShortForm).concat(ig.filter(isReel), pmedia.filter(function (x) { return x.kind === 'tiktok'; })), p);
    var longList = allVids.filter(function (x) { return !isShortForm(x); });
    box.insertBefore(filterBar(p, shorts.length + ig.length + news.length + picks.length, total), toolbar);
    var srs = searchSection(p); if (srs) box.insertBefore(srs, toolbar);
    var nomatch = function () { var fc = fcol(p); return el('div', { class: 'note', text: fc ? 'Nothing about ' + shortOf(fc) + ' here right now' + (activeInts(p).length || S.fq.trim() ? ' that also matches your search or topics' : '') + '. New posts come in every day.' : 'Nothing here matches your search or topics. Try another word, or tap “Show everything”.' }); };
    var picksPop = ranked(picks, p), picksNew = picks.slice().sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
    var grid = function (list, fn, cls) { return el('div', { class: cls }, list.map(function (x) { return fn(x, p); })); };
    var empty = function (t) { return el('div', { class: 'note', text: t }); };

    if (S.tab === 'short') {
      var asec = askedSection(p, shorts.filter(isShortForm), ig.filter(isReel), d); if (asec) box.appendChild(asec);
      box.appendChild(categorizedShorts(p, shortList));   // Nov 10, 2026: four category rows for your college (was one 'Shorts and Reels' rail)
      var hot = trending(shortList).slice(0, 14);
      if (hot.length) box.appendChild(section('Trending with Caravan students', '', el('div', { class: 'sec' }, [
        el('span', { class: 'muted', text: 'Most hearted, liked and saved by students this week. Your reactions help good videos reach more students.' }),
        el('div', { class: 'rail' }, hot.map(function (x, i) { return x.kind === 'instagram' ? reelCard(x, p, hot, i) : videoCard(x, p, hot, i); }))])));
      var sorter = el('div', { class: 'tabs', role: 'group', 'aria-label': 'Sort student picks' }, [['popular', 'Popular'], ['new', 'Newest']].map(function (o) {
        return el('button', { type: 'button', 'aria-pressed': String(S.sortPicks === o[0]), 'aria-selected': String(S.sortPicks === o[0]), text: o[1], onclick: function () { S.sortPicks = o[0]; render(); } });
      }));
      var plist = S.sortPicks === 'new' ? picksNew : picksPop;
      box.appendChild(section('Shared by students', '', el('div', { class: 'sec' }, [sorter, plist.length ? grid(plist.slice(0, 12), pickCard, 'pgrid')
        : (S.picksErr ? el('div', { class: 'bad', text: S.picksErr }) : filtering() ? nomatch() : empty(S.sbIn ? 'No student picks yet. Be the first to share an Instagram post, YouTube Short or TikTok!' : 'Students share Instagram posts, Shorts and TikToks here once they’re logged in on Caravan’s website.'))])));
      if (!S.sbIn) box.appendChild(composer(p));   // signed out: 'Log in to share…' note; signed in: the share button is in the top toolbar
      var igPosts = ig.filter(function (x) { return !isReel(x); });
      if (igPosts.length) box.appendChild(section('Instagram posts', '', grid(igPosts.slice(0, 6), igCard, 'pgrid')));
    } else if (S.tab === 'long') {
      box.appendChild(collegeBar(p));
      var ls = longSection(p, longList, 'Full videos', 60);
      box.appendChild(ls || section('Full videos', '', filtering() ? nomatch() : empty('No full-length videos right now. New ones come in every day.')));
      box.appendChild(section('Articles and headlines', '', news.length ? grid(news.slice(0, 30), newsCard, 'nlist') : (filtering() ? nomatch() : empty('No articles right now.'))));
    } else if (S.tab === 'saved') {
      var sv = savedItems();
      var svVids = sv.filter(function (x) { return x.kind !== 'instagram' && x.kind !== 'pick'; }), svIg = sv.filter(function (x) { return x.kind === 'instagram'; }), svPk = sv.filter(function (x) { return x.kind === 'pick'; });
      var svKids = [];
      if (!RX.ready) svKids.push(empty(RX.err || 'Log in to Caravan to save videos and posts. They show up here on any device.'));
      else if (!sv.length) svKids.push(empty('Nothing saved yet. Tap 🔖 Save on any video, reel or post to keep it here.'));
      else {
        if (svVids.length) svKids.push(el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn', text: '▶ Watch ' + svVids.length + ' saved', onclick: function () { openViewer(svVids, 0); } })]),
          el('div', { class: 'sgrid' }, svVids.map(function (x, i) { return videoCard(x, p, svVids, i); })));
        if (svIg.length) svKids.push(el('div', { class: 'rail' }, svIg.map(function (x, i) { return isReel(x) ? reelCard(x, p, svIg, i) : igCard(x, p); })));
        if (svPk.length) svKids.push(grid(svPk, function (x) { return el('article', { class: 'post' }, [el('div', { class: 'phead' }, [el('span', { class: 'plat ' + (x.platform === 'youtube' ? 'yt' : 'ig'), text: x.platform === 'youtube' ? 'YouTube' : 'Instagram' }), el('b', { text: x.author || 'A Caravan student' })]),
          x.caption ? el('p', { class: 'cap', text: x.caption }) : null, el('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer', text: 'Open ↗' }), rxBar(x)]); }, 'pgrid'));
      }
      box.appendChild(section('Saved', '', el('div', { class: 'sec' }, svKids)));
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
    rxConnect();
    attach();
    new MutationObserver(attach).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-country', 'data-school', 'data-hobbies', 'data-major', 'data-segment', 'data-chat-school'] });
    try { if (window.CaravanAuth && window.CaravanAuth.onChange) window.CaravanAuth.onChange(function () { rxConnect(); if (S.root) loadPicks(); }); } catch (e) {}
  }
  window.CaravanFeed = { refresh: function () { if (S.root) load(); }, noteQuestion: noteQuestion };
  setInterval(function () { if (S.askedDirty && S.root && document.body.contains(S.root) && S.root.offsetParent !== null && !S.loading) load(); }, 1500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
