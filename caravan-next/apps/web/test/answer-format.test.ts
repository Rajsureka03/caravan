import { describe, expect, it } from 'vitest';
import { paragraphs, pageName } from '../components/search/UniversalResults';

describe('answer formatting', () => {
  it('splits long answers into short paragraphs, keeping abbreviations together', () => {
    const t = 'The H-1B program lets U.S. employers hire workers. The cap is 65,000. Another 20,000 are for U.S. master’s graduates. DOL approves the LCA. USCIS approves the petition. State issues the visa. WHD enforces rules.';
    const p = paragraphs(t);
    expect(p).toHaveLength(3);
    expect(p[0]).toBe('The H-1B program lets U.S. employers hire workers. The cap is 65,000. Another 20,000 are for U.S. master’s graduates.');
    expect(p.join(' ')).toBe(t);
    expect(paragraphs('One.\n\nTwo.')).toEqual(['One.', 'Two.']);
  });
  it('names untitled sources from their address', () => {
    expect(pageName({ url: 'https://www.me.gatech.edu/files/ug/senior_checklist.pdf', title: 'https://www.me.gatech.edu/files/ug/senior_checklist.pdf', host: 'www.me.gatech.edu', official: true })).toBe('Senior checklist (PDF)');
    expect(pageName({ url: 'https://www.dol.gov/agencies/whd/immigration/h1b', title: 'www.dol.gov', host: 'www.dol.gov', official: true })).toBe('H1b');
    expect(pageName({ url: 'https://www.dol.gov/', title: 'www.dol.gov', host: 'www.dol.gov', official: true })).toBe('dol.gov');
    expect(pageName({ url: 'https://x.edu/a', title: 'Apply now', host: 'x.edu', official: true })).toBe('Apply now');
  });
});
