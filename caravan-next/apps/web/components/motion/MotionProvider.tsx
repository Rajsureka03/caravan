'use client';
import { MotionConfig } from 'framer-motion';

/** Every Framer Motion animation in the app respects the OS "Reduce motion" setting. Default transition is snappy (Ramp). */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 520, damping: 40, mass: 0.7 }}>{children}</MotionConfig>;
}
