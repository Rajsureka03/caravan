'use client';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { useCallback, useRef, useSyncExternalStore, type CSSProperties, type HTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { tap } from '../motion/primitives';

/** Spring for the cursor tilt and glare (spatial-glass-3d spec). */
const TILT_SPRING = { stiffness: 260, damping: 24 } as const;
/** Apple-calibrated spring for hover scale and press. */
const SPRING = { type: 'spring', stiffness: 320, damping: 28, mass: 0.9 } as const;
const MAX_TILT = 6; // degrees, desktop mouse only
const HOVER_SCALE = 1.015;

function subscribeHoverNone(cb: () => void) {
  const m = window.matchMedia('(hover: none)');
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
}
/** True on touch-first devices. Server render assumes touch, so no tilt markup flashes before hydration. */
function useTouchOnly() {
  return useSyncExternalStore(subscribeHoverNone, () => window.matchMedia('(hover: none)').matches, () => true);
}

type Tag = 'article' | 'section' | 'div' | 'li';

export interface SpatialGlassCardProps extends Omit<HTMLAttributes<HTMLElement>, 'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'> {
  children: ReactNode;
  /** Element for the card itself. Default `article`. */
  as?: Tag;
  /** Classes for the content plane: padding, layout. Set `--sg-pad` alongside padding so nested radii stay concentric. */
  className?: string;
  /** Classes for the outer perspective wrapper (grid placement, height). */
  wrapperClassName?: string;
  /** Cursor tilt + sheen. Always off on touch screens and with Reduce motion. Default true. */
  tilt?: boolean;
  /** Press-scale on tap. Default false: cards hold buttons, and those already press. */
  pressable?: boolean;
}

/**
 * Spatial glass card: white frosted glass with a directional 1px rim, inner bevel and soft elevation shadow, a desktop cursor tilt (±6°), a 1.015 hover lift
 * with a sheen that tracks the pointer, and a 3D content plane so <GlassLift> children float above the glass.
 * It only wraps presentation: children, handlers and ARIA pass straight through.
 */
export function SpatialGlassCard({ children, as = 'article', className, wrapperClassName, tilt = true, pressable = false, style, ...rest }: SpatialGlassCardProps) {
  const stage = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion() ?? false;
  const touch = useTouchOnly();
  const live = tilt && !touch && !reduce;

  const mx = useMotionValue(0), my = useMotionValue(0);
  const sx = useSpring(mx, TILT_SPRING), sy = useSpring(my, TILT_SPRING);
  const rotateY = useTransform(sx, [-0.5, 0.5], [-MAX_TILT, MAX_TILT]);
  const rotateX = useTransform(sy, [-0.5, 0.5], [MAX_TILT, -MAX_TILT]);
  // The sheen tracks the pointer. Its layer is 200% of the card, so moving it by p*50% of itself puts the highlight
  // centre at p*100% of the card: directly under the cursor. Transform only, never background-position.
  const sheenX = useTransform(sx, v => `${v * 50}%`), sheenY = useTransform(sy, v => `${v * 50}%`);

  // Hover scale is driven from the stage, which never moves, so a tilted corner swinging out from under the cursor can't drop it.
  const hs = useMotionValue(1), scale = useSpring(hs, { stiffness: 320, damping: 28, mass: 0.9 });
  const onMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (!live || e.pointerType !== 'mouse') return;
    const r = stage.current?.getBoundingClientRect(); // the stage never transforms, so this rect is stable
    if (!r) return;
    hs.set(HOVER_SCALE);
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  }, [live, mx, my, hs]);
  const onEnter = useCallback((e: PointerEvent<HTMLDivElement>) => { if (live && e.pointerType === 'mouse') hs.set(HOVER_SCALE); }, [live, hs]);
  const onLeave = useCallback(() => { mx.set(0); my.set(0); hs.set(1); }, [mx, my, hs]);

  const Card = motion[as] as typeof motion.article;
  return (
    <div ref={stage} className={['sg-stage h-full', wrapperClassName].filter(Boolean).join(' ')} onPointerEnter={onEnter} onPointerMove={onMove} onPointerLeave={onLeave}>
      <Card {...rest} className="sg-card h-full" style={{ ...(live ? { rotateX, rotateY, scale } : null), ...(style as object) }}
        whileTap={pressable && !reduce ? tap : undefined} transition={SPRING}>
        <span aria-hidden className="sg-surface">
          {live && <motion.span className="sg-sheen" style={{ x: sheenX, y: sheenY }} />}
        </span>
        <div className={['sg-content h-full', className].filter(Boolean).join(' ')}>{children}</div>
      </Card>
    </div>
  );
}

/** Floats a badge, icon or primary CTA above the glass plane (translateZ). Flush on touch and with Reduce motion. */
export function GlassLift({ zDepth = 24, className, style, ...rest }: HTMLAttributes<HTMLDivElement> & { zDepth?: number }) {
  return <div className={['sg-lift', className].filter(Boolean).join(' ')} style={{ '--sg-z': `${zDepth}px`, ...style } as CSSProperties} {...rest} />;
}
