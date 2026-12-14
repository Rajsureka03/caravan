'use client';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { CalendarDays, Check, Clock, Footprints, Info, Languages, MapPin, ShieldCheck, TrainFront, Users } from 'lucide-react';
import { SpatialGlassCard, GlassLift } from '@/components/glass/SpatialGlassCard';
import { apple, tap, Stagger, StaggerItem } from '@/components/motion/primitives';
import { useToast } from '@/components/shell/Toast';
import { DSO_NOTE, type Guide } from '@/lib/samples/guides';
import { NEIGHBORHOODS, OPT_STEPS, ROOMMATES, VISA_RESOURCES, type Circle, type Student, type ThreadMsg } from '@/lib/samples/hubs';
import { hubById } from '@/lib/samples/hubs';

/** "Sample" tag: on the item itself, as the privacy skill asks. */
export const SampleTag = () => <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-[11px] font-semibold text-ink-soft">Sample</span>;

/** Small glass pill for times, distances and counts. */
function Pill({ icon, children, tone = 'plain' }: { icon?: ReactNode; children: ReactNode; tone?: 'plain' | 'brand' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-medium tabular-nums ${tone === 'brand' ? 'bg-brand-soft text-brand-ink' : 'bg-white/80 text-ink-soft ring-1 ring-inset ring-ink/[0.08]'}`}>
      {icon}{children}
    </span>
  );
}

/** Mouse-only magnetic pull (max 4px) on the tilt spring. Touch and Reduce motion: no movement. */
export function Magnetic({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion() ?? false;
  const mx = useMotionValue(0), my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 260, damping: 24 }), y = useSpring(my, { stiffness: 260, damping: 24 });
  return (
    <motion.span className={`inline-flex ${className}`} style={{ x, y }}
      onPointerMove={e => { if (reduce || e.pointerType !== 'mouse') return; const r = e.currentTarget.getBoundingClientRect(); mx.set(((e.clientX - r.left) / r.width - 0.5) * 8); my.set(((e.clientY - r.top) / r.height - 0.5) * 8); }}
      onPointerLeave={() => { mx.set(0); my.set(0); }}>
      {children}
    </motion.span>
  );
}

/* ---------- small device-only stores (saved on this device, said so on screen) ---------- */

function useLocal<T>(key: string, fallback: T): [T, (v: T) => void] {
  const sub = (cb: () => void) => { const f = (e: StorageEvent) => { if (e.key === key) cb(); }; addEventListener('storage', f); addEventListener(`local:${key}`, cb); return () => { removeEventListener('storage', f); removeEventListener(`local:${key}`, cb); }; };
  const raw = useSyncExternalStore(sub, () => localStorage.getItem(key), () => null);
  const value = raw == null ? fallback : (() => { try { return JSON.parse(raw) as T; } catch { return fallback; } })();
  const set = (v: T) => { localStorage.setItem(key, JSON.stringify(v)); dispatchEvent(new Event(`local:${key}`)); };
  return [value, set];
}

/* ---------- Visa & Legal Navigator ---------- */

export function VisaCard() {
  const [end, setEnd] = useLocal<string>('cv.chat.programEnd', '');
  const [today, setToday] = useState<number | null>(null);
  useEffect(() => setToday(Date.now()), []);
  const days = end && today ? Math.ceil((new Date(end + 'T12:00:00').getTime() - today) / 86400000) : null;
  return (
    <SpatialGlassCard as="section" tilt={false} aria-label="Visa and status steps" className="grid gap-4 p-4 sm:p-5 [--sg-pad:1rem] sm:[--sg-pad:1.25rem]">
      <header className="flex flex-wrap items-center gap-2">
        <ShieldCheck size={18} aria-hidden className="text-brand" />
        <h3 className="text-[17px] font-semibold text-ink">OPT, step by step</h3>
        <span className="text-[13px] text-ink-faint">General steps, not advice for your case</span>
      </header>

      <ol className="relative grid gap-3 pl-7 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-px before:bg-brand/20">
        {OPT_STEPS.map((s, i) => (
          <li key={s.id} className="relative">
            <span aria-hidden className="absolute -left-7 top-0 grid h-6 w-6 place-items-center rounded-full bg-brand-soft text-[12px] font-semibold tabular-nums text-brand-ink ring-1 ring-inset ring-brand/20">{i + 1}</span>
            <p className="text-[15px] font-semibold text-ink">{s.title}</p>
            <p className="text-[14px] leading-relaxed text-ink-soft">{s.detail}</p>
          </li>
        ))}
      </ol>

      <div className="grid gap-2 rounded-nested bg-white/70 p-3 ring-1 ring-inset ring-ink/[0.06]">
        <label htmlFor="cv-end" className="text-[14px] font-semibold text-ink">Your program end date</label>
        <div className="flex flex-wrap items-center gap-2">
          <input id="cv-end" type="date" value={end} onChange={e => setEnd(e.target.value)} className="field min-h-11 px-3 text-base md:text-[15px]" />
          {days != null && (
            <Pill tone="brand" icon={<Clock size={14} aria-hidden />}>
              {days > 0 ? `${days} day${days === 1 ? '' : 's'} to go` : days === 0 ? 'Today' : `${-days} day${days === -1 ? '' : 's'} ago`}
            </Pill>
          )}
        </div>
        <p className="text-[13px] text-ink-faint">Saved on this device only. Ask your DSO when your filing window opens; it depends on this date.</p>
      </div>

      <div className="grid gap-2">
        <h4 className="text-[14px] font-semibold text-ink">Where to check</h4>
        <ul className="grid gap-2">
          {VISA_RESOURCES.map(r => (
            <li key={r.id} className="flex items-start gap-2 text-[14px]">
              <Pill tone="brand" icon={<ShieldCheck size={13} aria-hidden />}>Official</Pill>
              <span><b className="font-semibold text-ink">{r.title}.</b> <span className="text-ink-soft">{r.detail}</span></span>
            </li>
          ))}
        </ul>
      </div>
      <p className="rounded-nested bg-brand-soft px-3 py-2 text-[14px] text-brand-ink">{DSO_NOTE}</p>
    </SpatialGlassCard>
  );
}

/* ---------- Community Connector ---------- */

export function CircleCard({ c }: { c: Circle }) {
  const [joined, setJoined] = useLocal<string[]>('cv.chat.joined', []);
  const toast = useToast(), on = joined.includes(c.id), hub = hubById(c.hub);
  const toggle = () => {
    setJoined(on ? joined.filter(x => x !== c.id) : [...joined, c.id]);
    toast(on ? `Left ${c.name}.` : `Joined ${c.name}. This is a sample circle, so nothing is sent.`);
  };
  return (
    <SpatialGlassCard className="grid h-full gap-3 p-4 [--sg-pad:1rem]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-[16px] font-semibold text-ink [overflow-wrap:anywhere]">{c.name}</h4>
          <p className="text-[13px] text-ink-faint">{hub ? `${hub.flag} ${hub.city}` : ''}</p>
        </div>
        <SampleTag />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Pill icon={<CalendarDays size={13} aria-hidden />}>{c.next}</Pill>
        <Pill icon={<MapPin size={13} aria-hidden />}>{c.place}</Pill>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] text-ink-soft">
          <span aria-hidden className="flex -space-x-1">{c.flags.map((f, i) => <span key={i} className="grid h-6 w-6 place-items-center rounded-full bg-white text-[13px] ring-2 ring-white">{f}</span>)}</span>
          <span className="tabular-nums">{c.members + (on ? 1 : 0)} members</span>
        </span>
        <GlassLift zDepth={20} className="ml-auto">
          <motion.button type="button" whileTap={tap} onClick={toggle} aria-pressed={on} className={`whitespace-nowrap ${on ? 'btn-secondary h-11 px-4' : 'btn-primary h-11 px-4'}`}>
            {on ? <><Check size={16} aria-hidden />Joined</> : 'Join Wave'}
          </motion.button>
        </GlassLift>
      </div>
    </SpatialGlassCard>
  );
}

export function StudentChip({ s, onSay }: { s: Student; onSay?: (s: Student) => void }) {
  return (
    <Magnetic>
      <motion.button type="button" whileTap={tap} onClick={() => onSay?.(s)}
        className="glass inline-flex min-h-11 items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        aria-label={`${s.name} from ${s.from}, ${s.study}, ${s.distance} away. Sample profile. Say hi.`}>
        <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-brand-soft text-[16px]">{s.flag}</span>
        <span className="grid leading-tight">
          <span className="text-[14px] font-semibold text-ink">{s.name}</span>
          <span className="text-[12px] text-ink-faint">{s.distance} · Sample</span>
        </span>
      </motion.button>
    </Magnetic>
  );
}

export function CommunityCard({ circles, students, onSay }: { circles: Circle[]; students: Student[]; onSay: (s: Student) => void }) {
  return (
    <div className="grid gap-3">
      {circles.length > 0 && (
        <Stagger className="grid gap-3 sm:grid-cols-2">
          {circles.slice(0, 4).map(c => <StaggerItem key={c.id} className="h-full"><CircleCard c={c} /></StaggerItem>)}
        </Stagger>
      )}
      <div className="grid gap-2">
        <h4 className="flex items-center gap-1.5 text-[14px] font-semibold text-ink"><Users size={16} aria-hidden className="text-brand" />Students near you</h4>
        <ul className="flex flex-wrap gap-2">{students.map(s => <li key={s.id}><StudentChip s={s} onSay={onSay} /></li>)}</ul>
        <p className="text-[13px] text-ink-faint">Distances are rough on purpose. Meet in a public place first.</p>
      </div>
    </div>
  );
}

/* ---------- Housing & City Guide ---------- */

export function HousingCard({ onSay }: { onSay: (name: string) => void }) {
  return (
    <div className="grid gap-3">
      <Stagger className="grid gap-3 sm:grid-cols-3">
        {NEIGHBORHOODS.map(n => (
          <StaggerItem key={n.id} className="h-full">
            <SpatialGlassCard className="grid h-full content-start gap-2 p-4 [--sg-pad:1rem]">
              <div className="flex items-start justify-between gap-2"><h4 className="text-[16px] font-semibold text-ink">{n.name}</h4><SampleTag /></div>
              <p className="text-[14px] text-ink-soft">{n.feel}</p>
              <div className="flex flex-wrap gap-1.5">
                <Pill icon={<Footprints size={13} aria-hidden />}>{n.walk}</Pill>
                <Pill icon={<TrainFront size={13} aria-hidden />}>{n.transit}</Pill>
              </div>
              <p className="mt-auto text-[15px] font-semibold tabular-nums text-ink">{n.rent}</p>
            </SpatialGlassCard>
          </StaggerItem>
        ))}
      </Stagger>
      <div className="grid gap-2">
        <h4 className="text-[14px] font-semibold text-ink">Looking for roommates</h4>
        <ul className="grid gap-2 sm:grid-cols-2">
          {ROOMMATES.map(r => (
            <li key={r.id} className="glass flex items-center gap-3 rounded-2xl p-3">
              <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-[18px]">{r.flag}</span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5"><b className="text-[15px] font-semibold text-ink">{r.name}</b>
                  <span className={`text-[12px] font-semibold ${r.verified ? 'text-brand-ink' : 'text-ink-faint'}`}>{r.verified ? 'Verified student' : 'Not verified yet'}</span><SampleTag /></span>
                <span className="block text-[13px] text-ink-soft">{r.study} · {r.from}</span>
                <span className="block text-[13px] text-ink-faint">{r.wants}</span>
              </span>
              <button type="button" onClick={() => onSay(r.name)} className="btn-secondary h-11 shrink-0 px-3 text-brand">Say hi</button>
            </li>
          ))}
        </ul>
        <p className="text-[13px] text-ink-faint">See a room before you pay anything. Never send a deposit to someone you haven’t met.</p>
      </div>
    </div>
  );
}

/* ---------- Peer guide (from Caravan's guides) ---------- */

export function GuideCard({ g }: { g: Guide }) {
  return (
    <SpatialGlassCard as="section" tilt={false} className="grid gap-2 p-4 sm:p-5 [--sg-pad:1rem] sm:[--sg-pad:1.25rem]">
      <h3 className="text-[17px] font-semibold text-ink">{g.title}</h3>
      <ol className="grid list-decimal gap-1.5 pl-5 text-[15px] leading-relaxed text-ink marker:font-semibold marker:text-brand">{g.steps.map(s => <li key={s}>{s}</li>)}</ol>
      {g.related?.length ? (
        <ul className="mt-1 flex flex-wrap gap-2">{g.related.map(r => <li key={r.href}><Link href={r.href} className="btn-secondary h-11 px-4 font-medium text-brand">{r.label}</Link></li>)}</ul>
      ) : null}
    </SpatialGlassCard>
  );
}

/* ---------- Translation & cultural nuance pill ---------- */

export function TranslatedMessage({ m }: { m: ThreadMsg }) {
  const [en, setEn] = useState(false), [note, setNote] = useState(false);
  const noteRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!note) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setNote(false); noteRef.current?.focus(); } };
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc);
  }, [note]);
  return (
    <div className="flex items-start gap-2">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-[16px]">{m.flag}</span>
      <div className="grid min-w-0 gap-1">
        <span className="text-[13px] text-ink-faint"><b className="font-semibold text-ink-soft">{m.name}</b> · Sample</span>
        <motion.div layout transition={apple} className="glass rounded-3xl rounded-tl-lg px-4 py-2.5">
          {/* The new language fades in as the bubble resizes (layout); no exit wait, so the text always swaps at once. */}
          <motion.p key={en ? 'en' : 'o'} lang={en ? 'en' : undefined} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={apple}
            className="text-[15px] leading-relaxed text-ink [overflow-wrap:anywhere]">{en ? m.en : m.text}</motion.p>
        </motion.div>
        <div className="relative flex flex-wrap items-center gap-1.5">
          <button type="button" aria-pressed={en} onClick={() => setEn(v => !v)}
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-[13px] font-semibold text-brand hover:text-brand-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand md:min-h-8">
            <Languages size={14} aria-hidden />{en ? `Show ${m.lang}` : 'Show in English'}
          </button>
          {m.note && (
            <button ref={noteRef} type="button" aria-expanded={note} onClick={() => setNote(v => !v)}
              className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-[13px] font-semibold text-ink-soft hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand md:min-h-8">
              <Info size={14} aria-hidden />Cultural note
            </button>
          )}
          <AnimatePresence>
            {note && m.note && (
              <motion.p role="note" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} transition={apple}
                className="glass-float basis-full rounded-2xl px-3 py-2 text-[14px] text-ink-soft">{m.note}</motion.p>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
