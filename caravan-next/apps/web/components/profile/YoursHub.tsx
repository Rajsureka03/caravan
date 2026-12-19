'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Bookmark, BriefcaseBusiness, CalendarCheck, CalendarDays, Loader2, MapPin, Plus, ShoppingBag } from 'lucide-react';
import { useSignOut } from '@/components/auth/useSignOut';
import { tap } from '@/components/motion/primitives';
import { useSession } from '@/lib/auth';
import { SampleTag } from '@/components/social/SampleTag';
import { useToast } from '@/components/shell/Toast';
import { useCaravan } from '@/lib/caravanStore';
import { SEED_PROFILES } from '@/lib/profile/seed';
import { useAccountProfile } from '@/lib/profile/account';
import { profileRepo, useOwnerProfile, useProfileMode, useProfileTheme, useWaves } from '@/lib/profile/store';
import { useSaved, type SavedItem } from '@/lib/saved';
import { EditProfileSheet } from './EditProfileSheet';
import { PrivacySheet } from './PrivacySheet';
import { ProfileActivityTabs, Row } from './ProfileActivityTabs';
import { ActionReceipts } from './ActionReceipts';
import { ModeSwitch, shareProfile, ThemeToggle } from './ProfileControls';
import { ProfileHeroCard } from './ProfileHeroCard';
import { ProfileHighlights } from './ProfileHighlights';
import './profile.css';

const ICON = { event: CalendarDays, place: MapPin, listing: ShoppingBag, feed: Bookmark } as const;

const LinkRow = ({ href, icon, title, sub }: { href: string; icon: ReactNode; title: string; sub?: string }) => (
  <li>
    <Link href={href} className="pf-focus flex min-h-[60px] items-center gap-3 px-4 py-3 hover:bg-[color:var(--pf-chip)]">
      <span aria-hidden className="pf-chip grid h-9 w-9 shrink-0 place-items-center rounded-xl">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="pf-ink block truncate text-[15px] font-medium">{title}</span>
        {sub && <span className="pf-ink2 block truncate text-[13px] tabular-nums">{sub}</span>}
      </span>
    </Link>
  </li>
);
const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <ul aria-label={label} className="pf-group divide-y overflow-hidden rounded-2xl [&>*]:border-[color:var(--pf-edge)]">{children}</ul>
);
const Empty = ({ children }: { children: ReactNode }) => (
  <div className="pf-group pf-ink3 flex min-h-[60px] items-center justify-between gap-3 rounded-2xl px-4 text-[15px]">{children}</div>
);
const savedRow = (s: SavedItem) => { const I = ICON[s.kind]; return <LinkRow key={`${s.kind}:${s.id}`} href={s.href} icon={<I size={16} />} title={s.title} sub={s.meta} />; };

/**
 * Yours (Dec 16, 2026): the one personal hub inside the Community hub. Profile header with Edit / Privacy, highlights, then
 * one Posts | Events | Saved switcher holding the member's own community posts, events they're going to or saved, and
 * everything they saved (posts, jobs, places, listings). The Owner | Visitor switch previews how other students see it.
 */
/**
 * Sign Out (Dec 17, 2026, Raj): the last thing on your own Account, below everything else, after a hairline, so it never
 * competes with the profile above. One full-width red button (centred at 360px on wider screens), "Signing out…" and
 * disabled while it works. useSignOut ends the session at once, clears the member's data and toasts the result (or an
 * offline note). The session ends on the device at once, so YoursHub keeps this section up while `busy` and the button
 * reads "Signing out…" until Supabase answers; then the page shows its signed-out view.
 */
function AccountExit({ out }: { out: ReturnType<typeof useSignOut> }) {
  const s = useSession();
  return (
    <section aria-labelledby="pf-exit-h" className="mt-6 grid justify-items-center gap-3 border-t border-[color:var(--pf-edge)] pt-6">
      <h2 id="pf-exit-h" className="sr-only">Session</h2>
      {s?.user.email && <p className="pf-ink2 max-w-full truncate text-[14px]">Signed in as <span className="pf-ink">{s.user.email}</span></p>}
      <motion.button type="button" whileTap={out.busy ? undefined : tap} onClick={() => void out.run()} disabled={out.busy} aria-busy={out.busy}
        className="pf-danger inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-6 text-[16px] font-semibold sm:max-w-[360px]">
        {out.busy && <Loader2 size={18} aria-hidden className="animate-spin motion-reduce:animate-none" />}
        {out.busy ? 'Signing out…' : 'Sign Out'}
      </motion.button>
    </section>
  );
}

