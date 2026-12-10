// Caravan messaging bridge: shared helpers for the msg-* Edge Functions (Deno).
// Secrets are read from the Edge Function environment (Supabase dashboard > Edge Functions > Secrets). Never hard-code them.
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

export const env = (k: string, d = '') => (Deno.env.get(k) ?? d).trim();

export function admin(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
}

export const ALLOWED_ORIGINS = ['https://caravan.rajsureka03.workers.dev', 'http://localhost:8747'];
export function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') || '';
  return {
    'access-control-allow-origin': ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0],
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    'vary': 'origin',
  };
}
export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

// ---------- crypto ----------
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export async function sha256(s: string) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
export async function hmacSha256(secret: string, body: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(body)));
}
export function safeEqual(a: string, b: string) {   // constant-time compare
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
export function sixDigitCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, '0');
}

// ---------- phone numbers ----------
// Accepts "+1 (404) 555-1234", "14045551234", "+44 7700 900123". Returns digits only (WhatsApp's wa_id format) or null.
export function normalizePhone(raw: string): string | null {
  const s = String(raw || '').trim();
  const digits = s.replace(/[^\d]/g, '');
  if (!/^\+?[\d\s().-]+$/.test(s)) return null;
  if (digits.length < 8 || digits.length > 15 || digits.startsWith('0')) return null;
  // No "+" and 10 digits → a US/Canada number typed without its country code ("470 955 6209"); WhatsApp needs "1" in front.
  if (!s.startsWith('+') && digits.length === 10) return '1' + digits;
  return digits;
}

// ---------- retry policy ----------
export const MAX_ATTEMPTS = 6;   // 30s, 1m, 2m, 4m, 8m, then give up (about 15 minutes in all)
export function backoffMs(attempt: number) {
  const base = Math.min(30_000 * 2 ** Math.max(0, attempt - 1), 60 * 60_000);
  return Math.round(base * (0.8 + Math.random() * 0.4));   // ±20% jitter so retries don't stampede
}

// ---------- provider contract ----------
// ok → providerId is set. Not ok → retry says whether backing off and trying again can help.
export type SendResult = {
  ok: boolean; providerId?: string;
  retry?: boolean; code?: string; message?: string; needsTemplate?: boolean; undeliverable?: boolean;
};

export interface Outgoing {
  to: string;                 // provider handle (E.164 digits for WhatsApp, opaque id for Apple)
  senderName: string;         // "Aditi" — shown so the member knows who wrote
  body: string;
  windowOpen: boolean;        // inside the provider's free-form window
  replyToProviderId?: string;
  plain?: boolean;            // Pass 275: Caravan itself speaking (assistant, STOP/START): the body as is, no "<name> on Caravan" wrapper
}

export interface Provider {
  channel: 'whatsapp' | 'imessage';
  configured(): boolean;
  send(m: Outgoing): Promise<SendResult>;
  sendCode(to: string, code: string): Promise<SendResult>;
}

export const firstName = (s: string) => String(s || '').trim().split(/\s+/)[0] || 'Someone';
export const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
