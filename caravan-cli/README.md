# caravan-cli

Ask Caravan in your terminal: the same grounded answers as the website (the school's official pages, live search,
what students say), streamed as they're written.

```
┌──────────────────────────────────────────────────────────────────────┐
│  CARAVAN AI ── Terminal Assistant (Powered by Caravan Ask)           │
└──────────────────────────────────────────────────────────────────────┘
```

## Run it

```sh
npm install
npm run build
node dist/index.js            # Caravan's Ask engine; type /login
node dist/index.js --demo     # offline demo, no account needed
node dist/index.js --zapier   # your Zapier MCP server
```

Or `npm link` once, then just `caravan`. Needs Node 20+ and an interactive terminal.

## Keys

| Key | Does |
| --- | --- |
| Enter | send |
| Alt+Enter, Ctrl+J, or `\` then Enter | new line (Shift+Enter too, where the terminal reports it) |
| Ctrl+C or Esc while answering | stop the answer; the app keeps running and keeps what arrived |
| Ctrl+C twice when idle | quit |
| ↑ on an empty line | bring back your last question |
| Ctrl+U | clear what you typed |

## Commands

`/help` · `/tokens` (session use and the history window) · `/history <0-10>` · `/school <name>` · `/login` · `/logout` ·
`/retry` · `/clear` · `/exit`

## Providers

| Provider | Answers from | Streaming | Setup |
| --- | --- | --- | --- |
| `caravan` (default) | `ask-stream` Supabase function: knowledge base + live web search, labelled parts with sources, daily limit per student | Real, token by token | A Caravan account (`/login`, or `CARAVAN_EMAIL` + `CARAVAN_PASSWORD`) |
| `zapier` (experimental) | One tool on your Zapier MCP server (JSON-RPC over Streamable HTTP) | Replayed locally (tools return whole results) | `ZAPIER_MCP_ENDPOINT`, optional `ZAPIER_API_KEY`, `ZAPIER_MCP_TOOL` |
| `demo` | A scripted answer | Simulated | none |

Zapier Chatbots (the `askcaravan.zapier.app` widget) have no public API, so the CLI can't call the chatbot directly;
expose its logic as a Zapier MCP action instead. `ZAPIER_BOT_ID` is only read to explain this at start-up.

Settings live in `.env` or the shell; see `.env.example`. On start the CLI checks them and shows a warning banner for
anything missing, then checks the network and your sign-in.

## How the Caravan stream works

`supabase/functions/ask-stream/index.ts` is a separate function from the website's `ask-claude`, so the website is
unaffected. It uses the same prompt, grounding rules, link filtering and daily allowance, asks Claude with `stream: true`,
and sends Server-Sent Events: `status` (each search and page read, which the CLI shows as numbered steps), `delta`
(text as it's written), `done` (the cleaned parts with sources and token counts) or `error`. Stopping an answer aborts
the request on both ends; a stopped answer still counts toward the daily allowance because Claude was already billed.

Not yet sent from the CLI: the campus knowledge-base pages and the school's site list that the website adds to each
question, so terminal answers lean more on live search.

## Develop

```sh
npm run dev       # run from source
npm test          # 14 tests: markdown, history window, the app in a virtual terminal, both providers, the server's stream reader
npm run typecheck
```
