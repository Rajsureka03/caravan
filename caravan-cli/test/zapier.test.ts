import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { ZapierProvider } from '../src/providers/zapier.js';
import { loadSettings } from '../src/config.js';

test('zapier MCP: initialize, pick the chat tool, call it (SSE reply), replay as a stream; 401 is friendly', async () => {
  const calls: any[] = []; let deny = false;
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
      if (deny) { res.writeHead(401); return res.end(); }
      const m = JSON.parse(b); calls.push({ m, auth: req.headers.authorization, sid: req.headers['mcp-session-id'] });
      if (m.method === 'notifications/initialized') { res.writeHead(202); return res.end(); }
      const reply = (result: any) => ({ jsonrpc: '2.0', id: m.id, result });
      if (m.method === 'initialize') { res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 'S1' }); return res.end(JSON.stringify(reply({ protocolVersion: '2025-06-18', capabilities: {} }))); }
      if (m.method === 'tools/list') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(reply({ tools: [{ name: 'gmail_send_email' }, { name: 'chatgpt_conversation' }] }))); }
      if (m.method === 'tools/call') { res.writeHead(200, { 'content-type': 'text/event-stream' }); return res.end('event: message\ndata: ' + JSON.stringify(reply({ content: [{ type: 'text', text: 'Up to **20 hours** a week.' }] })) + '\n\n'); }
    });
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const s = loadSettings(['--zapier']); s.zapier.endpoint = `http://127.0.0.1:${(srv.address() as any).port}/mcp`; s.zapier.apiKey = 'zk';
  const p = new ZapierProvider(s);
  try {
  const id = await p.connect();
  assert.equal(id.label, 'Zapier tool: chatgpt_conversation');
  const evs: any[] = [];
  for await (const e of p.ask({ question: 'Can I work?', history: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }], signal: new AbortController().signal })) evs.push(e);
  const call = calls.find((c) => c.m.method === 'tools/call');
  assert.equal(call.auth, 'Bearer zk'); assert.equal(call.sid, 'S1');
  assert.equal(call.m.params.name, 'chatgpt_conversation');
  assert.match(call.m.params.arguments.instructions, /Student: hi\n\nAssistant: hello\n\nStudent: Can I work\?/);
  assert.equal(evs.filter((e) => e.type === 'delta').map((e) => e.text).join(''), 'Up to **20 hours** a week.');
  assert.equal(evs.at(-1).type, 'done');
  deny = true;
  const out: any[] = []; for await (const e of p.ask({ question: 'q', history: [], signal: new AbortController().signal })) out.push(e);
  assert.match(out.at(-1).message, /refused the key/);
  } finally { srv.closeAllConnections(); srv.close(); }
});
