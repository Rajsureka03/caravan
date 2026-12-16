'use client';
import { useId, useState } from 'react';
import { motion } from 'framer-motion';
import { BriefcaseBusiness, CalendarDays, Lock, MessageSquare } from 'lucide-react';
import { SAMPLE_ACTIVITY } from '@/lib/profile/seed';
import type { StudentProfile } from '@/lib/profile/types';
import { detent } from './ProfileSheet';

type Tab = 'Posts' | 'Events' | 'Saved';
const TABS: Tab[] = ['Posts', 'Events', 'Saved'];

export const Row = ({ icon, title, sub, meta }: { icon: React.ReactNode; title: string; sub: string; meta?: string }) => (
  <li className="flex min-h-[60px] items-start gap-3 px-4 py-3">
    <span aria-hidden className="pf-chip mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl">{icon}</span>
    <div className="min-w-0 flex-1">
      <p className="pf-ink line-clamp-2 text-[15px] font-medium leading-snug">{title}</p>
      <p className="pf-ink2 mt-0.5 truncate text-[13px] tabular-nums">{sub}</p>
    </div>
    {meta && <span className="pf-ink3 shrink-0 pt-0.5 text-[13px] tabular-nums">{meta}</span>}
  </li>
);

export type Panels = Partial<Record<Tab, React.ReactNode>>;

/**
 * Posts | Events | Saved, one sliding segmented pill (layoutId). Without `panels` it shows the student's Sample activity
 * (Saved stays private to its owner). Yours passes `panels` with the member's own posts, events and saved items instead.
 */
export function ProfileActivityTabs({ profile: p, mode, panels }: { profile: StudentProfile; mode: 'owner' | 'visitor'; panels?: Panels }) {
  const [tab, setTab] = useState<Tab>('Posts');
  const id = useId(), a = SAMPLE_ACTIVITY[p.id] ?? { posts: [], events: [], saved: [] };
  const first = p.full_name.split(' ')[0];

  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.indexOf(tab), n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!n) return;
    e.preventDefault();
    const next = TABS[(i + n + TABS.length) % TABS.length]!;
    setTab(next);
    document.getElementById(`${id}-${next}`)?.focus();
  };

  let body: React.ReactNode;
  if (panels) body = null;
  else if (tab === 'Posts') body = a.posts.map(x => <Row key={x.id} icon={<MessageSquare size={16} />} title={x.text} sub={`${x.replies} replies`} meta={x.ago} />);
  else if (tab === 'Events') body = a.events.map(x => <Row key={x.id} icon={<CalendarDays size={16} />} title={x.title} sub={`${x.day} · ${x.time} · ${x.city}`} meta={`${x.going} going`} />);
  else if (mode === 'visitor') body = <li className="pf-ink2 flex min-h-[60px] items-center gap-2 px-4 text-[15px]"><Lock size={16} aria-hidden />Only {first} sees this</li>;
  else body = a.saved.map(x => <Row key={x.id} icon={<BriefcaseBusiness size={16} />} title={x.title} sub={`${x.company} · ${x.city} · ${x.sponsor}`} meta={x.ats} />);
  const empty = Array.isArray(body) && body.length === 0;

  return (
    <section aria-label="Activity" className="grid gap-3">
      <div role="tablist" aria-label="Activity" onKeyDown={onKey} className="grid grid-cols-3 rounded-full p-1" style={{ background: 'var(--pf-seg)' }}>
        {TABS.map(t => (
          <motion.button key={t} id={`${id}-${t}`} type="button" role="tab" aria-selected={tab === t} aria-controls={`${id}-panel`} tabIndex={tab === t ? 0 : -1}
            whileTap={{ scale: 0.97 }} onClick={() => setTab(t)}
            className={`pf-focus relative min-h-11 rounded-full text-[15px] font-semibold ${tab === t ? 'pf-ink' : 'pf-ink2'}`}>
            {tab === t && <motion.span layoutId={`${id}-seg`} transition={detent} aria-hidden className="absolute inset-0 rounded-full border pf-hair"
              style={{ background: 'var(--pf-seg-on)', boxShadow: 'var(--pf-spec), 0 2px 8px rgb(0 0 0 / 0.12)' }} />}
            <span className="relative">{t}</span>
          </motion.button>
        ))}
      </div>
      {panels
        ? <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`} className="grid gap-3">{panels[tab]}</div>
        : <ul id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`} className="pf-group divide-y overflow-hidden rounded-2xl [&>*]:border-[color:var(--pf-edge)]">
            {empty ? <li className="pf-ink3 flex min-h-[60px] items-center px-4 text-[15px]">Nothing yet</li> : body}
          </ul>}
    </section>
  );
}
