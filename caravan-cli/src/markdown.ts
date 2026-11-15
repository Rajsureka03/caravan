// Markdown -> ANSI for the terminal, tolerant of half-written text (it re-renders on every streamed token).
// Covers what answers use: paragraphs, **bold**, *italic*, `code`, links, - / 1. lists, > quotes, # headings,
// fenced code with syntax colours, and Caravan's [[OFFICIAL]] / [[STUDENTS]] / [[GENERAL]] part markers.
import chalk from 'chalk';
import { highlight } from 'cli-highlight';
import wrapAnsi from 'wrap-ansi';
import { C, t } from './theme.js';

const code = {
  keyword: chalk.hex(C.ochre), built_in: chalk.hex(C.coral), type: chalk.hex(C.coral), literal: chalk.hex(C.coral),
  number: chalk.hex('#E3A27D'), string: chalk.hex('#A9B88A'), regexp: chalk.hex('#A9B88A'), comment: chalk.hex('#6F6A63').italic,
  function: chalk.hex(C.bright), title: chalk.hex(C.bright), params: chalk.hex(C.text), attr: chalk.hex(C.ochre),
  meta: chalk.hex(C.dim), 'meta-string': chalk.hex('#A9B88A'), symbol: chalk.hex(C.coral), class: chalk.hex(C.bright),
  variable: chalk.hex(C.text), operator: chalk.hex(C.dim), punctuation: chalk.hex(C.dim), default: chalk.hex(C.text),
};

const SECTION: Record<string, string> = { OFFICIAL: 'Official sources', STUDENTS: 'What students say', GENERAL: 'General advice' };

function host(u: string) { try { const x = new URL(u); return (x.hostname.replace(/^www\./, '') + x.pathname).replace(/\/$/, '').slice(0, 48); } catch { return u.slice(0, 48); } }

export function inline(s: string): string {
  const keep: string[] = [];
  s = s.replace(/`([^`\n]+)`/g, (_m, c) => { keep.push(chalk.hex(C.ochre)(c)); return `\u0000${keep.length - 1}\u0000`; });
  s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g, (_m, label, url) => { keep.push(chalk.hex(C.bright).underline(label) + t.dim(' ' + host(url))); return `\u0000${keep.length - 1}\u0000`; });
  s = s.replace(/\*\*([^*\n]+)\*\*/g, (_m, b) => t.bright(b));
  s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?=[^*\w]|$)/g, (_m, pre, i) => pre + chalk.italic(i));
  s = s.replace(/\*\*([^*\n]*)$/, (_m, b) => t.bright(b));          // bold still being written
  return t.text(s).replace(/\u0000(\d+)\u0000/g, (_m, n) => keep[Number(n)]);
}

export function renderMarkdown(src: string, width = 80, streaming = false): string {
  src = src.replace(/\s*\[K\d{1,2}\]/g, '');
  if (streaming) src = src.replace(/\[\[[A-Z]*\]?$/, '').replace(/\s*\[K\d{0,2}$/, '');   // a marker or tag still arriving
  const w = Math.max(20, width);
  const out: string[] = [];
  const lines = src.split('\n');
  let fence: { lang: string; body: string[] } | null = null;
  const flushFence = (closed: boolean) => {
    if (!fence) return;
    let body = fence.body.join('\n');
    try { body = highlight(body, { language: fence.lang || undefined, ignoreIllegals: true, theme: code as any }); } catch { body = t.text(body); }
    out.push(t.border('  ╭─') + (fence.lang ? ' ' + t.dim(fence.lang) : ''));
    for (const l of body.split('\n')) out.push(t.border('  │ ') + l);
    out.push(t.border(closed ? '  ╰─' : '  ╎'));
    fence = null;
  };
  for (const line of lines) {
    const f = line.match(/^\s*```\s*([\w+-]*)\s*$/);
    if (fence) { if (f) flushFence(true); else fence.body.push(line); continue; }
    if (f) { fence = { lang: f[1] || '', body: [] }; continue; }
    const mark = line.trim().match(/^\[\[(OFFICIAL|STUDENTS|GENERAL)\]\]$/);
    if (mark) { if (out.length && out[out.length - 1] !== '') out.push(''); out.push(sectionRule(SECTION[mark[1]], w)); continue; }
    if (!line.trim()) { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { out.push(t.coral.bold(m[2])); continue; }
    if ((m = line.match(/^\s*>\s?(.*)$/))) { for (const l of wrapAnsi(chalk.italic(inline(m[1])), w - 4, { hard: true }).split('\n')) out.push(t.ochre('  ▎ ') + l); continue; }
    if ((m = line.match(/^(\s*)[-*+]\s+(.*)$/))) { out.push(...hang(t.ochre('•'), inline(m[2]), w, 2 + Math.min(m[1].length, 4))); continue; }
    if ((m = line.match(/^(\s*)(\d{1,3})[.)]\s+(.*)$/))) { out.push(...hang(t.ochre(m[2] + '.'), inline(m[3]), w, 2 + Math.min(m[1].length, 4))); continue; }
    out.push(...wrapAnsi(inline(line.trim()), w, { hard: true }).split('\n'));
  }
  flushFence(!streaming);
  while (out.length && out[out.length - 1] === '') out.pop();
  return out.join('\n');
}

function hang(bullet: string, text: string, w: number, indent: number): string[] {
  const pad = ' '.repeat(indent);
  const bw = bullet.replace(/\u001b\[[0-9;]*m/g, '').length + 1;
  const lines = wrapAnsi(text, w - indent - bw, { hard: true }).split('\n');
  return lines.map((l, i) => (i === 0 ? pad + bullet + ' ' : pad + ' '.repeat(bw)) + l);
}

export function sectionRule(title: string, w: number): string {
  const label = ' ' + title + ' ';
  return t.border('──') + t.coral.bold(label) + t.border('─'.repeat(Math.max(2, Math.min(w, 72) - label.length - 2)));
}
