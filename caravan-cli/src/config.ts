// Settings from the environment (.env in the working directory, then the shell), and the start-up checks.
import { config as loadDotenv } from 'dotenv';
import os from 'node:os';
import path from 'node:path';

loadDotenv({ quiet: true });

export type ProviderName = 'caravan' | 'zapier' | 'demo';

export interface Settings {
  provider: ProviderName;
  historyTurns: number;            // sliding window sent with each question (turns = question + answer)
  caravan: {
    url: string;                   // Supabase project URL
    anonKey: string;               // publishable key (public by design)
    email?: string;                // optional non-interactive sign-in
    password?: string;
    school?: string;               // overrides the profile's school
    language: string;
    sessionFile: string;           // refresh token cache, 0600
  };
  zapier: {
    endpoint?: string;             // ZAPIER_MCP_ENDPOINT (your personal Zapier MCP server URL)
    apiKey?: string;               // ZAPIER_API_KEY (sent as a Bearer token when the URL has no key in it)
    botId?: string;                // ZAPIER_BOT_ID (Zapier Chatbots have no public API; kept for when they do)
    tool?: string;                 // ZAPIER_MCP_TOOL (which MCP tool answers; default: the first that looks like chat/ask/AI)
    argName: string;               // ZAPIER_MCP_ARG (the tool's text argument; Zapier's actions use "instructions")
  };
}

// Caravan's public project details: the same values the website ships in its page source.
const CARAVAN_URL = 'https://javznbuiujiywzavssiw.supabase.co';
const CARAVAN_ANON = 'sb_publishable_DSOfwJHKa3wuzWqID9OA8g_7U5fsH1l';

export function loadSettings(argv: string[] = process.argv.slice(2)): Settings {
  const env = process.env;
  const flag = (n: string) => argv.includes('--' + n);
  let provider: ProviderName = (env.CARAVAN_PROVIDER as ProviderName) || (env.ZAPIER_MCP_ENDPOINT ? 'zapier' : 'caravan');
  if (flag('demo')) provider = 'demo';
  if (flag('zapier')) provider = 'zapier';
  if (!['caravan', 'zapier', 'demo'].includes(provider)) provider = 'caravan';
  const turns = Number(env.CARAVAN_HISTORY_TURNS || 3);
  return {
    provider,
    historyTurns: Number.isFinite(turns) ? Math.min(Math.max(Math.round(turns), 0), 10) : 3,
    caravan: {
      url: env.CARAVAN_SUPABASE_URL || CARAVAN_URL,
      anonKey: env.CARAVAN_SUPABASE_ANON_KEY || CARAVAN_ANON,
      email: env.CARAVAN_EMAIL || undefined,
      password: env.CARAVAN_PASSWORD || undefined,
      school: env.CARAVAN_SCHOOL || undefined,
      language: env.CARAVAN_LANGUAGE || 'English',
      sessionFile: env.CARAVAN_SESSION_FILE || path.join(os.homedir(), '.config', 'caravan-cli', 'session.json'),
    },
    zapier: {
      endpoint: env.ZAPIER_MCP_ENDPOINT || undefined,
      apiKey: env.ZAPIER_API_KEY || undefined,
      botId: env.ZAPIER_BOT_ID || undefined,
      tool: env.ZAPIER_MCP_TOOL || undefined,
      argName: env.ZAPIER_MCP_ARG || 'instructions',
    },
  };
}

export type Level = 'ok' | 'warn' | 'error';
export interface Check { level: Level; title: string; detail: string }

// Pre-flight: what's configured for the chosen provider. Network and sign-in are checked by the provider itself.
export function preflight(s: Settings): Check[] {
  const out: Check[] = [];
  if (s.provider === 'zapier') {
    if (!s.zapier.endpoint) {
      out.push({ level: 'error', title: 'Zapier isn’t configured', detail: 'Set ZAPIER_MCP_ENDPOINT to your Zapier MCP server URL (zapier.com/mcp), in .env or your shell.' });
      if (s.zapier.botId) out.push({ level: 'warn', title: 'ZAPIER_BOT_ID is set, but Zapier Chatbots have no public API', detail: 'Expose the chatbot’s answer as a Zapier MCP action and point ZAPIER_MCP_ENDPOINT at it.' });
    } else if (!/[?&]|\/s\/|\/api\/mcp\/[a-z0-9-]{16,}/i.test(s.zapier.endpoint) && !s.zapier.apiKey) {
      out.push({ level: 'warn', title: 'No Zapier key found', detail: 'Your MCP URL has no key in it and ZAPIER_API_KEY is empty. Calls will likely be refused.' });
    }
  }
  if (s.provider === 'caravan') {
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(s.caravan.url)) out.push({ level: 'error', title: 'CARAVAN_SUPABASE_URL looks wrong', detail: 'Expected https://<project>.supabase.co' });
    if (!s.caravan.anonKey) out.push({ level: 'error', title: 'CARAVAN_SUPABASE_ANON_KEY is empty', detail: 'Use the project’s publishable key.' });
    if (!!s.caravan.email !== !!s.caravan.password) out.push({ level: 'warn', title: 'Sign-in is half set', detail: 'Set both CARAVAN_EMAIL and CARAVAN_PASSWORD, or neither and use /login.' });
  }
  return out;
}
