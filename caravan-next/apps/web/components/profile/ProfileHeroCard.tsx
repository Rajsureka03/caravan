'use client';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { BadgeCheck, MessageCircle, Share, ShieldCheck } from 'lucide-react';
import type { StudentProfile } from '@/lib/profile/types';
import { detent } from './ProfileSheet';

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('');
const yy = (year: string) => year ? `'${year.slice(-2)}` : '';

function Avatar({ p }: { p: StudentProfile }) {
  return (
    <div className="relative mx-auto h-20 w-20 shrink-0">
      {p.avatar_url
        ? <img src={p.avatar_url} alt="" className="h-20 w-20 rounded-full object-cover" />
        : <span aria-hidden className="pf-ink grid h-20 w-20 place-items-center rounded-full border pf-hair text-[26px] font-semibold tracking-[-0.02em]" style={{ background: 'var(--pf-raise)', boxShadow: 'var(--pf-spec)' }}>{initials(p.full_name)}</span>}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={p.status_vibe.label} initial={{ opacity: 0, y: 4, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={detent}
          className="pf-glass pf-ink absolute -bottom-3 left-1/2 inline-flex h-7 -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[12px] font-semibold">
          <span aria-hidden>{p.status_vibe.emoji}</span>{p.status_vibe.label}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

const Stat = ({ n, label }: { n: number; label: string }) => (
  <div className="grid place-items-center gap-0.5 py-3">
    <span className="pf-ink text-[20px] font-semibold tabular-nums tracking-[-0.02em]">{n.toLocaleString('en-US')}</span>
    <span className="pf-ink2 text-[12px]">{label}</span>
  </div>
);

const Capsule = ({ children }: { children: React.ReactNode }) => (
  <li className="pf-chip inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium">{children}</li>
);

/** Avatar + status, name with .edu check, handle, school line, stats, roots + languages, and the owner or visitor actions. */
export function ProfileHeroCard({ profile: p, mode, waved, onWave, onEdit, onPrivacy, onMessage, onShare, headingLevel = 1, askIdentity = false }: {
  profile: StudentProfile; mode: 'owner' | 'visitor'; waved: boolean;
  /** The signed-in member's own card (Dec 17, 2026): an unset School or Country of origin links to Settings › Profile. */
  askIdentity?: boolean;
  /** 2 when the page already has its own H1 (Yours), so the page keeps one H1 (Dec 16, 2026 audit). */
  headingLevel?: 1 | 2;
  onWave: () => void; onEdit: () => void; onPrivacy: () => void; onMessage: () => void; onShare: () => void;
}) {
  const H = headingLevel === 2 ? 'h2' : 'h1';
  const home = p.privacy.show_home_city && p.roots.home_city ? `${p.roots.home_city}, ${p.roots.home_country}` : p.roots.home_country;
  const study = [p.university.name, [p.academics.major, yy(p.academics.grad_year)].filter(Boolean).join(' ')].filter(Boolean).join(' • ');
  const Add = ({ children }: { children: string }) => (
    <Link href="/settings?tab=profile" className="pf-focus inline-flex min-h-11 items-center justify-center rounded-full px-2 text-[15px] font-semibold underline decoration-current/40 underline-offset-4">{children}</Link>
  );
  return (
    <section aria-label={`${p.full_name}'s profile`} className="pf-glass indigo-glow grid gap-4 rounded-[28px] px-4 pb-4 pt-6">
      <Avatar p={p} />
      <div className="grid gap-0.5 pt-2 text-center">
        <H className="pf-ink inline-flex items-center justify-center gap-1.5 text-[24px] font-semibold leading-tight tracking-[-0.02em]">
          {p.full_name}
          {p.university.verified_edu && <BadgeCheck size={20} className="shrink-0" role="img" aria-label=".edu verified" />}
        </H>
        <p className="pf-ink2 text-[15px]">@{p.handle}</p>
        {study ? <p className="pf-ink2 text-[15px]">{study}</p> : askIdentity ? <p className="pf-ink2 text-[15px]"><Add>Add your school</Add></p> : null}
      </div>

      <div className="pf-group grid grid-cols-3 divide-x rounded-2xl [&>*]:border-[color:var(--pf-edge)]">
        <Stat n={p.stats.connections} label="Connections" />
        <Stat n={p.stats.events_attended} label="Events" />
        <Stat n={p.stats.saved_jobs} label="Saved Jobs" />
      </div>

      <ul aria-label="Roots and languages" className="pf-noscroll -mx-4 flex gap-2 overflow-x-auto px-4">
        {home ? <Capsule><span aria-hidden>{p.roots.flag_emoji}</span>{home}</Capsule>
          : askIdentity ? <li className="shrink-0"><Add>Add your country of origin</Add></li> : null}
        {p.languages.map(l => <Capsule key={l}>{l}</Capsule>)}
      </ul>

      {mode === 'owner' ? (
        <div className="flex gap-2">
          <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={onEdit} aria-haspopup="dialog"
            className="pf-primary pf-focus inline-flex min-h-11 flex-1 items-center justify-center rounded-full text-[15px] font-semibold">Edit Profile</motion.button>
          <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={onPrivacy} aria-haspopup="dialog" aria-label="Privacy"
            className="pf-chip pf-focus grid h-11 w-11 shrink-0 place-items-center rounded-full"><ShieldCheck size={20} aria-hidden /></motion.button>
        </div>
      ) : (
        <div className="flex gap-2">
          <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={onWave} aria-pressed={waved}
            className={`pf-focus inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-full text-[15px] font-semibold ${waved ? 'pf-chip' : 'pf-primary'}`}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={waved ? 'y' : 'n'} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} transition={detent}>
                {waved ? 'Waved ✓' : 'Wave 👋'}
              </motion.span>
            </AnimatePresence>
          </motion.button>
          <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={onMessage} disabled={!p.privacy.allow_direct_messages}
            className="pf-chip pf-focus inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full text-[15px] font-semibold disabled:opacity-50">
            <MessageCircle size={18} aria-hidden />{p.privacy.allow_direct_messages ? 'Message' : 'DMs off'}
          </motion.button>
          <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={onShare} aria-label="Share"
            className="pf-chip pf-focus grid h-11 w-11 shrink-0 place-items-center rounded-full"><Share size={18} aria-hidden /></motion.button>
        </div>
      )}
    </section>
  );
}
