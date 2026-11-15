/**
 * School registry for the connection overlay (Nov 11, 2026). Same 70 schools and colours as caravan-school.js.
 *
 *   resolveSchool(profile)  -> ResolvedSchool  (by schoolId, then by name, then a neutral fallback with initials)
 *   registerSchool(brand)   -> add or replace a school at runtime
 *   schoolFromRow(row)      -> map a database row (schools table) to a SchoolBrand
 *
 * Colours come from public brand guides; confirm them with each school. `asset` is a slot for licensed mascot art:
 * when set, MascotAvatar shows it and falls back to the original drawing if it fails to load.
 */
export type MascotKind =
  | 'bee' | 'dog' | 'bear' | 'tiger' | 'bird' | 'wolf' | 'lion' | 'horse' | 'devil' | 'tree' | 'cat' | 'gator' | 'beaver' | 'mono';

export interface SchoolBrand {
  id: string;            // stable key, e.g. "gatech"
  name: string;          // "Georgia Institute of Technology"
  short: string;         // "Georgia Tech"
  team: string;          // "Yellow Jackets"
  primary: string;       // brand hex
  secondary: string;     // brand hex
  mascot: MascotKind;    // which original drawing to use
  asset?: string;        // licensed art URL (optional)
}

export interface ResolvedSchool extends SchoolBrand {
  accent: string;    // brand colour lifted until it reads on the dark overlay (>= 4.5:1 on #020617)
  glow: string;      // accent as rgba for spotlights
  tint: string;      // accent at low alpha for pill backgrounds
  initials: string;
  unknown: boolean;  // true when we fell back to neutral colours
}

export interface StudentProfile {
  id: string;
  firstName: string;
  lastName?: string;
  schoolId?: string;
  schoolName?: string;
  avatarUrl?: string;
}

