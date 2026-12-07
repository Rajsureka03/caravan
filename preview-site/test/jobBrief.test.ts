// Job brief (Pass 195): scannable postings for international students. Run: npm test (in preview-site/)
import { describe, it, expect } from 'vitest';
import { guard, pickNotices, cleanBrief, briefFrom, handleJobBrief } from '../src/routes/jobBrief';

const B = (x: string, t = 'p') => ({ t, x });
const POSTING = {
  ok: true as const, source: 'Ashby', title: 'RESEARCH INTERN', location: 'San Francisco', comp: '',
  blocks: [B('ABOUT THE ROLE'), B('As an intern on our team, you\'ll design experiments.'), B('WHAT WE\'RE LOOKING FOR'),
    B('Minimum 12-week commitment (possible to extend longer), off cycle starts considered'), B('Graduating within a year, potential path to full time as strong interns may receive a full-time offer.'),
    B('SPONSORSHIP SUPPORT'), B('We sponsor visas to help exceptional talent join our team and support long-term immigration pathways where applicable.'),
    B('We are an equal opportunity employer and value diversity at our company.')],
};
const SRC = [POSTING.title, POSTING.location, ...POSTING.blocks.map(b => b.x)].join('\n');

describe('guard', () => {
  it('drops visa terms and numbers the posting never states', () => {
    expect(guard('Eligible for CPT during the internship', SRC)).toBe(false);
    expect(guard('Pay: $45/hour', SRC)).toBe(false);
    expect(guard('Commit to at least 12 weeks; off-cycle starts considered', SRC)).toBe(true);
    expect(guard('The posting says it sponsors visas', SRC)).toBe(true);
  });
});
describe('pickNotices', () => {
  it('keeps sponsorship and EEO text verbatim, never headings', () => {
    const idx = pickNotices(POSTING.blocks);
    expect(idx).toEqual([6, 7]);
    expect(pickNotices(POSTING.blocks, [5, 99, 1])).toEqual([1, 6, 7]);
  });
});
describe('cleanBrief', () => {
  it('filters invented facts and non-verbatim step notes', () => {
    const b = cleanBrief({ role_type: 'Internship', summary: 'A research internship.', do: ['Design experiments', 'Apply via OPT'], need: [],
      details: [{ label: 'Pay', value: '$30/hr' }, { label: 'Length', value: 'At least 12 weeks' }],
      apply: [{ step: 'Submit the form', note: 'We sponsor visas to help exceptional talent join our team' }, { step: 'Upload resume', note: 'made-up notice' }] }, SRC);
    expect(b.role_type).toBe('internship');
    expect(b.do).toEqual(['Design experiments']);
    expect(b.details).toEqual([{ label: 'Length', value: 'At least 12 weeks' }]);
    expect(b.apply[0].note).toContain('We sponsor visas');
    expect(b.apply[1].note).toBe('');
  });
});
describe('briefFrom / handleJobBrief', () => {
  it('returns the brief plus verbatim notices', async () => {
    const r = await briefFrom(POSTING, async () => JSON.stringify({ role_type: 'internship', summary: 'Research internship in San Francisco.', do: ['Design experiments'], need: ['Graduate within a year'], notice_blocks: [6] }));
    expect(r.brief.summary).toContain('internship');
    expect(r.notices).toEqual([POSTING.blocks[6].x, POSTING.blocks[7].x]);
  });
  it('rejects bad URLs and non-GET', async () => {
    const ask = async () => '{}';
    expect((await handleJobBrief(new Request('https://c.test/api/job-brief?url=http://x'), { ANTHROPIC_API_KEY: 'k' }, new URL('https://c.test/api/job-brief?url=http://x'), ask)).status).toBe(400);
    expect((await handleJobBrief(new Request('https://c.test/api/job-brief', { method: 'POST' }), { ANTHROPIC_API_KEY: 'k' }, new URL('https://c.test/api/job-brief'), ask)).status).toBe(405);
  });
});
