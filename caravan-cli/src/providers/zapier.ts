// Zapier MCP (experimental): calls one tool on your Zapier MCP server over MCP's Streamable HTTP transport (JSON-RPC).
// Zapier Chatbots have no public API, so the answer comes from a Zapier action you expose there (for example an AI
// step that answers a question). Tools return whole results, so the typing effect is replayed locally.
import type { Settings } from '../config.js';
import { readSse } from './sse.js';
import { ProviderError, type AskInput, type Identity, type Provider, type StreamEvent } from './types.js';

type Rpc = { jsonrpc: '2.0'; id?: number; method: string; params?: unknown };

export class ZapierProvider implements Provider {
  name = 'Zapier MCP';
  private session = '';
  private nextId = 1;
  private tool = '';

  constructor(private s: Settings) {}

  private headers(): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18' };
    if (this.s.zapier.apiKey) h.Authorization = 'Bearer ' + this.s.zapier.apiKey;
    if (this.session) h['Mcp-Session-Id'] = this.session;
    return h;
  }

  private async rpc(method: string, params: unknown, signal?: AbortSignal, notify = false): Promise<any> {
    const msg: Rpc = { jsonrpc: '2.0', method, params };
    if (!notify) msg.id = this.nextId++;
    let r: Response;
    try { r = await fetch(this.s.zapier.endpoint!, { method: 'POST', headers: this.headers(), body: JSON.stringify(msg), signal: signal || AbortSignal.timeout(30000) }); }
    catch (e) { if (signal?.aborted) throw e; throw new ProviderError('offline', 'Can’t reach your Zapier MCP server. Check the URL and your connection.'); }
    const sid = r.headers.get('mcp-session-id'); if (sid) this.session = sid;
    if (r.status === 401 || r.status === 403) throw new ProviderError('auth', 'Zapier refused the key. Check ZAPIER_API_KEY or your MCP URL.');
    if (r.status === 429) throw new ProviderError('rate_limited', 'Zapier says slow down (rate limit). Wait a minute and try again.');
    if (!r.ok) throw new ProviderError('http_' + r.status, `Zapier answered with an error (${r.status}).`);
    if (notify) return null;
    const type = r.headers.get('content-type') || '';
    let reply: any = null;
    if (type.includes('text/event-stream') && r.body) {
      for await (const m of readSse(r.body, signal)) { try { const d = JSON.parse(m.data); if (d.id === msg.id) { reply = d; break; } } catch { /* skip */ } }
    } else reply = await r.json().catch(() => null);
    if (!reply) throw new ProviderError('bad_reply', 'Zapier sent back something unexpected.');
    if (reply.error) throw new ProviderError('rpc', 'Zapier: ' + (reply.error.message || 'the call failed'));
    return reply.result;
  }

  async connect(): Promise<Identity> {
    if (!this.s.zapier.endpoint) throw new ProviderError('config', 'Set ZAPIER_MCP_ENDPOINT first.');
    await this.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'caravan-cli', version: '0.1.0' } });
    await this.rpc('notifications/initialized', {}, undefined, true);
    const list = await this.rpc('tools/list', {});
    const tools: { name: string }[] = list?.tools || [];
    const want = this.s.zapier.tool;
    const pick = want ? tools.find((x) => x.name === want) : tools.find((x) => x.name.toLowerCase().split(/[^a-z0-9]+/).some((w) => ['chat', 'chatgpt', 'ask', 'answer', 'ai', 'gpt', 'openai', 'claude', 'anthropic', 'assistant', 'conversation', 'chatbot', 'chatbots'].includes(w)));
    if (!pick) throw new ProviderError('no_tool', want ? `Your Zapier MCP server has no tool named ${want}.` : 'No chat-like tool on your Zapier MCP server. Set ZAPIER_MCP_TOOL to the one to use.');
    this.tool = pick.name;
    return { label: 'Zapier tool: ' + this.tool, signedIn: true };
  }

  async *ask({ question, history, signal }: AskInput): AsyncIterable<StreamEvent> {
    const convo = history.map((m) => (m.role === 'user' ? 'Student: ' : 'Assistant: ') + m.content).join('\n\n');
    const prompt = (convo ? convo + '\n\n' : '') + 'Student: ' + question;
    yield { type: 'status', kind: 'calling', detail: this.tool };
    let result: any;
    try { result = await this.rpc('tools/call', { name: this.tool, arguments: { [this.s.zapier.argName]: prompt } }, signal); }
    catch (e) {
      if (signal.aborted) return;
      const pe = e as ProviderError; yield { type: 'error', code: pe.code || 'error', message: pe.message }; return;
    }
    const text = (result?.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n').trim();
    if (result?.isError || !text) { yield { type: 'error', code: 'tool_error', message: text || 'The Zapier tool returned nothing.' }; return; }
    yield { type: 'status', kind: 'writing' };
    for (const piece of text.match(/\S+\s*/g) || []) {   // replay as a stream
      if (signal.aborted) return;
      yield { type: 'delta', text: piece };
      await new Promise((r) => setTimeout(r, 12));
    }
    yield { type: 'done', answer: { text } };
  }
}
