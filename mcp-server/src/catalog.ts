// Candidates for recommendations: Caravan's own job and event data (the same files the app is built from).
// Production can swap this for the Supabase jobsets / feed_items tables; the engine only needs Candidate[].
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Features } from './store.js';

export type Candidate = { type: 'job' | 'event' | 'person'; id: string; title: string; subtitle: string; url?: string; when?: string;
  features: Features; sponsorship?: 'says' | 'history' | 'none' };

const key = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };

export function loadCatalog(dir: string | undefined, city?: string): Candidate[] {
  if (!dir) return [];
  const out: Candidate[] = [];
  const dataPath = join(dir, 'data.json'), evPath = join(dir, 'events.json');
  if (existsSync(dataPath)) {
    const d = JSON.parse(readFileSync(dataPath, 'utf8')) as { jobs?: any[] };
    for (const j of d.jobs || []) {
      out.push({ type: 'job', id: key(String(j.company) + '|' + String(j.title) + '|' + String(j.loc || '')), title: j.title, subtitle: [j.company, j.loc, j.type].filter(Boolean).join(' · '),
        url: j.apply_url, when: j.posted, sponsorship: j.ev === 'says' ? 'says' : j.filings > 0 ? 'history' : 'none',
        features: { company: j.company, cat: j.cat, format: j.workplace, city: j.loc, role: j.type, tags: [j.cat, j.type, j.workplace].filter(Boolean).map((t: string) => t.toLowerCase()) } });
    }
  }
  if (existsSync(evPath)) {
    const e = JSON.parse(readFileSync(evPath, 'utf8')) as { cities?: Record<string, { ev?: Record<string, any[]> }> };
    for (const [c, v] of Object.entries(e.cities || {})) {
      if (city && c !== city) continue;
      const seen = new Set<string>();
      for (const list of Object.values(v.ev || {})) for (const x of list || []) {
        if (!x || seen.has(x.id)) continue; seen.add(x.id);
        if (x.start && Date.parse(x.start) < Date.now()) continue;
        out.push({ type: 'event', id: String(x.id), title: x.title, subtitle: [x.start ? new Date(x.start).toDateString() : '', x.host].filter(Boolean).join(' · '),
          url: x.url, when: x.start, features: { tags: (x.tags || []).map((t: string) => t.toLowerCase()), format: x.online ? 'online' : 'in person', city: c } });
      }
    }
  }
  return out;
}
