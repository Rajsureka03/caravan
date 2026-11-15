// Turns, banners and tables as ANSI strings (pure functions, so they are easy to test).
import wrapAnsi from 'wrap-ansi';
import { renderMarkdown, sectionRule } from '../markdown.js';
import type { FinalAnswer, Part } from '../providers/types.js';
import type { Step, Turn, Usage } from '../session.js';
import { t } from '../theme.js';

export const SPIN = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
const pad2 = (n: number) => String(n).padStart(2, '0');
const k = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n));

export function userBlock(turn: Turn, w: number): string {
  const head = t.border('─ ') + t.dim(pad2(turn.id)) + t.border(' ─ ') + t.ochre.bold('You');
  const body = wrapAnsi(turn.question, w - 2, { hard: true }).split('\n').map((l) => '  ' + t.bright(l)).join('\n');
  return head + '\n' + body;
}

function stepLine(s: Step, active: boolean, frame: number): string {
  const label = s.kind === 'search' ? 'Searching' : s.kind === 'fetch' ? 'Reading' : s.kind === 'calling' ? 'Calling' : s.kind === 'writing' ? 'Writing the answer' : 'Thinking';
  const done = s.kind === 'search' ? 'Searched' : s.kind === 'fetch' ? 'Read' : s.kind === 'calling' ? 'Called' : s.kind === 'writing' ? 'Wrote the answer' : 'Thought';
  const icon = active ? t.ochre(SPIN[frame % SPIN.length]) : t.dim('✓');
  const detail = s.detail ? ' ' + (s.kind === 'fetch' ? t.dim(s.detail.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)) : t.dim('“' + s.detail.slice(0, 64) + '”')) : '';
  return `  ${icon} ${t.dim('step ' + pad2(s.n ?? 0))} ${active ? t.ochre(label) : t.dim(done)}${detail}`;
}

export function steps(turn: Turn, frame: number): string {
  const list = turn.steps.map((s, i) => ({ ...s, n: i + 1 }));
  if (turn.status === 'streaming' && !list.length) list.push({ kind: 'thinking', n: 1 });
  const lastActive = turn.status === 'streaming' && !turn.stream;
  return list.filter((s) => s.kind !== 'writing' || turn.status === 'streaming').map((s, i) => stepLine(s, lastActive && i === list.length - 1, frame)).join('\n');
}

function sources(list: Part['sources'], w: number, start: number): string {
  return list.map((s, i) => { const tag = `  [${start + i}] `; return t.dim(tag) + t.text(s.title.slice(0, w - tag.length - 1)) + '\n' + ' '.repeat(tag.length) + t.dim(s.url.length > w - tag.length ? s.url.slice(0, w - tag.length - 1) + '…' : s.url); }).join('\n');
}

export function finalBody(f: FinalAnswer, w: number): string {
  if (f.parts) {
    const out: string[] = [];
    let n = 1;
    const sec = (title: string, p: Part) => {
      if (!p || !p.text) return;
      out.push(sectionRule(title, w), renderMarkdown(p.text, w));
      if (p.sources?.length) { out.push('', t.dim('  Sources'), sources(p.sources, w, n)); n += p.sources.length; }
      out.push('');
    };
    sec('Official sources', f.parts.official); sec('What students say', f.parts.students); sec('General advice', f.parts.general);
    while (out.length && out[out.length - 1] === '') out.pop();
    return out.join('\n');
  }
  return renderMarkdown(f.text || '', w);
}

export function assistantBlock(turn: Turn, w: number, frame: number): string {
  const head = t.border('─ ') + t.dim(pad2(turn.id)) + t.border(' ─ ') + t.coral.bold('Caravan');
  const parts = [head];
  const st = steps(turn, frame); if (st) parts.push(st);
  if (turn.final) parts.push('', finalBody(turn.final, w));
  else if (turn.stream) parts.push('', renderMarkdown(turn.stream, w, turn.status === 'streaming') + (turn.status === 'streaming' ? t.ochre(' ▍') : ''));
  if (turn.status === 'error' && turn.error) parts.push('', banner('error', 'Couldn’t answer', turn.error.message, w));
  const secs = turn.ms != null ? (turn.ms / 1000).toFixed(1) + 's' : '';
  const searches = turn.steps.filter((s) => s.kind === 'search').length;
  const u = turn.final?.usage;
  if (turn.status === 'done') parts.push('', t.dim(`  ✓ ${secs}` + (searches ? ` · ${searches} search${searches > 1 ? 'es' : ''}` : '') + (u ? ` · ${k(u.input)} in / ${k(u.output)} out` : '')));
  if (turn.status === 'stopped') parts.push('', t.ochre('  ⏹ Stopped') + t.dim(` after ${secs}. What arrived is kept in your history.`));
  return parts.join('\n');
}

