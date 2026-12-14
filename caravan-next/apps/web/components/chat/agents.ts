/**
 * Local "background agents" for the Liquid Glass chat. Each turns a question into a short intro plus one generative UI card.
 * No network and no model: answers come only from Caravan's sample data and peer guides, so nothing is invented.
 * Visa and status questions always point to the school's international student office (DSO).
 */
import { CIRCLES, HUBS, STUDENTS, hubById, type Hub, type Topic } from '@/lib/samples/hubs';
import { matchGuide, type Guide } from '@/lib/samples/guides';

export type AgentKind = 'visa' | 'community' | 'housing' | 'guide' | 'none';

export interface AgentReply {
  agent: AgentKind;
  /** Short first line, streamed in word by word. */
  intro: string;
  /** Topic for the context drawer. */
  topic: Topic | null;
  hub: Hub | null;
  guide?: Guide;
}

const words = (q: string) => ' ' + q.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ') + ' ';
const has = (t: string, keys: string[]) => keys.some(k => t.includes(` ${k} `) || t.includes(` ${k}s `));

const VISA = ['opt', 'cpt', 'f-1', 'f1', 'j-1', 'visa', 'i-20', 'sevis', 'h-1b', 'h1b', 'stem', 'status', 'work permit', 'work authorization', 'ead', 'dso', 'stem opt'];
const HOUSING = ['housing', 'apartment', 'room', 'rent', 'roommate', 'sublease', 'lease', 'neighborhood', 'neighbourhood', 'commute', 'dorm', 'flat', 'live near', 'where to live', 'where should i live', 'place to stay'];
const COMMUNITY = ['meetup', 'event', 'friend', 'community', 'group', 'circle', 'diwali', 'lunar', 'eid', 'festival', 'party', 'potluck', 'people', 'student', 'join', 'wave', 'meet', 'lonely', 'culture'];

/** Which agent should answer. Hub context breaks ties toward that hub's topic. */
export function route(q: string, hub: Hub | null = null): AgentKind {
  const t = words(q);
  if (!t.trim()) return 'none';
  if (has(t, VISA)) return 'visa';
  if (has(t, HOUSING)) return 'housing';
  if (has(t, COMMUNITY)) return 'community';
  if (matchGuide(q)) return 'guide';
  if (hub) return hub.topic === 'visa' ? 'visa' : hub.topic === 'housing' ? 'housing' : 'community';
  return 'none';
}

export function answer(q: string, hubId: string | null = null): AgentReply {
  const hub = hubById(hubId), agent = route(q, hub);
  const where = hub ? ` in ${hub.city}` : '';
  switch (agent) {
    case 'visa':
      return { agent, topic: 'visa', hub, intro: 'Here’s the usual order of the steps. Your DSO confirms the details and dates for your own case.' };
    case 'housing':
      return { agent, topic: 'housing', hub, intro: `Here are three areas students compare${hub && hub.id !== 'atl' ? ' (sample areas from Atlanta for now)' : ' near Georgia Tech'}, and two people looking for roommates.` };
    case 'community': {
      const all = circlesFor(hub), here = hub ? all.filter(c => c.hub === hub.id).length : all.length, more = all.length - here;
      const plural = (k: number) => `circle${k === 1 ? '' : 's'}`;
      const intro = !all.length ? `No circles${where} yet. Here are students near you instead.`
        : !hub ? `I found ${here} ${plural(here)} you could join, plus students near you.`
        : here && more ? `I found ${here} ${plural(here)} in ${hub.city} and ${more} more on the same topic elsewhere, plus students near you.`
        : here ? `I found ${here} ${plural(here)} in ${hub.city} you could join, plus students near you.`
        : `No circles in ${hub.city} yet. Here ${more === 1 ? 'is 1 circle' : `are ${more} circles`} on the same topic elsewhere, plus students near you.`;
      return { agent, topic: 'community', hub, intro };
    }
    case 'guide': {
      const guide = matchGuide(q)!;
      return { agent, topic: 'arrival', hub, guide, intro: guide.summary };
    }
    default:
      return { agent: 'none', topic: hub?.topic ?? null, hub, intro: 'I don’t have anything on that yet. Try a question about visas, housing or meeting people.' };
  }
}

/** Circles for a hub (or every circle when no hub is picked), matching circles first. */
export function circlesFor(hub: Hub | null) {
  if (!hub) return CIRCLES;
  return CIRCLES.filter(c => c.hub === hub.id || c.topic === hub.topic);
}

/** Students for the context drawer: the current topic first, at most four. */
export function studentsFor(topic: Topic | null) {
  return [...STUDENTS].sort((a, b) => Number(b.topic === topic) - Number(a.topic === topic)).slice(0, 4);
}

export const PROMPTS = [
  'How does OPT work?',
  'Where should I live near campus?',
  'Find people from home near me',
  'Any cultural meetups this month?',
];

/** Total sample students active across hubs (for the header pulse). */
export const ACTIVE_TOTAL = HUBS.reduce((n, h) => n + h.active, 0);
