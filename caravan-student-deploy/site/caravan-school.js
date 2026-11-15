/* Caravan: school identity (Nov 8, 2026).
   1. School theming: the signed-in student's school colours become the accent of the dark look (active tab, rings,
      focus, selected pills, primary buttons, a header stripe). Colours are made contrast-safe first: the accent is
      lightened until it reaches 5.3:1 on the #07090E canvas, so it also works as text on #111827 cards (>= 4.5:1)
      and near-black text on top of it passes 4.5:1. Background, cards and body text keep the high-contrast palette.
   2. Connection celebrations: when two students connect, a 2-second full-screen moment with their schools' mascots.
      Same school: one mascot, full screen. Different schools: split screen, the two mascots meet in the middle.
      Close button, tap anywhere, or Esc ends it at once. Reduced motion (OS setting), celebrations turned off, or a
      muted school -> a quiet, non-animated notice instead.
   3. Settings on My profile: celebrations on/off, schools to keep quiet, school colours on/off, and previews.
   Mascots are ORIGINAL simple drawings in each school's colours, not the official marks (those are trademarks and
   need each university's permission). Each school has an `asset` slot for licensed art; if it fails to load, the
   drawing is used. School colours are taken from public brand guides and should be confirmed with each school.
   API: window.CaravanSchool = { find(name), current(), celebrate({ name, school }), preview(kind) }.
   Settings are per browser (localStorage); on the website they would live on the profile. Text via textContent only. */
