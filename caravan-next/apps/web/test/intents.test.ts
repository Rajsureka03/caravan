import { describe, expect, it } from 'vitest';
import { intentFor, peopleWant } from '@/components/chat/intents';
import { rankPeople, shared } from '@/lib/commonality';

const k = (q: string) => intentFor(q)?.kind ?? 'search';

describe('Ask Caravan intents', () => {
  it('discover: neighborhoods, MARTA, food essentials, study spots', () => {
    expect(intentFor('closest MARTA station')).toMatchObject({ kind: 'discover', place: 'transit' });
    expect(intentFor('study spots near campus')).toMatchObject({ kind: 'discover', place: 'study' });
    expect(intentFor('where can I buy halal groceries')).toMatchObject({ kind: 'discover', place: 'food', tags: ['halal'] });
    expect(intentFor('best neighborhoods to live in')).toMatchObject({ kind: 'discover', place: 'neighborhood' });
    expect(intentFor('cheap pharmacy')).toMatchObject({ kind: 'discover', place: 'essentials', tags: ['budget'] });
  });
  it('events go to universal search', () => {
    for (const q of ['career fairs this week', 'free events tomorrow', 'events today', 'Diwali celebrations', 'Nigerian events this weekend', 'events', 'what’s happening tonight'])
      expect(k(q), q).toBe('events');
  });
  it('marketplace only for buying or selling', () => {
    expect(intentFor('I want to buy a desk')).toEqual({ kind: 'buy', item: 'desk' });
    expect(intentFor('looking to buy a used bike under $100')).toEqual({ kind: 'buy', item: 'bike' });
    expect(intentFor('order a rice cooker')).toEqual({ kind: 'buy', item: 'rice cooker' });
    expect(intentFor('sell my monitor')).toEqual({ kind: 'sell', item: 'monitor' });
    expect(intentFor("I'm selling my IKEA desk for $40")).toEqual({ kind: 'sell', item: 'ikea desk' });
    expect(intentFor('marketplace')).toEqual({ kind: 'market' });
    expect(k('desk')).toBe('search');
    expect(k('what is OPT')).toBe('search');
  });
  it('feed: check in, see what people are up to, share', () => {
    expect(intentFor('check in')).toEqual({ kind: 'feed', mode: 'share' });
    expect(intentFor('share what I’m up to')).toEqual({ kind: 'feed', mode: 'share' });
    expect(intentFor('what are people up to')).toEqual({ kind: 'feed', mode: 'everyone' });
    expect(intentFor('what are people I follow up to')).toEqual({ kind: 'feed', mode: 'following' });
    expect(intentFor('what is Priya up to')).toEqual({ kind: 'feed', mode: 'everyone', who: 'Priya' });
  });
  it('people: commonality and connecting', () => {
    expect(intentFor('connect with students from India')).toMatchObject({ kind: 'people', want: { country: 'India' } });
    expect(intentFor('find people from my home country')).toMatchObject({ kind: 'people', want: { sameCountry: true } });
    expect(intentFor('people at my school who like hiking')).toMatchObject({ kind: 'people', want: { sameSchool: true, hobby: 'hiking' } });
    expect(intentFor('find someone who speaks Tamil')).toMatchObject({ kind: 'people', want: { language: 'Tamil' } });
    expect(intentFor('find a roommate')).toMatchObject({ kind: 'people', want: { openTo: 'roommate' } });
    expect(intentFor('people with similar hobbies')).toMatchObject({ kind: 'people' });
    expect(peopleWant('Connect me with Priya')).toMatchObject({ name: 'Priya' });
  });
});

describe('commonality', () => {
  const me = { country: 'India', school: 'Georgia Tech', school_unitid: 1, major: 'CS', languages: ['English', 'Hindi'], interests: ['Hiking'], hobbies: [] };
  const a = { id: 'a', first_name: 'Asha', country: 'India', school: 'Georgia Tech', school_unitid: 1, major: 'CS', languages: ['Hindi'], interests: ['hiking'], hobbies: null };
  const b = { id: 'b', first_name: 'Ben', country: 'Brazil', school: 'Emory', school_unitid: 2, major: 'Math', languages: ['Portuguese'], interests: [], hobbies: ['Hiking'] };
  it('names only shared profile facts', () => {
    expect(shared(me, a)).toEqual(['From India', 'Georgia Tech', 'CS', 'Speaks Hindi', 'Hiking']);
    expect(shared(me, b)).toEqual(['Hiking']);
  });
  it('filters by the question, most in common first', () => {
    expect(rankPeople([b, a], me, {}).map(r => r.m.id)).toEqual(['a', 'b']);
    expect(rankPeople([b, a], me, { sameCountry: true }).map(r => r.m.id)).toEqual(['a']);
    expect(rankPeople([b, a], me, { hobby: 'hiking' }).map(r => r.m.id)).toEqual(['a', 'b']);
    expect(rankPeople([b, a], me, { country: 'Brazil' }).map(r => r.m.id)).toEqual(['b']);
  });
});
