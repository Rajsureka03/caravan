import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { eduDomain } from '../src/allowlist';
import { parse, type SchoolRow } from '../src/criteria';
import { flatten, searchEvents, type EventsFile } from '../src/events';

/** Runs against the real pipeline files when they're on this machine (skipped elsewhere). */
const ROOT = join(__dirname, '../../../../prototype-v2');
const ok = existsSync(join(ROOT, 'events.json'));
describe.skipIf(!ok)('real pipeline data', () => {
  const ev = ok ? JSON.parse(readFileSync(join(ROOT, 'events.json'), 'utf8')) as EventsFile : null!;
  const schools = ok ? (JSON.parse(readFileSync(join(ROOT, 'schools.json'), 'utf8')) as { s: SchoolRow[] }).s : [];
  const all = ok ? flatten(ev) : [];
  const now = new Date(ev ? Date.parse(ev.generated) : 0);
  const run = (q: string) => searchEvents(all, parse(q, { now, tzOffset: -300, schools, cityKeys: Object.keys(ev.cities), eduDomain }), now, ev.generated);
  it('finds real events and every result is upcoming with honest fields', () => {
    for (const q of ['events at Georgia Tech this weekend', 'free cultural events in Atlanta', 'career fair', 'Diwali', 'language exchange in New York']) {
      const r = run(q);
      console.log(q, '→', r.exact.length, 'exact,', r.related.length, 'related', r.exact.slice(0, 2).map(e => `${e.title} | ${e.start} | ${e.venue} | ${e.cost}`));
      for (const e of [...r.exact, ...r.related]) {
        expect(Date.parse(e.start)).toBeGreaterThan(now.getTime() - 3_600_000);
        expect(e.venue.length).toBeGreaterThan(0);
        expect(e.cost.length).toBeGreaterThan(0);
      }
    }
    expect(run('events at Georgia Tech this weekend').exact.every(e => e.school === 'Georgia Institute of Technology')).toBe(true);
    expect(run('free cultural events in Atlanta').exact.every(e => e.cost === 'Free' && e.city === 'Atlanta, GA')).toBe(true);
  });
});