(function () {
  'use strict';

  // ---------- 1. School data: [name, short, team, primary, secondary, mascot, badge initials?] ----------
  // mascot = one of the original drawings below; 'mono' = initials medallion (no drawing for that animal yet).
  var RAW = [
    ['Amherst College', 'Amherst', 'Mammoths', '#3F1F69', '#FFFFFF', 'mono'],
    ['Arizona State University', 'ASU', 'Sun Devils', '#8C1D40', '#FFC627', 'devil'],
    ['Barnard College', 'Barnard', 'Bears', '#0072CE', '#FFFFFF', 'bear'],
    ['Boston University', 'BU', 'Terriers', '#CC0000', '#FFFFFF', 'dog'],
    ['Brown University', 'Brown', 'Bears', '#4E3629', '#ED1C24', 'bear'],
    ['California Institute of Technology', 'Caltech', 'Beavers', '#FF6C0C', '#FFFFFF', 'mono'],
    ['Carnegie Mellon University', 'CMU', 'Tartans', '#C41230', '#6D6E71', 'dog'],
    ['Claremont McKenna College', 'CMC', 'Stags', '#981A31', '#C5A44E', 'mono'],
    ['Columbia University', 'Columbia', 'Lions', '#B9D9EB', '#1D4F91', 'lion'],
    ['Cornell University', 'Cornell', 'Big Red', '#B31B1B', '#FFFFFF', 'bear'],
    ['Dartmouth College', 'Dartmouth', 'Big Green', '#00693E', '#FFFFFF', 'tree'],
    ['Davidson College', 'Davidson', 'Wildcats', '#AC1A2F', '#000000', 'cat'],
    ['Duke University', 'Duke', 'Blue Devils', '#012169', '#00539B', 'devil'],
    ['Emory University', 'Emory', 'Eagles', '#012169', '#F2A900', 'bird'],
    ['Georgetown University', 'Georgetown', 'Hoyas', '#041E42', '#63666A', 'dog'],
    ['Georgia Institute of Technology', 'Georgia Tech', 'Yellow Jackets', '#B3A369', '#003057', 'bee'],
    ['Georgia State University', 'Georgia State', 'Panthers', '#0039A6', '#CC0000', 'cat'],
    ['Harvard University', 'Harvard', 'Crimson', '#A51C30', '#1E1E1E', 'mono'],
    ['Harvey Mudd College', 'Harvey Mudd', 'Stags', '#FDB913', '#000000', 'mono'],
    ['Illinois Institute of Technology', 'Illinois Tech', 'Scarlet Hawks', '#D12030', '#000000', 'bird', 'IIT'],
    ['Imperial College London', 'Imperial', 'Imperial', '#0000CD', '#FFFFFF', 'mono'],
    ['Indiana University Bloomington', 'Indiana', 'Hoosiers', '#990000', '#EEEDEB', 'mono'],
    ['Johns Hopkins University', 'Johns Hopkins', 'Blue Jays', '#002D72', '#68ACE5', 'bird'],
    ['Massachusetts Institute of Technology', 'MIT', 'Engineers', '#A31F34', '#8A8B8C', 'mono'],
    ['McGill University', 'McGill', 'Redbirds', '#ED1B2F', '#FFFFFF', 'bird'],
    ['Michigan State University', 'Michigan State', 'Spartans', '#18453B', '#FFFFFF', 'mono'],
    ['Miami University', 'Miami (OH)', 'RedHawks', '#C3142D', '#000000', 'bird', 'MU'],
    ['Middlebury College', 'Middlebury', 'Panthers', '#0D395F', '#FFFFFF', 'cat'],
    ['National University of Singapore', 'NUS', 'Lions', '#EF7C00', '#003D7C', 'lion'],
    ['New York University', 'NYU', 'Violets', '#57068C', '#FFFFFF', 'cat'],
    ['Northeastern University', 'Northeastern', 'Huskies', '#D41B2C', '#000000', 'wolf'],
    ['Northwestern University', 'Northwestern', 'Wildcats', '#4E2A84', '#FFFFFF', 'cat'],
    ['Ohio State University', 'Ohio State', 'Buckeyes', '#BB0000', '#666666', 'mono'],
    ['Pennsylvania State University', 'Penn State', 'Nittany Lions', '#041E42', '#FFFFFF', 'lion'],
    ['Pomona College', 'Pomona', 'Sagehens', '#20438F', '#F26722', 'bird'],
    ['Princeton University', 'Princeton', 'Tigers', '#E77500', '#000000', 'tiger'],
    ['Purdue University', 'Purdue', 'Boilermakers', '#CEB888', '#000000', 'mono'],
    ['Rice University', 'Rice', 'Owls', '#00205B', '#7C7E7F', 'bird'],
    ['Rutgers University', 'Rutgers', 'Scarlet Knights', '#CC0033', '#5F6A72', 'mono'],
    ['Stanford University', 'Stanford', 'Cardinal', '#8C1515', '#FFFFFF', 'tree'],
    ['Swarthmore College', 'Swarthmore', 'Garnet', '#8B1A31', '#FFFFFF', 'bird'],
    ['Technical University of Munich', 'TUM', 'TUM', '#3070B3', '#FFFFFF', 'mono'],
    ['Texas A&M University', 'Texas A&M', 'Aggies', '#500000', '#FFFFFF', 'dog'],
    ['Tufts University', 'Tufts', 'Jumbos', '#3E8EDE', '#512C1D', 'mono'],
    ['University College London', 'UCL', 'UCL', '#500778', '#FFFFFF', 'mono'],
    ['University of British Columbia', 'UBC', 'Thunderbirds', '#002145', '#F2A900', 'bird'],
    ['University of California - Davis', 'UC Davis', 'Aggies', '#022851', '#FFBF00', 'horse'],
    ['University of California, Berkeley', 'Berkeley', 'Golden Bears', '#003262', '#FDB515', 'bear'],
    ['University of California, Los Angeles', 'UCLA', 'Bruins', '#2774AE', '#FFD100', 'bear'],
    ['University of California, San Diego', 'UC San Diego', 'Tritons', '#182B49', '#C69214', 'mono'],
    ['University of Cambridge', 'Cambridge', 'Light Blues', '#85B09A', '#FFFFFF', 'mono'],
    ['University of Chicago', 'UChicago', 'Maroons', '#800000', '#FFFFFF', 'bird'],
    ['University of Florida', 'Florida', 'Gators', '#FA4616', '#0021A5', 'gator'],
    ['University of Georgia', 'UGA', 'Bulldogs', '#BA0C2F', '#000000', 'dog'],
    ['University of Illinois Urbana-Champaign', 'Illinois', 'Fighting Illini', '#FF5F05', '#13294B', 'mono'],
    ['University of Illinois Chicago', 'UIC', 'Flames', '#001E62', '#D50032', 'mono'],
    ['University of Kentucky', 'Kentucky', 'Wildcats', '#0033A0', '#FFFFFF', 'cat'],
    ['University of Miami', 'Miami', 'Hurricanes', '#F47321', '#005030', 'mono', 'UM'],
    ['University of Melbourne', 'Melbourne', 'Melbourne', '#094183', '#FFFFFF', 'mono'],
    ['University of Michigan', 'Michigan', 'Wolverines', '#FFCB05', '#00274C', 'wolf'],
    ['University of North Carolina at Chapel Hill', 'UNC', 'Tar Heels', '#7BAFD4', '#13294B', 'mono'],
    ['University of Oxford', 'Oxford', 'Dark Blues', '#002147', '#FFFFFF', 'mono'],
    ['University of Pennsylvania', 'Penn', 'Quakers', '#011F5B', '#990000', 'mono'],
    ['University of Southern California', 'USC', 'Trojans', '#990000', '#FFCC00', 'horse'],
    ['University of Sydney', 'Sydney', 'Sydney', '#E64626', '#141414', 'mono'],
    ['University of Texas at Austin', 'UT Austin', 'Longhorns', '#BF5700', '#FFFFFF', 'mono'],
    ['University of Toronto', 'Toronto', 'Varsity Blues', '#1E3765', '#FFFFFF', 'mono'],
    ['University of Washington', 'UW', 'Huskies', '#4B2E83', '#B7A57A', 'wolf'],
    ['University of Wisconsin-Madison', 'Wisconsin', 'Badgers', '#C5050C', '#FFFFFF', 'mono'],
    ['Vanderbilt University', 'Vanderbilt', 'Commodores', '#CFAE70', '#000000', 'mono'],
    ['Virginia Tech', 'Virginia Tech', 'Hokies', '#861F41', '#E5751F', 'bird'],
    ['Washington State University', 'Washington State', 'Cougars', '#981E32', '#5E6A71', 'cat', 'WSU'],
    ['Washington University in St. Louis', 'WashU', 'Bears', '#A51417', '#007360', 'bear'],
    ['Wellesley College', 'Wellesley', 'Blue', '#0A3A7E', '#FFFFFF', 'mono'],
    ['Yale University', 'Yale', 'Bulldogs', '#00356B', '#FFFFFF', 'dog']
  ];
  var ASSETS = {};   // licensed art slots: { 'Georgia Tech': 'https://.../buzz.svg' }. Empty: the drawings are used.

  // ---------- 1b. Matching: exact names only, never prefixes or substrings ----------
  // A school matches only by its full name, its official IPEDS name (caravan-directory.js, by unitid), a directory alias
  // no other school shares, or one of the hand-checked ALIASES below. Anything else, e.g. "Illinois State University" or
  // "Indiana University-Kokomo", gets no entry, so the app keeps its own neutral look instead of borrowing another school's.
  var IPEDS = {   // name -> IPEDS unitid (US schools only)
    'Amherst College': 164465, 'Arizona State University': 104151, 'Barnard College': 189097, 'Boston University': 164988, 'Brown University': 217156,
    'California Institute of Technology': 110404, 'Carnegie Mellon University': 211440, 'Claremont McKenna College': 112260, 'Columbia University': 190150,
    'Cornell University': 190415, 'Dartmouth College': 182670, 'Davidson College': 198385, 'Duke University': 198419, 'Emory University': 139658,
    'Georgetown University': 131496, 'Georgia Institute of Technology': 139755, 'Georgia State University': 139940, 'Harvard University': 166027,
    'Harvey Mudd College': 115409, 'Illinois Institute of Technology': 145725, 'Indiana University Bloomington': 151351, 'Johns Hopkins University': 162928,
    'Massachusetts Institute of Technology': 166683, 'Miami University': 204024, 'Michigan State University': 171100, 'Middlebury College': 230959,
    'New York University': 193900, 'Northeastern University': 167358, 'Northwestern University': 147767, 'Ohio State University': 204796,
    'Pennsylvania State University': 214777, 'Pomona College': 121345, 'Princeton University': 186131, 'Purdue University': 243780, 'Rice University': 227757,
    'Rutgers University': 186380, 'Stanford University': 243744, 'Swarthmore College': 216287, 'Texas A&M University': 228723, 'Tufts University': 168148,
    'University of California - Davis': 110644, 'University of California, Berkeley': 110635, 'University of California, Los Angeles': 110662,
    'University of California, San Diego': 110680, 'University of Chicago': 144050, 'University of Florida': 134130, 'University of Georgia': 139959,
    'University of Illinois Chicago': 145600, 'University of Illinois Urbana-Champaign': 145637, 'University of Kentucky': 157085, 'University of Miami': 135726,
    'University of Michigan': 170976, 'University of North Carolina at Chapel Hill': 199120, 'University of Pennsylvania': 215062,
    'University of Southern California': 123961, 'University of Texas at Austin': 228778, 'University of Washington': 236948,
    'University of Wisconsin-Madison': 240444, 'Vanderbilt University': 221999, 'Virginia Tech': 233921, 'Washington State University': 236939,
    'Washington University in St. Louis': 179867, 'Wellesley College': 168218, 'Yale University': 130794
  };
  // Other names Caravan stores for the same school (onboarding list, school pages). Acronyms that name several schools
  // (UW, USC, UNC, BU, UF, ASU, and IIT, which most international students read as the Indian Institutes of Technology) are left out on purpose.
  var ALIASES = {
    'Arizona State University': ['Arizona State University (Tempe)', 'Arizona State University Tempe', 'Arizona State'],
    'California Institute of Technology': ['Caltech'], 'Carnegie Mellon University': ['Carnegie Mellon'], 'Columbia University': ['Columbia University in the City of New York'],
    'Georgia Institute of Technology': ['Georgia Tech', 'Georgia Institute of Technology-Main Campus'], 'Illinois Institute of Technology': ['Illinois Tech'],
    'Indiana University Bloomington': ['Indiana University-Bloomington'], 'Massachusetts Institute of Technology': ['MIT'],
    'Miami University': ['Miami University-Oxford', 'Miami University (Ohio)', 'Miami University Ohio', 'Miami of Ohio'], 'New York University': ['NYU'],
    'Ohio State University': ['The Ohio State University', 'Ohio State University-Main Campus', 'Ohio State'],
    'Pennsylvania State University': ['Penn State', 'Penn State University Park', 'Pennsylvania State University-Main Campus'],
    'Rutgers University': ['Rutgers University-New Brunswick', 'Rutgers University–New Brunswick'], 'Texas A&M University': ['Texas A & M University-College Station'],
    'University of California - Davis': ['UC Davis'], 'University of California, Berkeley': ['UC Berkeley'], 'University of California, Los Angeles': ['UCLA'],
    'University of California, San Diego': ['UC San Diego', 'UCSD'], 'University of Georgia': ['UGA'], 'University of Illinois Chicago': ['University of Illinois at Chicago', 'UIC'],
    'University of Illinois Urbana-Champaign': ['University of Illinois at Urbana-Champaign', 'UIUC'],
    'University of Michigan': ['University of Michigan - Ann Arbor', 'University of Michigan, Ann Arbor', 'University of Michigan-Ann Arbor'],
    'University of North Carolina at Chapel Hill': ['UNC Chapel Hill'], 'University of Texas at Austin': ['University of Texas - Austin', 'UT Austin'],
    'University of Washington': ['University of Washington, Seattle', 'University of Washington-Seattle Campus'],
    'University of Wisconsin-Madison': ['UW-Madison', 'UW–Madison'], 'Virginia Tech': ['Virginia Polytechnic Institute and State University'],
    'Washington University in St. Louis': ['WashU'],
    'Duke University': ['Duke'], 'Stanford University': ['Stanford'], 'Michigan State University': ['Michigan State'], 'Cornell University': ['Cornell']
  };
  function norm(s) { return String(s || '').toLowerCase().replace(/[–—]/g, '-').replace(/&/g, ' and ').replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  var BY = {}, SCHOOLS = [], NO = {}, dirDone = false;
  function key(k, o) { k = norm(k); if (!k || NO[k]) return; if (BY[k] && BY[k] !== o) { delete BY[k]; NO[k] = 1; return; } BY[k] = o; }   // a name two schools share resolves to neither
  RAW.forEach(function (r) {
    var o = { name: r[0], short: r[1], team: r[2], primary: r[3], secondary: r[4], mascot: r[5], asset: ASSETS[r[1]] || null, unitid: IPEDS[r[0]] || null };
    if (r[6]) o.initials = r[6];
    SCHOOLS.push(o); key(r[0], o); (ALIASES[r[0]] || []).forEach(function (a) { key(a, o); });
  });
  function addDirectory() {   // the official name and unshared aliases of each school's IPEDS row (the directory may load after this file)
    var D = window.CARAVAN_DIR; if (dirDone || !D || !D.schools) return; dirDone = true;
    var ours = {}, count = {}, rows = {};
    SCHOOLS.forEach(function (o) { if (o.unitid) ours[o.unitid] = o; });
    D.schools.forEach(function (r) { [r[0]].concat(r[1] || []).forEach(function (n) { var k = norm(n); if (!count[k]) count[k] = {}; count[k][r[6]] = 1; }); if (ours[r[6]]) rows[r[6]] = r; });
    Object.keys(rows).forEach(function (id) {
      var r = rows[id], o = ours[id];
      [r[0]].concat(r[1] || []).forEach(function (n) { var k = norm(n); if (k.length >= 4 && Object.keys(count[k]).length === 1) key(n, o); });
    });
    Object.keys(count).forEach(function (k) {   // another directory school with exactly this name: never ours
      var ids = Object.keys(count[k]); if (BY[k] && ids.some(function (id) { return +id !== BY[k].unitid; })) { delete BY[k]; NO[k] = 1; }
    });
  }
  function find(name) {
    addDirectory();
    var k = norm(name);
    return (k && BY[k]) || null;
  }
  function fallback(name) {   // unknown school: neutral colours + initials
    var words = String(name || 'Caravan').replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(function (w) { return w && !/^(of|the|at|in|and|university|college)$/i.test(w); });
    return { name: name || 'Caravan', short: name || 'Caravan', team: '', primary: '#F97316', secondary: '#374151', mascot: 'mono', asset: null, initials: (words.map(function (w) { return w[0]; }).join('') || 'C').slice(0, 3).toUpperCase(), unknown: true };
  }
  // ---------- 1c. Mascot art (caravan-mascots.js): bespoke heroes for the beta schools, archetypes for everyone else ----------
  // Original drawings only: an animal or spirit figure in the school's colours, never a logo, letter, seal or costume.
  //   art: which drawing · p/s/a: primary / secondary / accent · fur: body colour when it isn't the primary
  //   one / many: what one or two students are called in the banner ("Scarlet Hawk meets Fighting Illini", "Two Yellow Jackets")
  var HERO = {
    'Georgia Institute of Technology': { art: 'yellowjacket', p: '#B3A369', s: '#003057', a: '#EAAA00', one: 'Yellow Jacket', many: 'Yellow Jackets' },
    'Illinois Institute of Technology': { art: 'hawk', p: '#D12030', s: '#1F1F1F', a: '#7C878E', one: 'Scarlet Hawk', many: 'Scarlet Hawks' },
    'University of Illinois Urbana-Champaign': { art: 'kingfisher', p: '#FF5F05', s: '#13294B', a: '#FFFFFF', one: 'Fighting Illini', many: 'Fighting Illini' },
    'Harvard University': { art: 'owl', p: '#A51C30', s: '#1E1E1E', a: '#C3B091', fur: '#7A6255', scarf: true, glasses: true, one: 'Harvard Crimson', many: 'Harvard students' },
    'Massachusetts Institute of Technology': { art: 'beaver', p: '#A31F34', s: '#8A8B8C', a: '#C2C0BF', fur: '#9A6644', one: 'MIT Engineer', many: 'MIT Engineers' },
    'University of California, Berkeley': { art: 'bear', p: '#003262', s: '#FDB515', a: '#003262', fur: '#FDB515', one: 'Golden Bear', many: 'Golden Bears' },
    'University of Pennsylvania': { art: 'quaker', p: '#990000', s: '#011F5B', a: '#FFFFFF', one: 'Quaker', many: 'Quakers' },
    'Carnegie Mellon University': { art: 'scottie', p: '#C41230', s: '#000000', a: '#6D6E71', fur: '#2E2E36', one: 'Tartan', many: 'Tartans' }
  };
  var ARCHETYPES = [   // team name first, then the old drawing key; anything else is the Caravan owl
    [/owl/i, 'owl'], [/cardinal|redbird/i, 'cardinal'], [/jacket|hornet|\bbees?\b/i, 'yellowjacket'], [/beaver/i, 'beaver'],
    [/hawk|eagle|falcon|thunderbird|\bjays?\b|raven|phoenix|sagehen|bird/i, 'hawk'], [/bear|bruin|\bcubs?\b/i, 'bear'],
    [/bulldog|terrier|\bdogs?\b|husk|wolf|wolverine|hound|collie/i, 'dog'], [/cat|tiger|lion|panther|cougar|jaguar|leopard|lynx/i, 'cat'],
    [/gator|croc/i, 'gator'], [/devil|demon/i, 'imp']];
  var OLD_ART = { bee: 'yellowjacket', dog: 'dog', bear: 'bear', tiger: 'cat', lion: 'cat', cat: 'cat', bird: 'hawk', wolf: 'dog', gator: 'gator', devil: 'imp' };
  function artOf(s) {   // -> { art, p, s, a, fur, scarf, glasses, stripes }
    var h = HERO[s.name]; if (h) return h;
    var art = '', team = String(s.team || '');
    ARCHETYPES.some(function (x) { if (x[0].test(team)) { art = x[1]; return true; } return false; });
    art = art || OLD_ART[s.mascot] || 'owl';
    var light = window.CaravanMascots ? window.CaravanMascots.lum(s.primary) > 0.75 : false;
    return { art: art, p: light ? s.secondary : s.primary, s: light ? s.primary : s.secondary, a: s.secondary,
      fur: art === 'dog' ? '#F1E6D6' : art === 'beaver' ? '#9A6644' : art === 'gator' ? '#4C9A52' : null, stripes: /tiger/i.test(team) || s.mascot === 'tiger' };
  }
  function oneOf(s) { var h = HERO[s.name]; return h ? h.one : teamOne(s); }   // the banner name for one student
  function manyOf(s) { var h = HERO[s.name]; return h ? h.many : (s.team || s.short + ' students'); }   // and for two from the same school
  function initials(s) { return s.initials || (s.short.length <= 4 ? s.short : s.short.split(/[\s&]+/).map(function (w) { return w[0]; }).join('').slice(0, 3)).toUpperCase(); }

  // ---------- 2. Colour maths (WCAG relative luminance) ----------
  var CANVAS = '#07090E';
  function rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function hex(c) { return '#' + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join('').toUpperCase(); }
  function lum(h) { return rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce(function (a, v, i) { return a + v * [0.2126, 0.7152, 0.0722][i]; }, 0); }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return hex(x.map(function (v, i) { return v + (y[i] - v) * t; })); }
  function sat(h) { var c = rgb(h).map(function (v) { return v / 255; }), mx = Math.max.apply(0, c), mn = Math.min.apply(0, c); return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(mx + mn - 1)); }
  function lighten(h, target) { var t = 0, out = h; while (contrast(out, CANVAS) < target && t < 1) { t += 0.04; out = mix(h, '#FFFFFF', t); } return out; }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ', ' + c[1] + ', ' + c[2] + ', ' + a + ')'; }
  // accent: the school colour that reads on the dark canvas (primary first; a chromatic secondary if the primary is too dark), lifted to 5.3:1
  // ---------- 2b. Dark-mode contrast engine (Nov 12, 2026) ----------
  // Every school colour that reaches the dark UI goes through here. Official hex codes stay untouched for the School
  // spirit swatches and the mascot backgrounds; the UI gets contrast-checked versions:
  //   accent  text, links, borders, active tabs and badges: >= 4.5:1 on every dark surface (canvas to hover)
  //   fill    solid buttons and selected filter pills: the official primary when it stands out from the canvas (>= 3:1),
  //           otherwise the accent; its text (onFill) is #FFFFFF or #0B1120, whichever passes >= 4.5:1
  //   soft    the 18% wash behind an active tab, which carries white text (>= 4.5:1 checked over the canvas)
  var SURFACES = ['#07090E', '#080D1A', '#0B1120', '#0F172A', '#111827', '#1E293B', '#1F2937'], INK_DARK = '#0B1120';   // incl. the calm layer's canvas / card / overlay tiers
  function minContrast(h, list) { return Math.min.apply(0, list.map(function (b) { return contrast(h, b); })); }
  function toHsl(h) { var c = rgb(h).map(function (v) { return v / 255; }), mx = Math.max.apply(0, c), mn = Math.min.apply(0, c), l = (mx + mn) / 2, d = mx - mn, hh = 0, ss = 0;
    if (d) { ss = d / (1 - Math.abs(2 * l - 1)); hh = mx === c[0] ? ((c[1] - c[2]) / d) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4; hh *= 60; if (hh < 0) hh += 360; }
    return [hh, ss, l]; }
  function fromHsl(hh, ss, l) { var c = (1 - Math.abs(2 * l - 1)) * ss, x = c * (1 - Math.abs((hh / 60) % 2 - 1)), m = l - c / 2, r = [0, 0, 0], k = Math.floor(hh / 60) % 6;
    r = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][k]; return hex(r.map(function (v) { return (v + m) * 255; })); }
  function brighten(h, target, against) {   // raise HSL lightness (same hue) until it clears `target` on every surface in `against`
    var t = toHsl(h), l = t[1] > 0.04 ? t[2] : t[2], out = h;
    while (minContrast(out, against) < target && l < 0.97) { l = Math.min(0.97, l + 0.02); out = fromHsl(t[0], Math.min(1, t[1] * (l > 0.7 ? 0.92 : 1)), l); }
    return out;
  }
  function getContrastText(bg) { return contrast(bg, '#FFFFFF') >= contrast(bg, INK_DARK) ? '#FFFFFF' : INK_DARK; }
  function over(fg, a, base) { return mix(base, fg, a); }   // a translucent colour flattened onto a surface
  var themeCache = {};
  function getAccessibleSchoolTheme(s) {
    if (!s) return null;
    var key = s.primary + s.secondary; if (themeCache[key]) return themeCache[key];
    var p = s.primary, q = s.secondary, accent;
    // accent: the primary if it already reads on dark; else a vivid secondary that does; else the primary, brightened
    if (minContrast(p, SURFACES) >= 4.5) accent = p;
    else if (sat(q) > 0.3 && minContrast(q, SURFACES) >= 4.5) accent = q;
    else accent = brighten(sat(p) < 0.12 && sat(q) > 0.3 ? q : p, 4.5, SURFACES);
    // fill: official primary when it stands out from the canvas, else the accent; then the text colour that passes
    var fill = contrast(p, '#07090E') >= 3 && minContrast(p, SURFACES) >= 2 ? p : accent, onFill = getContrastText(fill);
    if (contrast(fill, onFill) < 4.5) { fill = accent; onFill = getContrastText(fill); }
    if (contrast(fill, onFill) < 4.5) { fill = brighten(fill, 7, ['#0B1120']); onFill = INK_DARK; }
    var hover = onFill === '#FFFFFF' ? mix(fill, '#FFFFFF', 0.12) : mix(fill, '#FFFFFF', 0.18);
    if (contrast(hover, onFill) < 4.5) hover = fill;
    var out = { accent: accent, fill: fill, onFill: onFill, hover: hover, soft: rgba(accent, 0.18), line: rgba(accent, 0.5), official: { primary: p, secondary: q },
      checks: { accentMin: Math.round(minContrast(accent, SURFACES) * 100) / 100, fillText: Math.round(contrast(fill, onFill) * 100) / 100, fillEdge: Math.round(contrast(fill, '#07090E') * 100) / 100,
        tabText: Math.round(Math.min(contrast('#FFFFFF', over(accent, 0.18, '#07090E')), contrast('#FFFFFF', over(accent, 0.18, '#111827'))) * 100) / 100 } };
    return (themeCache[key] = out);
  }
  function accentOf(s) {
    var base = s.primary;
    if (contrast(base, CANVAS) < 3 && sat(s.secondary) > 0.25 && contrast(s.secondary, CANVAS) >= 3) base = s.secondary;
    return lighten(base, 5.3);
  }
  // same-school right half: the secondary colour, unless it's near white / near black / too close to the primary
  function altTone(s) {
    var sec = s.secondary, l = lum(sec);
    if (l > 0.75 || l < 0.012 || contrast(sec, s.primary) < 1.6) return mix(s.primary, '#000000', 0.5);
    return sec;
  }
  // a backdrop in the school's colour for the celebration, dark enough for white text (>= 4.5:1)
  function backdropOf(s) {
    var t = 0.66, out = mix(CANVAS, s.primary, t);   // richer school colour; the text sits on its own dark pills
    while (contrast(out, '#FFFFFF') < 4.5 && t > 0.05) { t -= 0.04; out = mix(CANVAS, s.primary, t); }
    return out;
  }

  // ---------- 3. Settings (per browser) ----------
  var KEY = 'caravan.school.prefs';
  function prefs() { var p = null; try { p = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {} p = p || {}; var on = typeof p.enable_mascot_animations === 'boolean' ? p.enable_mascot_animations : p.celebrate !== false;
    return { enable_mascot_animations: on, celebrate: on, theme: p.theme !== false, muted: Array.isArray(p.muted) ? p.muted : [] }; }
  function savePrefs(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {} }
  // "Show Split-Screen Mascot Animations": this browser (localStorage) + the account (Supabase user metadata
  // enable_mascot_animations) when signed in, so it follows the student to other devices.
  function sbClient() { try { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); } catch (e) { return null; } }
  function setAnimations(on) {
    on = on === true; var q = prefs(); q.enable_mascot_animations = on; q.celebrate = on; savePrefs(q); lastSettingsKey = '';
    var c = sbClient(); if (!c || !c.auth) return;
    c.auth.getSession().then(function (r) {
      if (!(r && r.data && r.data.session)) return;
      return c.auth.updateUser({ data: { enable_mascot_animations: on } }).then(function (u) { if (u && u.error) console.error('Caravan: saving enable_mascot_animations to the account failed:', u.error); });
    }).catch(function (e) { console.error('Caravan: saving enable_mascot_animations to the account failed:', e); });
  }
  function syncAnimationsFromAccount() {   // the account's choice wins over this browser's, once per page load
    var c = sbClient(); if (!c || !c.auth) return;
    c.auth.getSession().then(function (r) {
      var md = r && r.data && r.data.session && r.data.session.user && r.data.session.user.user_metadata;
      if (md && typeof md.enable_mascot_animations === 'boolean' && md.enable_mascot_animations !== prefs().enable_mascot_animations) {
        var q = prefs(); q.enable_mascot_animations = q.celebrate = md.enable_mascot_animations; savePrefs(q); lastSettingsKey = ''; schedule();
      }
    }).catch(function () {});
  }
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  // ---------- 4. Who am I ----------
  function current() {
    var r = document.getElementById('caravan-messages-root'), n = r && r.getAttribute('data-school');
    if (!n || /\{\{/.test(n)) { try { n = (JSON.parse(localStorage.getItem('caravan.session') || '{}') || {}).school || ''; } catch (e) { n = ''; } }
    return n || '';
  }

  // ---------- 5. Theme engine: CSS variables on <html> (dark tone only; accents only) ----------
  var VARS = ['--hc-coral', '--hc-coral-hi', '--hc-coral-hover', '--hc-on-coral', '--hc-coral-soft', '--hc-coral-halo', '--accent', '--accent-on-dark', '--accent-strong', '--accent-soft', '--accent-line', '--fx-amber-2', '--fx-focus-ring', '--focus-ring', '--school-brand', '--school-brand-2'];
  var applied = '';
  function applyTheme() {
    var root = document.documentElement, dark = root.getAttribute('data-theme') === 'forest' && root.getAttribute('data-tone') === 'dusk';
    var name = current(), s = name ? find(name) : null, on = dark && s && prefs().theme;
    var key = on ? s.name : '';
    if (key === applied) return;
    applied = key;
    VARS.forEach(function (v) { root.style.removeProperty(v); });
    root.removeAttribute('data-school-theme');
    if (!on) return;
    var T = getAccessibleSchoolTheme(s), a = T.accent;
    var set = {
      '--hc-coral': T.fill, '--hc-coral-hi': a, '--hc-coral-hover': T.hover, '--hc-on-coral': T.onFill, '--hc-coral-soft': T.soft, '--hc-coral-halo': rgba(a, 0.24),
      '--accent': a, '--accent-on-dark': a, '--accent-strong': a, '--accent-soft': T.soft, '--accent-line': T.line,
      '--fx-amber-2': a, '--fx-focus-ring': '0 0 0 3px ' + rgba(a, 0.3), '--focus-ring': '0 0 0 3px ' + rgba(a, 0.3),
      '--school-brand': s.primary, '--school-brand-2': s.secondary
    };
    Object.keys(set).forEach(function (k) { root.style.setProperty(k, set[k]); });
    root.setAttribute('data-school-theme', s.short);
  }

  // ---------- 6. Mascots: original drawings, two school colours + ink + white, sticker outline ----------
  var M = {
    bee: '<ellipse class="w" cx="42" cy="44" rx="15" ry="22" transform="rotate(-28 42 44)"/><ellipse class="w" cx="78" cy="44" rx="15" ry="22" transform="rotate(28 78 44)"/><ellipse class="p" cx="60" cy="74" rx="26" ry="31"/><path class="d" d="M35 66h50v8H35zM39 82h42v8H39z"/><path class="d" d="M54 103l6 14 6-14z"/><circle class="s" cx="60" cy="40" r="16"/><circle class="w" cx="54" cy="38" r="4.5"/><circle class="w" cx="66" cy="38" r="4.5"/><circle class="d" cx="55" cy="39" r="2"/><circle class="d" cx="67" cy="39" r="2"/><path class="ln" d="M53 26 45 11M67 26l8-15"/><circle class="p" cx="45" cy="11" r="4"/><circle class="p" cx="75" cy="11" r="4"/>',
    dog: '<path class="s" d="M24 44Q14 20 40 26l2 22zM96 44q10-24-16-18l-2 22z"/><rect class="p" x="26" y="30" width="68" height="66" rx="30"/><ellipse class="w" cx="60" cy="76" rx="25" ry="17"/><ellipse class="d" cx="60" cy="67" rx="8.5" ry="5.5"/><path class="ln" d="M49 81q11 8 22 0M38 45l13 5M82 45l-13 5"/><circle class="d" cx="46" cy="55" r="5"/><circle class="d" cx="74" cy="55" r="5"/><rect class="s" x="33" y="96" width="54" height="11" rx="5.5"/><circle class="w" cx="45" cy="101.5" r="2.5"/><circle class="w" cx="60" cy="101.5" r="2.5"/><circle class="w" cx="75" cy="101.5" r="2.5"/>',
    bear: '<circle class="p" cx="33" cy="34" r="15"/><circle class="p" cx="87" cy="34" r="15"/><circle class="s" cx="33" cy="34" r="7"/><circle class="s" cx="87" cy="34" r="7"/><circle class="p" cx="60" cy="66" r="39"/><ellipse class="s" cx="60" cy="81" rx="19" ry="15"/><ellipse class="d" cx="60" cy="74" rx="7.5" ry="5.5"/><path class="ln" d="M52 86q8 6 16 0"/><circle class="d" cx="46" cy="58" r="4.5"/><circle class="d" cx="74" cy="58" r="4.5"/>',
    tiger: '<path class="p" d="M25 44l7-28 19 15zM95 44l-7-28-19 15z"/><circle class="p" cx="60" cy="66" r="39"/><path class="d" d="M60 28l-6 13h12zM28 58l15 4-15 5zM92 58l-15 4 15 5zM32 77l13 2-13 5zM88 77l-13 2 13 5z"/><ellipse class="w" cx="60" cy="83" rx="21" ry="15"/><path class="d" d="M53 74h14l-7 8z"/><path class="ln" d="M60 82v5M51 89q9 5 18 0"/><ellipse class="s" cx="46" cy="60" rx="5" ry="6"/><ellipse class="s" cx="74" cy="60" rx="5" ry="6"/><ellipse class="d" cx="46" cy="60" rx="2" ry="5"/><ellipse class="d" cx="74" cy="60" rx="2" ry="5"/>',
    bird: '<path class="p" d="M49 32l6-20 6 15 9-13v19z"/><path class="s" d="M21 70q7 26 30 30-15-13-16-34zM99 70q-7 26-30 30 15-13 16-34z"/><circle class="p" cx="60" cy="66" r="38"/><ellipse class="w" cx="60" cy="63" rx="25" ry="20"/><circle class="d" cx="50" cy="59" r="5.5"/><circle class="d" cx="70" cy="59" r="5.5"/><circle class="w" cx="51.5" cy="57.5" r="1.8"/><circle class="w" cx="71.5" cy="57.5" r="1.8"/><path class="s" d="M51 70h18l-9 15z"/>',
    wolf: '<path class="p" d="M27 50l7-38 21 23zM93 50l-7-38-21 23z"/><path class="s" d="M34 42l3-19 11 12zM86 42l-3-19-11 12z"/><path class="p" d="M23 52q37-32 74 0l-12 38-25 20-25-20z"/><path class="w" d="M42 71l18 35 18-35q-18-10-36 0z"/><ellipse class="d" cx="60" cy="96" rx="7.5" ry="5"/><path class="d" d="M39 59l14 4-11 4zM81 59l-14 4 11 4z"/>',
    lion: '<path class="s" d="M60 6l12 14 18-6 2 18 18 6-10 16 12 14-16 8 2 18H80l-8 16-12-12-12 12-8-16H22l2-18-16-8 12-14-10-16 18-6 2-18 18 6z"/><circle class="p" cx="60" cy="62" r="30"/><ellipse class="w" cx="60" cy="75" rx="16" ry="12"/><path class="d" d="M53 67h14l-7 8z"/><path class="ln" d="M60 75v4M53 81q7 4 14 0"/><circle class="d" cx="49" cy="56" r="4.5"/><circle class="d" cx="71" cy="56" r="4.5"/>',
    horse: '<path class="p" d="M38 108l4-46q2-32 28-41l4-11 7 13q17 10 21 35 2 13-9 14l-17-6-10 42z"/><path class="s" d="M42 62q2-32 28-41l-6 13-9 2 2 11-11 4 4 11z"/><circle class="d" cx="80" cy="43" r="4.5"/><circle class="d" cx="94" cy="66" r="3"/><path class="ln w-ln" d="M65 52l30 10M65 52l-2 14"/>',
    devil: '<path class="s" d="M30 42Q18 12 41 17q-4 11 4 20zM90 42q12-30-11-25 4 11-4 20z"/><path class="p" d="M25 52q35-34 70 0 2 37-35 57-37-20-35-57z"/><path class="w" d="M37 58l17 6-15 4zM83 58l-17 6 15 4z"/><path class="d" d="M41 80q19 18 38 0-19 9-38 0z"/><path class="s" d="M54 102l6 15 6-15z"/>',
    tree: '<rect class="s" x="53" y="86" width="14" height="25" rx="2"/><path class="p" d="M60 7l25 33H73l20 25H79l20 27H21l20-27H27l20-25H35z"/><path class="w" d="M60 19l8 11H52z" opacity=".55"/>',
    cat: '<path class="p" d="M25 52l4-38 25 21zM95 52l-4-38-25 21z"/><path class="s" d="M32 43l2-19 12 11zM88 43l-2-19-12 11z"/><ellipse class="p" cx="60" cy="68" rx="39" ry="35"/><ellipse class="s" cx="46" cy="62" rx="7.5" ry="8.5"/><ellipse class="s" cx="74" cy="62" rx="7.5" ry="8.5"/><ellipse class="d" cx="46" cy="62" rx="2.5" ry="7"/><ellipse class="d" cx="74" cy="62" rx="2.5" ry="7"/><path class="w" d="M55 76h10l-5 6z"/><path class="ln w-ln" d="M28 78h19M28 87l19-5M92 78H73M92 87l-19-5"/>',
    gator: '<path class="p" d="M8 64q2-17 22-19l74 6q10 2 8 10L30 66z"/><path class="p" d="M14 71h90q7 2 2 10l-76 4q-14-2-16-14z"/><path class="w" d="M40 66l3 7 3-7zM54 66l3 7 3-7zM68 66l3 7 3-7zM82 66l3 7 3-7zM47 71l3-6 3 6zM61 71l3-6 3 6zM75 71l3-6 3 6z"/><circle class="p" cx="33" cy="42" r="11"/><circle class="s" cx="33" cy="42" r="6.5"/><circle class="d" cx="34" cy="42" r="3"/><circle class="d" cx="104" cy="55" r="2"/><path class="s" d="M48 50l5-6 5 6zM62 51l5-6 5 6zM76 52l5-6 5 6z"/>',
    mono: '<circle class="p" cx="60" cy="60" r="52"/><circle class="ring" cx="60" cy="60" r="43"/>'
  };
  var NS = 'http://www.w3.org/2000/svg';
  function mascot(s, size, o) {   // o: { facing: 'right'|'left', prop: 'pennant'|'sparkler', mini: true }
    var wrap = document.createElement('span');
    wrap.className = 'cvs-m';
    wrap.style.setProperty('--m1', s.primary); wrap.style.setProperty('--m2', s.secondary);
    if (size) { wrap.style.width = size + 'px'; wrap.style.height = size + 'px'; }
    var CM = window.CaravanMascots;
    var draw = CM ? function () {   // static, authored markup; colours are validated #RRGGBB inside CaravanMascots.svg
      var a = artOf(s); o = o || {};
      wrap.classList.add('art');
      wrap.innerHTML = CM.svg(a.art, { p: a.p, s: a.s, a: a.a, fur: a.fur }, { facing: o.facing, prop: o.prop, mini: !!o.mini, scarf: a.scarf, glasses: a.glasses, stripes: a.stripes });
    } : function () {
      wrap.innerHTML = '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">' + (M[s.mascot] || M.mono) + '</svg>';   // static, authored markup only
      if ((M[s.mascot] ? s.mascot : 'mono') === 'mono') {
        var t = document.createElementNS(NS, 'text'), txt = initials(s);
        t.setAttribute('x', '60'); t.setAttribute('y', '61'); t.setAttribute('class', 'mt'); t.setAttribute('font-size', txt.length > 3 ? '22' : txt.length > 2 ? '28' : '36');
        t.textContent = txt; wrap.firstChild.appendChild(t);
      }
    };
    if (s.asset) {   // licensed art if provided; on any error, the drawing
      var img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; img.src = s.asset;
      img.onerror = draw; wrap.appendChild(img);
    } else draw();
    return wrap;
  }

  // ---------- 7. Styles (overlay, toast, settings) ----------
  var CSS = '' +
    '.cvs-m{display:inline-block;width:100%;height:100%;line-height:0}.cvs-m svg,.cvs-m img{width:100%;height:100%;overflow:visible}' +
    '.cvs-m:not(.art) svg>*{stroke:#07090E;stroke-width:2.6;stroke-linejoin:round;paint-order:stroke}' +
    '.cvs-m .p{fill:var(--m1)}.cvs-m .s{fill:var(--m2)}.cvs-m .d{fill:#07090E}.cvs-m .w{fill:#FFFFFF}' +
    '.cvs-m .ln{fill:none;stroke:#07090E;stroke-width:3.2;stroke-linecap:round}.cvs-m .w-ln{stroke:#FFFFFF}' +
    '.cvs-m .ring{fill:none;stroke:var(--m2);stroke-width:3}.cvs-m .mt{fill:#FFFFFF;stroke:#07090E;stroke-width:1.5;font:800 36px/1 "Bricolage Grotesque",Figtree,system-ui,sans-serif;text-anchor:middle;dominant-baseline:central;letter-spacing:-.02em}' +
    /* overlay */
    '#cvs-cel{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:stretch;justify-content:center;cursor:pointer;color:#fff;font-family:Figtree,system-ui,sans-serif;animation:cvs-in .18s ease-out both}' +
    '#cvs-cel.out{animation:cvs-out .2s ease-in both}' +
    '#cvs-cel .half{position:relative;flex:1 1 0;display:flex;align-items:center;justify-content:center;overflow:hidden}' +
    '#cvs-cel .half.l{animation:cvs-sl .38s cubic-bezier(.2,.9,.3,1) both}#cvs-cel .half.r{animation:cvs-sr .38s cubic-bezier(.2,.9,.3,1) both}' +
    '#cvs-cel .stk{position:relative;width:min(34vmin,220px);height:min(34vmin,220px);border-radius:50%;background:#F3F4F6;display:grid;place-items:center;box-shadow:0 0 0 6px rgba(255,255,255,.14),0 24px 60px rgba(0,0,0,.45);animation:cvs-pop .62s cubic-bezier(.2,1.4,.4,1) .08s both}' +
    '#cvs-cel .stk .cvs-m{width:78%;height:78%}' +
    '#cvs-cel.duo .stk{width:min(28vmin,180px);height:min(28vmin,180px)}' +
    '#cvs-cel.duo .half.l .stk{animation:cvs-pop .62s cubic-bezier(.2,1.4,.4,1) .2s both,cvs-bumpl .5s ease-in-out .85s both}#cvs-cel.duo .half.r .stk{animation:cvs-pop .62s cubic-bezier(.2,1.4,.4,1) .2s both,cvs-bumpr .5s ease-in-out .85s both}' +
    '#cvs-cel .lbl{position:absolute;left:0;right:0;bottom:calc(50% - min(17vmin,110px) - 44px);text-align:center;font:700 15px/1.3 Figtree,system-ui,sans-serif;letter-spacing:.02em;text-shadow:0 1px 2px rgba(0,0,0,.5)}' +
    '#cvs-cel.duo .lbl{bottom:calc(50% - min(14vmin,90px) - 40px)}' +
    '#cvs-cel .vs{position:absolute;left:50%;top:50%;z-index:2;transform:translate(-50%,-50%);width:54px;height:54px;border-radius:50%;background:#07090E;border:2px solid #fff;display:grid;place-items:center;font:700 26px/1 "Bricolage Grotesque",Figtree,sans-serif;animation:cvs-pop .45s cubic-bezier(.2,1.4,.4,1) .5s both}' +
    '#cvs-cel .msg{position:absolute;left:16px;right:16px;bottom:max(7vh,40px);z-index:2;text-align:center;pointer-events:none;animation:cvs-rise .4s ease-out .3s both}' +
    '#cvs-cel h2{margin:0;font:700 clamp(24px,4.4vw,36px)/1.15 "Bricolage Grotesque",Figtree,sans-serif;letter-spacing:-.02em;color:#fff}' +
    '#cvs-cel p{margin:8px 0 0;font:500 16px/1.4 Figtree,system-ui,sans-serif;color:#F3F4F6}' +
    '#cvs-cel .x{position:absolute;top:max(16px,env(safe-area-inset-top));right:16px;z-index:3;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid rgba(255,255,255,.5);background:rgba(7,9,14,.55);color:#fff;font:600 15px/1 Figtree,system-ui,sans-serif;cursor:pointer}' +
    '#cvs-cel .x:hover{background:rgba(7,9,14,.8)}#cvs-cel .x:focus-visible{outline:3px solid #fff;outline-offset:3px}' +
    '#cvs-cel .hint{position:absolute;left:0;right:0;bottom:14px;z-index:2;text-align:center;font:500 13px/1.3 Figtree,system-ui,sans-serif;color:#E5E7EB}' +
    '#cvs-cel .bit{position:absolute;left:50%;top:50%;width:10px;height:16px;border-radius:2px;opacity:0;animation:cvs-burst 1.15s cubic-bezier(.15,.7,.3,1) var(--d,0s) both}' +
    '#cvs-cel .bit.c{width:11px;height:11px;border-radius:50%}' +
    '@keyframes cvs-in{from{opacity:0}to{opacity:1}}@keyframes cvs-out{to{opacity:0}}' +
    '@keyframes cvs-pop{0%{transform:scale(.2) rotate(-14deg);opacity:0}60%{transform:scale(1.1) rotate(4deg);opacity:1}100%{transform:none;opacity:1}}' +
    '@keyframes cvs-sl{from{transform:translateX(-100%)}to{transform:none}}@keyframes cvs-sr{from{transform:translateX(100%)}to{transform:none}}' +
    '@keyframes cvs-bumpl{50%{transform:translateX(18%) rotate(8deg)}}@keyframes cvs-bumpr{50%{transform:translateX(-18%) rotate(-8deg)}}' +
    '@keyframes cvs-rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}' +
    '@keyframes cvs-burst{0%{opacity:1;transform:translate(-50%,-50%) scale(.4)}80%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) rotate(var(--r)) scale(1)}}' +
    '@media (max-width:640px){#cvs-cel.duo{flex-direction:column}#cvs-cel.duo .half.l{animation-name:cvs-st}#cvs-cel.duo .half.r{animation-name:cvs-sb}#cvs-cel.duo .lbl{bottom:12px}#cvs-cel.duo .half .stk{animation:cvs-pop .62s cubic-bezier(.2,1.4,.4,1) .2s both}}' +
    '@keyframes cvs-st{from{transform:translateY(-100%)}to{transform:none}}@keyframes cvs-sb{from{transform:translateY(100%)}to{transform:none}}' +
    '@media (max-width:640px){#cvs-cel.duo .msg{bottom:auto;top:50%;transform:translateY(-50%);animation:none;background:rgba(7,9,14,.82);padding:14px 12px;border-radius:16px}#cvs-cel.duo .vs{display:none}#cvs-cel.duo .hint{display:none}#cvs-cel.duo .half.l .lbl{bottom:auto;top:max(18px,env(safe-area-inset-top));left:16px;right:auto}}' +
    '@media (prefers-reduced-motion:reduce){#cvs-cel,#cvs-cel *{animation:none!important}}' +
    /* split-screen celebration (Nov 10, 2026) */
    '#cvs-cel.sp{display:block;cursor:default;overflow:hidden;background:#07090E}' +
    '#cvs-cel.sp .sp-half{position:absolute;top:0;bottom:0;width:50%;overflow:hidden;background:radial-gradient(120% 80% at var(--gx,100%) 50%,color-mix(in srgb,var(--glow) 34%,transparent) 0,transparent 60%),var(--bg)}' +
    '#cvs-cel.sp .sp-half.l{left:0;--gx:100%}#cvs-cel.sp .sp-half.r{right:0;--gx:0%}' +
    '#cvs-cel.sp .sp-swarm{position:absolute;inset:0}' +
    '#cvs-cel.sp .sp-hero{position:absolute;top:50%;width:min(30vw,220px);height:min(30vw,220px);margin-top:calc(min(30vw,220px) / -2);border-radius:50%;' +
      'background:radial-gradient(circle at 34% 28%,#FFFFFF 0,#FFFFFF 30%,color-mix(in srgb,var(--tint,#E5E7EB) 16%,#EEF0F3) 78%,color-mix(in srgb,var(--tint,#E5E7EB) 28%,#E2E5EA) 100%);' +
      'display:grid;place-items:center;box-shadow:0 0 0 5px #FFFFFF,0 0 0 9px color-mix(in srgb,var(--tint,#fff) 55%,transparent),0 18px 40px -8px rgba(0,0,0,.55),inset 0 -8px 18px rgba(0,0,0,.08);z-index:2}' +
    '#cvs-cel.sp .sp-half.l .sp-hero{right:clamp(8px,2.5vw,28px)}#cvs-cel.sp .sp-half.r .sp-hero{left:clamp(8px,2.5vw,28px)}' +
    '#cvs-cel.sp .sp-hero .cvs-m{width:84%;height:84%}' +
    '#cvs-cel.sp .sp-lbl{position:absolute;top:calc(50% + min(15vw,110px) + 18px);z-index:2;padding:4px 12px;border-radius:999px;background:rgba(7,9,14,.72);font:700 15px/1.3 Figtree,system-ui,sans-serif;color:#fff;letter-spacing:.02em}' +
    '#cvs-cel.sp .sp-half.l .sp-lbl{right:clamp(8px,2.5vw,28px)}#cvs-cel.sp .sp-half.r .sp-lbl{left:clamp(8px,2.5vw,28px)}' +
    '#cvs-cel.sp .sp-seam{position:absolute;top:0;bottom:0;left:50%;width:4px;margin-left:-2px;z-index:3;background:linear-gradient(180deg,transparent,#fff 20%,#fff 80%,transparent);box-shadow:0 0 18px 6px rgba(255,255,255,.55),0 0 48px 16px rgba(255,236,170,.35);transform-origin:50% 50%}' +
    '#cvs-cel.sp .sp-mid{position:absolute;left:50%;top:50%;width:0;height:0;z-index:4}#cvs-cel.sp .sp-pop{position:absolute;width:0;height:0;z-index:6;pointer-events:none}' +
    '#cvs-cel.sp .sp-mini{position:absolute;padding:0;border:0;border-radius:50%;background:radial-gradient(circle at 34% 28%,#FFFFFF,#E9ECF0 80%);box-shadow:0 0 0 2.5px #FFFFFF,0 6px 14px -4px rgba(0,0,0,.5);cursor:pointer;display:grid;place-items:center;touch-action:manipulation}' +
    '#cvs-cel.sp .sp-mini .cvs-m{width:86%;height:86%}#cvs-cel.sp .sp-mini:hover{box-shadow:0 0 0 3px #fff,0 6px 18px rgba(0,0,0,.4)}' +
    '#cvs-cel.sp .sp-plus{position:absolute;z-index:6;pointer-events:none;white-space:nowrap;padding:5px 12px;border-radius:999px;background:#07090E;border:2px solid var(--c,#fff);color:#fff;font:800 14px/1.2 Figtree,system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.4)}' +
    '#cvs-cel.sp .sp-msg{position:absolute;left:0;right:0;margin:0 auto;bottom:max(7vh,56px);z-index:5;width:min(560px,calc(100% - 32px));box-sizing:border-box;padding:14px 18px;border-radius:18px;background:rgba(7,9,14,.84);text-align:center;pointer-events:none;animation:cvs-rise .4s ease-out .5s both}' +
    '#cvs-cel.sp .sp-msg h2{margin:0;font:700 clamp(22px,4vw,34px)/1.15 "Bricolage Grotesque",Figtree,sans-serif;letter-spacing:-.02em;color:#fff}' +
    '#cvs-cel.sp .sp-msg p{margin:6px 0 0;font:500 15px/1.4 Figtree,system-ui,sans-serif;color:#E5E7EB}' +
    '#cvs-cel.sp .sp-hint{position:absolute;left:50%;top:max(20px,env(safe-area-inset-top));z-index:5;transform:translateX(-50%);padding:4px 12px;border-radius:999px;background:rgba(7,9,14,.72);color:#F3F4F6;font:600 13px/1.3 Figtree,system-ui,sans-serif;white-space:nowrap}' +
    '#cvs-cel.sp .sp-done{position:absolute;right:16px;top:max(14px,env(safe-area-inset-top));z-index:6;min-height:44px;padding:0 22px;border-radius:999px;border:2px solid #fff;background:#07090E;color:#fff;font:700 15px/1 Figtree,system-ui,sans-serif;cursor:pointer}' +
    '#cvs-cel.sp .sp-done:hover{background:#1F2937}#cvs-cel.sp .sp-done:focus-visible{outline:3px solid #fff;outline-offset:3px}' +
    '@media (max-width:640px){#cvs-cel.sp .sp-hero{width:34vw;height:34vw;margin-top:-17vw}#cvs-cel.sp .sp-lbl{top:calc(50% + 17vw + 12px);font-size:13px}#cvs-cel.sp .sp-hint{top:auto;bottom:16px}#cvs-cel.sp .sp-msg{bottom:auto;top:calc(max(14px,env(safe-area-inset-top)) + 58px)}}' +
    /* quiet notice */
    '#cvs-toast{position:fixed;left:50%;bottom:max(20px,env(safe-area-inset-bottom));z-index:2147482000;transform:translateX(-50%);display:flex;align-items:center;gap:12px;width:max-content;max-width:calc(100vw - 32px);padding:10px 10px 10px 12px;border-radius:16px;background:#111827;border:1px solid #374151;color:#F3F4F6;box-shadow:0 18px 40px rgba(0,0,0,.5);font:500 14px/1.4 Figtree,system-ui,sans-serif}' +
    '#cvs-toast .av{display:flex;flex:0 0 auto}#cvs-toast .av .cvs-m{width:40px;height:40px;border-radius:50%;background:#F3F4F6;padding:4px;box-sizing:border-box}#cvs-toast .av .cvs-m+.cvs-m{margin-left:-10px}' +
    '#cvs-toast b{color:#fff}#cvs-toast small{display:block;color:#9CA3AF;font-size:13px}' +
    '#cvs-toast button{flex:0 0 auto;width:36px;height:36px;border-radius:10px;border:1px solid #374151;background:transparent;color:#F3F4F6;font-size:18px;line-height:1;cursor:pointer}#cvs-toast button:hover{background:#1F2937}#cvs-toast button:focus-visible{outline:2px solid #F3F4F6;outline-offset:2px}' +
    /* header stripe in the school colour (dark look) */
    'html[data-school-theme] header.cv-top{box-shadow:inset 0 3px 0 var(--hc-coral)!important}' +
    /* settings panel */
    '.cvs-set{display:flex;flex-direction:column;gap:14px;padding:22px;border-radius:16px;background:var(--fx-card,#FFFDF9);border:1px solid var(--n-200,#EAE6DF);color:var(--n-800,#1E2A24);font-family:var(--fx-body,Figtree,system-ui,sans-serif)}' +
    '.cvs-set h2{margin:0;font:600 20px/1.25 var(--fx-display,"Bricolage Grotesque",sans-serif);color:var(--n-900,#0F2E23)}' +
    '.cvs-set p{margin:0;font-size:14px;line-height:1.5;color:var(--n-600,#5F5C55)}' +
    '.cvs-set .row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-top:1px solid var(--n-200,#EAE6DF)}' +
    '.cvs-set .row>span{flex:1 1 260px;min-width:0;font-size:15px;line-height:1.4}.cvs-set .row>span small{display:block;margin-top:2px;font-size:13px;color:var(--n-600,#5F5C55)}' +
    '.cvs-set [role=switch]{position:relative;flex:0 0 auto;width:52px;height:30px;border-radius:999px;border:1px solid var(--n-300,#DDD6CA);background:var(--n-150,#EFE8DB);cursor:pointer;transition:background-color 160ms ease-out,border-color 160ms ease-out}' +
    '.cvs-set [role=switch]::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:var(--n-600,#5F5C55);transition:transform 160ms ease-out,background-color 160ms ease-out}' +
    '.cvs-set [role=switch][aria-checked=true]{background:var(--n-900,#0F2E23);border-color:var(--n-900,#0F2E23)}.cvs-set [role=switch][aria-checked=true]::after{transform:translateX(22px);background:var(--n-50,#FAF8F5)}' +
    'html[data-tone=dusk] .cvs-set [role=switch][aria-checked=true]{background:var(--hc-coral);border-color:var(--hc-coral)}html[data-tone=dusk] .cvs-set [role=switch][aria-checked=true]::after{background:#07090E}' +
    '.cvs-set .mute{display:flex;flex-wrap:wrap;gap:8px;align-items:center}' +
    '.cvs-set select{flex:1 1 220px;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--n-300,#DDD6CA);background:var(--fx-card,#fff);color:var(--n-800,#1E2A24);font:inherit;font-size:14px}' +
    '.cvs-set .btn{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--n-300,#DDD6CA);background:var(--fx-card,#fff);color:var(--n-900,#0F2E23);font:600 14px/1 var(--fx-body,Figtree,sans-serif);cursor:pointer}' +
    '.cvs-set .btn:hover{background:var(--n-100,#F4EFE6)}.cvs-set .btn:active{transform:translateY(1px)}' +
    '.cvs-set .btn.pri{background:var(--n-900,#0F2E23);border-color:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5)}html[data-tone=dusk] .cvs-set .btn.pri{background:var(--hc-coral);border-color:var(--hc-coral);color:#07090E}' +
    '.cvs-set .chips{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;list-style:none}' +
    '.cvs-set .chips li{display:inline-flex;align-items:center;gap:6px;padding:4px 4px 4px 12px;border-radius:999px;border:1px solid var(--n-300,#DDD6CA);background:var(--n-100,#F4EFE6);font-size:13px;font-weight:600}' +
    '.cvs-set .chips button{width:28px;height:28px;border-radius:50%;border:0;background:transparent;color:inherit;font-size:16px;line-height:1;cursor:pointer}.cvs-set .chips button:hover{background:var(--n-150,#EFE8DB)}' +
    '.cvs-set .me{display:flex;align-items:center;gap:12px}.cvs-set .me .cvs-m{width:52px;height:52px;flex:0 0 52px;border-radius:50%;background:#F3F4F6;padding:5px;box-sizing:border-box}' +
    '.cvs-set .sw{display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:-2px;margin-right:4px;border:1px solid rgba(0,0,0,.25)}' +
    '.cvs-set .acts{display:flex;flex-wrap:wrap;gap:8px}' +
    '.cvs-set :focus-visible{outline:2px solid var(--accent,#D97706);outline-offset:2px}';
  function addCss() { if (document.getElementById('cvs-css')) return; var st = document.createElement('style'); st.id = 'cvs-css'; st.textContent = CSS; document.head.appendChild(st); }

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { var v = attrs[k]; if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function first(n) { return String(n || '').split(' ')[0] || 'your new connection'; }
  function teamOne(s) { return s.team ? s.team.replace(/ies$/, 'y').replace(/(ers|ns|ls|gs|ts|rs|ds|ks|ps|es)$/, function (m) { return m.slice(0, -1); }) : s.short; }

  // ---------- 8. Celebration: 50/50 split screen, two mascots meet at a glowing seam (Nov 10, 2026) ----------
  // Left half = your school, right half = theirs (the same school on both sides if you share one). Panels slide in from the
  // edges, the big mascots meet in the middle and a burst fires at the seam; 8–12 small mascots drift on each half and pop
  // into "+1 Connection" when tapped. 4 seconds, or Done / Esc. Only for Connect on the Community page or a student's
  // profile card (opts.source 'community' | 'card'); anywhere else, or with animations off, a short notice instead.
  // Purely visual: there is no sound anywhere in this file. Every animation, timer and listener is removed on close.
  var SCOPES = { community: 1, card: 1, preview: 1 };
  var active = null;
  function close() {
    if (!active) return;
    var a = active; active = null;
    a.timers.forEach(clearTimeout); document.removeEventListener('keydown', a.onKey, true);
    a.node.classList.add('out');
    setTimeout(function () {
      a.anims.forEach(function (x) { try { x.cancel(); } catch (e) {} });
      if (a.node.parentNode) a.node.parentNode.removeChild(a.node);
      a.anims.length = 0;
    }, 200);
    if (a.back && document.contains(a.back) && a.back.focus) { try { a.back.focus({ preventScroll: true }); } catch (e) {} }
  }
  function burst(host, colors, n, scale) {
    scale = scale || 1;
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * Math.PI * 2 + Math.random() * 0.5, dist = (140 + Math.random() * Math.min(window.innerWidth, window.innerHeight) * 0.38) * scale;
      var b = el('i', { class: 'bit' + (i % 3 === 0 ? ' c' : ''), 'aria-hidden': 'true' });
      b.style.background = colors[i % colors.length];
      b.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px'); b.style.setProperty('--dy', Math.round(Math.sin(ang) * dist) + 'px');
      b.style.setProperty('--r', Math.round(Math.random() * 540 - 270) + 'deg'); b.style.setProperty('--d', '0s');
      host.appendChild(b);
    }
  }
  function toast(me, them, other, why) {
    var old = document.getElementById('cvs-toast'); if (old) old.remove();
    var same = me && them && me.name === them.name;
    var t = el('div', { id: 'cvs-toast', role: 'status', 'aria-live': 'polite', 'data-nx-skip': '' }, [
      el('span', { class: 'av', 'aria-hidden': 'true' }, [me ? mascot(me) : null, !same && them ? mascot(them) : null]),
      el('span', null, [el('b', { text: 'You and ' + (other.name || 'a new student') + ' are connected' }),
        el('small', { text: (them ? (same ? 'Two ' + them.team + ' · ' + them.short : (me ? me.short + ' × ' : '') + them.short) : 'Say hello in Messages') + (why ? ' · ' + why : '') })]),
      el('button', { type: 'button', 'aria-label': 'Dismiss', text: '×', onclick: function () { t.remove(); } })
    ]);
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.remove(); }, 6000);
  }
  function celebrate(other, opts) {
    addCss();
    other = other || {}; opts = opts || {};
    var p = prefs(), mineName = current();
    var them = other.school ? (find(other.school) || fallback(other.school)) : null;
    var me = mineName ? (find(mineName) || fallback(mineName)) : them;
    var muted = them && p.muted.indexOf(them.name) >= 0;
    if (RM.matches || !p.enable_mascot_animations || muted || !them || !SCOPES[opts.source]) {
      toast(me, them, other, muted ? 'quiet for ' + them.short : '');
      return 'toast';
    }
    close();
    var same = me.name === them.name, small = window.innerWidth < 640;
    var titleId = 'cvs-t-' + Date.now();
    var a = { node: null, back: document.activeElement, timers: [], anims: [] };
    var anim = function (node, frames, o) { if (!node.animate) return null; var x = node.animate(frames, o); a.anims.push(x); return x; };
    var node = el('div', { id: 'cvs-cel', class: 'sp', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, 'aria-describedby': titleId + 'd', 'data-nx-skip': '' });
    a.node = node;
    // Both heroes face the seam. Same school: no mirror image. Left = primary colour, welcoming; right = the secondary
    // colour (or a deep shade of the primary when the secondary is white/near-black), facing back with a pennant.
    var half = function (s, side, look) {
      var h = el('div', { class: 'sp-half ' + side }), sw = el('div', { class: 'sp-swarm', 'aria-hidden': 'true' });
      var tone = look.tone === 'secondary' ? altTone(s) : s.primary;
      h.style.setProperty('--bg', backdropOf({ primary: tone })); h.style.setProperty('--glow', accentOf({ primary: tone, secondary: s.primary }));
      var hero = el('div', { class: 'sp-hero' }, [mascot(s, 0, { facing: look.facing, prop: look.prop })]);
      hero.style.setProperty('--tint', tone);
      h.appendChild(sw); h.appendChild(hero); h.appendChild(el('span', { class: 'sp-lbl', 'aria-hidden': 'true', text: s.short }));
      return { h: h, sw: sw, hero: hero, s: s, facing: look.facing };
    };
    var L = half(me, 'l', { facing: 'right', tone: 'primary' }), R = half(them, 'r', same ? { facing: 'left', tone: 'secondary', prop: 'pennant' } : { facing: 'left', tone: 'primary' });
    var seam = el('div', { class: 'sp-seam', 'aria-hidden': 'true' }), mid = el('div', { class: 'sp-mid', 'aria-hidden': 'true' });
    var done = el('button', { type: 'button', class: 'sp-done', text: 'Done', onclick: function (e) { e.stopPropagation(); close(); } });
    node.appendChild(L.h); node.appendChild(R.h); node.appendChild(seam); node.appendChild(mid);
    node.appendChild(el('div', { class: 'sp-msg' }, [
      el('h2', { id: titleId, text: 'You’re connected!' }),
      el('p', { id: titleId + 'd', text: same ? 'Two ' + manyOf(them) + ': you and ' + (other.name || 'your new connection') + ' at ' + them.short + '.' : oneOf(me) + ' meets ' + oneOf(them) + ': you and ' + (other.name || 'your new connection') + ' from ' + them.short + '.' })]));
    node.appendChild(el('span', { class: 'sp-hint', 'aria-hidden': 'true', text: 'Tap the little mascots' }));
    node.appendChild(done);

    // panels slide in from the outer edges; heroes run in from those edges and meet at the seam
    var ease = 'cubic-bezier(.2,.9,.3,1)';
    anim(L.h, [{ transform: 'translateX(-100%)' }, { transform: 'translateX(0)' }], { duration: 420, easing: ease, fill: 'both' });
    anim(R.h, [{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], { duration: 420, easing: ease, fill: 'both' });
    anim(L.hero, [{ transform: 'translateX(-120vw) rotate(-12deg)' }, { transform: 'translateX(4%) rotate(6deg)', offset: .82 }, { transform: 'translateX(0) rotate(0)' }], { duration: 760, delay: 180, easing: ease, fill: 'both' });
    anim(R.hero, [{ transform: 'translateX(120vw) rotate(12deg)' }, { transform: 'translateX(-4%) rotate(-6deg)', offset: .82 }, { transform: 'translateX(0) rotate(0)' }], { duration: 760, delay: 180, easing: ease, fill: 'both' });
    anim(seam, [{ opacity: 0, transform: 'scaleY(0)' }, { opacity: 1, transform: 'scaleY(1)' }], { duration: 380, delay: 300, easing: 'ease-out', fill: 'both' });
    a.timers.push(setTimeout(function () {   // the meeting: a flash on the seam and a burst at the midpoint
      if (active !== a) return;
      anim(seam, [{ filter: 'brightness(1)', transform: 'scaleX(1)' }, { filter: 'brightness(2.2)', transform: 'scaleX(3)' }, { filter: 'brightness(1)', transform: 'scaleX(1)' }], { duration: 520, easing: 'ease-out' });
      anim(L.hero, [{ transform: 'translateX(0)' }, { transform: 'translateX(7%) rotate(5deg)' }, { transform: 'translateX(0)' }], { duration: 420, easing: 'ease-in-out' });
      anim(R.hero, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7%) rotate(-5deg)' }, { transform: 'translateX(0)' }], { duration: 420, easing: 'ease-in-out' });
      burst(mid, [accentOf(me), accentOf(them), me.secondary, them.secondary, '#FFFFFF'], small ? 22 : 34);
    }, 900));

    // the swarm: 8–12 small mascots per half, drifting; a tap turns one into "+1 Connection"
    var swarm = function (side, sign) {
      var n = small ? 8 : 8 + Math.floor(Math.random() * 5);
      for (var i = 0; i < n; i++) (function (i) {
        var size = (small ? 30 : 40) + Math.round(Math.random() * (small ? 14 : 24));
        var b = el('button', { type: 'button', class: 'sp-mini', tabindex: '-1', 'aria-hidden': 'true' }, [mascot(side.s, 0, { facing: side.facing, mini: true })]);
        b.style.width = b.style.height = size + 'px';
        b.style.left = (6 + Math.random() * 74) + '%'; b.style.top = (8 + Math.random() * 74) + '%';
        var dx = sign * (8 + Math.random() * 24), dy = -(10 + Math.random() * 26);
        anim(b, [{ opacity: 0, transform: 'translate(' + (-sign * 60) + 'px,0) scale(.3)' }, { opacity: 1, transform: 'translate(0,0) scale(1)' }], { duration: 460, delay: 320 + i * 60, easing: ease, fill: 'backwards' });
        anim(b, [{ transform: 'translate(0,0) rotate(0deg)' }, { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(' + (sign * 8) + 'deg)' }], { duration: 1400 + Math.random() * 900, delay: 780 + i * 60, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' });
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          if (b.getAttribute('data-popped')) return; b.setAttribute('data-popped', '1');
          var r = b.getBoundingClientRect(), host = node.getBoundingClientRect();
          var plus = el('span', { class: 'sp-plus', 'aria-hidden': 'true', text: '+1 Connection' });
          plus.style.left = (r.left - host.left + r.width / 2) + 'px'; plus.style.top = (r.top - host.top + r.height / 2) + 'px';
          plus.style.setProperty('--c', accentOf(side.s));
          node.appendChild(plus);
          // a bounce, then a small two-colour burst (both schools) where it was tapped
          var pop = el('span', { class: 'sp-pop', 'aria-hidden': 'true' }); pop.style.left = plus.style.left; pop.style.top = plus.style.top; node.appendChild(pop);
          var c2 = same ? accentOf({ primary: altTone(me), secondary: me.primary }) : accentOf(them);   // both schools' colours (same school: both of its tones)
          burst(pop, [accentOf(me), c2, accentOf(me), c2, '#FFFFFF'], small ? 10 : 14, 0.35);
          setTimeout(function () { if (pop.parentNode) pop.parentNode.removeChild(pop); }, 1400);
          anim(b, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'translateY(-10px) scale(1.22)', opacity: 1, offset: .35 }, { transform: 'translateY(2px) scale(.92)', opacity: 1, offset: .6 }, { transform: 'scale(1.45)', opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' });
          var up = anim(plus, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.6)' }, { opacity: 1, transform: 'translate(-50%,-90%) scale(1)', offset: .25 }, { opacity: 1, transform: 'translate(-50%,-140%) scale(1)', offset: .7 }, { opacity: 0, transform: 'translate(-50%,-190%) scale(.96)' }], { duration: 900, easing: 'ease-out', fill: 'forwards' });
          var gone = function () { if (b.parentNode) b.parentNode.removeChild(b); if (plus.parentNode) plus.parentNode.removeChild(plus); };
          if (up) up.onfinish = gone; else gone();
        });
        side.sw.appendChild(b);
      })(i);
    };
    swarm(L, 1); swarm(R, -1);

    a.onKey = function (e) { if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopImmediatePropagation(); close(); } else if (e.key === 'Tab') { e.preventDefault(); done.focus(); } };
    document.addEventListener('keydown', a.onKey, true);
    document.body.appendChild(node);
    active = a;
    try { done.focus({ preventScroll: true }); } catch (e) { done.focus(); }
    a.timers.push(setTimeout(close, 4000));
    return same ? 'same' : 'split';
  }
  function preview(kind) {
    var mine = current(), me = find(mine);
    var rival = { 'Georgia Institute of Technology': 'University of Georgia', 'University of Georgia': 'Georgia Institute of Technology', 'Duke University': 'University of North Carolina at Chapel Hill', 'University of Michigan': 'Ohio State University', 'Stanford University': 'University of California, Berkeley', 'Harvard University': 'Yale University', 'Yale University': 'Harvard University', 'Boston University': 'Northeastern University', 'Northeastern University': 'Boston University', 'Emory University': 'Georgia Institute of Technology' };
    var other = kind === 'same' ? (me ? me.name : 'Georgia Institute of Technology') : (me && rival[me.name]) || (me && me.name === 'University of Georgia' ? 'Georgia Institute of Technology' : 'University of Georgia');
    return celebrate({ name: kind === 'same' ? 'Maya Chen' : 'Sam Okafor', school: other }, { source: 'preview' });
  }

  // ---------- 9. Settings panel on My profile ----------
  function settings(root) {
    var p = prefs(), mine = current(), me = mine ? find(mine) : null;
    root.textContent = '';
    var sw = function (on, label, onToggle) { return el('button', { type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': label, onclick: onToggle }); };
    var set = function (k, v) { var q = prefs(); q[k] = v; savePrefs(q); applied = '#'; applyTheme(); settings(root); var f = root.querySelector('[data-k="' + k + '"] [role=switch]'); if (f) f.focus(); };
    var box = el('section', { class: 'cvs-set', 'aria-labelledby': 'cvs-set-h', 'data-nx-skip': '' }, [
      el('h2', { id: 'cvs-set-h', text: 'School spirit' }),
      el('p', { text: 'Your school’s colours on Caravan, and a 4-second split-screen mascot moment when you connect with someone on Community.' })
    ]);
    if (me) {
      box.appendChild(el('div', { class: 'me' }, [mascot(me), el('p', null, [el('b', { text: me.name }), document.createTextNode(' · ' + me.team), el('br'),
        el('span', { class: 'sw', style: 'background:' + me.primary, 'aria-hidden': 'true' }), document.createTextNode(me.primary + '  '),
        el('span', { class: 'sw', style: 'background:' + me.secondary, 'aria-hidden': 'true' }), document.createTextNode(me.secondary)])]));
    } else box.appendChild(el('p', { text: mine ? 'Caravan doesn’t have colours for ' + mine + ' yet, so you’ll see Caravan’s own colours and an initials badge.' : 'Add your school to your profile to get its colours.' }));
    box.appendChild(el('div', { class: 'row', 'data-k': 'theme' }, [el('span', null, ['Use my school’s colours', el('small', { text: 'In the dark look: tabs, rings, highlights and main buttons. Text and backgrounds stay high-contrast.' })]),
      sw(p.theme, 'Use my school’s colours', function () { set('theme', !p.theme); })]));
    box.appendChild(el('div', { class: 'row', 'data-k': 'celebrate' }, [el('span', null, ['Show Split-Screen Mascot Animations', el('small', { text: RM.matches ? 'Your device is set to reduce motion, so you’ll get a quiet notice instead of the animation.' : 'When this is off, you get a quiet notice instead.' })]),
      sw(p.enable_mascot_animations, 'Show Split-Screen Mascot Animations', function () { setAnimations(!p.enable_mascot_animations); settings(root); var f = root.querySelector('[data-k="celebrate"] [role=switch]'); if (f) f.focus(); })]));
    var sel = el('select', { 'aria-label': 'School to keep quiet' }, [el('option', { value: '', text: 'Choose a school…' })]);
    RAW.forEach(function (r) { if (p.muted.indexOf(r[0]) < 0) sel.appendChild(el('option', { value: r[0], text: r[0] })); });
    var chips = el('ul', { class: 'chips', 'aria-label': 'Quiet schools' });
    p.muted.forEach(function (n) {
      chips.appendChild(el('li', null, [find(n) ? find(n).short : n, el('button', { type: 'button', 'aria-label': 'Play celebrations for ' + n + ' again', text: '×', onclick: function () { var q = prefs(); q.muted = q.muted.filter(function (x) { return x !== n; }); savePrefs(q); settings(root); var s2 = root.querySelector('select'); if (s2) s2.focus(); } })]));
    });
    box.appendChild(el('div', { class: 'row', 'data-k': 'muted' }, [el('span', null, ['Keep it quiet for these schools', el('small', { text: 'Connecting with a student from a school on this list shows a quiet notice instead (a rival, say).' })]),
      el('div', { class: 'mute', style: 'flex:1 1 100%' }, [sel, el('button', { type: 'button', class: 'btn', text: 'Add', onclick: function () { if (!sel.value) { sel.focus(); return; } var q = prefs(); if (q.muted.indexOf(sel.value) < 0) q.muted.push(sel.value); savePrefs(q); settings(root); var s2 = root.querySelector('select'); if (s2) s2.focus(); } })]),
      p.muted.length ? chips : null]));
    box.appendChild(el('div', { class: 'row' }, [el('span', null, ['See what it looks like', el('small', { text: 'Sample students; nothing is sent.' })]),
      el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'btn pri', text: 'Same school', onclick: function (e) { e.stopPropagation(); preview('same'); } }),
        el('button', { type: 'button', class: 'btn', text: 'Another school', onclick: function (e) { e.stopPropagation(); preview('other'); } })])]));
    root.appendChild(box);
  }

  // ---------- 10. Wiring ----------
  var lastSettingsKey = '';
  function tick() {
    addCss();
    applyTheme();
    var r = document.getElementById('caravan-celebrate-root');
    if (r) { var k = current() + '|' + JSON.stringify(prefs()); if (!r.firstChild || k !== lastSettingsKey) { lastSettingsKey = k; settings(r); } }
  }
  var pend = false;
  function schedule() { if (pend) return; pend = true; setTimeout(function () { pend = false; tick(); }, 120); }
  function start() {
    tick(); setTimeout(syncAnimationsFromAccount, 1500);
    new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) { var m = list[i]; if (m.type === 'attributes' || (m.target && !(m.target.closest && m.target.closest('.cvs-set,#cvs-cel,#cvs-toast')))) { schedule(); return; } }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-school'] });
    new MutationObserver(schedule).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tone', 'data-theme'] });
    if (RM.addEventListener) RM.addEventListener('change', function () { lastSettingsKey = ''; schedule(); });
  }
  window.CaravanSchool = { find: function (n) { return find(n) || null; }, current: current, celebrate: celebrate, preview: preview,
    animationsOn: function () { return prefs().enable_mascot_animations; }, setAnimations: setAnimations, accentOf: function (n) { var s = find(n); return s ? accentOf(s) : null; },
    getAccessibleSchoolTheme: function (n) { var s = typeof n === 'string' ? find(n) : n; return s ? getAccessibleSchoolTheme(s) : null; }, getContrastText: getContrastText, schools: function () { return SCHOOLS.slice(); } };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
