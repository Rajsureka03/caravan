// One-off: prints the main site's Options/Discover Sample data (prototype-v2/src.html OD_SAMPLE) from the same seeds as /next.
import { CATEGORIES, SAMPLE_OPTIONS } from './lib/options/seed';
import { DOC_LABEL, TAG_LABEL, RELATIONSHIP_LABEL } from './lib/options/types';
import { sampleEvents, SAMPLE_GROUPS } from './lib/discover/seed';
import { EVENT_KIND_LABEL } from './lib/discover/types';
import { SAMPLE_STUDENTS } from './lib/samples/social';
const now = Date.now();
const events = sampleEvents(now).map(e => { const d = new Date(e.when); const { when, ...r } = e; return { ...r, day: Math.round((+d - now) / 864e5), hour: d.getHours() }; });
const amb = SAMPLE_STUDENTS.filter(p => p.cohort === 'current' || p.cohort === 'alumni').map(({ id, name, school, program, flag, from, city, cohort, country }) => ({ id, name, school, program, flag, from, city, cohort, country }));
console.log('const OD_SAMPLE = ' + JSON.stringify({ categories: CATEGORIES.map(({ id, label }) => ({ id, label })), options: SAMPLE_OPTIONS, docs: DOC_LABEL, tags: TAG_LABEL, rel: RELATIONSHIP_LABEL, kinds: EVENT_KIND_LABEL, events, groups: SAMPLE_GROUPS, amb }) + ';');
