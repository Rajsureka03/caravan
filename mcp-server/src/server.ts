// Caravan Agent MCP server: tools + resources over one member's Store.
// Nothing here sends anything to LinkedIn. Outreach is drafted and staged; the member opens LinkedIn, pastes or reviews the
// note and presses Send themselves, then confirms with log_outreach_status (which enforces their daily cap).
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { Store, Features } from './store.js';
import { loadCatalog, type Candidate } from './catalog.js';
import { score, pick, nudgesAllowed, draftNote } from './engine.js';
import { registerCurateTools } from './curate/tools.js';
import type { CurateContext } from './curate/types.js';
import { profileFrom, suggestAngles, draft as nicheDraft, type ModelCall, type NicheSettings, type UserNicheProfile } from './niche/index.js';

const feat = z.object({ tags: z.array(z.string().max(40)).max(12).optional(), company: z.string().max(200).optional(), cat: z.string().max(80).optional(),
  format: z.string().max(40).optional(), city: z.string().max(80).optional(), archetype: z.string().max(60).optional(), role: z.string().max(80).optional() }).default({});
const json = (v: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(v, null, 2) }], structuredContent: v as Record<string, unknown> });
const fail = (msg: string) => ({ content: [{ type: 'text' as const, text: msg }], isError: true });
const isoOk = (s: string) => !Number.isNaN(Date.parse(s));

export type ServerOpts = { store: Store; catalogDir?: string; city?: string; memberName?: string; needSponsor?: boolean; catalog?: Candidate[]; nicheModel?: ModelCall; curate?: CurateContext };

