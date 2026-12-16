'use client';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { UsersRound } from 'lucide-react';
import type { StudentProfile } from '@/lib/profile/types';

/**
 * Inset grouped cards: Bio, Interests, Chapters. Owner: an interest opens Edit. Visitor: tapping one marks it shared
 * ("me too", this visit only).
 */
export function ProfileHighlights({ profile: p, mode, onEdit }: { profile: StudentProfile; mode: 'owner' | 'visitor'; onEdit: () => void }) {
  const [same, setSame] = useState<string[]>([]);
  return (
    <div className="grid gap-4">
      {p.bio && <p className="pf-ink px-1 text-[15px] leading-relaxed">{p.bio}</p>}

      <section aria-labelledby="pf-int" className="grid gap-2">
        <h2 id="pf-int" className="pf-ink2 px-1 text-[13px] font-medium">Interests</h2>
        <div className="pf-group flex flex-wrap gap-2 rounded-2xl p-3">
          {p.interests.map(i => {
            const on = same.includes(i);
            return (
              <motion.button key={i} type="button" whileTap={{ scale: 0.97 }}
                {...(mode === 'owner' ? { onClick: onEdit, 'aria-haspopup': 'dialog' as const } : { onClick: () => setSame(s => (on ? s.filter(x => x !== i) : [...s, i])), 'aria-pressed': on })}
                className="pf-chip pf-focus inline-flex min-h-11 items-center gap-1 rounded-full px-4 text-[15px] font-medium">
                {i}{on && <span className="pf-ink2 text-[13px]">· me too</span>}
              </motion.button>
            );
          })}
          {!p.interests.length && <span className="pf-ink3 px-1 py-2.5 text-[15px]">None yet</span>}
        </div>
      </section>

      <section aria-labelledby="pf-clubs" className="grid gap-2">
        <h2 id="pf-clubs" className="pf-ink2 px-1 text-[13px] font-medium">Chapters</h2>
        <ul className="pf-group divide-y overflow-hidden rounded-2xl [&>*]:border-[color:var(--pf-edge)]">
          {p.clubs_and_chapters.map(c => (
            <li key={c.id} className="flex min-h-[52px] items-center gap-3 px-4 py-2">
              <span aria-hidden className="pf-chip grid h-8 w-8 shrink-0 place-items-center rounded-full"><UsersRound size={16} /></span>
              <span className="pf-ink min-w-0 flex-1 truncate text-[16px]">{c.name}</span>
              {c.role && <span className="pf-ink2 shrink-0 text-[14px]">{c.role}</span>}
            </li>
          ))}
          {!p.clubs_and_chapters.length && <li className="pf-ink3 px-4 py-3 text-[15px]">None yet</li>}
        </ul>
      </section>
    </div>
  );
}
