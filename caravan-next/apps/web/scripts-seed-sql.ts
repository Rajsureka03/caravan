// One-off: prints the Discover part of supabase/migrations/20261216_options_discover_seed.sql from the app's Sample data
// (run with vite-node). Dec 16, 2026: /next's Compare options (lib/options) was removed, so the option rows are no longer
// generated here; the existing seed file is unchanged.
import { sampleEvents, SAMPLE_GROUPS } from './lib/discover/seed';
const q = (s: string | null | undefined) => s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`;
const j = (o: unknown) => `${q(JSON.stringify(o))}::jsonb`;
const arr = (a: string[]) => `array[${a.map(q).join(',')}]::text[]`;
const out: string[] = [];
out.push('-- Sample rows for 20261216_options_discover.sql (Dec 16, 2026). Every row is sample = true and every provider name starts');
out.push('-- with "Sample": invented, so they never pass as real companies. Generated from caravan-next');
out.push('-- lib/discover/seed.ts by apps/web/scripts-seed-sql.ts. Safe to run twice. Remove with: delete from <table> where sample;');
out.push('begin;');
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
