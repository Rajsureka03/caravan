/**
 * The sponsorship gate. Deterministic: regular expressions over the posting's own text, plus the DOL record for the
 * employer's exact legal name. Nothing here guesses: a posting with no text is not listed, and a posting that says
 * anything disqualifying is dropped even when it also mentions a visa.
 */
import type { DolSponsor, SponsorshipEvidence, VisaType } from './types.ts';

/** Minimum entry-level certified H-1B filings (DOL, last 2 fiscal years) for an employer record to count. */
export const MIN_ENTRY_FILINGS = 10;

const US = String.raw`(?:u\.?\s?s\.?(?:\s?a\.?)?|united\s+states(?:\s+of\s+america)?|america)`;
const SP = String.raw`(?:visa\s+|immigration\s+|work\s+visa\s+|employment\s+visa\s+)?sponsor(?:ship|ing|s)?`;

/** Disqualifying language from the brief, plus wording that means the same thing. Order = report order. */
export const EXCLUSIONS: ReadonlyArray<{ id: string; rx: RegExp }> = [
  { id: 'refuses sponsorship', rx: new RegExp(String.raw`\b(?:unable|not\s+able|cannot|can\s*not|can'?t|will\s+not|won'?t|does\s+not|doesn'?t|do\s+not|don'?t|is\s+not\s+able|are\s+not\s+able)\s+(?:to\s+)?(?:offer\s+|provide\s+|support\s+|consider\s+)?(?:visa\s+|immigration\s+|employment\s+)?sponsor`, 'i') },
  { id: 'refuses sponsorship', rx: new RegExp(String.raw`\bno\s+(?:visa\s+|immigration\s+|employment\s+)?sponsorships?\b`, 'i') },
  { id: 'refuses sponsorship', rx: new RegExp(String.raw`\b${SP}\s+(?:is\s+|are\s+)?not\s+(?:be\s+)?(?:available|offered|provided|possible|supported)`, 'i') },
  { id: 'refuses sponsorship', rx: new RegExp(String.raw`\bnot\s+(?:be\s+)?(?:offering|providing|eligible\s+for)\s+(?:visa\s+|immigration\s+)?sponsorship`, 'i') },
  { id: 'citizens only', rx: new RegExp(String.raw`\b${US}\s+citizenship\s+(?:is\s+)?required`, 'i') },
  { id: 'citizens only', rx: new RegExp(String.raw`\b${US}\s+citizens?\s+only\b`, 'i') },
  { id: 'citizens only', rx: new RegExp(String.raw`\bonly\s+${US}\s+citizens\b`, 'i') },
  // Not when the same sentence also accepts others (the I-9 list: "... or an alien authorized to work in the U.S.").
  { id: 'citizens only', rx: new RegExp(String.raw`\bmust\s+(?:be|hold)\s+(?:an?\s+)?${US}\s+citizen(?:ship)?\b(?!.*\b(?:aliens?|authori[sz]ed\s+to\s+work|refugees?|asylees?|lawfully\s+admitted)\b)`, 'i') },
  { id: 'citizens only', rx: new RegExp(String.raw`\b(?:green\s+card|permanent\s+resident)s?\s+(?:holders?\s+)?(?:or|and|/)\s+${US}\s+citizens?\s+only\b`, 'i') },
  { id: 'citizens only', rx: new RegExp(String.raw`\b${US}\s+citizens?\s+(?:or|and|/)\s+(?:green\s+card|permanent\s+resident)s?(?:\s+holders?)?\s+only\b`, 'i') },
  // Export-control wording; case-sensitive so the pronoun "us" never matches.
  { id: 'citizens only', rx: /\b(?:U\.S\.|US|United States)\s+[Pp]ersons?\b/ },
  { id: 'security clearance', rx: /\bsecurity\s+clearance\s+(?:is\s+)?required\b/i },
  { id: 'security clearance', rx: /\bTS\s*\/\s*SCI\b/i },
  { id: 'security clearance', rx: /\b(?:top\s+secret|secret|active|current)\s+(?:security\s+)?clearance\b/i },
  { id: 'security clearance', rx: /\b(?:obtain|maintain|hold|possess)\s+(?:and\s+maintain\s+)?(?:an?\s+)?(?:active\s+)?(?:security|secret|top\s+secret)\s+clearance\b/i },
  { id: 'must not need sponsorship', rx: new RegExp(String.raw`\bauthori[sz]ed\s+to\s+work\s+(?:in\s+(?:the\s+)?${US}\s+)?(?:\w+\s+){0,6}without\s+(?:the\s+need\s+(?:for|of)\s+)?(?:any\s+)?(?:current\s+or\s+future\s+|present\s+or\s+future\s+|future\s+|now\s+or\s+in\s+the\s+future\s+)?(?:visa\s+|employer\s+|employment\s+|immigration\s+)?sponsor`, 'i') },
  { id: 'must not need sponsorship', rx: /\bwithout\s+(?:the\s+need\s+for\s+)?(?:current\s+or\s+future|present\s+or\s+future|now\s+or\s+in\s+the\s+future)\s+(?:visa\s+|employer\s+|immigration\s+)?sponsorship\b/i },
  { id: 'must not need sponsorship', rx: /\b(?:will\s+not|does\s+not|do\s+not|cannot)\s+(?:now\s+or\s+in\s+the\s+future\s+)?require\s+(?:visa\s+|employer\s+|immigration\s+)?sponsorship\b/i },
];

