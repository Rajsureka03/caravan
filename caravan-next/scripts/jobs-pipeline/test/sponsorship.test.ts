import { describe, expect, it } from 'vitest';
import { canonicalUrl, roleKey, workModeOf, boardOf, inUS, orderJobs } from '../normalize.ts';
import { dolEvidence, findExclusion, findOffers, legalKey } from '../sponsorship.ts';

describe('hard exclusions (from the brief, case-insensitive)', () => {
  const bad: Array<[string, string]> = [
    ['We are unable to sponsor visas for this role.', 'refuses sponsorship'],
    ['The company will not sponsor applicants.', 'refuses sponsorship'],
    ['Acme does not sponsor H-1B.', 'refuses sponsorship'],
    ['NO SPONSORSHIP available.', 'refuses sponsorship'],
    ['Visa sponsorship is not available for this position.', 'refuses sponsorship'],
    ['US citizenship required.', 'citizens only'],
    ['U.S. citizen only.', 'citizens only'],
    ['Candidates must be a US citizen.', 'citizens only'],
    ['Green Card or US Citizen only.', 'citizens only'],
    ['This role requires access to export-controlled data; applicants must be U.S. persons.', 'citizens only'],
    ['Security clearance required.', 'security clearance'],
    ['Active TS/SCI with polygraph.', 'security clearance'],
    ['Must be able to obtain and maintain a Secret clearance.', 'security clearance'],
    ['Must be authorized to work in the US without sponsorship.', 'must not need sponsorship'],
    ['Applicants must be authorized to work in the United States without the need for current or future visa sponsorship.', 'must not need sponsorship'],
    ['Candidates must be legally authorized to work in the U.S. now and in the future without sponsorship.', 'must not need sponsorship'],
  ];
  for (const [text, id] of bad) it(`drops: ${text}`, () => expect(findExclusion(`Great team. ${text} Apply now.`)?.id).toBe(id));

  it('drops a posting that offers OPT but also refuses H-1B', () => {
    expect(findExclusion('OPT candidates welcome. We will not sponsor H-1B visas.')).not.toBeNull();
  });
  const fine = [
    'We sponsor H-1B visas for qualified candidates.',
    'Tell us about your experience with Python.',
    'Join us. Persons with disabilities are encouraged to apply.',
    'Will you now or in the future require sponsorship? (application question)',
  ];
  for (const t of fine) it(`keeps: ${t}`, () => expect(findExclusion(t)).toBeNull());
});

describe('sponsorship offers', () => {
  it('finds H-1B and STEM OPT with the sentence as evidence', () => {
    const ev = findOffers('About us.\nWe will sponsor H-1B visas and STEM OPT extensions for this role.');
    expect(ev[0]?.kind).toBe('jd-phrase');
    expect(ev[0]?.visas).toEqual(['H-1B', 'STEM OPT']);
    expect(ev[0]?.snippet).toContain('We will sponsor H-1B');
  });
  it('generic "visa sponsorship available" counts, with no visa type invented', () => {
    const ev = findOffers('Visa sponsorship available.');
    expect(ev).toHaveLength(1);
    expect(ev[0]?.visas).toEqual([]);
  });
  it('O-1 / TN / E-3 / OPT for F-1 students', () => {
    expect(findOffers('We support O-1 visa sponsorship.')[0]?.visas).toContain('O-1');
    expect(findOffers('We are happy to sponsor TN visa holders.')[0]?.visas).toContain('TN');
    expect(findOffers('We sponsor E-3 visa applicants from Australia.')[0]?.visas).toContain('E-3');
    expect(findOffers('F-1 students on OPT are welcome to apply.')[0]?.visas).toEqual(['OPT']);
  });
  it('never counts a negated sentence or "opt in"', () => {
    expect(findOffers('We do not sponsor H-1B visas.')).toEqual([]);
    expect(findOffers('Customers can opt in to our newsletter.')).toEqual([]);
    expect(findOffers('Experience with sponsorship marketing deals.')).toEqual([]);
  });
  it('a posting with nothing about visas has no evidence', () => {
    expect(findOffers('Build APIs in Go. Competitive pay and benefits.')).toEqual([]);
  });
});

describe('DOL record', () => {
  it('needs 10+ entry-level filings and states the counts', () => {
    expect(dolEvidence('Acme Inc.', 50, 9)).toBeNull();
    expect(dolEvidence('Acme Inc.', 1200, 340)?.snippet).toBe('DOL record: 1,200 certified H-1B filings, 340 entry-level (FY2025–FY2026)');
  });
  it('matches exact legal names only (suffix and punctuation aside)', () => {
    expect(legalKey('Snowflake Inc.')).toBe(legalKey('SNOWFLAKE, INC'));
    expect(legalKey('Snowflake Inc.')).not.toBe(legalKey('Snowflake Computing Services'));
  });
});

