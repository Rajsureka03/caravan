// Niche angle + content generation (Pass 282).
//  1. Angles: pick a theme (or a pair that shows up together), a format and an audience, with a one-line "why".
//  2. Draft: Claude when a key is configured (the prompt carries only generalized evidence), else a template draft.
//  3. Self-critique: surveillance phrasing, exact times/addresses/coordinates, placeholders, genericness, length.
//     One revision round with the issues listed; if still not clean, the draft comes back flagged for the member.
import type { UserNicheProfile, NicheTheme, Angle, ContentFormat, Draft } from './schemas.js';
import { surveillanceIssues } from './privacy.js';

const AUDIENCE: Record<ContentFormat, string> = { post: 'people in your Caravan network', guide: 'newcomers to your area', essay: 'readers who like personal, specific writing' };
const LIMIT: Record<ContentFormat, [number, number]> = { post: [140, 700], guide: [400, 1800], essay: [600, 2200] };
const where = (p: UserNicheProfile, t?: NicheTheme) => t?.areas[0] || p.contexts[0] || 'your city';
const lc = (s: string) => /^(South|Korean|Chinese|Mexican|Buford|K-pop|Football)\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);   // keep proper adjectives

export function whyLine(t: NicheTheme, t2?: NicheTheme) {
  const src = t.sources.map(s => s === 'place' ? 'the places you go' : s === 'event' ? 'the events you pick' : 'what you write about');
  const joined = src.length > 1 ? src.slice(0, -1).join(', ') + ' and ' + src.at(-1) : src[0] || 'your activity';
  return t2 ? `${t.label} and ${lc(t2.label)} keep showing up together in your Caravan activity.`
    : `${t.label} shows up in ${joined}${t.sources.length > 1 ? ', so you can write about it from real experience' : ''}.`;
}

export function suggestAngles(p: UserNicheProfile, req: { topic?: string; format?: ContentFormat } = {}): Angle[] {
  const want = (req.topic || '').toLowerCase().trim();
  let pool = p.themes.slice();
  if (want) { const m = pool.filter(t => t.label.toLowerCase().includes(want) || t.key.includes(want.replace(/\s+/g, '-'))); if (m.length) pool = m; }
  const out: Angle[] = [], fmts: ContentFormat[] = req.format ? [req.format, req.format, req.format] : ['post', 'guide', 'essay'];
  const top = pool[0];
  if (!top) return [];
  const area = where(p, top);
  const hooks: Record<ContentFormat, (t: NicheTheme, t2?: NicheTheme) => string> = {
    post: (t, t2) => t2 ? `Where ${lc(t.label)} meets ${lc(t2.label)} in ${area}` : t.kind === 'food' || t.kind === 'place' ? `The ${lc(t.label)} spots I keep going back to in ${where(p, t)}` : `How ${lc(t.label)} became my thing in ${where(p, t)}`,
    guide: (t, t2) => t2 ? `A newcomer's route through ${lc(t.label)} and ${lc(t2.label)} in ${area}` : `A newcomer's guide to ${lc(t.label)} in ${where(p, t)}`,
    essay: (t, t2) => t2 ? `What ${lc(t.label)} and ${lc(t2.label)} taught me about settling in` : `What ${lc(t.label)} taught me about making ${where(p, t)} feel like home`,
  };
  out.push({ id: 'a1', theme: top.key, format: fmts[0], hook: hooks[fmts[0]](top), audience: AUDIENCE[fmts[0]], why: whyLine(top) });
  const pair = p.pairs.find(x => x.a === top.key || x.b === top.key) || p.pairs[0];
  const t1 = pair && p.themes.find(t => t.key === pair.a), t2 = pair && p.themes.find(t => t.key === pair.b);
  if (t1 && t2 && t1.key !== t2.key) out.push({ id: 'a2', theme: t1.key, theme2: t2.key, format: fmts[1], hook: hooks[fmts[1]](t1, t2), audience: AUDIENCE[fmts[1]], why: whyLine(t1, t2) });
  const next = pool.find(t => !out.some(a => a.theme === t.key || a.theme2 === t.key)) || pool[1];
  if (next) out.push({ id: 'a' + (out.length + 1), theme: next.key, format: fmts[2], hook: hooks[fmts[2]](next), audience: AUDIENCE[fmts[2]], why: whyLine(next) });
  return out.slice(0, 3);
}

const RULES = [
  'Write as the member, in first person, warm and specific. Plain words, short sentences.',
  'Use only the themes and areas given. Do not invent places, people, prices, dates or numbers.',
  'Never mention exact times, dates, street addresses or coordinates, and never recap the member\'s movements ("I saw you…", "you went to…", "last Tuesday at 7").',
  'Never name other people. Never mention health, religion, politics, immigration or visa status, even if a theme hints at it.',
  'No hashtags unless asked, no emoji, no hype words (game-changer, hidden gem, must-try, vibes).',
];
export function buildPrompt(a: Angle, p: UserNicheProfile, extra?: string) {
  const t = p.themes.find(x => x.key === a.theme), t2 = a.theme2 ? p.themes.find(x => x.key === a.theme2) : undefined;
  const facts = [t, t2].filter(Boolean).map(x => `- ${x!.label}: ${x!.evidence.join('; ')}${x!.areas.length ? ' (areas: ' + x!.areas.join(', ') + ')' : ''}`).join('\n');
  const [lo, hi] = LIMIT[a.format];
  return { system: 'You draft short, niche, first-person content for a member of Caravan, a community app for international students and newcomers.\n' + RULES.map(r => '- ' + r).join('\n'),
    user: `Format: ${a.format} (${lo}-${hi} characters).\nAngle: ${a.hook}\nAudience: ${a.audience}\nWhat this member does (generalized):\n${facts}\nContext: ${p.contexts.join(', ') || 'none'}\n${extra ? 'Fix these problems from the last draft: ' + extra + '\n' : ''}Return a title on the first line, then the body.` };
}

