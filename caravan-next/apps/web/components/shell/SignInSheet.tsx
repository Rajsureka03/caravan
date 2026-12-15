'use client';
import { useState } from 'react';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { AuthError, signIn, signOut, useSession } from '@/lib/auth';

const MAIN_APP = 'https://caravan.rajsureka03.workers.dev';
const MSG: Record<string, string> = {
  invalid: 'That email and password don’t match a Caravan account.',
  unconfirmed: 'Confirm your email first, using the link Caravan sent you.',
  busy: 'Too many tries. Wait a minute and try again.',
  off: 'Sign-in isn’t set up on this preview.',
  failed: 'Couldn’t sign in. Check your connection and try again.',
};

/** Sign in with an existing Caravan account (same accounts as the main site). Signed in: who you are and Sign out. */
export function SignInSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSession();
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return;
    setBusy(true); setErr('');
    try { await signIn(email, pw); setPw(''); onClose(); }
    catch (x) { setErr(MSG[x instanceof AuthError ? x.code : 'failed'] ?? MSG.failed!); }
    finally { setBusy(false); }
  }

  return (
    <GlassSheet open={open} onClose={onClose} variant="dialog" title={s ? 'Your account' : 'Sign in to Caravan'} initialFocus={s ? undefined : '#si-email'}>
      {s ? (
        <div className="grid gap-4">
          <p className="text-[15px] text-ink-soft">Signed in as <span className="text-ink">{s.user.email}</span>{s.profile?.school ? ` · ${s.profile.school}` : ''}</p>
          <div className="flex flex-wrap gap-2">
            <a href={`${MAIN_APP}/#profile`} target="_blank" rel="noopener" className="btn-tonal">Edit profile in Caravan</a>
            <button type="button" className="btn-tonal" onClick={() => { void signOut(); onClose(); }}>Sign out</button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-3" noValidate>
          <label htmlFor="si-email" className="text-[14px] font-medium text-ink-soft">Email</label>
          <input id="si-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className="field h-12 px-4 text-[16px]" />
          <label htmlFor="si-pw" className="text-[14px] font-medium text-ink-soft">Password</label>
          <input id="si-pw" type="password" autoComplete="current-password" required value={pw} onChange={e => setPw(e.target.value)} className="field h-12 px-4 text-[16px]" />
          <p role="alert" className="min-h-5 text-[14px] text-ink">{err}</p>
          <button type="submit" className="btn-primary h-12" disabled={busy || !email || !pw}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="text-[14px] text-ink-faint">
            No account, or you signed up with Google? <a href={`${MAIN_APP}/#login`} target="_blank" rel="noopener" className="font-medium text-ink underline decoration-white/30 underline-offset-4">Open Caravan</a>
          </p>
        </form>
      )}
    </GlassSheet>
  );
}
