'use client';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { CalendarDays, Clock, Footprints, ShieldCheck, TrainFront } from 'lucide-react';
import { SpatialGlassCard, GlassLift } from '@/components/glass/SpatialGlassCard';
import { apple, tap, Stagger, StaggerItem } from '@/components/motion/primitives';
import { useToast } from '@/components/shell/Toast';
import { DSO_NOTE, type Guide } from '@/lib/samples/guides';
import { NEIGHBORHOODS, OPT_STEPS, VISA_RESOURCES } from '@/lib/samples/hubs';
import { isPreview } from '@/lib/api';

/** "Sample" tag on the item itself. In the static preview, where every item is a sample, the one "Sample data" badge in
    the preview bar covers them all instead (Dec 14, 2026 declutter brief). */
export const SampleTag = () => isPreview ? null : <span className="rounded-full glass-chip px-2 py-0.5 text-[11px] font-semibold text-ink-soft">Sample</span>;

/** Small glass pill for times, distances and counts. */
function Pill({ icon, children, tone = 'plain' }: { icon?: ReactNode; children: ReactNode; tone?: 'plain' | 'brand' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-medium tabular-nums ${tone === 'brand' ? 'bg-brand-soft text-brand-ink' : 'glass-chip text-ink-soft'}`}>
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
    <SpatialGlassCard as="section" tilt={false} aria-label="Visa and status steps" className="grid gap-4 p-4 [--sg-pad:1rem]">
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

      <div className="grid gap-2 rounded-nested glass-chip p-3">
        <label htmlFor="cv-end" className="text-[14px] font-semibold text-ink">Your program end date</label>
        <div className="flex flex-wrap items-center gap-2">
          <input id="cv-end" type="date" value={end} onChange={e => setEnd(e.target.value)} className="field min-h-11 px-3 text-base" />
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

/* ---------- Housing & City Guide ---------- */

export function HousingCard() {
  return (
    <div className="grid gap-3">
      <Stagger className="grid gap-3">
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
    </div>
  );
}

/* ---------- Peer guide (from Caravan's guides) ---------- */

export function GuideCard({ g }: { g: Guide }) {
  return (
    <SpatialGlassCard as="section" tilt={false} className="grid gap-2 p-4 [--sg-pad:1rem]">
      <h3 className="text-[17px] font-semibold text-ink">{g.title}</h3>
      <ol className="grid list-decimal gap-1.5 pl-5 text-[15px] leading-relaxed text-ink marker:font-semibold marker:text-brand">{g.steps.map(s => <li key={s}>{s}</li>)}</ol>
      {g.related?.length ? (
        <ul className="mt-1 flex flex-wrap gap-2">{g.related.map(r => <li key={r.href}><Link href={r.href} className="btn-secondary h-11 px-4 font-medium text-brand">{r.label}</Link></li>)}</ul>
      ) : null}
    </SpatialGlassCard>
  );
}
