'use client';
import { AnimatePresence, motion } from 'framer-motion';
import { apple } from '../motion/primitives';

export type OrbState = 'idle' | 'thinking' | 'streaming' | 'listening';

const LABEL: Record<OrbState, string> = { idle: 'Ready', thinking: 'Thinking', streaming: 'Answering', listening: 'Listening' };
const BARS = [0.45, 0.8, 1, 0.7, 0.5];

/**
 * Glass orb that shows what the assistant is doing. Still when idle (no looping motion at rest); it breathes only while
 * thinking, and a small waveform plays only while answering or listening, so motion always means work in progress.
 * Transform and opacity only. With Reduce motion Framer skips the transforms and the state still reads from the label.
 */
export function ThinkingOrb({ state, size = 40, showLabel = false }: { state: OrbState; size?: number; showLabel?: boolean }) {
  const busy = state !== 'idle', wave = state === 'streaming' || state === 'listening';
  return (
    <span className="inline-flex items-center gap-2" role="status" aria-live="polite">
      <motion.span aria-hidden className="relative grid shrink-0 place-items-center rounded-full"
        style={{ width: size, height: size }}
        animate={state === 'thinking' ? { scale: [1, 1.07, 1] } : { scale: 1 }}
        transition={state === 'thinking' ? { duration: 1.6, repeat: Infinity, ease: 'easeInOut' } : apple}>
        {/* glass body: charcoal glass with a hairline rim and top catchlight */}
        <span className="absolute inset-0 rounded-full border border-white/[0.14] bg-zinc-900/70 shadow-[inset_0_1px_0_rgb(255_255_255/0.16)]" />
        {/* inner glow: fades up while busy (opacity only) */}
        <motion.span className="absolute inset-[22%] rounded-full bg-white/30 blur-[6px]" animate={{ opacity: busy ? 1 : 0 }} transition={apple} />
        {/* at rest: Caravan's four-point mark, so the answer has a sender rather than an empty disc */}
        <motion.svg viewBox="0 0 24 24" className="absolute inset-0 m-auto h-[46%] w-[46%] text-zinc-100" animate={{ opacity: wave ? 0 : busy ? 0.5 : 1 }} transition={apple}>
          <path d="M12 2c.6 4.9 2.6 7.4 10 10-7.4 2.6-9.4 5.1-10 10-.6-4.9-2.6-7.4-10-10 7.4-2.6 9.4-5.1 10-10Z" fill="currentColor" />
        </motion.svg>
        <AnimatePresence>
          {wave && (
            <motion.span key="wave" className="relative flex h-[42%] items-center gap-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={apple}>
              {BARS.map((h, i) => (
                <motion.span key={i} className="w-[2px] origin-center rounded-full bg-zinc-100" style={{ height: '100%' }}
                  initial={{ scaleY: 0.3 }} animate={{ scaleY: [0.3, h, 0.35, h * 0.8, 0.3] }}
                  transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.08, ease: 'easeInOut' }} />
              ))}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.span>
      <span className={showLabel ? 'text-[13px] font-medium text-ink-soft' : 'sr-only'}>{LABEL[state]}{busy ? '…' : ''}</span>
    </span>
  );
}
