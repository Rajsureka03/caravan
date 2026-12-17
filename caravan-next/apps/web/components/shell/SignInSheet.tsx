'use client';
import Link from 'next/link';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { profileUniversity } from '@/lib/campusScope';
import { useSession } from '@/lib/auth';
import { useSignOut } from '@/components/auth/useSignOut';

/**
 * Your account: who you're signed in as, Edit profile (Settings › Profile, inside /next since Dec 15, 2026), Sign out. Signing in and signing up have their own pages
 * (/signin, /signup, Dec 14, 2026); the header's "Sign in" goes there when nobody is signed in.
 */
export function SignInSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSession(), out = useSignOut(onClose);
  return (
    <GlassSheet open={open && !!s} onClose={onClose} variant="dialog" title="Your account">
      {s && (
        <div className="grid gap-4">
          <p className="text-[15px] text-ink-soft">Signed in as <span className="text-ink">{s.user.email}</span>{profileUniversity(s) ? ` · ${profileUniversity(s)}` : ''}</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/settings?tab=profile" onClick={onClose} className="btn-tonal">Edit my profile</Link>
            <Link href="/settings/privacy" onClick={onClose} className="btn-tonal sm:hidden">Privacy</Link>
            <button type="button" className="btn-tonal" disabled={out.busy} aria-busy={out.busy} onClick={() => void out.run()}>{out.busy ? 'Signing out…' : 'Sign out'}</button>
          </div>
        </div>
      )}
    </GlassSheet>
  );
}
