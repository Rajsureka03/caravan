/**
 * Does an Ask Caravan reply hand the turn back to the member? (Dec 16, 2026, Raj.)
 *
 * The Community page hides its topic pills while Caravan thinks and while a reply is asking the member something
 * (a question, a choice, a confirmation, feedback). The pills come back only after a reply that stands on its own.
 * This is a deliberate, readable heuristic, not a model call: tune the lists below.
 *
 * true  → the reply asks the member for a follow-up, clarification, confirmation, choice, rating or feedback.
 * false → the reply answers and stops.
 */

/** Phrases that ask the member to do or say something next, wherever they appear in the closing lines. */
const ASKS_FOR_INPUT: RegExp[] = [
  /\blet me know\b/i,
  /\btell me (more|which|what|where|when|how|if|whether|about)\b/i,
  /\b(reply|respond|answer) with\b/i,
  /\bplease (confirm|clarify|specify|choose|pick|select|share|provide|describe|elaborate)\b/i,
  /\b(can|could) you (confirm|clarify|specify|share|tell|say|give)\b/i,
  /\b(was|is) (this|that) (helpful|useful|what you)\b/i,
  /\b(does|did) (this|that) (help|answer)\b/i,
  /\b(rate|rating) (this|my|the) (answer|reply|response)\b/i,
  /\b(any|your) feedback\b/i,
  /\b(would|do) you (like|want) me to\b/i,
  /\bwant me to\b/i,
  /\bshall I\b/i,
  /\bwhich (one|option|of these)\b/i,
  /\bnarrow it (down )?to\b/i,
];

/** Lines that are part of the answer's body rather than a closing prompt (list items, headings, quotes, tables, links). */
const BODY_LINE = /^\s*(?:[-*+•]|\d+[.)]|#{1,6}\s|>|\|)/;

/** Markdown that shouldn't affect the check: emphasis, inline code and link targets. */
const plain = (s: string) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`~]+/g, '').trim();

export function isFollowUpOrFeedbackPrompt(aiResponseText: string | null | undefined): boolean {
  const text = (aiResponseText ?? '').replace(/\r/g, '').trim();
  if (!text) return false;
  // Closing prose: the last non-empty line that isn't a list item, heading, quote or table row.
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const last = lines[lines.length - 1] ?? '';
  // A reply that ends on a list (an FAQ of questions, say) is an answer, not a prompt.
  if (BODY_LINE.test(last)) return false;
  const closing = plain(last);
  // 1. Ends on a question directed at the member.
  if (/\?["')\]]*\s*$/.test(closing)) return true;
  // 2. The closing two sentences ask for input, a choice, confirmation or feedback.
  const sentences = closing.split(/(?<=[.!?])\s+/).filter(Boolean);
  const tail = sentences.slice(-2).join(' ');
  return ASKS_FOR_INPUT.some(rx => rx.test(tail));
}