/** Sentence-level negation: a sentence with any of these never counts as an offer. */
const NEG = /\b(?:not|no|unable|cannot|won'?t|n'?t|without|neither|nor|ineligible|except)\b/i;

const VISA_RX: ReadonlyArray<{ visa: VisaType; rx: RegExp }> = [
  { visa: 'H-1B', rx: /\bH-?1-?B\b/i },
  { visa: 'STEM OPT', rx: /\bSTEM[\s-]+OPT\b/ },
  { visa: 'OPT', rx: /\bOptional\s+Practical\s+Training\b|\bOPT\b(?=[^.]*\b(?:F-?1|CPT|EAD|students?|visa|work\s+authori[sz]ation)\b)|\b(?:F-?1|CPT|EAD|students?)\b[^.]*\bOPT\b/ },
  { visa: 'CPT', rx: /\bCurricular\s+Practical\s+Training\b|\bCPT\b/ },
  { visa: 'O-1', rx: /\bO-?1[AB]?\b(?:\s+visa)?/ },
  { visa: 'TN', rx: /\bTN\s+(?:visa|status|classification)\b/ },
  { visa: 'E-3', rx: /\bE-?3\s+(?:visa|status)\b/i },
  { visa: 'Green card', rx: /\b(?:green\s*card|permanent\s+residen\w*|PERM\s+(?:process|labor|sponsor\w*)|I-140)\b/i },
];

/** A sentence counts as a sponsorship offer only if it matches one of these and has no negation. */
const OFFER_RX: ReadonlyArray<RegExp> = [
  /\bvisa\s+sponsorship\s+(?:is\s+)?(?:available|offered|provided|possible|supported)\b/i,
  /\b(?:will|can|do|does|we|happy\s+to|able\s+to|open\s+to|willing\s+to)\s+(?:also\s+)?sponsor\w*\b/i,
  /\bsponsor(?:ship|s|ing)?\s+(?:for\s+)?(?:an?\s+|your\s+|the\s+)?(?:H-?1-?B|O-?1|TN|E-?3|work\s+visas?|visas?|green\s*cards?|immigration|employment\s+visas?|permanent\s+residen\w*)\b/i,
  /\b(?:H-?1-?B|O-?1[AB]?|TN|E-?3|visa|immigration|green\s*card)\s+(?:visa\s+)?sponsorship\b/i,
  /\bH-?1-?B\s+(?:transfers?|cap[\s-]exempt)\b/i,
  /\b(?:F-?1|international)\s+students?\b[^.]*\b(?:OPT|CPT|eligible|welcome|encouraged)\b/i,
  /\b(?:STEM[\s-]+)?OPT\b[^.]*\b(?:eligible|welcome|accepted|encouraged|considered|candidates?)\b/,
  /\b(?:CPT|Curricular\s+Practical\s+Training)\b[^.]*\b(?:eligible|welcome|accepted|available|supported)\b/i,
  /\bOptional\s+Practical\s+Training\b/i,
];

