import { describe, expect, it } from 'vitest';
import { queryWords, rankByText } from '@/lib/match';

describe('matching', () => {
  it('re-ranks API results by the query words, keeping the API order on ties', () => {
    expect(queryWords('find students who speak Korean')).toEqual(['speak', 'korean']);
    const items = ['Diwali night', 'Korean conversation table', 'Cricket on Sunday', 'Korean BBQ social'];
    expect(rankByText('Korean meetups', items, t => t)).toEqual(['Korean conversation table', 'Korean BBQ social', 'Diwali night', 'Cricket on Sunday']);
    expect(rankByText('the', items, t => t)).toEqual(items);
  });
});
