/** Pure helpers: canonical links, duplicate keys, job type / category / work mode from what the posting states. */
import type { WorkMode } from './types.ts';

/** Tracking parameters dropped from links; ids an ATS needs (gh_jid, lever ids in the path) are kept. */
const TRACKING = /^(utm_\w+|gh_src|source|src|ref|referrer|lever-source|lever-origin|ashby_jid_source|trk|mode|codes)$/i;

export function canonicalUrl(raw: string): string {
  try {
    const u = new URL(raw.trim());
    u.hash = '';
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
    u.pathname = u.pathname.replace(/\/(apply|application)\/?$/i, '').replace(/\/+$/, '') || '/';
    return u.toString();
  } catch {
    return raw.trim();
  }
}

const CORP = /\b(inc|incorporated|llc|llp|lp|corp|corporation|co|company|ltd|limited|plc|gmbh|the)\b/g;
const norm = (s: string): string => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

export const companyKey = (s: string): string => norm(s).replace(CORP, ' ').replace(/\s+/g, ' ').trim();

/** Second duplicate key: the same role at the same company in the same place, whatever link it came from. */
export function roleKey(company: string, title: string, location: string): string {
  const loc = norm(location).replace(/\b(usa|united states|us)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return `${companyKey(company)}|${norm(title)}|${loc}`;
}

/** The ATS board a link belongs to: greenhouse:<slug>, lever:<slug>, ashby:<slug>, or ''. */
export function boardOf(url: string): string {
  try {
    const u = new URL(url), seg = u.pathname.split('/').filter(Boolean);
    const first = (seg[0] ?? '').toLowerCase();
    if (/greenhouse\.io$/.test(u.hostname)) return first === 'embed' ? `greenhouse:${u.searchParams.get('for') ?? ''}` : `greenhouse:${first}`;
    if (u.hostname === 'jobs.lever.co') return `lever:${first}`;
    if (u.hostname === 'jobs.ashbyhq.com') return `ashby:${first}`;
    return '';
  } catch {
    return '';
  }
}

export const jobType = (title: string): 'Internship' | 'Full-time' =>
  /\b(intern|internship|co-?op)\b/i.test(title) ? 'Internship' : 'Full-time';

const CATS: ReadonlyArray<[string, RegExp]> = [
  ['Data & AI', /\b(data|machine learning|ml|ai|analytics?|scientist|statistic|nlp|computer vision|research engineer)\b/i],
  ['Software engineering', /\b(software|developer|engineer(ing)? (i|ii|iii)\b|frontend|front-end|backend|back-end|full[- ]?stack|devops|sre|site reliability|mobile|ios|android|platform|security engineer|cloud)\b/i],
  ['Hardware & engineering', /\b(hardware|electrical|mechanical|asic|fpga|rf|silicon|chip|firmware|embedded|manufacturing|process engineer|civil|chemical|validation|test engineer)\b/i],
  ['Product & design', /\b(product|designer|design|ux|ui)\b/i],
  ['Finance & consulting', /\b(finance|financial|accountant|accounting|analyst|consultant|consulting|quant|actuar|audit|tax)\b/i],
  ['Research & science', /\b(research|scientist|biolog|chemist|physic|clinical|lab)\b/i],
  ['Operations & supply chain', /\b(operations|supply chain|logistics|procurement|program manager|project manager)\b/i],
  ['Marketing & sales', /\b(marketing|sales|account executive|growth|brand|communications)\b/i],
  ['People & recruiting', /\b(recruit|talent|people|hr|human resources)\b/i],
];

export function categoryOf(title: string): string {
  for (const [cat, rx] of CATS) if (rx.test(title)) return cat;
  return 'Other';
}

/** Work mode from the posting's own workplace / location fields; 'not-listed' when they don't say. */
export function workModeOf(...fields: string[]): WorkMode {
  const t = fields.join(' ');
  if (/\bhybrid\b/i.test(t)) return 'hybrid';
  if (/\bremote\b/i.test(t)) return 'remote';
  if (/\b(on-?site|in[- ]office|in[- ]person)\b/i.test(t)) return 'onsite';
  return 'not-listed';
}

const US_STATES = 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|District of Columbia';
const US_MARK = new RegExp(String.raw`\b(?:United States|USA|U\.S\.A?\.?|US|${US_STATES})\b|,\s*(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b`);
const ABROAD = /\b(?:United Kingdom|UK|England|Scotland|Ireland|France|Germany|Spain|Italy|Netherlands|Belgium|Switzerland|Austria|Poland|Portugal|Sweden|Norway|Denmark|Finland|Czech|Romania|Hungary|Greece|Turkey|Israel|India|IND|China|Japan|Korea|Singapore|Taiwan|Hong Kong|Philippines|Indonesia|Malaysia|Thailand|Vietnam|Australia|New Zealand|Canada|Mexico|Brazil|Argentina|Chile|Colombia|Peru|South Africa|Nigeria|Kenya|Egypt|UAE|United Arab Emirates|Saudi Arabia|Qatar|EMEA|APAC|LATAM|London|Paris|Berlin|Munich|Amsterdam|Dublin|Madrid|Barcelona|Zurich|Stockholm|Copenhagen|Warsaw|Krakow|Prague|Lisbon|Tel Aviv|Bangalore|Bengaluru|Hyderabad|Pune|Mumbai|Delhi|Gurgaon|Gurugram|Noida|Chennai|Tokyo|Seoul|Shanghai|Beijing|Shenzhen|Taipei|Sydney|Melbourne|Toronto|Vancouver|Montreal|Ottawa|Mexico City|Sao Paulo|São Paulo|Buenos Aires|Bogota|Bogotá|Manila|Jakarta|Kuala Lumpur|Bangkok|Dubai|Riyadh|Edinburgh|Manchester|Belfast|Luxembourg)\b/i;

/** False only when the location names somewhere abroad and nowhere in the US. "Remote" or an unknown city counts as US. */
/** Trailing codes that are never a US state (Dec 17, 2026: Workday writes "Leiden – NL", "Zürich, CH", "Calgary, AB"):
 *  countries, then Canadian provinces. Codes shared with a state (IN, ID, CO, AR, IL, DE, GA, ...) are left out. */
const NON_US_CODE = /(?:^|[\s,–\-(])(?:NL|JP|GB|UK|CR|CH|MX|HU|RO|FR|ES|IT|PL|CN|SG|AU|BR|KR|TW|SE|DK|FI|NO|BE|AT|CZ|PT|CL|PH|VN|TH|MY|NZ|ZA|AE|IE|HK|EG|NG|KE|TR|SK|SA|IR|QC|ON|BC|AB|MB|NS|NB|PE|NF)\)?\s*$/;
const NON_US_PREFIX = /^(?:CAN|GBR|IND|DEU|FRA|MEX|NLD|JPN|CHN|SGP|AUS|BRA|IRL|ISR|POL|ESP|ITA|CHE|KOR|TWN|PHL|ROU|HUN|CZE|SWE|DNK|BEL|AUT|PRT|CRI|ARG|COL|CHL)\b/;

export function inUS(location: string): boolean {
  const l = location.trim();
  if (/^USA\b/.test(l)) return true;
  if (NON_US_PREFIX.test(l) || NON_US_CODE.test(l)) return false;
  if (US_MARK.test(location)) return true;
  return !ABROAD.test(location);
}

/**
 * Default order of the board (Dec 17, 2026): best fit first, then newest posting, and never a run of one employer —
 * jobs are dealt round-robin across employers inside each fit band, so a big Workday tenant can't fill the top.
 */
export function orderJobs<T extends { company: string; postedAt: string | null; fit?: { score: number } | null }>(jobs: readonly T[]): T[] {
  const band = (j: T): number => Math.floor(j.fit?.score ?? 0);
  const sorted = [...jobs].sort((a, b) => band(b) - band(a) || (b.postedAt ?? '').localeCompare(a.postedAt ?? '') || a.company.localeCompare(b.company));
  const out: T[] = [];
  for (let i = 0; i < sorted.length;) {
    let k = i;
    while (k < sorted.length && band(sorted[k]!) === band(sorted[i]!)) k++;
    const queues = new Map<string, T[]>();
    for (const j of sorted.slice(i, k)) { const q = queues.get(j.company.toLowerCase()); if (q) q.push(j); else queues.set(j.company.toLowerCase(), [j]); }
    const lists = [...queues.values()];
    for (let r = 0; out.length < k; r++) for (const q of lists) if (q[r]) out.push(q[r]!);
    i = k;
  }
  return out;
}
