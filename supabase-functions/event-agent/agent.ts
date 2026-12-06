// EventRegistrationAgent (Dec 3, 2026, Raj) — the tiered in-app registration for outside events.
// Pure logic: every outside call (database, Eventbrite, Engage) comes in through `deps`, so it is unit-tested with mocks
// (agent.test.mjs) and wired to Supabase / fetch in index.ts.
//
//   Tier 0  already registered?   existing confirmed row, or the member's linked Eventbrite orders list it
//   Tier 1  official API          Campus Labs Engage RSVP, only for schools that gave Caravan a key with RSVP rights
//                                 (Eventbrite has no API to register people, so Eventbrite is verify-only)
//   Tier 2  AI form helper         client side (/api/form-help): answers the host's questions from the member's profile
//   Tier 3  registration packet    the host link + the member's details to copy -> ACTION_REQUIRED, never a dead end
// Never asks for, sees or stores a password. Never logs in to anything on the member's behalf.

export type Platform = 'CAMPUS_LABS' | 'EVENTBRITE' | 'MEETUP' | 'OTHER';
export type State = 'REGISTERED' | 'ACTION_REQUIRED' | 'FAILED';
export type Ev = { id: string; url: string; title?: string; start?: string; end?: string; venue?: string; school?: string; source?: string };
export type Step = { key: string; label: string; status: 'done' | 'skipped' | 'failed' | 'action' };
export type Profile = { full_name?: string; first_name?: string; last_name?: string; email?: string; school?: string; school_unitid?: number | null; major?: string; degree?: string; grad_year?: string };
export type Row = { event_key: string; external_registration_status?: string | null; external_confirmation_id?: string | null };
export type Deps = {
  findRows(keys: string[]): Promise<Row[]>;
  saveRow(row: Record<string, unknown>): Promise<void>;
  profile(): Promise<Profile>;
  eventbriteToken(): Promise<string | null>;
  eventbriteConfigured: boolean;
  engageTenant(unitid: number): Promise<{ base_url: string; rsvp_path: string; api_key: string } | null>;
  fetch(url: string, init?: RequestInit): Promise<Response>;
};
export type Result = { state: State; platform: Platform; external_event_id: string | null; steps: Step[]; action_type?: string; handoff_url?: string;
  confirmation_code?: string | null; error_reason?: string; packet?: Profile & { event_title?: string }; connect_eventbrite?: boolean; source_label: string };

