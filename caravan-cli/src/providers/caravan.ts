// Caravan's own Ask engine: the ask-stream Supabase function (grounded in the school's official pages + live search).
// Signs in with a Caravan account (email + password); the session is cached in a 0600 file and refreshed automatically.
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Settings } from '../config.js';
import { readSse } from './sse.js';
import { ProviderError, type AskInput, type Identity, type Provider, type StreamEvent } from './types.js';

function fileStorage(file: string) {
  const read = (): Record<string, string> => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };
  const write = (o: Record<string, string>) => {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, JSON.stringify(o), { mode: 0o600 });
    try { fs.chmodSync(file, 0o600); } catch { /* not ours to fix */ }
  };
  return {
    getItem: (k: string) => read()[k] ?? null,
    setItem: (k: string, v: string) => { const o = read(); o[k] = v; write(o); },
    removeItem: (k: string) => { const o = read(); delete o[k]; write(o); },
  };
}

interface Profile { first_name?: string; school?: string; segment?: string; country?: string; degree?: string; major?: string; field?: string; grad_year?: string | number; hobbies?: string[]; orgs?: string[]; interests?: string[] }

export class CaravanProvider implements Provider {
  name = 'Caravan Ask';
  private sb: SupabaseClient;
  private profile: Profile = {};
  private schoolOverride?: string;
  private email = '';

  constructor(private s: Settings) {
    this.sb = createClient(s.caravan.url, s.caravan.anonKey, {
      auth: { storage: fileStorage(s.caravan.sessionFile), persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
    this.schoolOverride = s.caravan.school;
  }

  private async reachable(): Promise<boolean> {
    try { const r = await fetch(this.s.caravan.url + '/auth/v1/settings', { headers: { apikey: this.s.caravan.anonKey }, signal: AbortSignal.timeout(8000) }); return r.ok; }
    catch { return false; }
  }

  private async identity(): Promise<Identity> {
    const { data } = await this.sb.auth.getSession();
    const ses = data.session;
    if (!ses) return { label: 'Not signed in', signedIn: false, school: this.schoolOverride };
    this.email = ses.user.email || '';
    const { data: p } = await this.sb.from('profiles').select('first_name, school, segment, country, degree, major, field, grad_year, hobbies, orgs, interests').eq('id', ses.user.id).maybeSingle();
    this.profile = (p as Profile) || {};
    return { label: this.email, signedIn: true, school: this.schoolOverride || this.profile.school };
  }

  async connect(): Promise<Identity> {
    if (!(await this.reachable())) throw new ProviderError('offline', 'Can’t reach Caravan. Check your connection, then type /retry.');
    if (this.s.caravan.email && this.s.caravan.password) {
      const { data } = await this.sb.auth.getSession();
      if (!data.session) return this.login(this.s.caravan.email, this.s.caravan.password);
    }
    return this.identity();
  }

  async login(email: string, password: string): Promise<Identity> {
    const { error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) {
      const m = error.message || '';
      throw new ProviderError('auth', /Invalid login/i.test(m) ? 'That email and password don’t match a Caravan account.' : /not confirmed/i.test(m) ? 'Confirm your email first (check your inbox), then try again.' : m);
    }
    return this.identity();
  }

  async logout(): Promise<void> { await this.sb.auth.signOut(); this.profile = {}; this.email = ''; }
  setSchool(school: string) { this.schoolOverride = school || undefined; }

  async *ask({ question, history, signal }: AskInput): AsyncIterable<StreamEvent> {
    const { data } = await this.sb.auth.getSession();
    const token = data.session?.access_token;
    if (!token) { yield { type: 'error', code: 'not_signed_in', message: 'Sign in first: type /login.' }; return; }
    const school = this.schoolOverride || this.profile.school;
    if (!school) { yield { type: 'error', code: 'no_school', message: 'Set your school: /school Georgia Institute of Technology' }; return; }
    const p = this.profile;
    const body = {
      question, school, history, language: this.s.caravan.language,
      profile: { student_type: p.segment, country: p.country, degree: p.degree, major: p.major, field: p.field, grad_year: p.grad_year ? String(p.grad_year) : undefined,
        own_school: p.school, interests: [...(p.hobbies || []), ...(p.orgs || []), ...(p.interests || [])].slice(0, 8) },
    };
    let r: Response;
    try {
      r = await fetch(this.s.caravan.url + '/functions/v1/ask-stream', {
        method: 'POST', signal,
        headers: { Authorization: 'Bearer ' + token, apikey: this.s.caravan.anonKey, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify(body),
      });
    } catch (e) {
      if (signal.aborted) return;
      yield { type: 'error', code: 'offline', message: 'Couldn’t reach Caravan. Check your connection and try again.' }; return;
    }
    if (!r.ok || !r.body) {
      const b = await r.json().catch(() => ({} as Record<string, string>));
      const message = r.status === 404 ? 'Streaming Ask isn’t set up on Caravan yet (the ask-stream function isn’t deployed).'
        : r.status === 401 ? 'Your sign-in expired. Type /login.' : b.message || `Caravan answered with an error (${r.status}).`;
      yield { type: 'error', code: b.code || 'http_' + r.status, message }; return;
    }
    try {
      for await (const m of readSse(r.body, signal)) {
        let d: any; try { d = JSON.parse(m.data); } catch { continue; }
        if (m.event === 'delta') yield { type: 'delta', text: String(d.text || '') };
        else if (m.event === 'status') yield { type: 'status', kind: d.kind, detail: d.query || d.url, n: d.n };
        else if (m.event === 'done') { yield { type: 'done', answer: { parts: { official: d.official, students: d.students, general: d.general }, usage: d.usage } }; return; }
        else if (m.event === 'error') { yield { type: 'error', code: d.code || 'error', message: d.message || 'Something went wrong.' }; return; }
      }
    } catch (e) {
      if (signal.aborted) return;
      yield { type: 'error', code: 'stream', message: 'The connection dropped mid-answer. Try again.' }; return;
    }
    if (!signal.aborted) yield { type: 'error', code: 'stream', message: 'The answer ended early. Try again.' };
  }
}
