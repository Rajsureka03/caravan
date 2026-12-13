import { describe, expect, it } from 'vitest';
import { contentTokens, rankCategories, tokenize, type FocusSources } from '../src/focus';

const S: FocusSources = {
  restaurants: [{ id: 'r1', title: 'Desi Spice Indian Cuisine', text: 'indian curry' }, { id: 'r2', title: 'Niramish', text: 'indian vegetarian' }, { id: 'r3', title: 'Pho 24', text: 'vietnamese' }],
  events: [{ id: 'e1', title: 'Diwali night', text: 'indian student association', at: '2026-12-20' }, { id: 'e2', title: 'Career fair', text: 'jobs' }],
  jobs: [{ id: 'j1', title: 'Software Engineer Intern', meta: 'Stripe', text: 'opt cpt' }, { id: 'j2', title: 'Data analyst', meta: 'Indiana', text: '' }],
  people: [{ id: 'p1', title: 'Riya', text: 'from india indian' }],
  feed: [{ id: 'f1', title: 'Best chai in town', text: '' }],
};

describe('focus ranking', () => {
  it('tokenizes and drops stop words', () => { expect(tokenize('Find me the best Indian food!')).toEqual(['indian', 'food']); });
  it('drops category words from content matching', () => { expect(contentTokens('indian food')).toEqual(['indian']); expect(contentTokens('jobs')).toEqual(['jobs']); });
  it('auto-picks one primary and 2-3 others', () => {
    const r = rankCategories('indian food', S);
    expect(r[0]!.category).toBe('restaurants');
    expect(r.length).toBeGreaterThanOrEqual(3); expect(r.length).toBeLessThanOrEqual(4);
    expect(r.map(c => c.category)).toContain('events');
  });
  it('matches from word starts only (indian ≠ Indiana)', () => {
    const r = rankCategories('indian', S); const jobs = r.find(c => c.category === 'jobs');
    expect(jobs).toBeUndefined();
  });
  it('a named category wins even with few hits', () => { expect(rankCategories('internships', S)[0]!.category).toBe('jobs'); });
  it('fills with neighbours when nothing else matches', () => {
    const r = rankCategories('software', S); expect(r[0]!.category).toBe('jobs'); expect(r.some(c => c.nearby)).toBe(true);
  });
  it('section lock returns only that category', () => { const r = rankCategories('indian', S, { only: 'events' }); expect(r.map(c => c.category)).toEqual(['events']); });
  it('empty / one letter returns nothing', () => { expect(rankCategories('', S)).toEqual([]); expect(rankCategories('a', S)).toEqual([]); });
  it('caps preview rows at 4', () => { const many: FocusSources = { restaurants: Array.from({ length: 30 }, (_, i) => ({ id: 'x' + i, title: 'Indian ' + i, text: '' })) }; expect(rankCategories('indian', many)[0]!.top).toHaveLength(4); });
});

describe('word matching', () => {
  it('intern matches internship; indian never matches Indiana', async () => {
    const { hasWord } = await import('../src/focus');
    expect(hasWord(' summer internship program ', 'intern')).toBe(true);
    expect(hasWord(' data analyst indiana ', 'indian')).toBe(false);
  });
});
