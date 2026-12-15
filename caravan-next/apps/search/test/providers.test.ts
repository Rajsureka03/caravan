import { describe, it, expect, beforeEach } from 'vitest';
import { liveEvents, fromEventbrite, resetLive, toCaravanCities } from '../src/providers';
import { searchEvents } from '../src/events';

const eb = (id: string, over: Record<string, unknown> = {}) => ({
  id, name: { text: 'Career Fair ' + id }, summary: 'Meet employers', url: 'https://www.eventbrite.com/e/' + id,
  start: { utc: '2026-12-17T18:00:00Z' }, end: { utc: '2026-12-17T21:00:00Z' }, is_free: true, online_event: false, status: 'live',
  venue: { name: 'Hall', address: { city: 'Atlanta', region: 'GA', localized_address_display: '1 Main St' } }, organizer: { name: 'GT Career Center' }, ...over,
});
const mk = (routes: Record<string, () => Response>) => async (u: string) => {
  const k = Object.keys(routes).find(p => u.includes(p)); return k ? routes[k]!() : new Response('{}', { status: 404 });
};
const ok = (j: unknown) => () => new Response(JSON.stringify(j), { status: 200 });

describe('event providers', () => {
  beforeEach(() => resetLive());

  it('is off without a token, and Luma/Meetup report off', async () => {
    const r = await liveEvents({}, mk({}), 0);
    expect(r.events).toEqual([]);
    expect(r.status.map(s => s.name + ':' + s.state)).toEqual(['Eventbrite:off', 'Luma:off', 'Meetup:off']);
  });

  it('a key for a slot without an adapter says not_built and never breaks', async () => {
    const r = await liveEvents({ LUMA_API_KEY: 'x' }, mk({}), 0);
    expect(r.status.find(s => s.name === 'Luma')!.state).toBe('not_built');
  });

  it('reads followed organizers, keeps only Eventbrite fields', async () => {
    const r = await liveEvents({ EVENTBRITE_TOKEN: 't', EVENTBRITE_ORG_IDS: '1,2' },
      mk({ '/organizers/1/': ok({ events: [eb('a'), eb('b', { status: 'canceled' })] }), '/organizers/2/': () => new Response('x', { status: 500 }) }), 0);
    expect(r.status[0]).toMatchObject({ name: 'Eventbrite', state: 'on', events: 1 });
    expect(r.events[0]).toMatchObject({ id: 'eb-live:a', source: 'Eventbrite', free: true, online: false, city: 'Atlanta, GA', venue: 'Hall, 1 Main St', host: 'GT Career Center' });
  });

  it('a bad token reports error, not an exception', async () => {
    const r = await liveEvents({ EVENTBRITE_TOKEN: 't', EVENTBRITE_ORG_IDS: '1' }, mk({ '/organizers/1/': () => new Response('{}', { status: 401 }) }), 0);
    expect(r.status[0]!.state).toBe('error'); expect(r.events).toEqual([]);
  });

  it('missing fields stay missing (no invented venue or price)', () => {
    const e = fromEventbrite({ id: 'z', name: { text: 'Mixer' }, start: { utc: '2026-12-20T00:00:00Z' } })!;
    expect(e).toMatchObject({ venue: null, free: null, online: null, host: null, city: '' });
    expect(fromEventbrite({ id: 'y', name: { text: '' }, start: { utc: 'x' } })).toBeNull();
  });

  it('live events flow through the normal search filters', async () => {
    const r = await liveEvents({ EVENTBRITE_TOKEN: 't', EVENTBRITE_ORG_IDS: '1' }, mk({ '/organizers/1/': ok({ events: [eb('a')] }) }), 0);
    const res = searchEvents(r.events, { terms: ['career'], hard: { free: true } } as never, new Date('2026-12-15T12:00:00Z'), 'now');
    expect(res.exact.map(h => [h.title, h.cost, h.sources[0]!.name])).toEqual([['Career Fair a', 'Free', 'Eventbrite']]);
  });

  it('suburbs join the nearest Caravan city within 30 miles, far places keep their own', () => {
    const base = fromEventbrite(eb('n', { venue: { name: 'Hall', latitude: '42.337', longitude: '-71.209', address: { city: 'Newton', region: 'MA' } } }) as never)!;
    const far = { ...base, id: 'far', city: 'Nowhere, KS', ll: [38.5, -98.0] as [number, number] };
    const out = toCaravanCities([base, far], { 'Boston, MA': [42.3601, -71.0589], 'Atlanta, GA': [33.749, -84.388] });
    expect(out.map(e => e.city)).toEqual(['Boston, MA', 'Nowhere, KS']);
  });
});
