'use client';
import { Fragment, type ReactNode } from 'react';

/**
 * A small, safe Markdown renderer for answers (Dec 16, 2026): paragraphs, - / 1. lists, **bold**, `code`, ``` blocks and
 * [links](https://…) or bare https links. It builds React elements only (no HTML injection); long URLs and code wrap or
 * scroll inside their own box.
 */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s)]+)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0], k = `${key}-${i++}`;
    if (t.startsWith('**')) out.push(<strong key={k} className="font-semibold text-ink">{t.slice(2, -2)}</strong>);
    else if (t.startsWith('`')) out.push(<code key={k} className="rounded bg-white/[0.08] px-1 py-0.5 font-mono text-[13px] [overflow-wrap:anywhere]">{t.slice(1, -1)}</code>);
    else if (t.startsWith('[')) { const mm = /^\[([^\]]+)\]\((.+)\)$/.exec(t)!; out.push(<a key={k} href={mm[2]} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline decoration-white/30 underline-offset-4 [overflow-wrap:anywhere]">{mm[1]}</a>); }
    else out.push(<a key={k} href={t} target="_blank" rel="noopener noreferrer" className="text-ink underline decoration-white/30 underline-offset-4 [overflow-wrap:anywhere]">{t}</a>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let i = 0, b = 0;
  while (i < lines.length) {
    const l = lines[i]!;
    if (l.startsWith('```')) {
      const code: string[] = []; i++;
      while (i < lines.length && !lines[i]!.startsWith('```')) code.push(lines[i++]!);
      i++;
      blocks.push(<pre key={b++} className="overflow-x-auto rounded-xl border border-white/[0.08] bg-black/40 p-3 font-mono text-[13px] leading-5 text-ink"><code>{code.join('\n')}</code></pre>);
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const ordered = /^\s*\d+\./.test(l), items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i]!)) items.push(lines[i++]!.replace(/^\s*([-*]|\d+\.)\s+/, ''));
      const Tag = ordered ? 'ol' : 'ul';
      // Dec 17, 2026: each bullet sits in its own soft, almost-clear bubble, left-aligned; numbered lists keep their numbers.
      blocks.push(ordered
        ? <Tag key={b++} className="grid gap-1 pl-5 list-decimal marker:text-ink-faint">{items.map((it, j) => <li key={j}>{inline(it, `${b}-${j}`)}</li>)}</Tag>
        : <Tag key={b++} className="cv-bullets grid justify-items-start gap-1.5">{items.map((it, j) => <li key={j} className="cv-bubble">{inline(it, `${b}-${j}`)}</li>)}</Tag>);
      continue;
    }
    if (!l.trim()) { i++; continue; }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !lines[i]!.startsWith('```') && !/^\s*([-*]|\d+\.)\s+/.test(lines[i]!)) para.push(lines[i++]!);
    blocks.push(<p key={b++}>{para.map((p, j) => <Fragment key={j}>{j > 0 && <br />}{inline(p, `${b}-${j}`)}</Fragment>)}</p>);
  }
  return <div className="grid gap-2 text-[15px] leading-6 text-ink-soft [overflow-wrap:anywhere]">{blocks}</div>;
}
