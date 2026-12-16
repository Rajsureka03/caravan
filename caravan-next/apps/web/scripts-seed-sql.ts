// One-off: prints supabase/migrations/20261216_options_discover_seed.sql from the app's Sample data (run with vite-node).
import { CATEGORIES, SAMPLE_OPTIONS } from './lib/options/seed';
import { sampleEvents, SAMPLE_GROUPS } from './lib/discover/seed';
const q = (s: string | null | undefined) => s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`;
const j = (o: unknown) => `${q(JSON.stringify(o))}::jsonb`;
const arr = (a: string[]) => `array[${a.map(q).join(',')}]::text[]`;
const out: string[] = [];
out.push('-- Sample rows for 20261216_options_discover.sql (Dec 16, 2026). Every row is sample = true and every provider name starts');
out.push('-- with "Sample": invented, so they never pass as real companies. Generated from caravan-next lib/options/seed.ts and');
out.push('-- lib/discover/seed.ts by apps/web/scripts-seed-sql.ts. Safe to run twice. Remove with: delete from <table> where sample;');
out.push('begin;');
CATEGORIES.forEach((c, i) => out.push(`insert into public.option_categories (id, label, sort) values (${q(c.id)}, ${q(c.label)}, ${(i + 1) * 10}) on conflict (id) do update set label = excluded.label, sort = excluded.sort;`));
for (const o of SAMPLE_OPTIONS) {
  out.push(`insert into public.market_options (id, category, provider, summary, cost, eligibility, documents, tags, disclosure, sample) values (${q(o.id)}, ${q(o.category)}, ${q(o.provider)}, ${q(o.summary)}, ${j(o.cost)}, ${j(o.eligibility)}, ${arr(o.documents)}, ${arr(o.tags)}, ${j(o.disclosure)}, true)
  on conflict (id) do update set category = excluded.category, provider = excluded.provider, summary = excluded.summary, cost = excluded.cost, eligibility = excluded.eligibility, documents = excluded.documents, tags = excluded.tags, disclosure = excluded.disclosure, sample = true, updated_at = now();`);
  o.reviews.highlights.forEach(h => out.push(`insert into public.option_reviews (option_id, rating, body, major, home_country, term, verified, sample, status)
  select ${q(o.id)}, ${Math.round(o.reviews.rating ?? 4)}, ${q(h.text)}, ${q(h.major)}, ${q(h.home_country)}, ${q(h.term)}, false, true, 'live'
  where not exists (select 1 from public.option_reviews where option_id = ${q(o.id)} and sample and body = ${q(h.text)});`));
}
const now = Date.now();
for (const e of sampleEvents(now)) {
  const days = Math.round((Date.parse(e.when) - now) / 864e5), hour = new Date(e.when).getHours();
  out.push(`insert into public.discover_events (id, title, kind, metro, place, starts_at, going, stages, countries, interests, sample) values ('sample-${e.id}', ${q(e.title)}, ${q(e.kind)}, ${q(e.city)}, ${q(e.where)}, date_trunc('day', now()) + interval '${days} days ${hour} hours', ${e.going}, ${arr(e.stages)}, ${arr(e.countries)}, ${arr(e.interests)}, true)
  on conflict (id) do update set title = excluded.title, kind = excluded.kind, metro = excluded.metro, place = excluded.place, starts_at = excluded.starts_at, going = excluded.going, stages = excluded.stages, countries = excluded.countries, interests = excluded.interests, sample = true;`);
}
for (const g of SAMPLE_GROUPS) out.push(`insert into public.discover_groups (id, name, blurb, members, metro, countries, interests, stages, sample) values ('sample-${g.id}', ${q(g.name)}, ${q(g.blurb)}, ${g.members}, ${q(g.city)}, ${arr(g.countries)}, ${arr(g.interests)}, ${arr(g.stages)}, true)
  on conflict (id) do update set name = excluded.name, blurb = excluded.blurb, members = excluded.members, metro = excluded.metro, countries = excluded.countries, interests = excluded.interests, stages = excluded.stages, sample = true;`);
out.push('commit;');
console.log(out.join('\n'));
