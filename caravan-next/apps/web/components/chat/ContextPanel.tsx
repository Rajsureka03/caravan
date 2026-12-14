'use client';
import { motion } from 'framer-motion';
import { Radio, ShieldCheck } from 'lucide-react';
import { apple, tap } from '@/components/motion/primitives';
import { HUBS, ROOMMATES, VISA_RESOURCES, type Hub, type Student, type Topic } from '@/lib/samples/hubs';
import { circlesFor, studentsFor } from './agents';
import { GlobeCanvas } from './GlobeCanvas';
import { SampleTag, StudentChip } from './GenCards';

/** Live pulse row: a hub, what people there are talking about, and how many (sample). */
export function PulseButton({ hub, on, onSelect }: { hub: Hub; on?: boolean; onSelect: (h: Hub) => void }) {
  return (
    <motion.button type="button" whileTap={tap} onClick={() => onSelect(hub)} aria-pressed={on}
      className={`flex min-h-11 w-full items-start gap-2.5 rounded-2xl px-3 py-2 text-left transition-colors duration-150 ease-snap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${on ? 'bg-brand-soft ring-1 ring-inset ring-brand/20' : 'hover:bg-white/70'}`}>
      <span aria-hidden className="mt-0.5 text-[18px] leading-none">{hub.flag}</span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[14px] font-semibold ${on ? 'text-brand-ink' : 'text-ink'}`}>{hub.city}</span>
        <span className="block text-[13px] leading-snug text-ink-soft"><span className="tabular-nums">{hub.active}</span> students {hub.pulse}</span>
      </span>
    </motion.button>
  );
}

/**
 * Contextual right drawer: fills itself from the current topic and hub. A small globe (shared layoutId with the
 * Live Hubs view, so it glides between the two), live pulses, active students and topic extras.
 */
export function ContextPanel({ topic, hub, onSelectHub, onSay, globe = true }: {
  topic: Topic | null; hub: Hub | null; onSelectHub: (h: Hub) => void; onSay: (s: Student) => void; globe?: boolean;
}) {
  const pulses = hub ? [hub, ...HUBS.filter(h => h.id !== hub.id && h.topic === hub.topic)].slice(0, 3) : HUBS.slice(0, 3);
  const circles = topic === 'community' || topic === 'culture' ? circlesFor(hub).slice(0, 2) : [];
  return (
    <div className="grid gap-4">
      {globe && (
        <motion.div layoutId="cv-globe" transition={apple} className="glass relative overflow-hidden rounded-[28px]">
          <GlobeCanvas compact selected={hub?.id ?? null} onSelect={onSelectHub} className="h-48" />
          <p className="pointer-events-none absolute bottom-2 left-3 text-[12px] font-medium text-ink-soft">Drag to turn · tap a dot</p>
        </motion.div>
      )}

      <section aria-labelledby="ctx-pulse" className="grid gap-1">
        <h3 id="ctx-pulse" className="flex items-center gap-1.5 px-1 text-[14px] font-semibold text-ink"><Radio size={16} aria-hidden className="text-brand" />Live pulses <SampleTag /></h3>
        <ul className="grid gap-0.5">{pulses.map(h => <li key={h.id}><PulseButton hub={h} on={hub?.id === h.id} onSelect={onSelectHub} /></li>)}</ul>
      </section>

      <section aria-labelledby="ctx-active" className="grid gap-2">
        <h3 id="ctx-active" className="px-1 text-[14px] font-semibold text-ink">Active now</h3>
        <ul className="flex flex-wrap gap-2">{studentsFor(topic).map(s => <li key={s.id}><StudentChip s={s} onSay={onSay} /></li>)}</ul>
      </section>

      {topic === 'visa' && (
        <section aria-labelledby="ctx-visa" className="grid gap-1.5">
          <h3 id="ctx-visa" className="px-1 text-[14px] font-semibold text-ink">Check with</h3>
          <ul className="grid gap-1.5">{VISA_RESOURCES.slice(0, 2).map(r => (
            <li key={r.id} className="glass flex items-start gap-2 rounded-2xl px-3 py-2 text-[13px] text-ink-soft"><ShieldCheck size={15} aria-hidden className="mt-0.5 shrink-0 text-brand" /><span><b className="font-semibold text-ink">{r.title}</b></span></li>
          ))}</ul>
        </section>
      )}
      {topic === 'housing' && (
        <section aria-labelledby="ctx-rooms" className="grid gap-1.5">
          <h3 id="ctx-rooms" className="px-1 text-[14px] font-semibold text-ink">Roommate matches</h3>
          <ul className="grid gap-1.5">{ROOMMATES.map(r => (
            <li key={r.id} className="glass flex items-center gap-2 rounded-2xl px-3 py-2 text-[13px]"><span aria-hidden>{r.flag}</span><b className="font-semibold text-ink">{r.name}</b><span className="truncate text-ink-soft">{r.from}</span></li>
          ))}</ul>
        </section>
      )}
      {circles.length > 0 && (
        <section aria-labelledby="ctx-circles" className="grid gap-1.5">
          <h3 id="ctx-circles" className="px-1 text-[14px] font-semibold text-ink">Circles to try</h3>
          <ul className="grid gap-1.5">{circles.map(c => (
            <li key={c.id} className="glass rounded-2xl px-3 py-2 text-[13px]"><b className="block font-semibold text-ink">{c.name}</b><span className="text-ink-soft">{c.next}</span></li>
          ))}</ul>
        </section>
      )}
    </div>
  );
}
