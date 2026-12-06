// Types for agent-client.js. Event and request shapes come from the server contract, so web and mobile share one definition.
import type { AgentEvents, AgentEventName, AgentMessage, ToolDef, Platform, ThreadSummary, ThreadMessage } from '../../preview-site/src/agent/contract';
export interface SSEEvent<K extends AgentEventName = AgentEventName> { id: number | null; event: K; data: AgentEvents[K] }
export interface TurnArgs {
  userText: string; history?: AgentMessage[]; context?: string; tools?: ToolDef[]; execute(name: string, input: unknown): unknown | Promise<unknown>;
  threadId?: string | null; platform?: Platform; route?: string; signal?: AbortSignal; maxSteps?: number;
  onText?(reply: string, raw: string): void; onTool?(t: { id: string; name: string; status: 'running' | 'done' | 'error' }): void; onEvent?<K extends AgentEventName>(name: K, data: AgentEvents[K]): void;
}
export interface TurnResult { reply: string; show: string[]; thread_id: string | null; run_id: string | null; seq?: number }
export interface AgentClient {
  runTurn(a: TurnArgs): Promise<TurnResult>;
  enabled(): Promise<{ enabled: boolean; version?: number; tools?: { read: string[]; action: string[] } }>;
  threads(): Promise<ThreadSummary[]>; messages(threadId: string, after?: number): Promise<ThreadMessage[]>;
  remove(threadId: string): Promise<unknown>; cancel(threadId: string | null): Promise<unknown>;
}
export function create(o?: { api?: string; token?: () => Promise<string | null>; fetch?: typeof fetch; onSessionExpired?: () => unknown }): AgentClient;
export function createParser(): (chunk: string) => SSEEvent[];
export function partialReply(text: string): string;
export function finalReply(text: string): { reply: string; show: string[] };
export function watchLifecycle(onResume: (why: 'visible' | 'online') => void, onHide?: () => void): () => void;