export function buildServer(o: ServerOpts): McpServer {
  const { store } = o;
  const server = new McpServer({ name: 'caravan-agent', version: '0.1.0' },
    { instructions: 'Caravan memory and tools for one signed-in member. Never claim a LinkedIn message was sent unless log_outreach_status recorded confirmed_sent. Explain every recommendation with its rationale.' });
  let catalog: Candidate[] | null = o.catalog ?? null;
  const cat = () => (catalog ??= loadCatalog(o.catalogDir, o.city));

  // ---------- outreach ----------
  server.registerTool('prepare_outreach', {
    title: 'Draft and stage outreach',
    description: 'Drafts a short, personal connection note for a person tied to a job or event the member picked in Caravan, saves it as an outreach item, and returns everything the app needs to open the outreach drawer pre-filled (no copy-paste). It does not send anything.',
    inputSchema: {
      entity_type: z.enum(['job', 'event', 'person']), entity_id: z.string().min(1).max(200),
      target_name: z.string().min(1).max(120), target_position: z.string().max(200).optional(), company: z.string().max(200).optional(),
      role_title: z.string().max(300).optional(), event_title: z.string().max(200).optional(), target_url: z.string().url().max(500).optional(),
      shared: z.string().max(80).optional().describe('Something real they share, e.g. "Georgia Tech alumni"'),
      hook: z.string().max(160).optional(), channel: z.enum(['linkedin', 'caravan', 'email']).default('linkedin'),
      draft: z.string().max(1000).optional().describe('Use this text instead of the template (e.g. written by the agent)'),
      follow_up_days: z.number().int().min(1).max(30).default(5),
      note_type: z.enum(['invite', 'message']).default('invite').describe('invite: a LinkedIn connection note (kept to 200 characters); message: to an existing connection') },
  }, async (a) => {
    const limit = a.channel === 'linkedin' && a.note_type === 'invite' ? 200 : 1000;
    const draft = (a.draft ?? draftNote({ first_name: a.target_name.split(/\s+/)[0], your_name: o.memberName || 'me', hook: a.hook, job: a.role_title,
      company: a.company, event: a.event_title, shared: a.shared }, limit)).trim();
    if (draft.length > limit) return fail(`Draft is ${draft.length} characters; ${limit === 200 ? 'LinkedIn invitation notes are' : 'messages are'} kept to ${limit}. Shorten it.`);
    const item = await store.saveOutreach({ entity_type: a.entity_type, entity_id: a.entity_id, channel: a.channel, target_name: a.target_name,
      target_position: a.target_position ?? null, company: a.company ?? null, role_title: a.role_title ?? null, target_url: a.target_url ?? null,
      context: { event_title: a.event_title, shared: a.shared, hook: a.hook }, draft, follow_up_at: new Date(Date.now() + a.follow_up_days * 864e5).toISOString() });
    await store.addSignal({ kind: 'draft', entity_type: a.entity_type === 'person' ? 'person' : a.entity_type, entity_id: a.entity_id,
      features: { company: a.company, archetype: a.target_position ? a.target_position.toLowerCase().split(/[,(]/)[0].trim() : undefined } });
    await store.stageDispatch(item.id, 'staged');
    return json({ outreach: item, ui: { action: 'open_outreach_drawer', outreach_id: item.id, prefill: { to: a.target_name, note: draft, chars: draft.length, limit },
      next_steps: a.channel === 'linkedin' ? ['Open their LinkedIn profile (target_url) — Caravan copies the note', 'On LinkedIn: Connect → Add a note → paste → Send (your click)', 'Back in Caravan: tap "I sent it"'] : ['Review and send in Caravan'] } });
  });

  server.registerTool('log_outreach_status', {
    title: 'Record what happened to an outreach item',
    description: 'Records the member\'s own action on an outreach item: opened (LinkedIn opened, note copied), confirmed_sent (member says they pressed Send), replied, no_reply. confirmed_sent enforces the member\'s daily LinkedIn cap and schedules a follow-up reminder.',
    inputSchema: { outreach_id: z.string().min(1), action: z.enum(['opened', 'copied', 'confirmed_sent', 'replied', 'no_reply']) },
  }, async ({ outreach_id, action }) => {
    const o2 = await store.getOutreach(outreach_id); if (!o2) return fail('No outreach item with that id.');
    const r = await store.stageDispatch(outreach_id, action);
    if (!r.ok) return json({ ok: false, reason: r.reason, message: `You've hit today's limit of ${r.cap} LinkedIn invites. Caravan will keep this draft for tomorrow.` });
    if (action === 'confirmed_sent') await store.addSignal({ kind: 'send', entity_type: 'person', entity_id: o2.entity_id, features: { company: o2.company ?? undefined } });
    if (action === 'replied') await store.addSignal({ kind: 'reply', entity_type: 'person', entity_id: o2.entity_id, features: { company: o2.company ?? undefined } });
    if (action === 'no_reply') await store.addSignal({ kind: 'ignore', entity_type: 'person', entity_id: o2.entity_id, features: { company: o2.company ?? undefined } });
    return json({ ok: true, outreach: await store.getOutreach(outreach_id), daily: { used: r.used, cap: r.cap } });
  });

  // ---------- reminders ----------
  server.registerTool('create_reminder', {
    title: 'Create a reminder',
    description: 'Schedules a reminder for a job deadline/interview, an event, or an outreach follow-up. Idempotent per (kind, ref_id, due_at).',
    inputSchema: { kind: z.enum(['job', 'event', 'outreach']), ref_id: z.string().min(1).max(200), title: z.string().min(1).max(200),
      due_at: z.string().refine(isoOk, 'ISO date-time'), payload: z.record(z.unknown()).default({}), created_by: z.enum(['member', 'agent']).default('agent') },
  }, async (a) => {
    if (Date.parse(a.due_at) < Date.now() - 60e3) return fail('due_at is in the past.');
    return json({ reminder: await store.createReminder({ kind: a.kind, ref_id: a.ref_id, title: a.title, due_at: new Date(a.due_at).toISOString(), payload: a.payload, created_by: a.created_by }) });
  });

  server.registerTool('list_due_reminders', {
    title: 'List due reminders',
    description: 'Reminders due within the window (default: now + 24 h) that are still pending or snoozed, soonest first.',
    inputSchema: { within_hours: z.number().min(0).max(24 * 30).default(24), limit: z.number().int().min(1).max(100).default(20) },
  }, async ({ within_hours, limit }) => json({ reminders: await store.listReminders({ dueBefore: new Date(Date.now() + within_hours * 36e5).toISOString(), status: ['pending', 'snoozed'], limit }) }));

  server.registerTool('snooze_or_complete_reminder', {
    title: 'Snooze, complete or dismiss a reminder',
    inputSchema: { reminder_id: z.string().min(1), action: z.enum(['snooze', 'done', 'dismiss']), snooze_hours: z.number().min(0.25).max(24 * 14).default(24) },
  }, async ({ reminder_id, action, snooze_hours }) => {
    const r = await store.updateReminder(reminder_id, action === 'snooze' ? { status: 'snoozed', due_at: new Date(Date.now() + snooze_hours * 36e5).toISOString() } : { status: action === 'done' ? 'done' : 'dismissed' });
    return r ? json({ reminder: r }) : fail('No reminder with that id.');
  });

  // ---------- behaviour + interests ----------
  server.registerTool('record_user_signal', {
    title: 'Record a behaviour signal',
    description: 'Logs one thing the member did (save, dismiss, apply, RSVP, attend, skip, send…) with the item\'s features so the interest profile can learn. Ignored while learning is paused.',
    inputSchema: { kind: z.enum(['view', 'dwell', 'save', 'unsave', 'dismiss', 'apply', 'rsvp', 'attend', 'skip', 'draft', 'send', 'ignore', 'reply', 'follow', 'goal']),
      entity_type: z.enum(['job', 'event', 'person', 'company', 'place', 'listing', 'topic']), entity_id: z.string().min(1).max(200), features: feat,
      recommendation_id: z.string().optional().describe('If this acts on a recommendation, its id (records feedback)') },
  }, async (a) => {
    await store.addSignal({ kind: a.kind, entity_type: a.entity_type, entity_id: a.entity_id, features: a.features as Features });
    if (a.recommendation_id) await store.recommendationFeedback(a.recommendation_id, a.kind === 'dismiss' ? 'dismissed' : ['apply', 'rsvp', 'send', 'save'].includes(a.kind) ? 'acted' : 'up');
    return json({ ok: true, learning_paused: (await store.settings()).learning_paused });
  });

  server.registerTool('get_interest_profile', {
    title: 'Show what Caravan has learned',
    description: 'The member\'s explicit interests, learned (decayed) weights, signal count and controls. This is what the member sees in "What Caravan learned".',
    inputSchema: {}, annotations: { readOnlyHint: true },
  }, async () => json(await store.profile()));

  server.registerTool('update_interest_controls', {
    title: 'Edit interests and controls',
    description: 'Member controls: set explicit interest tags, mute or unmute nudges (optionally until a time), pause learning, set daily caps and quiet hours, or reset what was learned.',
    inputSchema: { explicit_tags: z.array(z.object({ tag: z.string().min(1).max(40), weight: z.number().int().min(1).max(5).default(1), primary: z.boolean().optional() })).max(30).optional(),
      nudges_muted: z.boolean().optional(), mute_until: z.string().refine(isoOk).nullable().optional(), learning_paused: z.boolean().optional(),
      max_nudges_per_day: z.number().int().min(0).max(10).optional(), linkedin_daily_cap: z.number().int().min(0).max(25).optional(),
      quiet_start: z.number().int().min(0).max(23).optional(), quiet_end: z.number().int().min(0).max(23).optional(),
      reset: z.enum(['signals', 'recommendations', 'all']).optional() },
  }, async (a) => {
    const { explicit_tags, reset, ...st } = a; let r: Record<string, unknown> | undefined;
    if (explicit_tags) await store.setExplicitTags(explicit_tags);
    if (Object.keys(st).length) await store.updateSettings(st);
    if (reset) r = await store.resetLearning(reset);
    return json({ ok: true, reset: r, profile: await store.profile() });
  });

  // ---------- proactive recommendations ----------
  server.registerTool('generate_proactive_recommendations', {
    title: 'Recommend jobs, events and people',
    description: 'Scores Caravan jobs and events (and optional people candidates) against the member\'s profile, applies diversity and anti-spam rules (max 2 per company/category, nothing repeated within 14 days, daily cap, mute and quiet hours) and saves what it surfaced with a plain-language reason.',
    inputSchema: { types: z.array(z.enum(['job', 'event', 'person'])).default(['job', 'event']), per_type: z.number().int().min(1).max(5).default(3),
      unprompted: z.boolean().default(true).describe('true for a background briefing (respects mute / quiet hours); false when the member asked'),
      people: z.array(z.object({ id: z.string(), name: z.string(), headline: z.string().max(200).optional(), features: feat })).max(200).optional(),
      candidates: z.array(z.object({ type: z.enum(['job', 'event']), id: z.string().max(200), title: z.string().max(300), subtitle: z.string().max(300).default(''),
        url: z.string().max(1000).optional(), when: z.string().max(40).optional(), sponsorship: z.enum(['says', 'history', 'none']).optional(), features: feat })).max(400).optional()
        .describe('Jobs and events to rank (the app sends what the member can see); defaults to the server catalog') },
  }, async (a) => {
    const st = await store.settings();
    if (a.unprompted) { const g = nudgesAllowed(st); if (!g.ok) return json({ items: [], skipped: g.why }); }
    const profile = await store.profile(), recent = await store.recentRecommendations(14);
    const dismissed = new Set(recent.filter(r => r.feedback === 'dismissed' || r.feedback === 'down').map(r => r.entity_id));
    const base: Candidate[] = a.candidates && a.candidates.length ? a.candidates.map(c => ({ ...c, features: c.features as Features })) : cat();
    const pool: Candidate[] = [...base.filter(c => a.types.includes(c.type)),
      ...(a.types.includes('person') ? (a.people || []).map(p => ({ type: 'person' as const, id: p.id, title: p.name, subtitle: p.headline || '', features: p.features as Features })) : [])];
    const chosen = pick(score(profile, pool, { dismissedIds: dismissed, needSponsor: o.needSponsor }), a.unprompted ? recent : [], st, a.per_type);
    const saved = await store.saveRecommendations(chosen.map(s => ({ entity_type: s.c.type, entity_id: s.c.id, score: s.score,
      rationale: s.reasons.join('; ').replace(/^./, m => m.toUpperCase()).slice(0, 400), features: { ...s.c.features, title: String(s.c.title || '').slice(0, 200), subtitle: String(s.c.subtitle || '').slice(0, 200) } })));   // title: Pass 275, so WhatsApp can name the picks
    return json({ items: saved.map((r, i) => ({ recommendation_id: r.id, type: r.entity_type, id: r.entity_id, title: chosen[i].c.title, subtitle: chosen[i].c.subtitle,
      url: chosen[i].c.url, score: r.score, why: r.rationale })), cold_start: profile.signals_90d < 15 });
  });

  // ---------- resources (read-only views the agent or app can pull) ----------
  server.registerResource('interest-profile', 'caravan://me/interest-profile', { title: 'What Caravan learned about me', mimeType: 'application/json' },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(await store.profile(), null, 2) }] }));
  server.registerResource('due-reminders', 'caravan://me/reminders/due', { title: 'Reminders due in the next 24 hours', mimeType: 'application/json' },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(await store.listReminders({ dueBefore: new Date(Date.now() + 864e5).toISOString(), status: ['pending', 'snoozed'] }), null, 2) }] }));
  server.registerResource('outreach-item', new ResourceTemplate('caravan://me/outreach/{id}', { list: async () => ({ resources: (await store.listOutreach(20)).map(x => ({ uri: 'caravan://me/outreach/' + x.id, name: 'Outreach to ' + x.target_name })) }) }),
    { title: 'An outreach item (draft, status, follow-up)', mimeType: 'application/json' },
    async (uri, { id }) => { const x = await store.getOutreach(String(id)); return { contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(x ?? { error: 'not_found' }, null, 2) }] }; });
  server.registerResource('recent-recommendations', 'caravan://me/recommendations/recent', { title: 'Recommendations surfaced in the last 14 days, with feedback', mimeType: 'application/json' },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(await store.recentRecommendations(14), null, 2) }] }));

  // ---------- niche content agent (Pass 282) ----------
  // Reads only the member's own places, events and threads (never messages), reduced to generalized themes; drafts are
  // returned for the member to edit. Nothing is posted.
  const nicheProfile = async (): Promise<UserNicheProfile> => profileFrom(await store.nicheSources(), await store.nicheSettings());
  const publicProfile = (p: UserNicheProfile) => ({ themes: p.themes.map(t => ({ key: t.key, label: t.label, strength: t.strength, confidence: t.confidence, sources: t.sources, evidence: t.evidence, areas: t.areas, pinned: !!t.pinned })),
    together: p.pairs.map(x => ({ a: x.a, b: x.b })), contexts: p.contexts, used: p.counts, left_out: p.dropped, settings: p.settings });
  server.registerTool('get_niche_profile', {
    title: 'What Caravan noticed (niche themes)',
    description: 'The member\'s niche themes from their own places, events and threads: each with strength, which sources back it and generalized evidence (no times or addresses). Includes their controls.',
    inputSchema: {}, annotations: { readOnlyHint: true },
  }, async () => json(publicProfile(await nicheProfile())));
  server.registerTool('update_niche_controls', {
    title: 'Edit niche themes and sources',
    description: 'Turn sources on or off, change location detail, pause, pin, hide, unhide or rename themes, or reset all niche controls. Takes effect on the next profile.',
    inputSchema: { sources: z.object({ places: z.boolean().optional(), events: z.boolean().optional(), threads: z.boolean().optional() }).optional(),
      granularity: z.enum(['city', 'neighborhood', 'place']).optional(), paused: z.boolean().optional(), allow_sensitive_topics: z.boolean().optional(),
      pin: z.array(z.string().max(60)).max(10).optional(), unpin: z.array(z.string().max(60)).max(10).optional(), hide: z.array(z.string().max(60)).max(20).optional(),
      unhide: z.array(z.string().max(60)).max(20).optional(), rename: z.record(z.string().max(60), z.string().min(1).max(40)).optional(), reset: z.boolean().optional() },
  }, async a => {
    const cur = await store.nicheSettings();
    if (a.reset) return json(await store.saveNicheSettings({ sources: { places: true, events: true, threads: true }, granularity: 'neighborhood', paused: false, pinned: [], hidden: [], renamed: {}, allow_sensitive_topics: false }));
    const p: Partial<NicheSettings> = {};
    if (a.sources) p.sources = { ...cur.sources, ...a.sources };
    if (a.granularity) p.granularity = a.granularity; if (a.paused != null) p.paused = a.paused; if (a.allow_sensitive_topics != null) p.allow_sensitive_topics = a.allow_sensitive_topics;
    if (a.pin || a.unpin) p.pinned = [...new Set([...cur.pinned, ...(a.pin || [])])].filter(k => !(a.unpin || []).includes(k));
    if (a.hide || a.unhide) p.hidden = [...new Set([...cur.hidden, ...(a.hide || [])])].filter(k => !(a.unhide || []).includes(k));
    if (a.rename) p.renamed = a.rename;
    return json(await store.saveNicheSettings(p));
  });
  server.registerTool('suggest_niche_angles', {
    title: 'Suggest niche angles',
    description: 'Up to three angles (a hook, a format, an audience and a one-line why) built from the member\'s strongest themes, favouring themes backed by more than one source.',
    inputSchema: { topic: z.string().max(80).optional(), format: z.enum(['post', 'guide', 'essay']).optional() }, annotations: { readOnlyHint: true },
  }, async a => { const p = await nicheProfile(); const angles = suggestAngles(p, a);
    return angles.length ? json({ angles }) : json({ angles: [], note: p.settings.paused ? 'Niche learning is paused.' : 'Not enough activity yet. Check in, RSVP or post a thread and try again.' }); });
  server.registerTool('draft_niche_content', {
    title: 'Draft niche content',
    description: 'Drafts a post, guide or micro-essay for one angle (from suggest_niche_angles, or a theme key + format) and returns it with why this angle and the self-check result. The member edits and posts it themselves.',
    inputSchema: { angle_id: z.string().max(10).optional(), theme: z.string().max(60).optional(), format: z.enum(['post', 'guide', 'essay']).default('post'), topic: z.string().max(80).optional() },
  }, async a => {
    const p = await nicheProfile();
    let angles = suggestAngles(p, { topic: a.topic, format: a.angle_id ? undefined : a.format });
    if (a.theme) { const t = p.themes.find(x => x.key === a.theme); if (!t) return fail('Unknown theme. Use get_niche_profile for theme keys.'); angles = suggestAngles({ ...p, themes: [t, ...p.themes.filter(x => x !== t)], pairs: [] }, { format: a.format }); }
    const angle = (a.angle_id && angles.find(x => x.id === a.angle_id)) || angles[0];
    if (!angle) return fail('Not enough activity yet to draft from.');
    return json(await nicheDraft(angle, p, o.nicheModel));
  });

  // ---------- Pass 416: content curation (recency + keywords; work-authorization parse) ----------
  if (o.curate) registerCurateTools(server, o.curate);

  return server;
}
