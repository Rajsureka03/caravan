'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Check, GraduationCap, Hand, Home, Mic, PartyPopper, Plane, Users } from 'lucide-react';
import { SampleTag } from '@/components/social/SampleTag';
import { EditProfileSheet } from '@/components/profile/EditProfileSheet';
import { ThemeToggle } from '@/components/profile/ProfileControls';
import { useToast } from '@/components/shell/Toast';
import { createLocalStore } from '@/lib/localStore';
import { rankAmbassadors, rankEvents, rankGroups, signalsFrom, stageEvents } from '@/lib/discover/personalize';
import { sampleEvents } from '@/lib/discover/seed';
import { mergeSignals, useAccountRow, useDiscoverData } from '@/lib/discover/remote';
import { getSession } from '@/lib/auth';
import { rpc } from '@/lib/sb';
import { EVENT_KIND_LABEL, type EventKind, type Ranked } from '@/lib/discover/types';
import { SEED_PROFILES } from '@/lib/profile/seed';
import { useOwnerProfile, useProfileTheme } from '@/lib/profile/store';
import { ARRIVAL_LABEL } from '@/lib/profile/types';
import { SAMPLE_STUDENTS } from '@/lib/samples/social';
import '@/components/profile/profile.css';

/** Device-local choices on Discover: events you're going to, groups you joined, ambassadors you waved at. */
const picks = createLocalStore<{ going: string[]; joined: string[]; waved: string[] }>('caravan_discover_v1', { going: [], joined: [], waved: [] });
const KIND = { going: 'event', joined: 'group', waved: 'wave' } as const;
/** Saved on this device at once; for a signed-in member also on the account (discover_pick_toggle), best effort. */
const flip = (k: 'going' | 'joined' | 'waved', id: string) => {
  picks.set(p => ({ ...p, [k]: p[k].includes(id) ? p[k].filter(x => x !== id) : [...p[k], id] }));
  if (k !== 'waved' && getSession()) rpc('discover_pick_toggle', { p_kind: KIND[k], p_item: id }).catch(() => { /* not installed yet: device copy stands */ });
};

const KIND_ICON: Record<EventKind, typeof Plane> = { orientation: Plane, workshop: Mic, 'housing-mixer': Home, cultural: PartyPopper, social: Users };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const initials = (n: string) => n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();

const Reason = ({ children }: { children: ReactNode }) => <span className="pf-chip inline-flex h-6 shrink-0 items-center rounded-full px-2 text-[12px] font-medium">{children}</span>;

function Toggle({ on, onClick, label, onLabel }: { on: boolean; onClick: () => void; label: string; onLabel: string }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.97 }} aria-pressed={on} onClick={onClick}
      className={`pf-focus inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3.5 text-[14px] font-semibold ${on ? 'pf-chip' : 'pf-primary'}`}>
      {on && <Check size={15} aria-hidden />}{on ? onLabel : label}
    </motion.button>
  );
}

function Module({ title, sub, children, empty }: { title: string; sub?: string; children: ReactNode[]; empty: string }) {
  return (
    <section aria-label={title} className="grid gap-2">
      <div className="px-1">
        <h2 className="pf-ink text-[18px] font-semibold tracking-[-0.01em]">{title}</h2>
        {sub && <p className="pf-ink2 text-[13px]">{sub}</p>}
      </div>
      {children.length
        ? <ul className="pf-group divide-y overflow-hidden rounded-2xl [&>*]:border-[color:var(--pf-edge)]">{children}</ul>
        : <p className="pf-group pf-ink2 flex min-h-[60px] items-center rounded-2xl px-4 text-[15px]">{empty}</p>}
    </section>
  );
}

function Item({ icon, title, sub, reason, action }: { icon: ReactNode; title: string; sub: string; reason: string | null; action: ReactNode }) {
  return (
    <li className="flex min-h-[68px] items-center gap-3 px-4 py-3">
      <span aria-hidden className="pf-chip grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[13px] font-semibold">{icon}</span>
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="pf-ink text-[15px] font-medium leading-snug">{title}</p>
        <p className="pf-ink2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] tabular-nums">{reason && <Reason>{reason}</Reason>}<span>{sub}</span></p>
      </div>
      {action}
    </li>
  );
}

