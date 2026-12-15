import { describe, expect, it } from 'vitest';
import { priceFilter, routeQuery, searchWords } from '../lib/router';
import { historyPart } from '../components/workspace/HistoryView';

const r = (q: string) => routeQuery(q);

describe('intent router', () => {
  it('an empty prompt is home (the Hub intent, shown as the bar alone)', () => {
    expect(r('').primaryIntent).toBe('physical_hub');
    expect(r('   ').primaryIntent).toBe('physical_hub');
  });

  it.each([
    ['free winter jacket', 'physical_hub'], ['shoes size 9', 'physical_hub'], ['desk under $40', 'physical_hub'], ['rice cooker', 'physical_hub'],
    ['cheap bike', 'physical_hub'], ['primary hub', 'physical_hub'], ['show me the hub', 'physical_hub'], ['free stuff for my dorm', 'physical_hub'],
    ['find people from India at my school', 'people'], ['study partner for CS 1332', 'people'], ['connect with Priya', 'people'], ['students who speak Tamil', 'people'],
    ['events this weekend', 'events'], ['Diwali party', 'events'], ['career fair', 'events'], ['free workshops on resumes', 'events'],
    ['I want to sell my desk', 'market'], ['want to buy a mini fridge', 'market'], ['sublease my room for spring', 'market'], ['looking for a sublet near campus', 'market'],
    ['trade my calculator for a lamp', 'market'], ['math tutoring', 'market'], ['marketplace', 'market'],
    ['show my past searches', 'history'], ['my listings', 'history'], ['what did I post last week', 'history'], ['events I registered for', 'history'], ['things I saved', 'history'],
    ['show me around', 'discover'], ['anything going on?', 'discover'], ['surprise me', 'discover'], ['check me in at the library', 'discover'],
    ['how do I get an SSN', 'ask'], ['Can I work off campus on F-1?', 'ask'], ['OPT rules', 'ask'], ['halal restaurants near campus', 'ask'], ['where is the student center', 'ask'],
  ])('%s → %s', (q, want) => { expect(r(q).primaryIntent).toBe(want); });

  it('keeps the exact text the member typed', () => { expect(r('  Free  Winter jacket ').query).toBe('Free  Winter jacket'); });

  it('reads buy vs sell vs rent vs trade', () => {
    expect(r('I want to sell my desk')).toMatchObject({ marketAction: 'sell', item: 'desk' });
    expect(r('want to buy a mini fridge')).toMatchObject({ marketAction: 'buy' });
    expect(r('I have a room to sublease')).toMatchObject({ marketAction: 'sell' });
    expect(r('room for rent near Midtown')).toMatchObject({ marketAction: 'rent' });
    expect(r('swap my monitor')).toMatchObject({ marketAction: 'trade' });
    expect(r('I offer tutoring in calculus')).toMatchObject({ primaryIntent: 'market', marketAction: 'sell' });
    expect(r('language exchange partner').marketAction).toBeUndefined();
  });

  it('names secondary intents for multi-intent prompts', () => {
    expect(r('want to buy a desk').secondaryIntents).toContain('physical_hub');
    expect(r('free desk').secondaryIntents).toContain('market');
    expect(r('find people from India').secondaryIntents).not.toContain('people');
  });

  it('says whether to empty the box, and gates history behind sign-in', () => {
    expect(r('free desk').clearInput).toBe(false);
    expect(r('events this weekend').clearInput).toBe(true);
    expect(r('my history')).toMatchObject({ requiresAuth: true, blocked: true });
    expect(routeQuery('my history', { signedIn: true })).toMatchObject({ requiresAuth: true, blocked: false });
    expect(r('random stuff').primaryIntent).toBe('discover');
    expect(r('browsing').primaryIntent).toBe('discover');
  });

  it('sends people prompts to People', () => {
    for (const q of ['people to meet online', 'alumni in data science', 'mentors from Nigeria', 'connect with classmates', 'find students like me', 'students in Boston'])
      expect(r(q).primaryIntent, q).toBe('people');
  });

  it('says when it is not sure', () => {
    expect(r('zxqv').confidence).toBe('low');
    expect(r('zxqv').primaryIntent).toBe('discover');
    expect(r('events this weekend').confidence).toBe('high');
  });

  it('pulls the search words and price out of a prompt', () => {
    expect(searchWords('show me a free winter jacket under $30 near me')).toEqual(['winter', 'jacket']);
    expect(searchWords('all items')).toEqual([]);
    expect(routeQuery('all items').primaryIntent).toBe('physical_hub');
    expect(priceFilter('free winter jacket')).toEqual({ free: true });
    expect(priceFilter('lamp under $20')).toEqual({ max: 20 });
  });

  it('opens the matching part of My history', () => {
    expect(historyPart('my listings')).toBe('listings');
    expect(historyPart('show my past searches')).toBe('searches');
    expect(historyPart('events I registered for')).toBe('events');
    expect(historyPart('my history')).toBe('all');
  });
});