export function banner(level: 'ok' | 'warn' | 'error' | 'info', title: string, detail: string, w: number): string {
  const color = level === 'error' ? t.red : level === 'warn' ? t.ochre : level === 'ok' ? t.green : t.dim;
  const icon = level === 'error' ? '✕' : level === 'warn' ? '!' : level === 'ok' ? '●' : 'i';
  const inner = Math.min(w, 76) - 4;
  const lines = [color.bold(`${icon} ${title}`), ...wrapAnsi(t.text(detail), inner - 2, { hard: true }).split('\n').map((l) => '  ' + l)];
  const vis = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '').length;
  const top = color('╭' + '─'.repeat(inner + 2) + '╮');
  const bot = color('╰' + '─'.repeat(inner + 2) + '╯');
  return [top, ...lines.map((l) => color('│ ') + l + ' '.repeat(Math.max(0, inner - vis(l))) + color(' │')), bot].join('\n');
}

export function header(provider: string, w: number): string {
  const inner = Math.max(40, Math.min(w, 72) - 2);
  const title = '  ' + t.coral.bold('CARAVAN AI') + t.border(' ── ') + t.text('Terminal Assistant') + t.dim(` (Powered by ${provider})`);
  const vis = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '').length;
  return [t.border('┌' + '─'.repeat(inner) + '┐'), t.border('│') + title + ' '.repeat(Math.max(0, inner - vis(title))) + t.border('│'), t.border('└' + '─'.repeat(inner) + '┘')].join('\n');
}

export function tokensTable(u: Usage, n: number): string {
  const row = (a: string, b: string) => '  ' + t.dim(a.padEnd(30)) + t.text(b);
  return [
    t.coral.bold('Session tokens'),
    row('Questions this session', String(u.turns)),
    row('History window', `${u.windowTurns} of ${n} turns, ~${k(u.windowTokens)} tokens sent with each question`),
    row('Server-reported (Caravan)', u.reported ? `${k(u.sessionIn)} in / ${k(u.sessionOut)} out over ${u.reported} answer${u.reported > 1 ? 's' : ''}` : 'none yet'),
    ...(u.estimatedOut ? [row('Estimated (no server count)', `~${k(u.estimatedOut)} out`)] : []),
    t.dim('  Input includes the pages Claude read while searching.'),
  ].join('\n');
}

export const HELP = [
  ['/help', 'this list'],
  ['/tokens', 'token use this session and the history window'],
  ['/history <n>', 'how many past turns go with each question (0–10)'],
  ['/school <name>', 'ask about a different school (e.g. /school University of Georgia)'],
  ['/login · /logout', 'sign in to your Caravan account, or out'],
  ['/retry', 'reconnect after a network problem'],
  ['/clear', 'clear the screen and forget the history'],
  ['/exit', 'quit (or Ctrl+C twice)'],
];
export function helpText(): string {
  return [t.coral.bold('Commands'), ...HELP.map(([c, d]) => '  ' + t.ochre(c.padEnd(18)) + t.text(d)),
    '', t.coral.bold('Keys'),
    '  ' + t.ochre('Enter'.padEnd(18)) + t.text('send'),
    '  ' + t.ochre('Alt+Enter, Ctrl+J'.padEnd(18)) + t.text('new line (also \\ then Enter; Shift+Enter where the terminal reports it)'),
    '  ' + t.ochre('Ctrl+C / Esc'.padEnd(18)) + t.text('stop the answer that’s streaming; Ctrl+C twice when idle quits'),
    '  ' + t.ochre('↑'.padEnd(18)) + t.text('bring back your last question'),
    '  ' + t.ochre('Ctrl+U'.padEnd(18)) + t.text('clear what you typed')].join('\n');
}
