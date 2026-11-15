#!/usr/bin/env node
// caravan: Ask Caravan in the terminal.  caravan [--demo] [--zapier] [--help]
import React from 'react';
import { render } from 'ink';
import { loadSettings, preflight } from './config.js';
import { CaravanProvider } from './providers/caravan.js';
import { DemoProvider } from './providers/demo.js';
import type { Provider } from './providers/types.js';
import { ZapierProvider } from './providers/zapier.js';
import { App } from './ui/App.js';

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  process.stdout.write(`caravan: Ask Caravan in your terminal

  caravan            Caravan's Ask engine (sign in with /login)
  caravan --demo     offline demo with a scripted answer
  caravan --zapier   your Zapier MCP server (ZAPIER_MCP_ENDPOINT)

Settings come from .env or the shell: see .env.example. Inside, type /help.
`);
  process.exit(0);
}
if (!process.stdin.isTTY) { process.stderr.write('caravan needs an interactive terminal.\n'); process.exit(1); }

const settings = loadSettings();
const provider: Provider = settings.provider === 'demo' ? new DemoProvider() : settings.provider === 'zapier' ? new ZapierProvider(settings) : new CaravanProvider(settings);
const app = render(<App provider={provider} checks={preflight(settings)} historyTurns={settings.historyTurns} />, { exitOnCtrlC: false });
await app.waitUntilExit();
process.exit(0);
