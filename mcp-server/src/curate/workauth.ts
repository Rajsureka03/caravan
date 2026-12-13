/* Work-authorization signals for international students (Pass 416). Reads only the text it is given; when nothing positive
 * or restrictive is stated the status is 'unspecified' — sponsorship is never assumed. Restrictive wording wins over
 * positive wording ("we sponsor H-1B" + "no sponsorship for this role" → no_sponsorship). */
import type { WorkAuth } from './types.js';
const T = (re: RegExp, label: string) => ({ re, label });
export const OPT = [T(/\bstem[\s-]?opt\b/i, 'STEM OPT'), T(/\boptional practical training\b/i, 'Optional Practical Training'), T(/\b12[\s-]month opt\b/i, '12-month OPT'), T(/\b24[\s-]month (stem )?extension\b/i, '24-month STEM extension'), T(/(^|[^a-z])opt(?![\s-]*(out|in|outs|ins|for|ed)\b)([^a-z]|$)/i, 'OPT')];
export const CPT = [T(/\bcurricular practical training\b/i, 'Curricular Practical Training'), T(/(^|[^a-z])cpt([^a-z]|$)/i, 'CPT'), T(/\binternship credit\b/i, 'internship credit'), T(/\bacademic credit\b/i, 'academic credit')];
export const SPONSOR = [T(/\bvisa sponsorship\b/i, 'visa sponsorship'), T(/\bh-?1b\b/i, 'H-1B'), T(/\bsponsor (work )?visas?\b/i, 'sponsor visas'), T(/\bwill sponsor\b/i, 'will sponsor'), T(/\bwe sponsor\b/i, 'we sponsor'), T(/(^|[^a-z])tn visa|\btn status\b/i, 'TN'), T(/\bo-?1\b/i, 'O-1')];
export const STUDENT = [T(/\binternational students? (are )?welcome\b/i, 'international students welcome'), T(/(^|[^a-z])f-?1([^0-9a-z]|$)/i, 'F-1'), T(/\binternships?\b/i, 'internship'), T(/\bnew grad(uate)?s?\b/i, 'new grad'), T(/\bentry[\s-]level\b/i, 'entry level')];
export const NO = [T(/\bno (visa )?sponsorship\b/i, 'no sponsorship'), T(/\bunable to sponsor\b/i, 'unable to sponsor'), T(/\b(does|do|will) not (provide |offer )?(visa )?sponsor(ship)?\b/i, 'does not provide sponsorship'), T(/\bwithout (the need for )?(visa )?sponsorship\b/i, 'without sponsorship'), T(/\bu\.?s\.? citizens?( or permanent residents?)? only\b/i, 'US citizen or permanent resident only'), T(/\bsecurity clearance\b/i, 'security clearance'), T(/\bnot (able|eligible) to sponsor\b/i, 'unable to sponsor'), T(/\bsponsorship( and [a-z ]{1,30}?)? (is |are |will )?(be )?(not available|unavailable|not (be )?(provided|offered))/i, 'sponsorship unavailable'), T(/\b(cannot|can't|can not) sponsor\b/i, 'cannot sponsor'), T(/\bnot (currently )?(offering|providing) (visa )?sponsorship\b/i, 'not offering sponsorship')];
const hits = (txt: string, L: { re: RegExp; label: string }[]) => [...new Set(L.filter(x => x.re.test(txt)).map(x => x.label))];
function snippet(txt: string, re: RegExp): string | undefined {
  const m = re.exec(txt); if (!m) return undefined; const i = Math.max(0, m.index - 60), j = Math.min(txt.length, m.index + m[0].length + 60);
  return (i ? '…' : '') + txt.slice(i, j).replace(/\s+/g, ' ').trim() + (j < txt.length ? '…' : '');
}
export function parseWorkAuth(...parts: (string | null | undefined)[]): WorkAuth {
  const txt = parts.filter(Boolean).join(' \n ');
  const opt = hits(txt, OPT), cpt = hits(txt, CPT), sp = hits(txt, SPONSOR), st = hits(txt, STUDENT), no = hits(txt, NO);
  const citizenOnly = no.some(l => /citizen|clearance/.test(l));   // OPT/CPT can be accepted even where H-1B sponsorship is not
  const matched = [...no, ...sp, ...opt, ...cpt, ...st];
  const first = [...NO, ...SPONSOR, ...OPT, ...CPT].find(x => x.re.test(txt));
  const status = no.length ? 'no_sponsorship' : sp.length ? 'sponsorship_mentioned' : (opt.length || cpt.length) ? 'opt_cpt_mentioned' : 'unspecified';
  return { status, supportsOpt: !citizenOnly && opt.length > 0, supportsCpt: !citizenOnly && cpt.length > 0, mentionsVisaSponsorship: !no.length && sp.length > 0, studentFriendly: st.length > 0, matchedKeywords: matched, evidenceSnippet: first ? snippet(txt, first.re) : undefined };
}
