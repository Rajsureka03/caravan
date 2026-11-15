import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Static, Text, useApp, useInput, useStdout } from 'ink';
import type { Check } from '../config.js';
import type { Identity, Provider } from '../providers/types.js';
import { historyWindow, usage, type Turn } from '../session.js';
import { C, t } from '../theme.js';
import { assistantBlock, banner, header, helpText, tokensTable, userBlock } from './render.js';

type Item = { key: string; text: string };
type Mode = 'chat' | 'login-email' | 'login-password';

export interface AppProps { provider: Provider; checks: Check[]; historyTurns: number; columns?: number }

export function App({ provider, checks, historyTurns, columns }: AppProps) {
  const { exit } = useApp();
  const { stdout } = useStdout();
  const width = Math.max(40, Math.min((columns || stdout?.columns || 80) - 2, 100));

  const [items, setItems] = useState<Item[]>(() => [{ key: 'h', text: header(provider.name, width) },
    ...checks.map((c, i) => ({ key: 'c' + i, text: banner(c.level, c.title, c.detail, width) }))]);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [conn, setConn] = useState<'connecting' | 'ready' | 'failed'>(checks.some((c) => c.level === 'error') ? 'failed' : 'connecting');
  const [live, setLive] = useState<Turn | null>(null);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<Mode>('chat');
  const [notice, setNotice] = useState('');
  const [frame, setFrame] = useState(0);
  const [nTurns, setNTurns] = useState(historyTurns);

  const turns = useRef<Turn[]>([]);
  const liveRef = useRef<Turn | null>(null);
  const abort = useRef<AbortController | null>(null);
  const flushT = useRef<NodeJS.Timeout | null>(null);
  const lastCtrlC = useRef(0);
  const loginEmail = useRef('');
  const lastQuestion = useRef('');
  const seq = useRef(0);
  const inputRef = useRef('');

  const note = useCallback((text: string) => setItems((xs) => [...xs, { key: 'n' + ++seq.current, text }]), []);

  const connect = useCallback(async () => {
    if (checks.some((c) => c.level === 'error')) return;
    setConn('connecting');
    try {
      const id = await provider.connect();
      setIdentity(id); setConn('ready');
      if (!id.signedIn) note(banner('warn', 'Not signed in', 'Ask Caravan answers with your school’s official pages and needs a Caravan account. Type /login (or set CARAVAN_EMAIL and CARAVAN_PASSWORD).', width));
      else if (!id.school) note(banner('warn', 'No school on your profile', 'Type /school followed by your school’s name.', width));
    } catch (e) {
      setConn('failed');
      note(banner('error', 'Couldn’t connect', (e as Error).message, width));
    }
  }, [provider, checks, note, width]);

  useEffect(() => { void connect(); }, [connect]);

  // spinner while working
  useEffect(() => {
    if (!live && conn !== 'connecting') return;
    const id = setInterval(() => setFrame((f) => f + 1), 90);
    return () => clearInterval(id);
  }, [live, conn]);

  const flush = useCallback(() => {
    if (flushT.current) return;
    flushT.current = setTimeout(() => { flushT.current = null; if (liveRef.current) setLive({ ...liveRef.current }); }, 32);
  }, []);

  const finish = useCallback((turn: Turn) => {
    if (flushT.current) { clearTimeout(flushT.current); flushT.current = null; }
    turn.ms = Date.now() - turn.startedAt;
    turns.current = [...turns.current, turn];
    liveRef.current = null; abort.current = null;
    setItems((xs) => [...xs, { key: 't' + turn.id, text: userBlock(turn, width) + '\n\n' + assistantBlock(turn, width, 0) + '\n' }]);
    setLive(null);
  }, [width]);

  const ask = useCallback(async (question: string) => {
    const turn: Turn = { id: turns.current.length + 1, question, status: 'streaming', steps: [], stream: '', startedAt: Date.now() };
    const ac = new AbortController();
    abort.current = ac; liveRef.current = turn; setLive({ ...turn });
    lastQuestion.current = question;
    const history = historyWindow(turns.current, nTurns);
    try {
      for await (const ev of provider.ask({ question, history, signal: ac.signal })) {
        if (ac.signal.aborted) break;
        if (ev.type === 'status') turn.steps.push({ kind: ev.kind, detail: ev.detail, n: ev.n });
        else if (ev.type === 'delta') turn.stream += ev.text;
        else if (ev.type === 'done') { turn.final = ev.answer; turn.status = 'done'; }
        else if (ev.type === 'error') { turn.error = { code: ev.code, message: ev.message }; turn.status = 'error'; }
        flush();
      }
    } catch (e) {
      if (!ac.signal.aborted) { turn.status = 'error'; turn.error = { code: 'error', message: (e as Error).message || 'Something went wrong.' }; }
    }
    if (ac.signal.aborted) turn.status = 'stopped';
    else if (turn.status === 'streaming') { turn.status = 'error'; turn.error = { code: 'stream', message: 'The answer ended early. Try again.' }; }
    finish(turn);
  }, [provider, nTurns, flush, finish]);

  const command = useCallback(async (line: string) => {
    const [cmd, ...rest] = line.slice(1).split(/\s+/);
    const arg = rest.join(' ').trim();
    switch (cmd.toLowerCase()) {
      case 'help': note(helpText()); break;
      case 'tokens': note(tokensTable(usage(turns.current, nTurns), nTurns)); break;
      case 'history': {
        const n = Number(arg);
        if (!arg || !Number.isFinite(n)) { note(t.dim(`  History window: ${nTurns} turns. Change it with /history 0–10.`)); break; }
        const v = Math.min(Math.max(Math.round(n), 0), 10); setNTurns(v); note(t.dim(`  History window set to ${v} turn${v === 1 ? '' : 's'}.`)); break;
      }
      case 'school':
        if (!provider.setSchool) { note(t.dim('  This provider doesn’t use a school.')); break; }
        if (!arg) { note(t.dim(`  Asking about: ${identity?.school || 'no school set'}. Change it with /school <name>.`)); break; }
        provider.setSchool(arg); setIdentity((id) => (id ? { ...id, school: arg } : id)); note(t.green('  ● ') + t.text('Now asking about ' + arg + '.')); break;
      case 'login':
        if (!provider.login) { note(t.dim('  This provider has no sign-in.')); break; }
        setMode('login-email'); break;
      case 'logout':
        if (provider.logout) { await provider.logout(); setIdentity({ label: 'Not signed in', signedIn: false }); note(t.dim('  Signed out. Your saved session was removed.')); }
        break;
      case 'retry': await connect(); break;
      case 'clear':
        turns.current = [];
        stdout?.write('\u001b[2J\u001b[3J\u001b[H');
        setItems([{ key: 'h' + ++seq.current, text: header(provider.name, width) }]);
        break;
      case 'exit': case 'quit': abort.current?.abort(); exit(); break;
      default: note(t.ochre('  Unknown command /' + cmd) + t.dim(' · /help lists them'));
    }
  }, [note, nTurns, provider, identity, connect, stdout, width, exit]);

  const submit = useCallback(async (raw: string) => {
    const value = raw.replace(/\s+$/, '');
    if (mode === 'login-email') { if (!value) { setMode('chat'); return; } loginEmail.current = value.trim(); setMode('login-password'); return; }
    if (mode === 'login-password') {
      setMode('chat');
      try { const id = await provider.login!(loginEmail.current, value); setIdentity(id); note(t.green('  ● ') + t.text('Signed in as ' + id.label) + (id.school ? t.dim(' · ' + id.school) : '')); }
      catch (e) { note(banner('error', 'Sign-in failed', (e as Error).message, width)); }
      return;
    }
    if (!value.trim()) return;
    if (/^\/[a-z]/i.test(value.trim())) { await command(value.trim()); return; }
    if (conn !== 'ready') { note(banner('warn', 'Not connected', 'Fix the problem above, then type /retry.', width)); return; }
    void ask(value.trim());
  }, [mode, provider, note, width, command, conn, ask]);

  useInput((ch, key) => {
    if (key.ctrl && ch === 'c') {
      if (abort.current) { abort.current.abort(); return; }                       // stop the stream, keep the shell
      if (mode !== 'chat') { setMode('chat'); inputRef.current = ''; setInput(''); return; }
      if (inputRef.current) { inputRef.current = ''; setInput(''); return; }
      if (Date.now() - lastCtrlC.current < 1500) { exit(); return; }
      lastCtrlC.current = Date.now(); setNotice('Press Ctrl+C again to exit'); setTimeout(() => setNotice(''), 1500); return;
    }
    if (key.escape) { if (abort.current) abort.current.abort(); else if (mode !== 'chat') { setMode('chat'); inputRef.current = ''; setInput(''); } return; }
    if (abort.current) return;                                                     // typing is paused while an answer streams
    // Enter arrives as '\r' with key.return. Alt+Enter arrives as '\r' WITHOUT key.return (Ink drops the meta flag),
    // Ctrl+J as '\n'. Fast typing can land in the same chunk as Enter ("job?\r"); a paste keeps its line breaks.
    const put = (v: string) => { inputRef.current = v; setInput(v); };
    const cur = inputRef.current;
    const send = (text: string) => {
      if (text.endsWith('\\')) { put(text.slice(0, -1) + '\n'); return; }      // backslash continuation
      put(''); void submit(text);
    };
    if (ch === '\r' || ch === '\n' || key.return) {
      if (key.return && !key.shift && !key.meta) send(cur);
      else put(cur + '\n');                                                        // Alt+Enter, Shift+Enter, Ctrl+J: new line
      return;
    }
    if (key.backspace || key.delete) { put(cur.slice(0, -1)); return; }
    if (key.ctrl && ch === 'u') { put(''); return; }
    if (key.upArrow && !cur && lastQuestion.current) { put(lastQuestion.current); return; }
    if (key.tab || key.upArrow || key.downArrow || key.leftArrow || key.rightArrow || key.ctrl) return;
    if (!ch) return;
    const body = ch.replace(/\r\n?/g, '\n');
    if (ch.length > 1 && /\r$/.test(ch) && !/[\r\n]/.test(ch.slice(0, -1))) { send(cur + body.slice(0, -1)); return; }   // typed text + Enter in one chunk
    put(cur + body);
  });

  const u = usage(turns.current, nTurns);
  const tokens = u.sessionIn + u.sessionOut + u.estimatedOut;
  const status = conn === 'connecting' ? t.ochre('◌ connecting…')
    : conn === 'failed' ? t.red('✕ not connected') + t.dim(' · /retry')
    : identity?.signedIn ? t.green('●') + t.dim(' ' + identity.label) : t.ochre('○ not signed in') + t.dim(' · /login');
  const meta = [identity?.school, `history ${nTurns}`, tokens ? `${(tokens / 1000).toFixed(1)}k tokens` : ''].filter(Boolean).join(' · ');

  const prompt = mode === 'login-email' ? 'Email' : mode === 'login-password' ? 'Password' : '';
  const shown = mode === 'login-password' ? '•'.repeat(input.length) : input;
  const lines = shown.split('\n');

  return (
    <>
      <Static items={items}>{(it) => <Text key={it.key}>{it.text}{'\n'}</Text>}</Static>
      {live && <Box flexDirection="column" marginBottom={1}><Text>{userBlock(live, width)}{'\n\n'}{assistantBlock(live, width, frame)}</Text></Box>}
      <Text>{status}{meta ? t.dim(' · ' + meta) : ''}</Text>
      <Box borderStyle="round" borderColor={live ? C.border : C.ochre} paddingX={1} flexDirection="column" width={Math.min(width + 2, 102)}>
        {live ? <Text>{t.dim('Answering… Ctrl+C or Esc stops it')}</Text>
          : lines.map((l, i) => <Text key={i}>{i === 0 ? t.ochre((prompt ? prompt + ' ' : '') + '❯ ') : '  '}{t.bright(l)}{i === lines.length - 1 ? t.ochre('▌') : ''}{i === 0 && !input && !prompt ? t.dim('Ask about your school, visas, housing, jobs…') : ''}</Text>)}
      </Box>
      <Text>{notice ? t.ochre('  ' + notice) : t.dim('  enter send · alt+enter new line · ctrl+c stop · ↑ last · /help · /tokens')}</Text>
    </>
  );
}
