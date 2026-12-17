import { describe, expect, it } from 'vitest';
import { asBullets, sentencesOf } from '../src/ai';

describe('home-page answers are bullet points only (Dec 17, 2026)', () => {
  it('one short sentence per bullet, markers normalized', () => {
    expect(asBullets('* Visit the ISSS office.\n1. Bring your I-20. Ask about OPT timing.\n\n• Check the U.S. rules first.'))
      .toBe('- Visit the ISSS office.\n- Bring your I-20.\n- Ask about OPT timing.\n- Check the U.S. rules first.');
  });
  it('a paragraph becomes bullets', () => {
    expect(asBullets('Mint Mobile is cheap. T-Mobile has student deals.')).toBe('- Mint Mobile is cheap.\n- T-Mobile has student deals.');
  });
  it('never more than 10 bullets', () => {
    expect(asBullets(Array.from({ length: 14 }, (_, i) => `- Tip ${i}.`).join('\n')).split('\n')).toHaveLength(10);
  });
  it('keeps abbreviations inside one sentence', () => {
    expect(sentencesOf('Ask the U.S. embassy, e.g. in Delhi. Then wait.')).toEqual(['Ask the U.S. embassy, e.g. in Delhi.', 'Then wait.']);
  });
});
