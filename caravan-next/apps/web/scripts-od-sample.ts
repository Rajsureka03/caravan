// One-off: prints the main site's Discover Sample data (prototype-v2/src.html OD_SAMPLE) from the same seeds as /next.
// Dec 16, 2026: /next's Compare options (lib/options) was removed, so its categories/options are no longer printed here;
// prototype-v2 keeps the copy it already has.
import { sampleEvents, SAMPLE_GROUPS } from './lib/discover/seed';
import { EVENT_KIND_LABEL } from './lib/discover/types';
import { SAMPLE_STUDENTS } from './lib/samples/social';
const now = Date.now();
const events = sampleEvents(now).map(e => { const d = new Date(e.when); const { when, ...r } = e; return { ...r, day: Math.round((+d - now) / 864e5), hour: d.getHours() }; });
const amb = SAMPLE_STUDENTS.filter(p => p.cohort === 'current' || p.cohort === 'alumni').map(({ id, name, school, program, flag, from, city, cohort, country }: (typeof SAMPLE_STUDENTS)[number]) => ({ id, name, school, program, flag, from, city, cohort, country }));
console.log('const OD_SAMPLE = ' + JSON.stringify({ kinds: EVENT_KIND_LABEL, events, groups: SAMPLE_GROUPS, amb }) + ';');
