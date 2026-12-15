import { describe, it, expect } from 'vitest';
import { intentFor } from '@/components/chat/intents';

describe('map intents', () => {
  it.each([
    ['map', { kind: 'map' }],
    ['Show me the map', { kind: 'map' }],
    ['where is Five Points station?', { kind: 'map', target: 'five points station' }],
    ['walk to Ponce City Market', { kind: 'map', target: 'ponce city market', travel: 'walk' }],
    ['walking time to Georgia Tech Library', { kind: 'map', target: 'georgia tech library', travel: 'walk' }],
    ['bus to Emory', { kind: 'map', target: 'emory', travel: 'transit' }],
    ['train to the airport', { kind: 'map', target: 'the airport', travel: 'transit' }],
    ['how do I get to Decatur', { kind: 'map', target: 'decatur', travel: 'transit' }],
    ['restaurants near me', { kind: 'map', show: 'food' }],
    ['walking time to the nearest restaurant', { kind: 'map', show: 'food', travel: 'walk' }],
    ['events near me', { kind: 'map', show: 'events' }],
    ['events matching my interests', { kind: 'map', show: 'events' }],
    ['where are my friends', { kind: 'map', show: 'circle' }],
    ['my circle on the map', { kind: 'map', show: 'circle' }],
    ['Midtown on the map', { kind: 'map', target: 'midtown' }],
  ])('%s', (q, want) => expect(intentFor(q)).toEqual(want));

  it.each([
    ['career fairs this week', 'events'],
    ['study spots near campus', 'discover'],
    ['closest MARTA station', 'discover'],
    ['I want to buy a desk', 'buy'],
    ['find people from India', 'people'],
    ['what are people up to', 'feed'],
  ])('%s stays %s', (q, kind) => expect(intentFor(q)?.kind).toBe(kind));
});
