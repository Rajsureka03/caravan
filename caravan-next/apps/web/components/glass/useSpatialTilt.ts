'use client';
import { useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import type { PointerEvent } from 'react';

/** Tilt and glare spring (spatial-glass-3d skill). */
export const TILT_SPRING = { stiffness: 260, damping: 24 } as const;
/** Maximum pitch and yaw, in degrees. */
export const MAX_TILT = 6;

/**
 * Cursor-reactive tilt and glare (spatial-glass-3d skill). Pointer position is normalised to -0.5…0.5 over the element that
 * receives the handlers (use a parent that never transforms, so the rect is stable), smoothed with a 260/24 spring and mapped
 * to rotateX/rotateY within ±6°. The glare sits opposite the tilt: glareX/glareY are its centre as a percentage of the card
 * (80% → 20%), and glareShiftX/glareShiftY move a 200% glare layer to that centre by transform, so nothing repaints.
 * Mouse only; with Reduce motion the rotations are 0.
 */
export function useSpatialTilt() {
  const prefersReducedMotion = useReducedMotion() ?? false;
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const smoothX = useSpring(pointerX, TILT_SPRING);
  const smoothY = useSpring(pointerY, TILT_SPRING);

  // Invert Y for natural pitch (rotateX) and map X to yaw (rotateY) within [-6deg, 6deg]
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [MAX_TILT, -MAX_TILT]);
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-MAX_TILT, MAX_TILT]);

  // Glare shifts opposite the tilt angle across [-0.5, 0.5] -> [80%, 20%] of the card
  const glareX = useTransform(smoothX, [-0.5, 0.5], ['80%', '20%']);
  const glareY = useTransform(smoothY, [-0.5, 0.5], ['80%', '20%']);
  // The glare layer is 200% of the card and starts centred, so its centre moves by (pos - 50%) of the card = half that of itself.
  const glareShiftX = useTransform(smoothX, v => `${-v * 30}%`);
  const glareShiftY = useTransform(smoothY, v => `${-v * 30}%`);

  function handlePointerMove(e: PointerEvent<HTMLElement>) {
    if (prefersReducedMotion || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const normX = (e.clientX - rect.left) / rect.width - 0.5;
    const normY = (e.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(Math.max(-0.5, Math.min(0.5, normX)));
    pointerY.set(Math.max(-0.5, Math.min(0.5, normY)));
  }

  function handlePointerLeave() {
    pointerX.set(0);
    pointerY.set(0);
  }

  return {
    prefersReducedMotion,
    rotateX: prefersReducedMotion ? 0 : rotateX,
    rotateY: prefersReducedMotion ? 0 : rotateY,
    glareX, glareY, glareShiftX, glareShiftY,
    handlePointerMove,
    handlePointerLeave,
  };
}
