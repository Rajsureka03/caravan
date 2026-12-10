// Streamable HTTP (stateless, JSON responses) for runtimes with web-standard Request/Response: the Caravan Worker
// (/api/agent-mcp) and the local dev server. One server per request, bound to the caller's own store.
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { buildServer, type ServerOpts } from './server.js';

export async function handleMcpHttp(req: Request, opts: ServerOpts): Promise<Response> {
  const server = buildServer(opts);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try { return await transport.handleRequest(req); }
  finally { setTimeout(() => { transport.close().catch(() => {}); server.close().catch(() => {}); }, 0); }
}
