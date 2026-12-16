'use client';
import Link from 'next/link';
import { useShell } from '@/components/shell/Shell';
import { firstName, useSession } from '@/lib/auth';
import { PREVIEW_PERSONA } from '@/lib/samples/social';
import { SampleTag } from './SampleTag';

/**
 * Who the new pages act as. Signed in: the member's own name. Signed out: the preview profile (Rohan Mehta), clearly labelled
 * "Preview profile" + "Sample", with a Sign in link. The preview profile never sends anything to other members.
 */
export function PersonaPill({ compact = false }: { compact?: boolean }) {
  const session = useSession(), shell = useShell();
  const p = PREVIEW_PERSONA;
  const name = session ? (firstName(session) || 'You') : p.name;
  const initials = session ? name.slice(0, 1).toUpperCase() : p.initials;
  return (
    <div className={`glass-card rounded-xl2 ${compact ? 'grid place-items-center p-1.5' : 'grid gap-1 p-3'}`}>
      <Link href="/chat/#yours" aria-label={compact ? 'Yours' : undefined} className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.1] text-[13px] font-semibold text-ink">{initials}</span>
        {compact ? <span className="sr-only">{session ? `Signed in as ${name}` : `Preview profile: ${p.name}, sample`}</span> : (
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-ink">{name}</p>
            <p className="truncate text-[12px] text-ink-faint">{session ? 'Signed in' : `${p.handle} · ${p.status}`}</p>
          </div>
        )}
      </Link>
      {!session && !compact && (
        <>
          <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-ink-faint"><SampleTag>Preview profile</SampleTag><SampleTag /></p>
          <button type="button" onClick={() => shell.openSignIn()} className="min-h-11 text-left text-[13px] font-medium text-ink underline decoration-white/30 underline-offset-4 hover:decoration-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
            Sign in to use your own profile
          </button>
        </>
      )}
    </div>
  );
}