const norm = (t: string) => String(t || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// same keys as the app and event-sync, so every path lands on the member's one row for this event
export function evKeys(url: string, title: string, start: string): string[] {
  const k: string[] = [];
  try {
    const u = new URL(url), host = u.hostname.replace(/^www\./, '').toLowerCase(), path = u.pathname.replace(/\/+$/, '');
    if (/(^|\.)eventbrite\./.test(host)) { const m = path.match(/(\d{9,})$/) || path.match(/(\d{9,})/); if (m) k.push('eb:' + m[1]); }
    else if (/(^|\.)meetup\.com$/.test(host)) { const m = path.match(/\/events\/(\d+)/); if (m) k.push('mu:' + m[1]); }
    const id = u.searchParams.get('id') || u.searchParams.get('event_id');
    if (id && /^\d+$/.test(id)) k.push('cg:' + host + ':' + id);
    else if (!k.length) k.push('u:' + host + path.toLowerCase());
  } catch (_) { /* no usable link */ }
  const d = start ? new Date(start) : null;
  if (title && d && !isNaN(+d)) k.push('t:' + norm(title).slice(0, 120) + '|' + d.toISOString().slice(0, 10));
  return k;
}
export function detect(e: Ev): { platform: Platform; external_event_id: string | null; label: string } {
  let u: URL; try { u = new URL(e.url); } catch (_) { return { platform: 'OTHER', external_event_id: null, label: 'the host site' }; }
  const host = u.hostname.replace(/^www\./, '').toLowerCase(), path = u.pathname;
  if (/(^|\.)eventbrite\./.test(host)) return { platform: 'EVENTBRITE', external_event_id: (path.match(/(\d{9,})/) || [])[1] || null, label: 'Eventbrite' };
  if (/(^|\.)meetup\.com$/.test(host)) return { platform: 'MEETUP', external_event_id: (path.match(/\/events\/(\d+)/) || [])[1] || null, label: 'Meetup' };
  if (e.source === 'Campus Engage' || /campuslabs\.com$|campusgroups\.com$/.test(host) || /\/(rsvp|event)\b/.test(path) && /\.edu$/.test(host)) {
    const id = u.searchParams.get('id') || u.searchParams.get('event_id') || (path.match(/\/event\/(\d+)/) || [])[1] || null;
    return { platform: 'CAMPUS_LABS', external_event_id: id, label: 'Campus Engage' };
  }
  return { platform: 'OTHER', external_event_id: null, label: host };
}

export async function runAgent(e: Ev, deps: Deps): Promise<Result> {
  if (!e || !/^https:\/\//.test(e.url || '')) return { state: 'FAILED', platform: 'OTHER', external_event_id: null, steps: [], error_reason: 'no_link', source_label: 'the host site' };
  const d = detect(e), keys = evKeys(e.url, e.title || '', e.start || ''), key = keys[0], steps: Step[] = [];
  const base = { event_key: key, url: e.url.slice(0, 1000), title: String(e.title || '').slice(0, 300) || null, starts_at: e.start ? new Date(e.start).toISOString() : null,
    platform: d.platform, external_event_id: d.external_event_id, source: d.platform === 'EVENTBRITE' ? 'eventbrite' : d.platform === 'MEETUP' ? 'meetup' : d.platform === 'CAMPUS_LABS' ? 'campus' : 'other' };
  const done = async (state: State, extra: Partial<Result>, row: Record<string, unknown>): Promise<Result> => {
    try { await deps.saveRow({ ...base, ...row }); } catch (_) { /* the result still reaches the member */ }
    return { state, platform: d.platform, external_event_id: d.external_event_id, steps, source_label: d.label, ...extra };
  };

  // Tier 0: already registered?
  const rows = key ? await deps.findRows(keys).catch(() => [] as Row[]) : [];
  const conf = rows.find(r => !r.external_registration_status || r.external_registration_status === 'confirmed');
  steps.push({ key: 'check', label: 'Checking if you’re already registered', status: conf ? 'done' : 'skipped' });
  if (conf) return { state: 'REGISTERED', platform: d.platform, external_event_id: d.external_event_id, steps, confirmation_code: conf.external_confirmation_id || null, source_label: d.label };

  const prof = await deps.profile().catch(() => ({} as Profile));
  let connect = false;

  if (d.platform === 'EVENTBRITE') {   // verify-only: Eventbrite has no API for registering someone
    const tok = await deps.eventbriteToken().catch(() => null);
    if (tok && d.external_event_id) {
      try {
        let cont = '', pages = 0, hit: { id?: string } | null = null;
        do {
          const r = await deps.fetch('https://www.eventbriteapi.com/v3/users/me/orders/?time_filter=current_future' + (cont ? '&continuation=' + encodeURIComponent(cont) : ''), { headers: { Authorization: 'Bearer ' + tok } });
          if (!r.ok) throw new Error('eventbrite_' + r.status);
          const j = await r.json() as { orders?: { id?: string; event_id?: string; status?: string }[]; pagination?: { has_more_items?: boolean; continuation?: string } };
          hit = (j.orders || []).find(o => String(o.event_id) === d.external_event_id && (!o.status || /placed|completed/i.test(o.status))) || null;
          cont = !hit && j.pagination && j.pagination.has_more_items ? String(j.pagination.continuation || '') : ''; pages++;
        } while (cont && pages < 5);
        steps.push({ key: 'eventbrite', label: 'Checking your Eventbrite account', status: hit ? 'done' : 'skipped' });
        if (hit) return done('REGISTERED', { confirmation_code: hit.id || null }, { external_registration_status: 'confirmed', external_confirmation_id: hit.id || null, action_type: null, handoff_url: null, error_reason: null });
      } catch (_) { steps.push({ key: 'eventbrite', label: 'Checking your Eventbrite account', status: 'failed' }); }
    } else { connect = deps.eventbriteConfigured && !tok; steps.push({ key: 'eventbrite', label: 'Checking your Eventbrite account', status: 'skipped' }); }
  }

  if (d.platform === 'CAMPUS_LABS') {   // Tier 1: only for schools that gave Caravan an Engage key with RSVP rights
    const t = prof.school_unitid ? await deps.engageTenant(prof.school_unitid).catch(() => null) : null;
    if (t && d.external_event_id && prof.email) {
      try {
        const url = t.base_url + t.rsvp_path.replace('{eventId}', encodeURIComponent(d.external_event_id));
        const r = await deps.fetch(url, { method: 'POST', headers: { 'X-Engage-Api-Key': t.api_key, 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ eventId: d.external_event_id, email: prof.email, attending: true }) });
        if (r.ok) {
          const j = await r.json().catch(() => ({})) as { id?: string | number; rsvpId?: string | number };
          const code = j.id != null ? String(j.id) : j.rsvpId != null ? String(j.rsvpId) : null;
          steps.push({ key: 'campus', label: 'RSVPing through your campus', status: 'done' });
          return done('REGISTERED', { confirmation_code: code }, { external_registration_status: 'confirmed', external_confirmation_id: code, action_type: null, handoff_url: null, error_reason: null });
        }
        steps.push({ key: 'campus', label: 'RSVPing through your campus', status: 'failed' });
      } catch (_) { steps.push({ key: 'campus', label: 'RSVPing through your campus', status: 'failed' }); }
    } else steps.push({ key: 'campus', label: 'Checking campus access', status: 'skipped' });
  }

  // Tier 3: the registration packet. The member finishes on the host in seconds; Caravan tracks it as Action needed.
  steps.push({ key: 'packet', label: 'Preparing your details', status: 'done' });
  steps.push({ key: 'handoff', label: 'Finish on ' + d.label, status: 'action' });
  const packet = { full_name: prof.full_name || [prof.first_name, prof.last_name].filter(Boolean).join(' ') || '', email: prof.email || '', school: prof.school || '',
    major: prof.major || '', degree: prof.degree || '', grad_year: prof.grad_year || '', event_title: e.title || '' };
  const action = connect ? 'CONNECT_EVENTBRITE' : 'COMPLETE_ON_PLATFORM';
  return done('ACTION_REQUIRED', { action_type: action, handoff_url: e.url, packet, connect_eventbrite: connect },
    { external_registration_status: 'pending_external', action_type: action, handoff_url: e.url.slice(0, 1000), error_reason: null });
}
