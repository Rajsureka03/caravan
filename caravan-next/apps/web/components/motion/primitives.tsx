'use client';
import { motion, type HTMLMotionProps, type Transition, type Variants } from 'framer-motion';

/** Cluely-style weightless presence for floating glass (popovers, panels, notices). */
export const hud: Transition = { type: 'spring', stiffness: 380, damping: 30 };
export const hudIn = { initial: { opacity: 0, y: 8, scale: 0.98 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, y: 6, scale: 0.98 }, transition: hud };
/** Ramp-style state switch: 150–250ms, no overshoot. */
export const snap: Transition = { duration: 0.18, ease: [0.2, 0.8, 0.2, 1] };
/** Tactile press. */
export const tap = { scale: 0.98 };

/** Greptile-style list reveal: fast stagger, tiny lift. Children use <StaggerItem>. */
const list: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.04, delayChildren: 0.02 } } };
const item: Variants = { hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 420, damping: 34 } } };

export function Stagger({ children, ...p }: HTMLMotionProps<'div'>) {
  return <motion.div variants={list} initial="hidden" animate="show" {...p}>{children}</motion.div>;
}
export function StaggerItem({ children, ...p }: HTMLMotionProps<'div'>) {
  return <motion.div variants={item} {...p}>{children}</motion.div>;
}