export function draftTemplate(a: Angle, p: UserNicheProfile): { title: string; body: string } {
  const t = p.themes.find(x => x.key === a.theme)!, t2 = a.theme2 ? p.themes.find(x => x.key === a.theme2) : undefined, area = where(p, t);
  const L = lc(t.label), L2 = t2 ? lc(t2.label) : '';
  if (a.format === 'guide') return { title: a.hook, body: [
    `If you're new to ${area} and into ${L}${t2 ? ' and ' + L2 : ''}, here's how I'd start.`,
    `1. Start small: pick one place for ${L} and go back a few times. Regulars notice regulars.`,
    `2. Find the community events: they're the fastest way to meet people who care about the same thing.`,
    t2 ? `3. Pair it with ${L2}. The two overlap more than you'd think, and you'll meet the same faces at both.` : `3. Ask in Caravan threads. Someone has already done the legwork and is happy to share it.`,
    `4. Bring a friend the second time. It turns a habit into a plan.`,
    `Tell me what I missed and I'll add it.`].join('\n') };
  if (a.format === 'essay') return { title: a.hook, body: [
    `When I got to ${area}, ${L} was the first thing that felt familiar.`,
    `It started as a habit and turned into a way of finding my people: the same tables, the same conversations, the same small rituals${t2 ? ', and before long ' + L2 + ' became part of it too' : ''}.`,
    `What I've learned is that home isn't one place. It's the handful of things you keep coming back to, and the people who keep showing up for them.`,
    `If you're new here, find your version of that. It doesn't have to be big. It just has to be yours.`].join('\n\n') };
  return { title: a.hook, body: t2
    ? `${t.label} and ${L2} keep overlapping for me in ${area}. Same crowd, same energy, and every time I learn something new. If you're into either, come along next time.`
    : `${t.label} has quietly become my thing in ${area}. A few spots I keep going back to, a few events I never skip, and a lot of good conversations. If you're new and into it too, say hi.` };
}

export function critique(d: { title: string; body: string }, a: Angle, p: UserNicheProfile): { ok: boolean; issues: string[] } {
  const text = d.title + '\n' + d.body, issues = surveillanceIssues(text);
  const t = p.themes.find(x => x.key === a.theme);
  if (t && !text.toLowerCase().includes(t.label.toLowerCase().split(' ')[0].toLowerCase())) issues.push('does not mention the theme, so it reads generic');
  const [lo, hi] = LIMIT[a.format]; if (d.body.length < lo * 0.6) issues.push('too short for a ' + a.format); if (d.body.length > hi * 1.2) issues.push('too long for a ' + a.format);
  if (/#\w/.test(text)) issues.push('has hashtags');
  if (/\b(game[- ]changer|hidden gem|must[- ]try|vibes)\b/i.test(text)) issues.push('uses hype words');
  if (/\b(visa|opt|cpt|h-?1b|clinic|church|mosque|temple)\b/i.test(text) && !p.settings.allow_sensitive_topics) issues.push('touches a sensitive topic');
  return { ok: !issues.length, issues };
}

export type ModelCall = (system: string, user: string) => Promise<string>;
export async function draft(a: Angle, p: UserNicheProfile, model?: ModelCall): Promise<Draft> {
  const why = a.why;
  if (model) {
    let extra = '';
    for (let round = 0; round < 2; round++) {
      let txt = ''; try { const pr = buildPrompt(a, p, extra); txt = await model(pr.system, pr.user); } catch { break; }
      const [title, ...rest] = txt.trim().split('\n'); const d = { title: title.replace(/^#+\s*/, '').trim(), body: rest.join('\n').trim() };
      const checks = critique(d, a, p);
      if (checks.ok || round === 1) return { angle: a, ...d, why, checks, generator: 'model' };
      extra = checks.issues.join('; ');
    }
  }
  const d = draftTemplate(a, p);
  return { angle: a, ...d, why, checks: critique(d, a, p), generator: 'template' };
}

/** Claude over the Messages API (fetch is injected so tests and Workers can pass their own). */
export const anthropicModel = (apiKey: string, model = 'claude-sonnet-5-5', f: typeof fetch = fetch): ModelCall => async (system, user) => {
  const r = await f('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: 900, system, messages: [{ role: 'user', content: user }] }) });
  if (!r.ok) throw new Error('model ' + r.status);
  const d: any = await r.json(); return (d.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('').trim();
};
