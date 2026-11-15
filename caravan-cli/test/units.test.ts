import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown } from '../src/markdown.js';
import { historyWindow, usage, type Turn } from '../src/session.js';
import { preflight, loadSettings } from '../src/config.js';

const plain = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '');

test('markdown: sections, bold, lists, quotes, code, tags', () => {
  const out = renderMarkdown('[[OFFICIAL]]\nWork **20 hours** a week [K1].\n\n1. Find a job\n- Library\n> Ask your DSO\n\n```python\nx = 1  # note\n```', 60);
  const p = plain(out);
  assert.match(p, /── Official sources ──/);
  assert.match(p, /Work 20 hours a week\./);
  assert.doesNotMatch(p, /\[K1\]|\*\*/);
  assert.match(p, /  1\. Find a job/);
  assert.match(p, /  • Library/);
  assert.match(p, /▎ Ask your DSO/);
  assert.match(p, /╭─ python/);
  assert.match(p, /│ x = 1  # note/);
  assert.match(out, /\u001b\[/, 'has colour');
});

test('markdown: half-written marker, tag and fence while streaming', () => {
  const p = plain(renderMarkdown('Hello [[OFFI', 60, true));
  assert.equal(p.trim(), 'Hello');
  assert.equal(plain(renderMarkdown('See this [K', 60, true)).trim(), 'See this');
  assert.match(plain(renderMarkdown('```js\nlet a', 60, true)), /╎/, 'open fence drawn open');
  assert.match(plain(renderMarkdown('**Deadline: Nov', 60, true)), /Deadline: Nov/);
});

test('markdown: links show label + host, wraps to width', () => {
  const p = plain(renderMarkdown('Read [the OIE page](https://www.oie.gatech.edu/employment/) now. ' + 'word '.repeat(40), 40));
  assert.match(p, /the OIE page\s+oie\.gatech\.edu\/employment/);
  for (const l of p.split('\n')) assert.ok(l.length <= 40, 'line too long: ' + l);
});

const turn = (id: number, q: string, a: string, status: Turn['status'] = 'done'): Turn => ({ id, question: q, status, steps: [], stream: a, startedAt: 0, final: status === 'done' ? { text: a, usage: { input: 100, output: 10 } } : undefined });

test('history: sliding window of the last N finished turns, capped at 2,000 chars', () => {
  const ts = [turn(1, 'q1', 'a1'), turn(2, 'q2', 'x'.repeat(5000)), turn(3, 'q3', '', 'error'), turn(4, 'q4', 'a4 [[STUDENTS]] tip', 'stopped')];
  const h = historyWindow(ts, 2);
  assert.deepEqual(h.map((m) => m.role), ['user', 'assistant', 'user', 'assistant']);
  assert.equal(h[0].content, 'q2');
  assert.equal(h[1].content.length, 2000);
  assert.equal(h[3].content, 'a4  tip');
  assert.equal(historyWindow(ts, 0).length, 0);
  const u = usage(ts, 2);
  assert.equal(u.sessionIn, 200); assert.equal(u.reported, 2); assert.equal(u.windowTurns, 2);
});

test('preflight: missing Zapier endpoint is an error; bot id alone explains why', () => {
  const s = loadSettings(['--zapier']);
  s.zapier.endpoint = undefined; s.zapier.botId = 'abc';
  const c = preflight(s);
  assert.equal(c[0].level, 'error');
  assert.match(c[1].title, /no public API/);
  const d = loadSettings(['--demo']);
  assert.equal(preflight(d).length, 0);
});
