/**
 * Community → Caravan AI handoff (Dec 16, 2026, Raj).
 *
 * A question asked from the community stream (Feed) is answered on Welcome Back (/), Caravan's home and AI hub, not in a
 * drawer over the Feed. The Feed saves the question here and moves to /; Welcome Back takes it (which removes it) and sends
 * it once. Kept in sessionStorage, never the address, so a refresh of Welcome Back can't send it twice, and so a question
 * asked while signed out survives the trip through Sign in / Sign up.
 */
export interface AskHandoff {
  /** The member's words, trimmed; punctuation and line breaks kept. */
  q: string;
  source: 'community';
  /** The post the question was asked from, when there is one. */
  postId?: string;
  at: number;
}

export const HANDOFF_KEY = 'caravan_ask_handoff_v1';
/** A saved question older than this (an abandoned sign-in, say) is dropped rather than sent out of the blue. */
export const HANDOFF_TTL_MS = 30 * 60 * 1000;

/** Saves a question for Welcome Back. Empty or whitespace-only text saves nothing (returns false). */
export function saveHandoff(text: string, extra: { postId?: string } = {}): boolean {
  const q = text.trim();
  if (!q) return false;
  const h: AskHandoff = { q, source: 'community', ...(extra.postId ? { postId: extra.postId } : {}), at: Date.now() };
  try { sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(h)); return true; } catch { return false; }
}

/** Takes the saved question, removing it first so it can only ever be sent once. Null when there's nothing fresh. */
export function takeHandoff(now = Date.now()): AskHandoff | null {
  let raw: string | null = null;
  try { raw = sessionStorage.getItem(HANDOFF_KEY); sessionStorage.removeItem(HANDOFF_KEY); } catch { return null; }
  if (!raw) return null;
  try {
    const h = JSON.parse(raw) as Partial<AskHandoff>;
    if (typeof h.q !== 'string' || !h.q.trim() || typeof h.at !== 'number' || now - h.at > HANDOFF_TTL_MS) return null;
    return { q: h.q, source: 'community', ...(typeof h.postId === 'string' ? { postId: h.postId } : {}), at: h.at };
  } catch { return null; }
}

/** True when a fresh question is waiting (without taking it): Community at / forwards it to Ask Caravan. */
export function hasHandoff(now = Date.now()): boolean {
  try {
    const raw = sessionStorage.getItem(HANDOFF_KEY); if (!raw) return false;
    const h = JSON.parse(raw) as Partial<AskHandoff>;
    return typeof h.q === 'string' && !!h.q.trim() && typeof h.at === 'number' && now - h.at <= HANDOFF_TTL_MS;
  } catch { return false; }
}

/** The community stream: questions asked here are handed to Welcome Back. */
export const isCommunityStream = (path: string) => path === '/feed' || path.startsWith('/feed/') || path.startsWith('/feed?');