export function YoursHub({ posts, postCount, saved, savedCount, newPost }: { posts: ReactNode; postCount: number; saved: ReactNode; savedCount: number; newPost: () => void }) {
  const stored = useOwnerProfile(), mine = useAccountProfile(stored), mode = useProfileMode(), theme = useProfileTheme(), waves = useWaves(), toast = useToast();
  const state = useCaravan(), bookmarks = useSaved();
  const [sheet, setSheet] = useState<'edit' | 'privacy' | null>(null);
  const out = useSignOut();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Signed in (Dec 17, 2026, Raj): your real name, school and country of origin (lib/profile/account). Signed out: the
  // labelled Sample preview, as before.
  const owner = mine ?? stored, signedIn = !!mine;
  const m = mounted ? mode : 'owner', dark = !mounted || theme === 'dark';
  const p = m === 'owner' ? (mounted ? owner : SEED_PROFILES[0]!) : profileRepo.others()[0]!;

  const events = bookmarks.items.filter(s => s.kind === 'event'), other = bookmarks.items.filter(s => s.kind !== 'event');
  const going = state.rsvps.length, jobs = state.savedJobs.length;
  const panels = {
    Posts: postCount ? posts : (
      <Empty>No posts
        <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={newPost} className="pf-primary pf-focus inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold"><Plus size={16} aria-hidden />Create</motion.button>
      </Empty>
    ),
    Events: going || events.length ? (
      <Group label="Your events">
        {going > 0 && <LinkRow href="/events/" icon={<CalendarCheck size={16} />} title="Going" sub={`${going} event${going === 1 ? '' : 's'}`} />}
        {events.map(savedRow)}
      </Group>
    ) : <Empty>No events<Link href="/events/" className="pf-ink pf-focus inline-flex min-h-11 items-center rounded-full px-2 text-[15px] font-semibold">Browse</Link></Empty>,
    Saved: savedCount || jobs || other.length ? <>
      {(jobs > 0 || other.length > 0) && (
        <Group label="Saved items">
          {jobs > 0 && <LinkRow href="/jobs/?saved=1" icon={<BriefcaseBusiness size={16} />} title="Saved jobs" sub={`${jobs} job${jobs === 1 ? '' : 's'}`} />}
          {other.map(savedRow)}
        </Group>
      )}
      {saved}
    </> : <Empty>Nothing saved</Empty>,
  };

  return (
    <div className="cv-profile mx-auto grid w-full max-w-[560px] gap-5" data-theme={dark ? 'dark' : 'light'}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="pf-ink text-[26px] font-semibold tracking-[-0.02em]">Yours</h1>
          {(!signedIn || m === 'visitor') && <SampleTag />}
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle dark={dark} />
          <ModeSwitch mode={m} />
        </div>
      </div>

      <ProfileHeroCard headingLevel={2} profile={p} mode={m} askIdentity={signedIn && m === 'owner'} waved={!!waves[p.id]}
        onWave={() => profileRepo.toggleWave(p.id)} onEdit={() => setSheet('edit')} onPrivacy={() => setSheet('privacy')}
        onMessage={() => toast('Sample profile: messages aren’t sent')} onShare={() => void shareProfile(p.handle, p.full_name, toast)} />
      <ProfileHighlights key={p.id} profile={p} mode={m} onEdit={() => setSheet('edit')} />
      {m === 'owner'
        ? <ProfileActivityTabs key="owner" profile={p} mode="owner" panels={panels} />
        : <ProfileActivityTabs key={`v-${p.id}`} profile={p} mode="visitor" />}
      {m === 'owner' && signedIn && <ActionReceipts />}
      {((signedIn && m === 'owner') || out.busy) && <AccountExit out={out} />}

      <EditProfileSheet open={sheet === 'edit'} profile={owner} onClose={() => setSheet(null)} onSaved={() => toast('Profile saved')} />
      <PrivacySheet open={sheet === 'privacy'} profile={owner} onClose={() => setSheet(null)} />
    </div>
  );
}
