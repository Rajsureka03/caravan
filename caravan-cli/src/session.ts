// Conversation state: every turn for display, a sliding window of the last N turns for the payload, token counts.
import type { FinalAnswer, Message } from './providers/types.js';

export type TurnStatus = 'streaming' | 'done' | 'stopped' | 'error';
export interface Step { kind: string; detail?: string; n?: number }
export interface Turn {
  id: number;
  question: string;
  status: TurnStatus;
  steps: Step[];
  stream: string;                 // raw text as it arrives
  final?: FinalAnswer;
  error?: { code: string; message: string };
  startedAt: number;
  ms?: number;
}

export const estimateTokens = (s: string) => Math.ceil((s || '').length / 4);   // ~4 characters a token for English

// The plain text an answer contributes to later context (markers and tags removed, sources dropped).
export function answerText(turn: Turn): string {
  const f = turn.final;
  if (f?.parts) return [f.parts.official.text, f.parts.students.text, f.parts.general.text].filter(Boolean).join('\n\n');
  if (f?.text) return f.text;
  return turn.stream.replace(/\[\[(OFFICIAL|STUDENTS|GENERAL)\]\]/g, '').replace(/\s*\[K\d{1,2}\]/g, '').trim();
}

// Last N finished turns as [{user}, {assistant}] pairs, each message capped at 2,000 characters (the server's limit).
export function historyWindow(turns: Turn[], n: number): Message[] {
  if (n <= 0) return [];
  const usable = turns.filter((x) => (x.status === 'done' || x.status === 'stopped') && answerText(x));
  const out: Message[] = [];
  for (const x of usable.slice(-n)) {
    out.push({ role: 'user', content: x.question.slice(0, 2000) });
    out.push({ role: 'assistant', content: answerText(x).slice(0, 2000) });
  }
  return out;
}

export interface Usage { turns: number; windowTurns: number; windowTokens: number; sessionIn: number; sessionOut: number; reported: number; estimatedOut: number }

export function usage(turns: Turn[], n: number): Usage {
  const win = historyWindow(turns, n);
  let sessionIn = 0, sessionOut = 0, reported = 0, estimatedOut = 0;
  for (const x of turns) {
    const u = x.final?.usage;
    if (u) { sessionIn += u.input; sessionOut += u.output; reported++; }
    else if (x.status !== 'error') estimatedOut += estimateTokens(answerText(x));
  }
  return { turns: turns.length, windowTurns: win.length / 2, windowTokens: win.reduce((a, m) => a + estimateTokens(m.content), 0), sessionIn, sessionOut, reported, estimatedOut };
}
