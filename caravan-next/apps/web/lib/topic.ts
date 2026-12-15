'use client';
/**
 * Topic check (Dec 15, 2026). Before a new question joins the open Ask conversation, Caravan asks the search service's
 * LLM router (POST /api/topic, Claude) whether it follows on from the earlier questions or starts a new topic.
 *  - related: the conversation continues (follow-ups keep the last search's filters and the earlier questions);
 *  - unrelated: the open conversation is saved to History and the answer view starts fresh for the new question.
 * If the router is slow (2.5 s), unavailable or out of credit, these local rules decide instead. Nothing is ever deleted:
 * starting fresh only changes what is on screen.
 */
import { SEARCH_BASE } from './search';

export type Topic = 'visas_immigration' | 'admissions' | 'housing' | 'campus_life' | 'events' | 'market' | 'people' | 'jobs' | 'money' | 'health' | 'travel' | 'food' | 'other';
export interface TopicVerdict { related: boolean; topic: Topic; confidence: 'high' | 'low'; via: 'claude' | 'rules' }

export const TOPIC_LABEL: Record<Topic, string> = {
  visas_immigration: 'Visas & immigration', admissions: 'Admissions', housing: 'Housing', campus_life: 'Campus life', events: 'Events',
  market: 'Buy & sell', people: 'People', jobs: 'Jobs', money: 'Money', health: 'Health', travel: 'Travel', food: 'Food', other: 'General',
};

const RULES: [Topic, RegExp][] = [
  ['visas_immigration', /\b(visas?|f-?1|j-?1|m-?1|h-?1b|h1-?b|o-?1|l-?1|opt|cpt|stem opt|green card|i-?20|i-?94|sevis|sevp|ead|uscis|cap[- ]gap|grace period|immigration|dso|work authori[sz]ation|status|consulate|embassy|travel signature|citizenship|asylum)\b/i],
  ['admissions', /\b(apply|applying|application|admissions?|admitted|accepted|deadline|toefl|ielts|duolingo|gre|gmat|sat|act|transcripts?|recommendation letters?|essay|personal statement|scholarships?|enrol+|enrollment|program requirements?)\b/i],
  ['housing', /\b(housing|apartments?|rent|renting|lease|sublease|sublet|roommates?|dorms?|residence hall|landlord|utilities|move[- ]in|studio)\b/i],
  ['jobs', /\b(jobs?|internships?|hiring|resume|cv|interview|employer|sponsor(?:ship|s)?|career|salary|offer letter)\b/i],
  ['events', /\b(events?|meetups?|festival|diwali|party|parties|concert|this weekend|tonight|rsvp|career fair)\b/i],
  ['market', /\b(buy|sell|selling|listing|furniture|desk|bike|textbooks?|for sale|cheap|marketplace)\b/i],
  ['people', /\b(people|students? (?:from|in|at)|alumni|mentors?|classmates|friends|connect with|meet (?:people|students))\b/i],
  ['money', /\b(bank|banking|credit card|credit score|taxes?|ssn|itin|tuition|fees?|budget|loans?)\b/i],
  ['health', /\b(health|insurance|doctor|clinic|hospital|pharmacy|counsel+ing|vaccines?|dentist)\b/i],
  ['travel', /\b(flights?|airport|travel(?:ling)?|transit|bus|train|metro|driver'?s licen[cs]e|uber)\b/i],
  ['food', /\b(food|restaurants?|groceries|grocery|eat|dinner|lunch|cafe|halal|vegetarian|indian food|cuisine)\b/i],
  ['campus_life', /\b(campus|clubs?|library|dining hall|orientation|classes|courses?|professor|gym|student org|student life)\b/i],
];
export function topicOf(text: string): Topic | null { for (const [t, r] of RULES) if (r.test(text)) return t; return null; }

const OPENER = /^\s*(and|also|plus|what about|how about|only|just|but|so|then|ok(?:ay)?|same|more|another|which (?:one|ones)|why|is (?:it|that|there)|does (?:it|that)|can i (?:still|also)|what if|tell me more|more about|follow[- ]?up)\b/i;
const POINTER = /\b(it|that|this|those|these|them|they|there|ones?|same)\b/i;
const STOP = new Set('a an the and or of to for in on at is are was be do does did i me my we you your it its this that what which who how when where why can could should would will with about from into any some please find show tell need want get info information'.split(' '));
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));

/** The local decision: used when the router can't answer. Clear topic changes start fresh; clear follow-ups continue. */
export function decideLocally(prev: string[], q: string): TopicVerdict {
  const now = topicOf(q), before = prev.map(topicOf).filter((t): t is Topic => !!t);
  const n = q.trim().split(/\s+/).length;
  // "it", "that", "those"… in a short question point back at the conversation, even when it names another subject.
  if (OPENER.test(q) || (n <= 10 && /\b(it|that|those|these|them|they)\b/i.test(q)) || (n <= 6 && POINTER.test(q) && !now)) return { related: true, topic: before[before.length - 1] ?? now ?? 'other', confidence: 'high', via: 'rules' };
  if (now && before.length) return { related: before.includes(now), topic: now, confidence: 'high', via: 'rules' };
  const shared = words(q).filter(w => words(prev.join(' ')).includes(w)).length;
  if (shared) return { related: true, topic: now ?? before[before.length - 1] ?? 'other', confidence: 'low', via: 'rules' };
  // Nothing in common: start cleanly (the earlier chat stays in History).
  return { related: false, topic: now ?? 'other', confidence: 'low', via: 'rules' };
}

/** The LLM router first, then the local rules. Never throws. */
export async function decideTopic(prev: string[], q: string, timeoutMs = 2500): Promise<TopicVerdict> {
  if (!prev.length) return { related: false, topic: topicOf(q) ?? 'other', confidence: 'high', via: 'rules' };
  if (SEARCH_BASE) {
    try {
      const r = await fetch(`${SEARCH_BASE}/api/topic`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prev: prev.slice(-4), q }), signal: AbortSignal.timeout(timeoutMs),
      });
      if (r.ok) {
        const j = await r.json() as Partial<TopicVerdict>;
        if (typeof j.related === 'boolean') return { related: j.related, topic: (j.topic as Topic) in TOPIC_LABEL ? j.topic as Topic : 'other', confidence: j.confidence === 'high' ? 'high' : 'low', via: 'claude' };
      }
    } catch { /* slow or unreachable: decide locally */ }
  }
  return decideLocally(prev, q);
}