// [id, name, short, team, primary, secondary, mascot]
type Row = [string, string, string, string, string, string, MascotKind];
const ROWS: Row[] = [
  ['amherst', "Amherst College", "Amherst", "Mammoths", '#3F1F69', '#FFFFFF', 'mono'],
  ['asu', "Arizona State University", "ASU", "Sun Devils", '#8C1D40', '#FFC627', 'devil'],
  ['barnard', "Barnard College", "Barnard", "Bears", '#0072CE', '#FFFFFF', 'bear'],
  ['bu', "Boston University", "BU", "Terriers", '#CC0000', '#FFFFFF', 'dog'],
  ['brown', "Brown University", "Brown", "Bears", '#4E3629', '#ED1C24', 'bear'],
  ['caltech', "California Institute of Technology", "Caltech", "Beavers", '#FF6C0C', '#FFFFFF', 'beaver'],
  ['cmu', "Carnegie Mellon University", "CMU", "Tartans", '#C41230', '#6D6E71', 'dog'],
  ['cmc', "Claremont McKenna College", "CMC", "Stags", '#981A31', '#C5A44E', 'mono'],
  ['columbia', "Columbia University", "Columbia", "Lions", '#B9D9EB', '#1D4F91', 'lion'],
  ['cornell', "Cornell University", "Cornell", "Big Red", '#B31B1B', '#FFFFFF', 'bear'],
  ['dartmouth', "Dartmouth College", "Dartmouth", "Big Green", '#00693E', '#FFFFFF', 'tree'],
  ['davidson', "Davidson College", "Davidson", "Wildcats", '#AC1A2F', '#000000', 'cat'],
  ['duke', "Duke University", "Duke", "Blue Devils", '#012169', '#00539B', 'devil'],
  ['emory', "Emory University", "Emory", "Eagles", '#012169', '#F2A900', 'bird'],
  ['georgetown', "Georgetown University", "Georgetown", "Hoyas", '#041E42', '#63666A', 'dog'],
  ['gatech', "Georgia Institute of Technology", "Georgia Tech", "Yellow Jackets", '#B3A369', '#003057', 'bee'],
  ['georgiastate', "Georgia State University", "Georgia State", "Panthers", '#0039A6', '#CC0000', 'cat'],
  ['harvard', "Harvard University", "Harvard", "Crimson", '#A51C30', '#1E1E1E', 'mono'],
  ['harveymudd', "Harvey Mudd College", "Harvey Mudd", "Stags", '#FDB913', '#000000', 'mono'],
  ['imperial', "Imperial College London", "Imperial", "Imperial", '#0000CD', '#FFFFFF', 'mono'],
  ['indiana', "Indiana University Bloomington", "Indiana", "Hoosiers", '#990000', '#EEEDEB', 'mono'],
  ['johnshopkins', "Johns Hopkins University", "Johns Hopkins", "Blue Jays", '#002D72', '#68ACE5', 'bird'],
  ['mit', "Massachusetts Institute of Technology", "MIT", "Engineers", '#A31F34', '#8A8B8C', 'beaver'],
  ['mcgill', "McGill University", "McGill", "Redbirds", '#ED1B2F', '#FFFFFF', 'bird'],
  ['michiganstate', "Michigan State University", "Michigan State", "Spartans", '#18453B', '#FFFFFF', 'mono'],
  ['middlebury', "Middlebury College", "Middlebury", "Panthers", '#0D395F', '#FFFFFF', 'cat'],
  ['nus', "National University of Singapore", "NUS", "Lions", '#EF7C00', '#003D7C', 'lion'],
  ['nyu', "New York University", "NYU", "Violets", '#57068C', '#FFFFFF', 'cat'],
  ['northeastern', "Northeastern University", "Northeastern", "Huskies", '#D41B2C', '#000000', 'wolf'],
  ['northwestern', "Northwestern University", "Northwestern", "Wildcats", '#4E2A84', '#FFFFFF', 'cat'],
  ['ohiostate', "Ohio State University", "Ohio State", "Buckeyes", '#BB0000', '#666666', 'mono'],
  ['pennstate', "Pennsylvania State University", "Penn State", "Nittany Lions", '#041E42', '#FFFFFF', 'lion'],
  ['pomona', "Pomona College", "Pomona", "Sagehens", '#20438F', '#F26722', 'bird'],
  ['princeton', "Princeton University", "Princeton", "Tigers", '#E77500', '#000000', 'tiger'],
  ['purdue', "Purdue University", "Purdue", "Boilermakers", '#CEB888', '#000000', 'mono'],
  ['rice', "Rice University", "Rice", "Owls", '#00205B', '#7C7E7F', 'bird'],
  ['rutgers', "Rutgers University", "Rutgers", "Scarlet Knights", '#CC0033', '#5F6A72', 'mono'],
  ['stanford', "Stanford University", "Stanford", "Cardinal", '#8C1515', '#FFFFFF', 'tree'],
  ['swarthmore', "Swarthmore College", "Swarthmore", "Garnet", '#8B1A31', '#FFFFFF', 'bird'],
  ['tum', "Technical University of Munich", "TUM", "TUM", '#3070B3', '#FFFFFF', 'mono'],
  ['tamu', "Texas A&M University", "Texas A&M", "Aggies", '#500000', '#FFFFFF', 'dog'],
  ['tufts', "Tufts University", "Tufts", "Jumbos", '#3E8EDE', '#512C1D', 'mono'],
  ['ucl', "University College London", "UCL", "UCL", '#500778', '#FFFFFF', 'mono'],
  ['ubc', "University of British Columbia", "UBC", "Thunderbirds", '#002145', '#F2A900', 'bird'],
  ['ucdavis', "University of California - Davis", "UC Davis", "Aggies", '#022851', '#FFBF00', 'horse'],
  ['berkeley', "University of California, Berkeley", "Berkeley", "Golden Bears", '#003262', '#FDB515', 'bear'],
  ['ucla', "University of California, Los Angeles", "UCLA", "Bruins", '#2774AE', '#FFD100', 'bear'],
  ['ucsd', "University of California, San Diego", "UC San Diego", "Tritons", '#182B49', '#C69214', 'mono'],
  ['cambridge', "University of Cambridge", "Cambridge", "Light Blues", '#85B09A', '#FFFFFF', 'mono'],
  ['uchicago', "University of Chicago", "UChicago", "Maroons", '#800000', '#FFFFFF', 'bird'],
  ['florida', "University of Florida", "Florida", "Gators", '#FA4616', '#0021A5', 'gator'],
  ['uga', "University of Georgia", "UGA", "Bulldogs", '#BA0C2F', '#000000', 'dog'],
  ['illinois', "University of Illinois Urbana-Champaign", "Illinois", "Fighting Illini", '#FF5F05', '#13294B', 'mono'],
  ['kentucky', "University of Kentucky", "Kentucky", "Wildcats", '#0033A0', '#FFFFFF', 'cat'],
  ['melbourne', "University of Melbourne", "Melbourne", "Melbourne", '#094183', '#FFFFFF', 'mono'],
  ['michigan', "University of Michigan", "Michigan", "Wolverines", '#FFCB05', '#00274C', 'wolf'],
  ['unc', "University of North Carolina at Chapel Hill", "UNC", "Tar Heels", '#7BAFD4', '#13294B', 'mono'],
  ['oxford', "University of Oxford", "Oxford", "Dark Blues", '#002147', '#FFFFFF', 'mono'],
  ['penn', "University of Pennsylvania", "Penn", "Quakers", '#011F5B', '#990000', 'mono'],
  ['usc', "University of Southern California", "USC", "Trojans", '#990000', '#FFCC00', 'horse'],
  ['sydney', "University of Sydney", "Sydney", "Sydney", '#E64626', '#141414', 'mono'],
  ['utexas', "University of Texas at Austin", "UT Austin", "Longhorns", '#BF5700', '#FFFFFF', 'mono'],
  ['toronto', "University of Toronto", "Toronto", "Varsity Blues", '#1E3765', '#FFFFFF', 'mono'],
  ['uw', "University of Washington", "UW", "Huskies", '#4B2E83', '#B7A57A', 'wolf'],
  ['wisconsin', "University of Wisconsin-Madison", "Wisconsin", "Badgers", '#C5050C', '#FFFFFF', 'mono'],
  ['vanderbilt', "Vanderbilt University", "Vanderbilt", "Commodores", '#CFAE70', '#000000', 'mono'],
  ['virginiatech', "Virginia Tech", "Virginia Tech", "Hokies", '#861F41', '#E5751F', 'bird'],
  ['washu', "Washington University in St. Louis", "WashU", "Bears", '#A51417', '#007360', 'bear'],
  ['wellesley', "Wellesley College", "Wellesley", "Blue", '#0A3A7E', '#FFFFFF', 'mono'],
  ['yale', "Yale University", "Yale", "Bulldogs", '#00356B', '#FFFFFF', 'dog'],
];

