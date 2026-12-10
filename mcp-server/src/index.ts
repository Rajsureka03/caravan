#!/usr/bin/env node
// stdio entry. Env:
//   CARAVAN_SUPABASE_URL, CARAVAN_SUPABASE_KEY (the publishable key), CARAVAN_ACCESS_TOKEN (the member's session token)
//   CARAVAN_DATA_DIR (folder with data.json + events.json, e.g. ../prototype-v2), CARAVAN_CITY ("Atlanta, GA"), CARAVAN_MEMBER_NAME
//   CARAVAN_MEMORY=1 → in-memory store (demo, nothing saved)
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { buildServer } from './server.js';
import { MemoryStore, SupabaseStore, type Store } from './store.js';

const env = process.env;
let store: Store;
if (env.CARAVAN_MEMORY === '1') store = new MemoryStore();
else {
  const miss = ['CARAVAN_SUPABASE_URL', 'CARAVAN_SUPABASE_KEY', 'CARAVAN_ACCESS_TOKEN'].filter(k => !env[k]);
  if (miss.length) { console.error('caravan-mcp: missing ' + miss.join(', ') + ' (or set CARAVAN_MEMORY=1 for a demo)'); process.exit(1); }
  store = new SupabaseStore(env.CARAVAN_SUPABASE_URL!, env.CARAVAN_SUPABASE_KEY!, env.CARAVAN_ACCESS_TOKEN!);
}
const server = buildServer({ store, catalogDir: env.CARAVAN_DATA_DIR, city: env.CARAVAN_CITY, memberName: env.CARAVAN_MEMBER_NAME, needSponsor: env.CARAVAN_NEEDS_SPONSOR === '1' });
await server.connect(new StdioServerTransport());
console.error('caravan-mcp: ready on stdio');
