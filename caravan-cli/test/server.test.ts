// Tests the edge function's stream reader (pumpAnthropic) against a simulated Anthropic stream.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { transformSync } from 'esbuild';

const src = fs.readFileSync(new URL('../supabase/functions/ask-stream/index.ts', import.meta.url), 'utf8');
const start = src.indexOf('export async function pumpAnthropic');
const end = src.indexOf('\n}\n', start) + 2;
const js = transformSync(src.slice(start, end).replace('export ', ''), { loader: 'ts' }).code;
const pumpAnthropic = new Function(js + '\nreturn pumpAnthropic;')();

const sse = (evs: any[]) => evs.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
function body(text: string) { const b = new TextEncoder().encode(text); return new ReadableStream({ start(c) { for (let i = 0; i < b.length; i += 23) c.enqueue(b.slice(i, i + 23)); c.close(); } }); }

test('pumpAnthropic rebuilds blocks and reports steps', async () => {
  const evs = [
    { type: 'message_start', message: { usage: { input_tokens: 1200 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'server_tool_use', id: 'srv_1', name: 'web_search', input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"query":"gatech on-cam' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: 'pus jobs"}' } },
    { type: 'content_block_stop', index: 0 },
    { type: 'content_block_start', index: 1, content_block: { type: 'web_search_tool_result', tool_use_id: 'srv_1', content: [{ type: 'web_search_result', url: 'https://oie.gatech.edu/x', title: 'OIE' }] } },
    { type: 'content_block_stop', index: 1 },
    { type: 'content_block_start', index: 2, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 2, delta: { type: 'text_delta', text: '[[OFFICIAL]]\nUp to ' } },
    { type: 'content_block_delta', index: 2, delta: { type: 'citations_delta', citation: { type: 'web_search_result_location', url: 'https://oie.gatech.edu/x', title: 'OIE', cited_text: '20 hours' } } },
    { type: 'content_block_delta', index: 2, delta: { type: 'text_delta', text: '**20 hours** a week.' } },
    { type: 'content_block_stop', index: 2 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 57 } },
    { type: 'message_stop' },
  ];
  const got: any[] = [];
  const r = await pumpAnthropic(body(sse(evs)), (name: string, data: any) => got.push([name, data]));
  assert.equal(r.stop, 'end_turn'); assert.equal(r.input, 1200); assert.equal(r.output, 57); assert.equal(r.searches, 1);
  assert.deepEqual(r.blocks[0].input, { query: 'gatech on-campus jobs' });
  assert.equal(r.blocks[1].content[0].url, 'https://oie.gatech.edu/x');
  assert.equal(r.blocks[2].text, '[[OFFICIAL]]\nUp to **20 hours** a week.');
  assert.equal(r.blocks[2].citations.length, 1);
  assert.deepEqual(got.map((g) => g[0]), ['status', 'status', 'delta', 'delta']);
  assert.deepEqual(got[0][1], { kind: 'search', query: 'gatech on-campus jobs', n: 1 });
  assert.equal(got[1][1].kind, 'writing');
});

test('pumpAnthropic: pause_turn, fetch step, and an error event', async () => {
  const r = await pumpAnthropic(body(sse([
    { type: 'content_block_start', index: 0, content_block: { type: 'server_tool_use', id: 'f1', name: 'web_fetch', input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"url":"https://oie.gatech.edu/x"}' } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'pause_turn' }, usage: { output_tokens: 3 } },
  ])), () => {});
  assert.equal(r.stop, 'pause_turn');
  assert.equal(r.blocks[0].input.url, 'https://oie.gatech.edu/x');
  await assert.rejects(pumpAnthropic(body(sse([{ type: 'error', error: { type: 'overloaded_error' } }])), () => {}), /overloaded/);
});
