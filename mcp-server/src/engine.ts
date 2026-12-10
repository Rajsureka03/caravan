// Recommendation engine: explicit tags (cold start) → learned, decayed weights (warm) → score, explain, diversify, cap.
import type { Candidate } from './catalog.js';
import type { Profile, Recommendation, Settings } from './store.js';

export type Scored = { c: Candidate; score: number; reasons: string[] };

const label = (k: string) => k.replace(/^(tag|cat|company|format|archetype):/, '');

export function score(profile: Profile, cands: Candidate[], o: { savedIds?: Set<string>; dismissedIds?: Set<string>; needSponsor?: boolean } = {}): Scored[] {
  const W: Record<string, number> = { ...profile.learned };
  // explicit tags count as a steady 2.0 (primary 3.0) so a new member gets sensible picks before any behaviour exists
  for (const t of profile.explicit) W['tag:' + t.tag.toLowerCase()] = (W['tag:' + t.tag.toLowerCase()] || 0) + (t.primary ? 3 : 2) * Math.max(1, t.weight || 1);
  const warm = profile.signals_90d >= 15, empty = !Object.keys(W).length;
  const out: Scored[] = [];
  if (empty) {   // brand-new member, no interests picked yet: soonest events this week and fresh jobs, said plainly
    for (const c of cands) {
      if (o.dismissedIds?.has(c.id) || !c.when) continue; const days = (Date.parse(c.when) - Date.now()) / 864e5;
      if (c.type === 'event' && days >= 0 && days <= 7) out.push({ c, score: Math.round((8 - days) * 10) / 100, reasons: ['Happening this week', 'pick a few interests for better matches'] });
      if (c.type === 'job' && days > -7 && days <= 0) out.push({ c, score: Math.round((8 + days) * 10) / 100 * (o.needSponsor && c.sponsorship === 'says' ? 1.25 : 1), reasons: ['Posted this week', 'pick a few interests for better matches'] });
    }
    return out.sort((a, b) => b.score - a.score);
  }
  for (const c of cands) {
    if (o.dismissedIds?.has(c.id)) continue;
    const keys = [...(c.features.tags || []).map(t => 'tag:' + t), ...(['company', 'cat', 'format', 'archetype'] as const).filter(k => c.features[k]).map(k => k + ':' + String(c.features[k]).toLowerCase())];
    let s = 0; const hits: [string, number][] = [];
    for (const k of new Set(keys)) { const w = W[k] || 0; if (w) { s += w; hits.push([k, w]); } }
    if (s <= 0) continue;
    if (c.type === 'job' && o.needSponsor) { if (c.sponsorship === 'says') s *= 1.25; else if (c.sponsorship === 'none') s *= 0.6; }
    if (c.when) { const days = (Date.parse(c.when) - Date.now()) / 864e5; if (c.type === 'event' && days >= 0 && days <= 7) s *= 1.2; if (c.type === 'job' && days > -7) s *= 1.1; }
    if (o.savedIds?.has(c.id)) s *= 0.3;   // already saved: don't push it again
    hits.sort((a, b) => b[1] - a[1]);
    const reasons = hits.filter(h => h[1] > 0).slice(0, 2).map(([k]) => k.startsWith('company:') ? `you've engaged with ${label(k)} before`
      : k.startsWith('format:') ? `you tend to pick ${label(k)}` : `matches your interest in ${label(k)}`);
    if (c.type === 'job' && o.needSponsor && c.sponsorship === 'says') reasons.push('the posting says it sponsors visas');
    if (!warm) reasons.push('based on the interests you picked');
    out.push({ c, score: Math.round(s * 100) / 100, reasons });
  }
  return out.sort((a, b) => b.score - a.score);
}

// Diversity + anti-spam: at most 2 per company / category, nothing surfaced in the last 14 days, a daily cap.
export function pick(scored: Scored[], recent: Recommendation[], settings: Settings, perType = 3): Scored[] {
  const shownRecently = new Set(recent.map(r => r.entity_type + ':' + r.entity_id));
  const today = recent.filter(r => Date.now() - Date.parse(r.surfaced_at) < 864e5).length;
  const budget = Math.max(0, settings.max_nudges_per_day * 3 - today);   // up to 3 items per nudge
  const perKey: Record<string, number> = {}, perT: Record<string, number> = {}, out: Scored[] = [];
  for (const s of scored) {
    if (out.length >= budget) break;
    if (shownRecently.has(s.c.type + ':' + s.c.id)) continue;
    if ((perT[s.c.type] || 0) >= perType) continue;
    const k = s.c.type + ':' + (s.c.features.company || s.c.features.cat || s.c.features.tags?.[0] || '');
    if ((perKey[k] || 0) >= 2) continue;
    perKey[k] = (perKey[k] || 0) + 1; perT[s.c.type] = (perT[s.c.type] || 0) + 1; out.push(s);
  }
  return out;
}

export function nudgesAllowed(s: Settings, now = new Date()): { ok: boolean; why?: string } {
  if (s.nudges_muted) return { ok: false, why: 'muted' };
  if (s.mute_until && Date.parse(s.mute_until) > now.getTime()) return { ok: false, why: 'muted_until ' + s.mute_until };
  const h = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: s.tz }).format(now));
  const quiet = s.quiet_start > s.quiet_end ? (h >= s.quiet_start || h < s.quiet_end) : (h >= s.quiet_start && h < s.quiet_end);
  return quiet ? { ok: false, why: 'quiet_hours' } : { ok: true };
}

// A connection note LinkedIn will accept as written: short, specific, honest about where they met.
export function draftNote(t: { first_name: string; your_name: string; hook?: string; job?: string; company?: string; event?: string; shared?: string }, limit = 200): string {
  const parts = [`Hi ${t.first_name},`];
  if (t.event) parts.push(`I saw you're going to ${t.event} too.`);
  else if (t.job && t.company) parts.push(`I'm applying for the ${t.job} role at ${t.company} and would value your perspective.`);
  else if (t.company) parts.push(`I'm interested in ${t.company} and would value your perspective.`);
  if (t.shared) parts.push(`We're both ${t.shared}.`);
  if (t.hook) parts.push(t.hook);
  parts.push(`Thanks, ${t.your_name}`);
  let s = parts.join(' ');
  while (s.length > limit && parts.length > 3) { parts.splice(parts.length - 2, 1); s = parts.join(' '); }
  return s.length > limit ? s.slice(0, limit - 1) + '…' : s;
}
