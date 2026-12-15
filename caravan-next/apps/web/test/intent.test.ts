import { describe, expect, it } from 'vitest';
import { classify, extractEntities } from '@/lib/intent';
import { buildClaudeRequest, classifyRemote, INTENT_JSON_SCHEMA, parseIntent } from '@/lib/intent-llm';
import { rankGroups, rankListings, rankPeers } from '@/lib/match';

const P = { campus: 'Georgia Tech', city: 'Atlanta', region: 'us' as const };
const c = (q: string) => classify(q, P);

describe('intent classifier', () => {
  it.each([
    ['concerts this weekend in Atlanta', 'events'],
    ['cheap desk under $50', 'marketplace'],
    ['sublet near campus for spring', 'marketplace'],
    ['what are people saying about housing', 'feed'],
    ['find a mentor in data science', 'people'],
    ['Indian students association', 'groups'],
    ['cs study group at Georgia Tech', 'groups'],
  ])('%s → %s', (q, cat) => expect(c(q).primary_category).toBe(cat));

  it('is deterministic and returns the full payload shape', () => {
    const a = c('students from Nigeria in Atlanta'), b = c('students from Nigeria in Atlanta');
    expect(a).toEqual(b);
    expect(Object.keys(a)).toEqual(expect.arrayContaining(['primary_category', 'secondary_categories', 'extracted_entities', 'location_scope', 'is_international_student_query', 'suggested_followups']));
    expect(a.confidence).toBeGreaterThan(0.5);
  });

  it('extracts student and global filters', () => {
    expect(extractEntities('students from Nigeria in Atlanta')).toMatchObject({ home_country: 'Nigeria', location: 'Atlanta' });
    expect(extractEntities('someone who speaks Korean')).toEqual({ language: 'Korean' });
    expect(extractEntities('meet exchange students in Berlin')).toMatchObject({ location: 'Berlin', host_country: 'Germany', study_status: 'Exchange' });
    expect(extractEntities('cheap desk under $50')).toMatchObject({ item: 'desk', price_max: 50 });
    expect(extractEntities('language exchange partner Spanish').study_status).toBeUndefined();
  });

  it('scopes location: explicit, near me, or the member’s campus; U.S. or abroad', () => {
    expect(c('study abroad students in London').location_scope).toEqual({ source: 'explicit', place: 'London', region: 'abroad' });
    expect(c('Diwali events near me').location_scope.source).toBe('near_me');
    expect(c('free events tonight').location_scope).toMatchObject({ source: 'profile', region: 'us' });
  });

  it('flags international-student queries and pairs people with groups', () => {
    const i = c('meet exchange students in Berlin');
    expect(i.is_international_student_query).toBe(true);
    expect(i.primary_category).toBe('people');
    expect(i.secondary_categories).toContain('groups');
    expect(c('sell my bike').is_international_student_query).toBe(false);
  });

  it('blends instead of showing nothing when a query names no category', () => {
    const i = c('hello');
    expect(i.ambiguous).toBe(true);
    expect([i.primary_category, ...i.secondary_categories]).toHaveLength(3);
  });

  it('suggests follow-ups built from the query', () => {
    expect(c('students from Nigeria in Atlanta').suggested_followups).toContain('Groups for students from Nigeria in Atlanta');
  });
});

describe('matching', () => {
  it('connects international students in the U.S. and abroad', () => {
    expect(rankPeers(c('students from Nigeria in Atlanta')).map(h => h.item.name)).toEqual(['Chiamaka']);
    expect(rankPeers(c('alumni network in Singapore'))[0]!.item).toMatchObject({ name: 'Wei', region: 'abroad' });
    const ko = rankPeers(c('someone who speaks Korean')).slice(0, 2);
    expect(ko.every(h => h.reasons.includes('Speaks Korean'))).toBe(true);
  });
  it('ranks listings by item and price, and groups by home country', () => {
    const l = rankListings(c('cheap desk under $50'));
    expect(l[0]!.item.title).toMatch(/Desk/);
    expect(l.every(h => h.item.price <= 50)).toBe(true);
    expect(rankGroups(c('clubs for Brazilian students'))[0]!.item.name).toBe('Brazilian students network');
  });
});

describe('LLM classifier contract', () => {
  it('builds a structured-output request and validates what comes back', () => {
    const body = buildClaudeRequest('find Korean speakers', P);
    expect(body.model).toBe('claude-opus-5-5');
    expect(body.output_config.format.schema).toBe(INTENT_JSON_SCHEMA);
    const ok = parseIntent({ ...c('find Korean speakers'), confidence: 2 }, 'find Korean speakers');
    expect(ok?.confidence).toBe(1);
    expect(parseIntent({ primary_category: 'jobs' }, 'x')).toBeNull();
    expect(parseIntent('nope', 'x')).toBeNull();
  });
  it('falls back to the on-device classifier when no remote is set', async () => {
    expect(await classifyRemote('sell my bike', P)).toEqual(c('sell my bike'));
  });
});
