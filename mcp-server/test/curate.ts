/* Pass 416 tests: work-authorization parser, ranking, mock fixtures, and the public adapters over Caravan's own data. */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { parseWorkAuth } from '../src/curate/workauth.js';
import { recencyScore, keywordScore, terms } from '../src/curate/rank.js';
import { searchFeed, searchEvents, searchJobs, searchFood } from '../src/curate/tools.js';
import type { CurateContext } from '../src/curate/types.js';

let w = parseWorkAuth('Open to F-1 students on CPT; STEM OPT welcome.');
assert.equal(w.status, 'opt_cpt_mentioned'); assert.ok(w.supportsOpt && w.supportsCpt && w.studentFriendly);
w = parseWorkAuth('We sponsor H-1B visas.'); assert.equal(w.status, 'sponsorship_mentioned'); assert.ok(w.mentionsVisaSponsorship);
w = parseWorkAuth('We do not provide visa sponsorship. H-1B not available.'); assert.equal(w.status, 'no_sponsorship'); assert.ok(!w.mentionsVisaSponsorship);
w = parseWorkAuth('Optimize our pipeline; adopt new tools.'); assert.equal(w.status, 'unspecified', 'no OPT inside "optimize"/"adopt"');
assert.ok(parseWorkAuth('visa sponsorship available').evidenceSnippet);
w = parseWorkAuth('Work authorization in the United States is required (CPT/OPT is accepted); visa sponsorship is unavailable.');
assert.equal(w.status, 'no_sponsorship'); assert.ok(w.supportsOpt && w.supportsCpt && !w.mentionsVisaSponsorship, 'OPT/CPT accepted even without H-1B');
assert.equal(parseWorkAuth('Know your rights, including AI tools and opt out options. You can opt-in.').supportsOpt, false, 'opt out is not OPT');
assert.equal(parseWorkAuth('US citizens only. OPT candidates welcome to apply later').supportsOpt, false);
assert.equal(keywordScore(['intern'], { body: 'internal tools team' }).score, 0, 'intern does not match internal');
assert.ok(keywordScore(['intern'], { body: 'summer internship' }).score > 0);
const now = Date.parse('2026-12-13T12:00:00Z');
assert.ok(recencyScore('2026-12-13T10:00:00Z', 'feed', now).score > recencyScore('2026-12-01T10:00:00Z', 'feed', now).score);
assert.equal(recencyScore('2026-12-12T00:00:00Z', 'events', now).score, 0, 'events already over score 0');
assert.ok(keywordScore(terms('data analyst'), { title: 'Data Analyst Intern' }).score > keywordScore(terms('data analyst'), { body: 'analysts of data' }).score);

const mock: CurateContext = { mode: 'mock', env: { CURATE_ALLOW_MOCK: '1' }, fetch: (() => { throw new Error('offline'); }) as any, loadJson: async () => null, now };
const j = await searchJobs(mock, { query: 'analyst', workAuthFilters: { hideNoSponsorship: true }, limit: 10 });
assert.ok(j.every(x => x.workAuth.status !== 'no_sponsorship')); assert.ok(j[0].roleTitle.startsWith('[Example]'));
await assert.rejects(searchJobs({ ...mock, env: {} }, { query: 'x' }), /CURATE_ALLOW_MOCK/);

// public mode over the real generated data, when present (run tools/mcp_data.py first)
const root = process.env.CARAVAN_SITE || join(process.cwd(), '..', 'caravan-site', 'site'), food = join(process.cwd(), '..', 'prototype-v2');
if (existsSync(join(root, 'mcp-data', 'jobs.json'))) {
  const pub: CurateContext = { mode: 'public', env: {}, now: Date.now(), fetch: (async () => new Response('', { status: 503 })) as any,
    loadJson: async p => { const f = p.startsWith('/food-idx') ? join(food, p) : join(root, p); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; } };
  const jobs = await searchJobs(pub, { query: 'software engineer intern', workAuthFilters: { opt: true }, limit: 5 });
  console.log('jobs', jobs.length, jobs.slice(0, 2).map(x => [x.roleTitle, x.companyName, x.pills.join('|')]));
  assert.ok(jobs.every(x => x.workAuth.supportsOpt));
  const ev = await searchEvents(pub, { query: 'career', limit: 5 }); console.log('events', ev.length, ev.slice(0, 2).map(x => [x.title, x.pills.join('|')]));
  const fd = await searchFeed(pub, { query: 'OPT visa', limit: 5 }); console.log('feed', fd.length, fd.slice(0, 2).map(x => [x.titleOrCaption.slice(0, 60), x.pills.join('|')]));
  const fo: any = await searchFood(pub, { query: 'indian food in Austin', limit: 5 }); console.log('food', fo.city, fo.results.length, fo.results.slice(0, 3).map((x: any) => [x.placeName, x.pills.join('|')]));
  assert.ok(fo.results.length > 0);
}
console.log('curate tests: ok');
