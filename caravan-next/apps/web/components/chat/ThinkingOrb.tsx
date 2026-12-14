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
        {/* glass body: white glass, brand light from the top left, the shared slate rim */}
        <span className="absolute inset-0 rounded-full border border-[rgb(15_23_42/0.10)] bg-[radial-gradient(circle_at_32%_28%,rgb(255_255_255/0.98),rgb(219_230_254/0.9)_55%,rgb(147_178_250/0.85))] shadow-[inset_0_1px_1px_rgb(255_255_255/0.9),0_6px_16px_-8px_rgb(29_78_216/0.45)]" />
        {/* inner glow: fades up while busy (opacity only) */}
        <motion.span className="absolute inset-[22%] rounded-full bg-brand/40 blur-[6px]" animate={{ opacity: busy ? 1 : 0.35 }} transition={apple} />
        <AnimatePresence>
          {wave && (
            <motion.span key="wave" className="relative flex h-[42%] items-center gap-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={apple}>
              {BARS.map((h, i) => (
                <motion.span key={i} className="w-[2px] origin-center rounded-full bg-white" style={{ height: '100%' }}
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
