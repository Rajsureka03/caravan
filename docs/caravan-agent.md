# Caravan agent: web + mobile (Nov 29, 2026)

One agent backend, one browser client, one UI that adapts to the screen. The live app (prototype-v2 → caravan Worker) is the target.

## Architecture
- **Contract** `preview-site/src/agent/contract.ts`: tool allow-list (11 read, 16 action; guests get read only), limits, request type, SSE event types, validators. `guide.ts` and `copilot.ts` now import the same allow-list.
- **Endpoint** `preview-site/src/routes/caravanAgent.ts`, mounted at `/api/caravan-agent` on both Workers (`caravan-site`, `preview-site`):
  - `GET /` availability · `POST /run` SSE step (`run.started`, `text.delta`, `step.done`, `tool.call`, `run.ended`, `error`; `: ping` every 15 s) · `POST /cancel` · `GET /threads` · `GET /threads/<id>?after=<seq>` · `DELETE /threads/<id>`.
  - Auth: Supabase access token checked on every call; history is written with the member's own token, so RLS is the access rule (no service key). Signed-out visitors: read-only tools, nothing stored, per-IP limits.
  - Limits: 20 turns/min per member or IP; 400/day per member (counted in the DB), 60/day per guest IP (R2); 10 steps per run; body/context/schema caps; same-site Origin check.
  - Stored: member's words, final reply, tool names + status. Never tool inputs/outputs, documents or app context.
- **Client** `prototype-v2/agent/agent-client.js` (+ `agent-client.d.ts`): SSE parser over fetch, tool loop, abort, retry (a retried step reuses its run_id so the turn isn't stored twice), session refresh on 401, partial reply while streaming, threads API, `watchLifecycle` (resync when the phone wakes / goes online). Inlined by `build.py` at `/*__AGENT_CLIENT__*/`.
- **UI** (`prototype-v2/src.html`, Ask Caravan): runs through the agent first (`cbRunAgent`), falling back to CopilotKit → `/api/guide` if the endpoint is off. Live run card (timer, steps, streamed reply, Stop), History (threads from any device), New. Cmd/Ctrl+K opens it from any page; Esc closes; Enter sends, Shift+Enter new line (textarea). ≤760px: bottom sheet with grab handle, safe-area padding, stays above the keyboard (visualViewport), 44px targets, 16px input. Styles: `redesign/99i-agent.css`.
- **Installable** (`caravan-site/pwa/`): manifest + icons copied by `build.sh`; home-screen shortcut "Ask Caravan" opens `/?ask=1#home`. No service worker (avoids stale-cache bugs).
- **DB** `supabase-migrations/20261129_agent_threads.sql`: `agent_threads`, `agent_messages` (seq identity), RLS `user_id = auth.uid()`.

## Setup
- Apply the migration (Supabase SQL editor or MCP). Nothing else: `ANTHROPIC_API_KEY` is already a secret on the caravan Worker. Optional var `AGENT_MODEL`.

## Verify
- `cd preview-site && npm test` (18 tests: contract, endpoint auth/limits/validation/SSE, history writes, shared client tool loop + dropped-stream retry + abort) and `npm run typecheck`.
- `cd caravan-site && npx wrangler@4 deploy --dry-run --outdir /tmp/cv` (bundles).
- Browser (desktop 1400px and phone 390px), `#home`: Cmd/Ctrl+K opens Ask Caravan; Shift+Enter keeps a new line; Enter sends; run card shows steps and the reply streaming; Stop cancels; Esc closes and focus returns.
- Signed in: ask on the phone, open History on desktop → same thread. Lock the phone mid-run, unlock → the reply appears (resync).
- Signed out: actions are refused (read-only tools), searches work.
- Errors: 429 shows "Give it a minute"; endpoint off (no key) → older path answers.
- Lighthouse/Chrome DevTools → Application → Manifest shows Caravan installable.
