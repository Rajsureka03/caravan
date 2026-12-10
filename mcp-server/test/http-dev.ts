// Local MCP-over-HTTP server for browser tests: POST /api/agent-mcp → the same handler the Worker uses, with an
// in-memory store (one per process). Run: node dist/test/http-dev.js 8812
import { createServer } from 'node:http';
import { handleMcpHttp } from '../src/http.js';
import { MemoryStore } from '../src/store.js';

const store = new MemoryStore(); store.set.quiet_start = 0; store.set.quiet_end = 0;
const port = Number(process.argv[2] || 8812);
createServer(async (req, res) => {
  if (req.url === '/__state') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ signals: store.signals, outreach: store.outreach, reminders: store.reminders, recs: store.recs, settings: store.set, dispatch: store.dispatch })); return; }
  const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
  const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  const r = await handleMcpHttp(new Request('http://localhost' + req.url, { method: req.method, headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }), { store, memberName: 'Sam' });
  res.statusCode = r.status; r.headers.forEach((v, k) => res.setHeader(k, v)); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, () => console.log('mcp dev on', port));
