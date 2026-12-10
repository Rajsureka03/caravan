/* Caravan agent contract (Nov 29, 2026): ONE source of truth shared by every agent endpoint and both clients.
 *
 *   Server routes import this file (routes/caravanAgent.ts, routes/guide.ts, routes/copilot.ts).
 *   The browser client (prototype-v2/agent/agent-client.js) speaks the same SSE events; its types are in agent-client.d.ts,
 *   which re-exports the event shapes below so web (desktop) and mobile (same app, <=760px) never drift apart.
 *
 * Transport: POST /api/caravan-agent/run returns text/event-stream. Each frame is `id: <seq>\nevent: <type>\ndata: <json>\n\n`.
 * The model runs one step per request and the member's own browser executes tool calls (tools change the member's app
 * state), then posts the results back in the next /run request for the same run_id. A `: ping` comment is sent every 15 s.
 */

// ---- tools: one allow-list for every endpoint (was copied into guide.ts and copilot.ts) ----
export const READ_TOOLS = ['find_events', 'find_jobs', 'find_listings', 'find_places', 'find_services', 'find_recommended_service_provider',
  'find_people', 'find_posts', 'find_strong_jobs', 'open_page', 'ask_school_advisor', 'propose_task', 'list_checklist', 'list_saved_places', 'get_directions',
  'get_interest_profile', 'list_due_reminders', 'recommend_for_me'] as const;   // Pass 274: Caravan Agent memory (agent-mcp)   // propose_task: Dec 2, 2026 (asks before doing)
export const ACTION_TOOLS = ['send_message', 'request_meetup', 'connect_with', 'rsvp_event', 'register_event', 'invite_to_event', 'apply_job',
  'mark_job_applied', 'save_post', 'send_photo', 'share_post', 'request_service', 'ask_team', 'create_listing', 'add_resume', 'tailor_resume', 'add_checklist_item', 'complete_checklist_item', 'save_place',
  'prepare_listing', 'prepare_sublease', 'prepare_event', 'plan_food', 'finish_onboarding',   // Pass 270 handoff tools (were dropped by this allowlist)
  'prepare_outreach', 'create_reminder', 'snooze_or_complete_reminder', 'update_interest_controls'] as const;   // Pass 274
export const TOOL_NAMES: ReadonlySet<string> = new Set<string>([...READ_TOOLS, ...ACTION_TOOLS]);
export const GUEST_TOOLS: ReadonlySet<string> = new Set<string>(READ_TOOLS);   // signed-out visitors can search, not act

// ---- limits ----
export const LIMITS = { maxBody: 600 * 1024, maxMessages: 60, maxContext: 24000, maxTools: 60, maxSchema: 6000, maxDescription: 1500,
  maxUserText: 4000, maxSteps: 10, perMinute: 20, perDayMember: 400, perDayGuest: 60, pingMs: 15000 } as const;

export type Platform = 'web' | 'mobile';
export type RunStatus = 'running' | 'awaiting_tools' | 'done' | 'cancelled' | 'error';

// ---- request ----
export interface ToolDef { name: string; description: string; input_schema: Record<string, unknown> }
export type Block = { type: string; [k: string]: unknown };
export interface AgentMessage { role: 'user' | 'assistant'; content: string | Block[] }
export interface RunRequest {
  thread_id?: string | null;   // omitted on the first message: the server creates a thread for signed-in members
  run_id?: string | null;      // omitted on a new user turn; sent back with tool results
  platform: Platform;
  route: string;               // the app view, e.g. "home", "events" (hash without '#')
  context: string;             // the app's own instructions + member details, wrapped in <app_context> server-side
  messages: AgentMessage[];    // the working conversation for this step (last user turn or tool_result blocks at the end)
  tools: ToolDef[];
  user_text?: string;          // the member's words for a new turn (stored in the thread; never the tool payloads)
}

