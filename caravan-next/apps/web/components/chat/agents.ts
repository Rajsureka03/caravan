/**
 * Local "background agents" for the Liquid Glass chat. Each turns a question into a short intro plus one generative UI card.
 * No network and no model: answers come only from Caravan's guide content, so nothing is invented. Community questions
 * are routed here but answered by the search (AskSection), which reads real people and groups from the API.
 * Visa and status questions always point to the school's international student office (DSO).
 */
import { matchGuide, type Guide } from '@/lib/samples/guides';

export type AgentKind = 'visa' | 'community' | 'housing' | 'guide' | 'none';

export interface AgentReply {
  agent: AgentKind;
  /** Short first line, streamed in word by word. */
  intro: string;
  guide?: Guide;
}

const words = (q: string) => ' ' + q.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ') + ' ';
const has = (t: string, keys: string[]) => keys.some(k => t.includes(` ${k} `) || t.includes(` ${k}s `));

const VISA = ['opt', 'cpt', 'f-1', 'f1', 'j-1', 'visa', 'i-20', 'sevis', 'h-1b', 'h1b', 'stem', 'status', 'work permit', 'work authorization', 'ead', 'dso', 'stem opt'];
const HOUSING = ['housing', 'apartment', 'room', 'rent', 'roommate', 'sublease', 'lease', 'neighborhood', 'neighbourhood', 'commute', 'dorm', 'flat', 'live near', 'where to live', 'where should i live', 'place to stay'];
const COMMUNITY = ['meetup', 'event', 'friend', 'community', 'group', 'circle', 'diwali', 'lunar', 'eid', 'festival', 'party', 'potluck', 'people', 'student', 'join', 'wave', 'meet', 'lonely', 'culture'];

/** Which agent should answer. */
export function route(q: string): AgentKind {
  const t = words(q);
  if (!t.trim()) return 'none';
  if (has(t, VISA)) return 'visa';
  if (has(t, HOUSING)) return 'housing';
  if (has(t, COMMUNITY)) return 'community';
  if (matchGuide(q)) return 'guide';
  return 'none';
}

export function answer(q: string): AgentReply {
  const agent = route(q);
  switch (agent) {
    case 'visa':
      return { agent, intro: 'Here’s the usual order of the steps. Your DSO confirms the details and dates for your own case.' };
    case 'housing':
      return { agent, intro: 'Here are three areas students compare near Georgia Tech.' };
    case 'guide': {
      const guide = matchGuide(q)!;
      return { agent, guide, intro: guide.summary };
    }
    default:
      return { agent: 'none', intro: 'I don’t have anything on that yet. Try a question about visas, housing or meeting people.' };
  }
}