export function sentences(text: string): string[] {
  // Split after . ! ? except in abbreviations (U.S., e.g., i.e., Inc.) so "U.S. citizen only" stays one sentence.
  return text.split(/(?<=[.!?])(?<!\b(?:U\.S|e\.g|i\.e|Inc|Jr|Sr|No|vs)\.)(?<!\b[A-Z]\.)\s+|\n+|\s•\s/i).map(s => s.replace(/\s+/g, ' ').replace(/^[-–•*·▪◦\s]+/, '').trim()).filter(s => s.length > 0);
}

const clip = (s: string, n = 280): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export interface Exclusion { id: string; snippet: string; matched: string }

/** The first disqualifying phrase in the posting, with its sentence, or null. */
export function findExclusion(text: string): Exclusion | null {
  for (const s of sentences(text)) {
    for (const { id, rx } of EXCLUSIONS) {
      const m = rx.exec(s);
      if (m) return { id, snippet: clip(s), matched: m[0] };
    }
  }
  return null;
}

export function visasIn(sentence: string): VisaType[] {
  return VISA_RX.filter(v => v.rx.test(sentence)).map(v => v.visa);
}

/** Every sentence of the posting that offers sponsorship (up to 3), each with the visas it names. */
export function findOffers(text: string): SponsorshipEvidence[] {
  const out: SponsorshipEvidence[] = [];
  for (const s of sentences(text)) {
    // Headings ("Visa Sponsorship") are not offers: a short line counts only if it says something ("available", "we will").
    const short = s.split(' ').length < 5 && !/\b(?:available|offered|provided|will|we|can|does|do)\b/i.test(s);
    if (s.length > 600 || short || NEG.test(s)) continue;
    for (const rx of OFFER_RX) {
      const m = rx.exec(s);
      if (!m) continue;
      out.push({ kind: 'jd-phrase', visas: visasIn(s), snippet: clip(s), matched: m[0] });
      break;
    }
    if (out.length >= 3) break;
  }
  return out;
}

// Same suffix list as jobs-pipeline/jobs/sponsor_match.py, so "Lyft" and "LYFT, Inc." are the same name.
const SUFFIX = /\b(?:inc|incorporated|llc|l l c|llp|l l p|lp|l p|corp|corporation|co|company|ltd|limited|plc|pc|p c|na|n a|pllc|the|holdings?|group|usa|us|america)\b/g;

/** Normalizes a legal employer name for exact comparison: case, punctuation and corporate suffixes only. */
export function legalKey(name: string): string {
  return name.toLowerCase().replace(/&/g, ' and ').replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim();
}

export function dolEvidence(employer: string, filings: number, entryLevel: number): SponsorshipEvidence | null {
  if (entryLevel < MIN_ENTRY_FILINGS) return null;
  return {
    kind: 'dol-record',
    visas: ['H-1B'],
    snippet: `DOL record: ${filings.toLocaleString('en-US')} certified H-1B filings, ${entryLevel.toLocaleString('en-US')} entry-level (FY2025–FY2026)`,
    matched: employer,
  };
}

export function isDolSponsor(x: unknown): x is DolSponsor {
  if (typeof x !== 'object' || x === null) return false;
  const r = x as Record<string, unknown>;
  return typeof r.name === 'string' && typeof r.filings === 'number' && typeof r.entry_filings === 'number';
}

export const RULE =
  'Listed only if the posting itself offers sponsorship (H-1B, OPT/CPT, STEM OPT, O-1, TN, E-3, "visa sponsorship available", "will sponsor") ' +
  `or the employer's exact legal name has ${MIN_ENTRY_FILINGS}+ entry-level DOL-certified H-1B filings in FY2025–FY2026; ` +
  'and the full posting was read and contains no disqualifying language (refuses sponsorship, citizens only, security clearance, ' +
  'must work without sponsorship now or in the future).';
