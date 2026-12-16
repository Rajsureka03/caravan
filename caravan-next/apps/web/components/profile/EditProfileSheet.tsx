'use client';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { INTEREST_OPTIONS, LANGUAGE_OPTIONS, STATUS_PRESETS } from '@/lib/profile/seed';
import { profileRepo } from '@/lib/profile/store';
import { ARRIVAL_LABEL, BIO_MAX, INTERESTS_MAX, type ArrivalStage, type StudentProfile } from '@/lib/profile/types';
import { ProfileSheet } from './ProfileSheet';

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);

function Section({ label, aside, children }: { label: string; aside?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="grid gap-2 pt-6 first:pt-3">
      <div className="flex items-baseline justify-between px-1 text-[13px] font-medium uppercase tracking-[0.02em]">
        <h3 id={id} className="pf-ink2 font-medium">{label}</h3>{aside}
      </div>
      {children}
    </div>
  );
}

export function Pill({ on, children, onClick, disabled }: { on: boolean; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.97 }} aria-pressed={on} onClick={onClick} disabled={disabled}
      className="pf-chip pf-focus inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium disabled:opacity-40">
      {children}
    </motion.button>
  );
}

/** Edit Profile: status preset, bio (120), languages, interests (max 6), social handles. Cancel discards; Done saves. */
export function EditProfileSheet({ open, profile, onClose, onSaved }: { open: boolean; profile: StudentProfile; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState(profile);
  useEffect(() => { if (open) setD(profile); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const full = d.interests.length >= INTERESTS_MAX;
  const social = (k: keyof StudentProfile['socials'], v: string) => setD(p => ({ ...p, socials: { ...p.socials, [k]: v.trim() ? v.replace(/^@/, '') : undefined } }));

  return (
    <ProfileSheet open={open} title="Edit Profile" onCancel={onClose} onDone={() => { profileRepo.saveOwner(d); onSaved(); onClose(); }}>
      <Section label="Status">
        <div className="flex flex-wrap gap-2">
          {STATUS_PRESETS.map(s => (
            <Pill key={s.label} on={d.status_vibe.label === s.label} onClick={() => setD(p => ({ ...p, status_vibe: s }))}>
              <span aria-hidden>{s.emoji}</span>{s.label}
            </Pill>
          ))}
        </div>
      </Section>

      <Section label="Arrival">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(ARRIVAL_LABEL) as ArrivalStage[]).map(st => (
            <Pill key={st} on={d.arrival?.stage === st} onClick={() => setD(p => ({ ...p, arrival: { ...p.arrival, stage: st } }))}>{ARRIVAL_LABEL[st]}</Pill>
          ))}
        </div>
        <div className="pf-group divide-y overflow-hidden rounded-2xl [&>*]:border-[color:var(--pf-edge)]">
          <label className="flex min-h-11 items-center gap-3 px-4">
            <span className="pf-ink w-36 shrink-0 text-[16px]">Move-in</span>
            <input type="month" value={d.arrival?.move_in ?? ''} disabled={!d.arrival}
              onChange={e => setD(p => (p.arrival ? { ...p, arrival: { ...p.arrival, move_in: e.target.value || undefined } } : p))}
              className="pf-ink min-w-0 flex-1 bg-transparent py-3 text-right text-[16px] outline-none disabled:opacity-40 focus-visible:underline" />
          </label>
          <label className="flex min-h-11 items-center gap-3 px-4">
            <span className="pf-ink w-36 shrink-0 text-[16px]">Budget / month</span>
            <input type="number" inputMode="numeric" min={0} step={50} placeholder="Add" value={d.budget?.monthly_max ?? ''}
              onChange={e => setD(p => ({ ...p, budget: { monthly_max: e.target.value === '' ? undefined : Math.max(0, Math.round(Number(e.target.value))) } }))}
              className="pf-ink min-w-0 flex-1 bg-transparent py-3 text-right text-[16px] tabular-nums outline-none placeholder:text-[color:var(--pf-ink3)] focus-visible:underline" />
          </label>
        </div>
      </Section>

      <Section label="Bio" aside={<span className="pf-ink3 text-[13px] normal-case tabular-nums">{d.bio.length}/{BIO_MAX}</span>}>
        <textarea data-autofocus aria-label="Bio" rows={3} maxLength={BIO_MAX} value={d.bio}
          onChange={e => setD(p => ({ ...p, bio: e.target.value.slice(0, BIO_MAX) }))}
          className="pf-field w-full resize-none rounded-2xl px-4 py-3 text-[16px] leading-snug" />
      </Section>

      <Section label="Languages">
        <div className="flex flex-wrap gap-2">
          {LANGUAGE_OPTIONS.map(l => <Pill key={l} on={d.languages.includes(l)} onClick={() => setD(p => ({ ...p, languages: toggle(p.languages, l) }))}>{l}</Pill>)}
        </div>
      </Section>

      <Section label="Interests" aside={<span className="pf-ink3 text-[13px] normal-case tabular-nums">{d.interests.length}/{INTERESTS_MAX}</span>}>
        <div className="flex flex-wrap gap-2">
          {INTEREST_OPTIONS.map(i => {
            const on = d.interests.includes(i);
            return <Pill key={i} on={on} disabled={!on && full} onClick={() => setD(p => ({ ...p, interests: toggle(p.interests, i).slice(0, INTERESTS_MAX) }))}>{i}</Pill>;
          })}
        </div>
      </Section>

      <Section label="Socials">
        <div className="pf-group divide-y overflow-hidden rounded-2xl [&>*]:border-[color:var(--pf-edge)]">
          {([['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['whatsapp_or_wechat', 'WhatsApp / WeChat']] as const).map(([k, label]) => (
            <label key={k} className="flex min-h-11 items-center gap-3 px-4">
              <span className="pf-ink w-36 shrink-0 text-[16px]">{label}</span>
              <input value={d.socials[k] ?? ''} onChange={e => social(k, e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false}
                className="pf-ink min-w-0 flex-1 bg-transparent py-3 text-right text-[16px] outline-none placeholder:text-[color:var(--pf-ink3)] focus-visible:underline" placeholder="Add" />
            </label>
          ))}
        </div>
      </Section>
    </ProfileSheet>
  );
}
