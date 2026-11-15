import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { render } from 'ink-testing-library';
import { App } from '../src/ui/App.js';
import { DemoProvider } from '../src/providers/demo.js';

const plain = (s = '') => s.replace(/\u001b\[[0-9;]*m/g, '');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(fn: () => boolean, ms = 6000) { const end = Date.now() + ms; while (Date.now() < end) { if (fn()) return; await sleep(25); } throw new Error('timed out'); }
async function type(stdin: { write: (s: string) => void }, s: string) { for (const ch of s) { stdin.write(ch); await sleep(4); } }
const all = (r: { frames: string[] }) => plain(r.frames.join('\n'));

test('full turn: header, steps with counters, streamed answer, parts, sources, footer', async () => {
  const r = render(<App provider={new DemoProvider(0.05)} checks={[]} historyTurns={3} columns={90} />);
  await until(() => /demo@caravan\.local/.test(plain(r.lastFrame())));
  assert.match(all(r), /┌─+┐\n│  CARAVAN AI ── Terminal Assistant \(Powered by Demo \(offline\)\)/);
  await type(r.stdin, 'Can I work on campus?'); r.stdin.write('\r');
  await until(() => /step 01/.test(all(r)));
  await until(() => /✓ \d+\.\ds · 2 searches · 6\.1k in \/ 412 out/.test(all(r)));
  const out = all(r);
  assert.match(out, /─ 01 ─ You\n  Can I work on campus\?/);
  assert.match(out, /step 02 Read oie\.gatech\.edu\/employment/);
  assert.match(out, /── Official sources ──/);
  assert.match(out, /── What students say ──/);
  assert.match(out, /\[1\] Employment for F-1 students/);
  assert.match(out, /│ hours = \[6, 5, 4, 5\]/);
  r.stdin.write('/tokens'); await sleep(20); r.stdin.write('\r');
  await until(() => /Session tokens/.test(all(r)));
  assert.match(all(r), /6\.1k in \/ 412 out over 1 answer/);
  assert.match(all(r), /History window\s+1 of 3 turns/);
  r.unmount();
});

test('Ctrl+C mid-stream stops the answer, keeps the app; twice when idle exits', async () => {
  const r = render(<App provider={new DemoProvider(1)} checks={[]} historyTurns={3} columns={90} />);
  await until(() => /demo@caravan\.local/.test(plain(r.lastFrame())));
  await type(r.stdin, 'hello'); r.stdin.write('\r');
  await until(() => /Writing the answer|Searching/.test(plain(r.lastFrame())));
  r.stdin.write('\u0003');
  await until(() => /⏹ Stopped/.test(all(r)));
  assert.match(plain(r.lastFrame()), /Ask about your school/, 'input is back');
  r.stdin.write('\u0003'); await sleep(30);
  assert.match(plain(r.lastFrame()), /Press Ctrl\+C again to exit/);
  r.unmount();
});

test('multi-line input: backslash continuation and Alt+Enter; ↑ recalls; unknown command', async () => {
  const r = render(<App provider={new DemoProvider(0.05)} checks={[]} historyTurns={3} columns={90} />);
  await until(() => /demo@caravan\.local/.test(plain(r.lastFrame())));
  await type(r.stdin, 'line one\\'); r.stdin.write('\r'); await sleep(20);
  await type(r.stdin, 'line two'); r.stdin.write('\u001b\r'); await sleep(20);
  await type(r.stdin, 'three'); await sleep(20);
  const f = plain(r.lastFrame());
  assert.match(f, /❯ line one\s*│\n│\s+line two\s*│\n│\s+three▌/);
  r.stdin.write('\r');
  await until(() => /✓ \d/.test(all(r)));
  assert.match(all(r), /─ 01 ─ You\n  line one\n  line two\n  three/);
  r.stdin.write('\u001b[A'); await sleep(30);
  assert.match(plain(r.lastFrame()), /❯ line one/);
  r.stdin.write('\u0015'); await sleep(20);
  await type(r.stdin, '/nope'); r.stdin.write('\r');
  await until(() => /Unknown command \/nope/.test(all(r)));
  r.unmount();
});

test('pre-flight banner renders for a missing key', async () => {
  const r = render(<App provider={new DemoProvider(0.05)} checks={[{ level: 'error', title: 'Zapier isn’t configured', detail: 'Set ZAPIER_MCP_ENDPOINT.' }]} historyTurns={3} columns={90} />);
  await sleep(50);
  const f = all(r);
  assert.match(f, /╭─+╮\n│ ✕ Zapier isn’t configured/);
  assert.match(f, /✕ not connected/);
  r.unmount();
});
