import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { CaravanProvider } from '../src/providers/caravan.js';
import { loadSettings } from '../src/config.js';

function server(handler: http.RequestListener): Promise<{ url: string; close: () => void }> {
  return new Promise((res) => { const s = http.createServer(handler); s.listen(0, '127.0.0.1', () => { const a = s.address() as any; res({ url: `http://127.0.0.1:${a.port}`, close: () => { s.closeAllConnections(); s.close(); } }); }); });
}
function provider(url: string) {
  const s = loadSettings([]); s.caravan.url = url; s.caravan.sessionFile = '/tmp/caravan-cli-test-' + process.pid + '.json';
  const p = new CaravanProvider(s) as any;
  p.sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { email: 'a@b.c', id: 'u' } } } }) } };
  p.profile = { school: 'Georgia Institute of Technology', segment: 'incoming', country: 'India', hobbies: ['Cricket'] };
  return p as CaravanProvider;
}

test('caravan: streams status, deltas and the final parts from ask-stream (split chunks)', async () => {
  let seen: any = null;
  const srv = await server((req, res) => {
    let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
      seen = { path: req.url, auth: req.headers.authorization, body: JSON.parse(b) };
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const evs = ['event: status\ndata: {"kind":"search","query":"gt jobs","n":1}\n\n', 'event: status\ndata: {"kind":"writing"}\n\n',
        'event: delta\ndata: {"text":"[[OFFICIAL]]\\nYes"}\n\n', 'event: delta\ndata: {"text":", **20 hours**."}\n\n',
        'event: done\ndata: {"official":{"text":"Yes, **20 hours**.","sources":[{"url":"https://gatech.edu/x","title":"X"}]},"students":{"text":"","sources":[]},"general":{"text":"","sources":[]},"searches":1,"usage":{"input":900,"output":20}}\n\n'];
      const raw = evs.join(''); let i = 0;
      const tick = () => { if (i >= raw.length) return res.end(); res.write(raw.slice(i, i + 37)); i += 37; setTimeout(tick, 2); };
      tick();
    });
  });
  const p = provider(srv.url);
  const got: any[] = [];
  for await (const ev of p.ask({ question: 'jobs?', history: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }], signal: new AbortController().signal })) got.push(ev);
  srv.close();
  assert.equal(seen.path, '/functions/v1/ask-stream');
  assert.equal(seen.auth, 'Bearer tok');
  assert.equal(seen.body.school, 'Georgia Institute of Technology');
  assert.deepEqual(seen.body.profile.interests, ['Cricket']);
  assert.equal(seen.body.history.length, 2);
  assert.deepEqual(got.map((e) => e.type), ['status', 'status', 'delta', 'delta', 'done']);
  assert.equal(got[0].detail, 'gt jobs');
  assert.equal(got[2].text + got[3].text, '[[OFFICIAL]]\nYes, **20 hours**.');
  assert.equal(got[4].answer.usage.input, 900);
});

test('caravan: friendly errors for 404 (not deployed), 401, server error event, abort', async () => {
  let mode = 404;
  const srv = await server((req, res) => {
    req.resume(); req.on('end', () => {
      if (mode === 404) { res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{}'); }
      if (mode === 401) { res.writeHead(401, { 'content-type': 'application/json' }); return res.end('{"code":"not_signed_in"}'); }
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      if (mode === 1) return res.end('event: error\ndata: {"code":"rate_limited","message":"Daily limit reached. Try again tomorrow."}\n\n');
      res.write('event: status\ndata: {"kind":"search","query":"q","n":1}\n\n');   // then hangs until aborted
    });
  });
  const p = provider(srv.url);
  const run = async (signal = new AbortController().signal) => { const out: any[] = []; for await (const e of p.ask({ question: 'q', history: [], signal })) out.push(e); return out; };
  assert.match((await run())[0].message, /isn’t deployed/);
  mode = 401; assert.match((await run())[0].message, /sign-in expired/);
  mode = 1; assert.equal((await run())[0].code, 'rate_limited');
  mode = 2; const ac = new AbortController(); setTimeout(() => ac.abort(), 150);
  const t0 = Date.now(); const out = await run(ac.signal);
  assert.ok(Date.now() - t0 < 2000, 'abort returns promptly');
  assert.deepEqual(out.map((e) => e.type), ['status'], 'no error after a user abort');
  srv.close();
});
