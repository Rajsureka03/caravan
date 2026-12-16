'use client';
import { MotionConfig } from 'framer-motion';

/** Every Framer Motion animation in the app respects the OS "Reduce motion" setting. Default transition is the Apple-calibrated spring. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 400, damping: 34, mass: 0.9 }}>{children}</MotionConfig>;
}
