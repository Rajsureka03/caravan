// Normalizer (Pass 282): the member's own Caravan rows -> LocationVisit / EventLogItem / SocialThreadItem.
// Raw text, addresses, exact coordinates and exact times stop here. Sources the member switched off are never read.
import type { RawSources, NicheSettings, LocationVisit, EventLogItem, SocialThreadItem, Area } from './schemas.js';
import { redact, coarsen, areaAt, isSensitivePlace } from './privacy.js';
import { themesOf } from './taxonomy.js';

export type Normalized = { visits: LocationVisit[]; events: EventLogItem[]; threads: SocialThreadItem[];
  dropped: { noise: number; sensitive: number; off_topic: number; source_off: number } };

const placeCat = (s: string) => /restaurant|food|eat|kitchen|grill|bbq|taqueria|buffet|diner/i.test(s) ? 'restaurant' : /caf[eé]|coffee|boba|tea/i.test(s) ? 'cafe'
  : /park|trail|beltline|garden/i.test(s) ? 'park' : /library|campus|hall|center|university|college/i.test(s) ? 'campus' : /bar|club|lounge|rooftop|brewing|brewery/i.test(s) ? 'venue' : 'place';
const evType = (s: string) => /career|network|recruit|resume|interview|internship/i.test(s) ? 'career' : /study|class|exam|workshop|lecture|research/i.test(s) ? 'study'
  : /concert|music|dj|dance|salsa|party|night/i.test(s) ? 'music' : /soccer|cricket|run|hike|sport|yoga|gym/i.test(s) ? 'sports'
  : /food|lunch|dinner|buffet|brunch|potluck|tasting/i.test(s) ? 'food' : /festival|diwali|holi|lunar|culture|language|exchange/i.test(s) ? 'cultural' : 'social';
const stanceOf = (s: string): SocialThreadItem['stance'] => /\?\s*$|^(how|what|where|which|is|are|can|does|should)\b/i.test(s.trim()) ? 'question'
  : /\b(i think|in my opinion|honestly|imo)\b/i.test(s) ? 'opinion' : /\b(you should|try|tip|recommend|best way|make sure)\b/i.test(s) ? 'advice' : 'experience';