/**
 * Discover (Dec 16, 2026): what fits this student now. Events timed to their arrival stage, events and groups matched on
 * home country, interests and city, and current students or alumni who made the same move. Each pick says why it's there.
 * With a partial profile it falls back to general picks and asks for the missing fields. The community swipe stays below.
 */
/** `embedded` (Dec 16, 2026): shown as the "For you" section at the top of Discover › Events, under that page's heading. */
export function DiscoverHub({ swipe, openYours, embedded = false }: { swipe: ReactNode; openYours: () => void; embedded?: boolean }) {
  const owner = useOwnerProfile(), theme = useProfileTheme(), chosen = picks.use(), toast = useToast();
  const [mounted, setMounted] = useState(false), [edit, setEdit] = useState(false);
  useEffect(() => setMounted(true), []);
  // Embedded on the Events page it follows the app's look, not the profile toggle: the page around it doesn't change theme
  // (Dec 16, 2026 audit). The app is the light look unless this device saved the black look (lightTheme off).
  const appDark = mounted && typeof document !== 'undefined' && document.documentElement.dataset.look === 'dark';
  const p = mounted ? owner : SEED_PROFILES[0]!, dark = embedded ? appDark : mounted && theme === 'dark';
  const { row } = useAccountRow(), data = useDiscoverData();
  const s = useMemo(() => mergeSignals(signalsFrom(p), row), [p, row]);

  const { stage, events, groups, people } = useMemo(() => {
    const all = data.events, stage = stageEvents(all, s).slice(0, 3), taken = new Set(stage.map(x => x.item.id));
    return {
      stage, events: rankEvents(all.filter(e => !taken.has(e.id)), s).slice(0, 4),
      groups: rankGroups(data.groups, s).slice(0, 3), people: rankAmbassadors(SAMPLE_STUDENTS, s).filter(x => x.score > 0 || !s.country).slice(0, 3),
    };
  }, [s, data]);

  const route = [s.country && `${p.roots.flag_emoji} ${s.country}`, p.university?.campus_city].filter(Boolean).join(' → ');
  const eventRow = ({ item: e, reason }: Ranked<ReturnType<typeof sampleEvents>[number]>) => {
    const I = KIND_ICON[e.kind];
    return <Item key={e.id} icon={<I size={18} />} title={e.title} sub={`${when(e.when)} · ${e.where} · ${e.going} going`} reason={reason ?? EVENT_KIND_LABEL[e.kind]}
      action={<Toggle on={chosen.going.includes(e.id)} onClick={() => flip('going', e.id)} label="Go" onLabel="Going" />} />;
  };

  // Embedded in Discover › Events (Dec 16, 2026 audit): one sideways row of event picks, each with its reason, at the page's
  // own width. No heading of its own (the fold button above names it), no theme switch, no groups, people or empty sections.
  if (embedded) {
    const row = [...stage, ...events];
    return (
      <div className="cv-profile grid w-full gap-3" data-theme={dark ? 'dark' : 'light'}>
        {s.missing.length > 0 && (
          <p className="pf-ink2 flex flex-wrap items-center gap-x-2 text-[14px]">Add your {s.missing.join(', ')} for better picks.
            <button type="button" onClick={() => setEdit(true)} className="pf-ink pf-focus min-h-11 rounded-full px-1 font-semibold underline underline-offset-4">Complete profile</button>
          </p>
        )}
        {row.length ? (
          <ul aria-label="Events picked for you" className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {row.map(({ item: e, reason }) => {
              const I = KIND_ICON[e.kind];
              return (
                <li key={e.id} className="pf-group grid w-[272px] shrink-0 snap-start content-between gap-3 rounded-2xl p-4">
                  <div className="grid gap-1.5">
                    <p className="pf-ink2 flex items-center gap-2 text-[13px]"><I size={16} aria-hidden /><Reason>{reason ?? EVENT_KIND_LABEL[e.kind]}</Reason></p>
                    <p className="pf-ink text-[15px] font-medium leading-snug">{e.title}</p>
                    <p className="pf-ink2 text-[13px] tabular-nums">{when(e.when)} · {e.where} · {e.going} going</p>
                  </div>
                  <div className="flex items-center justify-between gap-2"><SampleTag /><Toggle on={chosen.going.includes(e.id)} onClick={() => flip('going', e.id)} label="Go" onLabel="Going" /></div>
                </li>
              );
            })}
          </ul>
        ) : <p className="pf-ink2 text-[14px]">No picks yet. Add your home country and interests to get some.</p>}
        <EditProfileSheet open={edit} profile={owner} onClose={() => setEdit(false)} onSaved={() => toast('Profile saved')} />
      </div>
    );
  }

  return (
    <div className={`cv-profile mx-auto grid w-full max-w-[640px] gap-6 ${embedded ? '' : 'pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-8'}`} data-theme={dark ? 'dark' : 'light'}>
      <div className="grid gap-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {embedded ? <h2 className="pf-ink text-[20px] font-semibold tracking-[-0.01em]">For you</h2> : <h1 className="pf-ink text-[26px] font-semibold tracking-[-0.02em]">Discover</h1>}
            <SampleTag />
          </div>
          <ThemeToggle dark={dark} />
        </div>
        {(s.stage || route) && <p className="pf-ink2 text-[14px]">For you{s.stage ? ` · ${ARRIVAL_LABEL[s.stage]}` : ''}{route ? ` · ${route}` : ''}</p>}
      </div>

      {s.missing.length > 0 && (
        <div className="pf-group flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
          <p className="pf-ink min-w-0 flex-1 text-[15px] leading-snug">Add your {s.missing.join(', ')} for better picks.</p>
          <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={() => setEdit(true)} className="pf-primary pf-focus min-h-11 rounded-full px-4 text-[15px] font-semibold">Complete profile</motion.button>
        </div>
      )}

      {stage.length > 0 && <Module title="For your stage" sub={`${ARRIVAL_LABEL[s.stage!]}: orientation, workshops and housing`} empty="">{stage.map(eventRow)}</Module>}

      <Module title="Events for you" empty="No upcoming events near you yet.">{events.map(eventRow)}</Module>

      <Module title="Groups for you" empty="No groups match yet.">
        {groups.map(({ item: g, reason }) => (
          <Item key={g.id} icon={<Users size={18} />} title={g.name} sub={`${g.blurb} · ${g.members.toLocaleString('en-US')} members`} reason={reason}
            action={<Toggle on={chosen.joined.includes(g.id)} onClick={() => flip('joined', g.id)} label="Join" onLabel="Joined" />} />
        ))}
      </Module>

      <Module title="Walked a similar path" sub="Students and alumni who made the same move, happy to talk" empty="No ambassadors from your country yet.">
        {people.map(({ item: a, reason }) => {
          const on = chosen.waved.includes(a.id);
          return (
            <Item key={a.id} icon={<span className="relative">{initials(a.name)}<span className="absolute -bottom-2 -right-2.5 text-[12px] leading-none">{a.flag}</span></span>}
              title={a.name} sub={`${a.program} · ${a.school} · ${a.status}`} reason={reason}
              action={<motion.button type="button" whileTap={{ scale: 0.97 }} aria-pressed={on} aria-label={`${on ? 'Waved at' : 'Say hi to'} ${a.name}`}
                onClick={() => { flip('waved', a.id); if (!on) toast('Sample profile: messages aren’t sent'); }}
                className={`pf-focus inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3.5 text-[14px] font-semibold ${on ? 'pf-chip' : 'pf-primary'}`}>
                {on ? <Check size={15} aria-hidden /> : <Hand size={15} aria-hidden />}{on ? 'Waved' : 'Say hi'}
              </motion.button>} />
          );
        })}
      </Module>

      <section aria-label="From the community" className="grid gap-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="pf-ink text-[18px] font-semibold tracking-[-0.01em]">From the community</h2>
          <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={openYours} className="pf-ink2 pf-focus inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[14px] font-semibold">
            <GraduationCap size={16} aria-hidden />Your profile
          </motion.button>
        </div>
        {swipe}
      </section>

      <EditProfileSheet open={edit} profile={owner} onClose={() => setEdit(false)} onSaved={() => toast('Profile saved')} />
    </div>
  );
}
