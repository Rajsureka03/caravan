export type Role = 'user' | 'assistant';
export interface Message { role: Role; content: string }

export interface Source { url: string; title: string }
export interface Part { text: string; sources: Source[] }
export interface FinalAnswer {
  parts?: { official: Part; students: Part; general: Part };   // Caravan's labelled parts (cleaned on the server)
  text?: string;                                               // providers without parts
  usage?: { input: number; output: number };                   // server-reported tokens, when known
}

export type StreamEvent =
  | { type: 'status'; kind: 'search' | 'fetch' | 'writing' | 'thinking' | 'calling'; detail?: string; n?: number }
  | { type: 'delta'; text: string }
  | { type: 'done'; answer: FinalAnswer }
  | { type: 'error'; code: string; message: string };

export interface Identity { label: string; school?: string; signedIn: boolean }

export interface AskInput { question: string; history: Message[]; signal: AbortSignal }

export interface Provider {
  name: string;          // shown in the header: "Powered by …"
  // Checks what it can (network, sign-in) and says who you are.
  connect(): Promise<Identity>;
  ask(input: AskInput): AsyncIterable<StreamEvent>;
  login?(email: string, password: string): Promise<Identity>;
  logout?(): Promise<void>;
  setSchool?(school: string): void;
}

export class ProviderError extends Error {
  constructor(public code: string, message: string) { super(message); }
}