const REGISTRY = new Map<string, SchoolBrand>();
const BY_NAME = new Map<string, string>();
const norm = (s: string) => s.toLowerCase().replace(/[–—]/g, '-').replace(/^the\s+/, '').replace(/[^a-z0-9&]+/g, ' ').trim();

export function registerSchool(b: SchoolBrand) {
  REGISTRY.set(b.id, b);
  BY_NAME.set(norm(b.name), b.id);
  BY_NAME.set(norm(b.short), b.id);
}
ROWS.forEach(([id, name, short, team, primary, secondary, mascot]) => registerSchool({ id, name, short, team, primary, secondary, mascot }));

/** Map a `schools` table row. Unknown mascot kinds become the initials medallion. */
export function schoolFromRow(row: {
  id: string; name: string; short_name?: string | null; team?: string | null;
  primary_hex: string; secondary_hex?: string | null; mascot_kind?: string | null; mascot_asset_url?: string | null;
}): SchoolBrand {
  const kinds: MascotKind[] = ['bee', 'dog', 'bear', 'tiger', 'bird', 'wolf', 'lion', 'horse', 'devil', 'tree', 'cat', 'gator', 'beaver', 'mono'];
  return {
    id: row.id, name: row.name, short: row.short_name || row.name, team: row.team || '',
    primary: row.primary_hex, secondary: row.secondary_hex || '#FFFFFF',
    mascot: kinds.includes(row.mascot_kind as MascotKind) ? (row.mascot_kind as MascotKind) : 'mono',
    asset: row.mascot_asset_url || undefined,
  };
}

// ---------- colour maths ----------
const CANVAS = '#020617';
const rgb = (h: string) => { let x = h.replace('#', ''); if (x.length === 3) x = x.replace(/./g, '$&$&'); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); };
const hex = (c: number[]) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const lum = (h: string) => rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
  .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
export const rgba = (h: string, a: number) => { const [r, g, b] = rgb(h); return `rgba(${r}, ${g}, ${b}, ${a})`; };
const chroma = (h: string) => { const c = rgb(h).map((v) => v / 255); const mx = Math.max(...c), mn = Math.min(...c); return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(mx + mn - 1)); };

/** The school colour to use on the dark overlay: primary, or a chromatic secondary when the primary is near-black/grey,
 *  lightened just enough to reach 4.5:1 on the canvas. */
function accentOf(b: SchoolBrand) {
  let base = b.primary;
  if (lum(base) < 0.02 && chroma(b.secondary) > 0.25 && lum(b.secondary) < 0.9) base = b.secondary;
  let out = base, t = 0;
  while (contrast(out, CANVAS) < 4.5 && t < 1) { t += 0.04; out = mix(base, '#FFFFFF', t); }
  return out;
}

function initialsOf(short: string) {
  const words = short.replace(/[^A-Za-z& ]/g, ' ').split(/\s+/).filter((w) => w && !/^(of|the|at|in|and)$/i.test(w));
  return (short.length <= 4 ? short : words.map((w) => w[0]).join('')).slice(0, 3).toUpperCase() || 'C';
}

function resolveBrand(b: SchoolBrand, unknown = false): ResolvedSchool {
  const accent = accentOf(b);
  return { ...b, accent, glow: rgba(accent, 0.55), tint: rgba(accent, 0.14), initials: initialsOf(b.short), unknown };
}

/** Find a student's school. Tries schoolId, then the exact name or short name, then a prefix match. */
export function resolveSchool(p: Pick<StudentProfile, 'schoolId' | 'schoolName'>): ResolvedSchool {
  const byId = p.schoolId ? REGISTRY.get(p.schoolId) : undefined;
  if (byId) return resolveBrand(byId);
  const k = norm(p.schoolName || '');
  const key = BY_NAME.has(k) ? k : [...BY_NAME.keys()].find((n) => n.length > 6 && k.length > 6 && (k.startsWith(n) || n.startsWith(k)));
  const hit = key ? REGISTRY.get(BY_NAME.get(key)!) : undefined;
  if (hit) return resolveBrand(hit);
  const name = p.schoolName || 'Caravan';
  return resolveBrand({ id: `unknown:${k || 'caravan'}`, name, short: name, team: '', primary: '#2F5D50', secondary: '#A7C8BC', mascot: 'mono' }, true);
}

export const allSchools = () => [...REGISTRY.values()];