// ---- stream events (server -> client) ----
export interface EvRunStarted { run_id: string; thread_id: string | null; step: number; model: string }
export interface EvTextDelta { text: string }
export interface EvStepDone { content: Block[]; stop_reason: string | null }
export interface EvToolCall { id: string; name: string; input: unknown }
export interface EvRunEnded { run_id: string; status: RunStatus; seq?: number }
export interface EvError { code: string; retryable: boolean }
export interface AgentEvents {
  'run.started': EvRunStarted; 'text.delta': EvTextDelta; 'tool.call': EvToolCall; 'step.done': EvStepDone; 'run.ended': EvRunEnded; error: EvError;
}
export type AgentEventName = keyof AgentEvents;

// ---- thread history ----
export interface ThreadSummary { id: string; title: string; platform: Platform; status: RunStatus; updated_at: string }
export interface ThreadMessage { seq: number; role: 'user' | 'assistant' | 'event'; body: { text?: string; show?: string[]; tool?: string; status?: string }; created_at: string }

// ---- validation helpers (pure; unit-tested in test/agent.test.ts) ----
export class HttpError extends Error { constructor(public status: number, public code: string) { super(code); } }

export function cleanTools(raw: unknown, allowed: ReadonlySet<string> = TOOL_NAMES): ToolDef[] {
  // Dec 2, 2026 (Raj): no cap on how many tools the app sends. Only Caravan's own allow-listed tools are kept (each once),
  // so the model never sees more than the allow-list, and the request body is still size-capped (LIMITS.maxBody).
  if (!Array.isArray(raw)) throw new HttpError(400, 'bad_tools');
  const seen = new Set<string>();
  return raw.filter(t => { const n = String((t as { name?: string } | null)?.name || ''); if (!t || !allowed.has(n) || seen.has(n)) return false; seen.add(n); return true; }).map(t => {
    const x = t as { name: string; description?: string; input_schema?: Record<string, unknown> };
    const schema = x.input_schema && typeof x.input_schema === 'object' && !Array.isArray(x.input_schema) ? x.input_schema : { type: 'object', properties: {} };
    if (JSON.stringify(schema).length > LIMITS.maxSchema) throw new HttpError(400, 'bad_tools');
    return { name: x.name, description: String(x.description || '').slice(0, LIMITS.maxDescription), input_schema: { ...schema, type: 'object' } };
  });
}

export function cleanMessages(raw: unknown): AgentMessage[] {
  if (!Array.isArray(raw) || !raw.length || raw.length > LIMITS.maxMessages) throw new HttpError(400, 'bad_messages');
  return raw.map(m => {
    const role = (m as { role?: string }).role, content = (m as { content?: unknown }).content;
    if (role !== 'user' && role !== 'assistant') throw new HttpError(400, 'bad_role');   // never a system message from the page
    if (typeof content !== 'string' && !Array.isArray(content)) throw new HttpError(400, 'bad_content');
    if (Array.isArray(content) && content.some(b => !b || typeof (b as Block).type !== 'string')) throw new HttpError(400, 'bad_content');
    return { role, content } as AgentMessage;
  });
}

export const cleanPlatform = (p: unknown): Platform => (p === 'mobile' ? 'mobile' : 'web');
export const cleanRoute = (r: unknown): string => String(r || 'home').replace(/^#\/?/, '').split(/[/?]/)[0].replace(/[^a-z0-9-]/gi, '').slice(0, 32) || 'home';
export const cleanId = (v: unknown): string | null => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v.toLowerCase() : null);

/** One SSE frame. `data` is JSON on a single line, so a frame can never be split by a newline inside the payload. */
export function sseFrame<K extends AgentEventName>(event: K, data: AgentEvents[K], id?: number): string {
  return (id != null ? `id: ${id}\n` : '') + `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** Errors the client may retry automatically (network/upstream blips), vs. ones it must show (auth, limits, bad input). */
export const RETRYABLE = new Set(['upstream_error', 'busy', 'server_error', 'stream_interrupted']);
