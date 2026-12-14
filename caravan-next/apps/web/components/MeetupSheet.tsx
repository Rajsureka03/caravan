'use client';
import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Coffee, Library, MonitorSmartphone, School } from 'lucide-react';
import { findSensitive } from '@/lib/sensitive';
import { apple } from './motion/primitives';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { Segmented, type SegOption } from './ui/Segmented';

type Slot = 'morning' | 'afternoon' | 'evening';
type Spot = 'cafe' | 'library' | 'student_center' | 'video';
const SLOTS: SegOption<Slot>[] = [{ value: 'morning', label: 'Morning' }, { value: 'afternoon', label: 'Afternoon' }, { value: 'evening', label: 'Evening' }];
const SPOTS: SegOption<Spot>[] = [{ value: 'cafe', label: 'Campus café', icon: Coffee }, { value: 'library', label: 'Library', icon: Library }, { value: 'student_center', label: 'Student center', icon: School }, { value: 'video', label: 'Video call', icon: MonitorSmartphone }];
export interface Meetup { day: string; slot: string; spot: string }

/** Quick 1:1: pick a day, a part of the day and a public place. No addresses, numbers or exact times until both agree. */
export function MeetupSheet({ open, name, onClose, onSend }: { open: boolean; name: string; onClose: () => void; onSend: (m: Meetup) => void }) {
  const days = useMemo(() => Array.from({ length: 5 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() + i + 1);
    return { value: d.toISOString().slice(0, 10), label: d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }) };
  }), []);
  const [day, setDay] = useState(days[0]!.value), [slot, setSlot] = useState<Slot>('afternoon'), [spot, setSpot] = useState<Spot>('cafe');
  const [note, setNote] = useState(''), [warn, setWarn] = useState<string | null>(null);
  const send = () => {
    const bad = findSensitive(note); if (bad) { setWarn(bad); return; }
    onSend({ day: days.find(d => d.value === day)!.label, slot: SLOTS.find(s => s.value === slot)!.label.toLowerCase(), spot: SPOTS.find(s => s.value === spot)!.label });
    setNote(''); setWarn(null);
  };
  return (
    <GlassSheet open={open} onClose={onClose} variant="dialog" title={`Meet ${name}`} description="Suggest a time and a public place. They can accept or pick another time."
      footer={<button type="button" onClick={send} className="btn-primary w-full">Suggest this meetup</button>}>
      <div className="grid gap-5">
        <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-semibold text-ink">Day</legend>
          <Segmented label="Day" value={day} options={days} onChange={setDay} /></fieldset>
        <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-semibold text-ink">Time</legend>
          <Segmented label="Time of day" value={slot} options={SLOTS} onChange={setSlot} /></fieldset>
        <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-semibold text-ink">Where</legend>
          <Segmented label="Place" value={spot} options={SPOTS} onChange={setSpot} /></fieldset>
        <label className="grid gap-1.5">
          <span className="text-sm font-semibold text-ink">Note <span className="font-normal text-ink-faint">(optional)</span></span>
          <textarea value={note} maxLength={140} rows={2} onChange={e => { setNote(e.target.value); if (warn) setWarn(null); }}
            placeholder="Happy to swap tips about the first semester!" className="field resize-none rounded-2xl px-4 py-3 text-base md:text-[15px]" />
          <span className="text-xs text-ink-faint">Share contact details only once you’ve met and feel comfortable.</span>
        </label>
        <AnimatePresence initial={false}>
          {warn && <motion.p role="alert" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={apple}
            className="rounded-2xl border border-warm/25 bg-warm-soft px-3 py-2 text-sm text-warm">That looks like {warn}. Remove it before sending.</motion.p>}
        </AnimatePresence>
      </div>
    </GlassSheet>
  );
}
