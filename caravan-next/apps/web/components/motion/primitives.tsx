'use client';
import { motion, type HTMLMotionProps, type Transition, type Variants } from 'framer-motion';

/** Shared spring (Dec 16, 2026: 400/34, snappier, still no visible overshoot). Modals, pills, layout moves. */
export const apple: Transition = { type: 'spring', stiffness: 400, damping: 34, mass: 0.9 };
/** Floating glass (popovers, panels, notices) arrives on the Apple spring. */
export const hud: Transition = apple;
export const hudIn = { initial: { opacity: 0, y: 8, scale: 0.98 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, y: 6, scale: 0.98 }, transition: hud };
/** Dropdowns and menus anchored to a trigger (Dec 16, 2026): opened often, so near-imperceptible — 150ms in, 100ms out on the
 *  strong ease-out, growing from the trigger's edge (set transformOrigin on the element). Reduced motion keeps the fade only. */
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const dropIn = {
  initial: { opacity: 0, y: -4, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.15, ease: EASE_OUT } },
  exit: { opacity: 0, scale: 0.98, transition: { duration: 0.1, ease: EASE_OUT } },
};
/** Dimmed backdrop behind sheets and dialogs: fade only. */
export const scrimIn = { initial: { opacity: 0 }, animate: { opacity: 1, transition: { duration: 0.2, ease: EASE_OUT } }, exit: { opacity: 0, transition: { duration: 0.16, ease: EASE_OUT } } };
/** Sheets and drawers (bottom on phones): a short rise on the iOS drawer curve, 260ms in / 200ms out, leaving the way it came. */
const EASE_DRAWER = [0.32, 0.72, 0, 1] as const;
export const sheetIn = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.26, ease: EASE_DRAWER } },
  exit: { opacity: 0, y: 12, transition: { duration: 0.2, ease: EASE_DRAWER } },
};
/** Centred dialogs (not anchored to a trigger, so they scale from the centre): 200ms in, 150ms out. */
export const modalIn = {
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1, transition: { duration: 0.2, ease: EASE_OUT } },
  exit: { opacity: 0, scale: 0.97, transition: { duration: 0.15, ease: EASE_OUT } },
};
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
