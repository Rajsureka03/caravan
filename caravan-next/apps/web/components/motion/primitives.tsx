'use client';
import { motion, type HTMLMotionProps, type Transition, type Variants } from 'framer-motion';

/** Shared spring (Dec 16, 2026: 400/34, snappier, still no visible overshoot). Modals, pills, layout moves. */
export const apple: Transition = { type: 'spring', stiffness: 400, damping: 34, mass: 0.9 };
/** Floating glass (popovers, panels, notices) arrives on the Apple spring. */
export const hud: Transition = apple;
export const hudIn = { initial: { opacity: 0, y: 8, scale: 0.98 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, y: 6, scale: 0.98 }, transition: hud };
/** Ramp-style state switch: 150–250ms, no overshoot. */
export const snap: Transition = { duration: 0.18, ease: [0.22, 1, 0.36, 1] };
/** Tactile press (kept for existing controls, incl. the chat workspace). */
export const tap = { scale: 0.98 };
/** Navigation press (Dec 16, 2026 audit): one 0.97 press on the shared spring for rail links, dock tabs, sub-tabs and folds. */
export const press = { scale: 0.97 };

/** Greptile-style list reveal: fast stagger, tiny lift. Children use <StaggerItem>. */
const list: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.04, delayChildren: 0.02 } } };
const item: Variants = { hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0, transition: apple } };

export function Stagger({ children, ...p }: HTMLMotionProps<'div'>) {
  return <motion.div variants={list} initial="hidden" animate="show" {...p}>{children}</motion.div>;
}
export function StaggerItem({ children, ...p }: HTMLMotionProps<'div'>) {
  return <motion.div variants={item} {...p}>{children}</motion.div>;
}