export function normalize(raw: RawSources, st: NicheSettings, now = Date.now()): Normalized {
  const g = st.granularity, dropped = { noise: 0, sensitive: 0, off_topic: 0, source_off: 0 };
  const visits: LocationVisit[] = [], events: EventLogItem[] = [], threads: SocialThreadItem[] = [];
  const city = raw.profile?.city || undefined;

  // ---- places: check-in posts with a place, saved places, reviews, place signals; grouped per place so recurrence counts ----
  if (st.sources.places) {
    const byPlace = new Map<string, LocationVisit & { _text: string }>();
    const add = (key: string, v: Omit<LocationVisit, 'visits' | 'first_seen' | 'last_seen' | 'id'> & { at: string; text: string }) => {
      const cur = byPlace.get(key);
      if (cur) { cur.visits++; if (v.at < cur.first_seen) cur.first_seen = v.at; if (v.at > cur.last_seen) cur.last_seen = v.at; cur.tags = [...new Set([...cur.tags, ...v.tags])]; cur._text += ' ' + v.text;
        if (v.dwell_min != null) cur.dwell_min = Math.max(cur.dwell_min || 0, v.dwell_min); return; }
      const { at, text, ...rest } = v; byPlace.set(key, { ...rest, id: 'p:' + key, visits: 1, first_seen: at, last_seen: at, _text: text });
    };
    for (const p of raw.feed_posts) {
      if (!p.place_name && !p.neighborhood) continue;
      const name = String(p.place_name || ''), text = [name, p.activity, p.caption, p.body].filter(Boolean).join(' ');
      const sens = isSensitivePlace(name, p.activity);
      const area: Area = areaAt({ city: p.city || city, neighborhood: p.neighborhood || undefined }, g);
      add((name || p.neighborhood || '').toLowerCase(), { source: 'checkin', place_label: g === 'place' && !sens ? name || null : null, category: placeCat(text), tags: themesOf(text, [...(p.tags || []), ...(p.categories || [])]),
        area, coarse: sens ? null : coarsen(p.lat_r, p.lng_r, g), dwell_min: null, sensitive: sens, at: p.created_at, text });
    }
    for (const s of raw.saved_places) {
      const name = String(s.name || ''), sens = isSensitivePlace(name, s.kind) || /^home$/i.test(String(s.kind || ''));
      add('saved:' + name.toLowerCase(), { source: 'saved_place', place_label: g === 'place' && !sens ? name : null, category: placeCat([name, s.kind].join(' ')), tags: themesOf(name + ' ' + (s.kind || '')),
        area: { city }, coarse: sens ? null : coarsen(s.lat, s.lon, g), dwell_min: null, sensitive: sens, at: s.created_at, text: name });
    }
    for (const r of raw.place_reviews) {
      const name = String(r.place_name || ''), sens = isSensitivePlace(name, r.kind), text = [name, r.kind, r.body].filter(Boolean).join(' ');
      add('review:' + name.toLowerCase(), { source: 'review', place_label: g === 'place' && !sens ? name : null, category: placeCat(text), tags: themesOf(text, r.tags || []),
        area: { city }, coarse: null, dwell_min: null, sensitive: sens, at: r.created_at, text });
    }
    for (const s of raw.signals.filter(x => x.entity_type === 'place')) {
      if (s.kind === 'view') { dropped.noise++; continue; }   // passive: a place card scrolled past is not a visit
      const name = String(s.features?.title || ''), text = [name, s.features?.cat, ...(s.features?.tags || [])].join(' ');
      add('sig:' + s.entity_id, { source: 'signal', place_label: null, category: placeCat(text), tags: themesOf(text, s.features?.tags || []),
        area: { city: s.features?.city || city }, coarse: null, dwell_min: s.kind === 'dwell' ? 15 : null, sensitive: isSensitivePlace(name), at: s.created_at, text });
    }
    for (const v of byPlace.values()) {
      const { _text, ...out } = v;
      if (out.sensitive) { dropped.sensitive++; continue; }
      if (out.source === 'signal' && out.visits === 1 && (out.dwell_min || 0) < 10) { dropped.noise++; continue; }   // one brief stop
      if (!out.tags.length) { dropped.off_topic++; continue; }
      visits.push(out);
    }
  } else dropped.source_off += raw.feed_posts.filter(p => p.place_name).length + raw.saved_places.length + raw.place_reviews.length;

  // ---- events: registrations, check-in posts tied to an event, RSVP / attend signals ----
  if (st.sources.events) {
    const seen = new Set<string>();
    const push = (e: EventLogItem) => { if (seen.has(e.id)) return; seen.add(e.id); if (!e.tags.length) { dropped.off_topic++; return; } events.push(e); };
    for (const r of raw.event_registrations) {
      const t = redact(r.title, 140).text, st2 = String(r.external_registration_status || '');
      push({ id: 'e:' + r.event_key, source: 'registration', title: t, type: evType(t), tags: themesOf(t),
        status: r.starts_at && Date.parse(r.starts_at) < now ? 'attended' : st2 === 'pending_external' ? 'interested' : 'registered', role: 'attendee', starts_at: r.starts_at || r.created_at, area: { city } });
    }
    for (const p of raw.feed_posts) if (p.event_key && p.event_title) {   // a post from an event = attended and contributed
      const t = redact(p.event_title, 140).text;
      push({ id: 'e:' + p.event_key, source: 'post', title: t, type: evType(t), tags: themesOf(t + ' ' + (p.caption || ''), p.tags || []), status: 'attended', role: 'contributor', starts_at: p.created_at,
        area: areaAt({ city: p.city || city, neighborhood: p.neighborhood || undefined }, g) });
    }
    for (const s of raw.signals.filter(x => x.entity_type === 'event')) {
      if (!['rsvp', 'attend', 'save', 'skip', 'dismiss'].includes(s.kind)) { if (s.kind === 'view') dropped.noise++; continue; }
      const t = redact(s.features?.title || '', 140).text;
      push({ id: 'e:' + s.entity_id, source: 'signal', title: t, type: evType(t + ' ' + (s.features?.cat || '')), tags: themesOf(t + ' ' + (s.features?.cat || ''), s.features?.tags || []),
        status: s.kind === 'attend' ? 'attended' : s.kind === 'rsvp' ? 'going' : s.kind === 'save' ? 'interested' : 'skipped', role: 'attendee', starts_at: s.created_at, area: { city: s.features?.city || city } });
    }
  } else dropped.source_off += raw.event_registrations.length;

  // ---- threads: what the member wrote (threads, replies, posts, class posts) and what they saved ----
  if (st.sources.threads) {
    const push = (x: SocialThreadItem) => { if (!x.topic_tags.length) { dropped.off_topic++; return; } threads.push(x); };
    for (const t of raw.threads) { const r = redact([t.title, t.body].filter(Boolean).join('. '));
      push({ id: 't:' + t.id, source: 'thread', platform: 'caravan', topic_tags: themesOf(r.text, [...(t.tags || []), t.folder]), summary: r.text, stance: stanceOf(t.title || r.text),
        engagement: { votes: t.votes || 0, replies: t.replies || 0 }, authored: true, redactions: r.removed, created_at: t.created_at }); }
    for (const t of raw.thread_replies) { const r = redact(t.body);
      push({ id: 'r:' + t.id, source: 'reply', platform: 'caravan', topic_tags: themesOf(r.text + ' ' + (t.thread_title || ''), t.thread_tags || []), summary: r.text, stance: stanceOf(r.text),
        engagement: { votes: t.votes || 0, replies: 0 }, authored: true, redactions: r.removed, created_at: t.created_at }); }
    for (const p of raw.feed_posts) { const r = redact([p.caption, p.body].filter(Boolean).join(' ')); if (!r.text) continue;
      push({ id: 'f:' + p.id, source: 'feed_post', platform: 'caravan', topic_tags: themesOf(r.text, [...(p.tags || []), ...(p.categories || [])]), summary: r.text, stance: 'experience',
        engagement: { votes: 0, replies: 0 }, authored: true, redactions: r.removed, created_at: p.created_at }); }
    for (const c of raw.class_posts) { const r = redact([c.title, c.body].filter(Boolean).join('. '));
      push({ id: 'c:' + c.id, source: 'class_post', platform: 'caravan', topic_tags: themesOf(r.text, [c.kind || '']), summary: r.text, stance: stanceOf(c.title || r.text),
        engagement: { votes: 0, replies: 0 }, authored: true, redactions: r.removed, created_at: c.created_at }); }
    for (const s of raw.thread_saves) push({ id: 's:' + s.thread_id, source: 'thread_save', platform: 'caravan', topic_tags: themesOf(s.title || '', s.tags || []), summary: '',   // someone else's words: never kept
      stance: 'saved', engagement: { votes: 0, replies: 0 }, authored: false, redactions: [], created_at: s.created_at });
  } else dropped.source_off += raw.threads.length + raw.thread_replies.length + raw.thread_saves.length;

  return { visits, events, threads, dropped };
}
