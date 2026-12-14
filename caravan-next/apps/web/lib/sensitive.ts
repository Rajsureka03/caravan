/**
 * Student privacy guard (.claude/skills/student-privacy-and-clarity). Caravan never needs ID, visa, bank or card numbers,
 * or passwords in a question, note or listing. Text that looks like one is blocked before sending and never echoed back.
 */
const RULES: [RegExp, string][] = [
  [/\b\d{3}[- ]\d{2}[- ]\d{4}\b|\b(?:ssn|social security)\b[^\n]{0,20}\d{4,}/i, 'a Social Security number'],
  [/\b(?:\d[ -]?){13,19}\b/, 'a card or account number'],
  [/\bN00\d{8}\b/i, 'a SEVIS ID'],
  [/\bA[- ]?\d{8,9}\b/, 'an A-number'],
  [/\b(?:passport|i-?94|visa)\s*(?:no\.?|number|#)?\s*[:#]?\s*[A-Z0-9]{6,12}\b/i, 'a passport, I-94 or visa number'],
  [/\b(?:routing|account|acct)\s*(?:no\.?|number|#)?\s*[:#]?\s*\d{6,}\b/i, 'a bank account number'],
  [/\b(?:password|passcode|pin)\s*(?:is|:|=)\s*\S+/i, 'a password or PIN'],
];

/** What the text seems to contain, or null when it looks safe. */
export function findSensitive(text: string): string | null {
  for (const [re, what] of RULES) if (re.test(text)) return what;
  return null;
}

/** Long digit runs masked, for the rare place where user text must be shown back. */
export function maskDigits(text: string): string {
  return text.replace(/\d(?=(?:[\d -]*\d){4})/g, '•');
}