describe('normalizing', () => {
  it('canonical links drop tracking but keep ATS ids', () => {
    expect(canonicalUrl('https://WWW.Example.com/jobs/1/?utm_source=x&gh_jid=42#top')).toBe('https://example.com/jobs/1?gh_jid=42');
    expect(canonicalUrl('https://jobs.lever.co/acme/abc/apply')).toBe('https://jobs.lever.co/acme/abc');
  });
  it('role key ignores company suffixes and punctuation', () => {
    expect(roleKey('Acme, Inc.', 'Data Analyst', 'New York, NY, USA')).toBe(roleKey('ACME', 'data analyst', 'New York NY'));
  });
  it('work mode and board come from what the posting states', () => {
    expect(workModeOf('Hybrid', 'Austin')).toBe('hybrid');
    expect(workModeOf('', 'Remote - US')).toBe('remote');
    expect(workModeOf('', 'Austin, TX')).toBe('not-listed');
    expect(boardOf('https://job-boards.greenhouse.io/snowflake/jobs/1')).toBe('greenhouse:snowflake');
  });
});

describe('US locations', () => {
  it('keeps US and mixed lists, drops abroad-only', async () => {
    const { inUS } = await import('../normalize.ts');
    for (const l of ['San Mateo, CA, United States', 'Remote - USA', 'US > Arizona > Phoenix', 'Foster City', 'London | New York, NY', 'Remote', 'Dublin, OH'])
      expect(inUS(l), l).toBe(true);
    for (const l of ['London, United Kingdom', 'Singapore', 'Bangalore, IND', 'Paris, France', 'South Africa; Remote', 'Toronto, Canada', 'Dublin'])
      expect(inUS(l), l).toBe(false);
  });
});

describe('evidence quality', () => {
  it('a heading alone is not an offer, and bullets are stripped', () => {
    expect(findOffers('Visa Sponsorship\nWe offer competitive pay.')).toEqual([]);
    expect(findOffers('- We will sponsor H-1B visas for this role.')[0]?.snippet).toBe('We will sponsor H-1B visas for this role.');
  });
});

describe('Dec 17 fixes from the first full run', () => {
  it('the I-9 list ("citizen ... or an alien authorized to work") is not citizens-only', () => {
    expect(findExclusion('Must be a U.S. Citizen or National of the U.S., an alien lawfully admitted for permanent residence, or an alien authorized to work in the U.S. for this employer.')).toBeNull();
    expect(findExclusion('Must be a US Citizen.')?.id).toBe('citizens only');
  });
  it('brand-free exact names match their DOL entity', () => {
    expect(legalKey('Lyft')).toBe(legalKey('LYFT, Inc.'));
    expect(legalKey('Airbnb')).toBe(legalKey('Airbnb, Inc.'));
    expect(legalKey('Databricks')).not.toBe(legalKey('Databricks Partners Group Consulting'));
  });
});

describe('Dec 17: Workday location codes', () => {
  it('country and province codes are abroad; state codes and USA prefixes stay', () => {
    for (const l of ['Leiden – NL', 'Otemachi-JP', 'Uxbridge - GB', 'Zürich, CH', 'Calgary, AB', 'North York ON', 'CAN Kanata (2), ON - WR', 'CA - Esterhazy, SK', 'Juarez1, MX'])
      expect(inUS(l), l).toBe(false);
    for (const l of ['USA Wilmington,  MA - HQ', 'USA Walnut Creek, CA - WR', 'Indianapolis, IN', 'Boise, ID', 'Denver, CO', 'Atlanta, GA', 'Remote'])
      expect(inUS(l), l).toBe(true);
  });
});

describe('Dec 17: board order', () => {
  it('best fit first, then newest, and employers alternate', () => {
    const j = (company: string, score: number | null, postedAt: string | null) => ({ company, postedAt, fit: score === null ? null : { score } });
    const out = orderJobs([j('A', 2.1, '2026-12-01'), j('A', 2.5, '2026-12-10'), j('A', 2.2, '2026-12-09'), j('B', 2.4, '2026-12-02'), j('C', 4.1, null), j('D', null, '2026-12-16')]);
    expect(out.map(x => x.company)).toEqual(['C', 'A', 'B', 'A', 'A', 'D']);
    expect(out[1]!.postedAt).toBe('2026-12-10');
  });
});
