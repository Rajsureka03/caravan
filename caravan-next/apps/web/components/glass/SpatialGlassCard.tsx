'use client';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { useCallback, useSyncExternalStore, type CSSProperties, type HTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { tap } from '../motion/primitives';
import { useSpatialTilt } from './useSpatialTilt';

/** Apple-calibrated spring for hover scale and press. */
const SPRING = { type: 'spring', stiffness: 400, damping: 34, mass: 0.9 } as const;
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
 * with a specular glare opposite the tilt (useSpatialTilt), and a 3D content plane so <GlassLift> children float above the glass.
 * It only wraps presentation: children, handlers and ARIA pass straight through.
 */
export function SpatialGlassCard({ children, as = 'article', className, wrapperClassName, tilt = true, pressable = false, style, ...rest }: SpatialGlassCardProps) {
  const touch = useTouchOnly();
  const t = useSpatialTilt();
  const reduce = t.prefersReducedMotion;
  const live = tilt && !touch && !reduce;

  // Hover scale is driven from the stage, which never moves, so a tilted corner swinging out from under the cursor can't drop it.
  const hs = useMotionValue(1), scale = useSpring(hs, { stiffness: 400, damping: 34, mass: 0.9 });
  const onMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (!live || e.pointerType !== 'mouse') return;
    hs.set(HOVER_SCALE);
    t.handlePointerMove(e);
  }, [live, hs, t]);
  const onEnter = useCallback((e: PointerEvent<HTMLDivElement>) => { if (live && e.pointerType === 'mouse') hs.set(HOVER_SCALE); }, [live, hs]);
  const onLeave = useCallback(() => { t.handlePointerLeave(); hs.set(1); }, [hs, t]);

  const Card = motion[as] as typeof motion.article;
  return (
    <div className={['sg-stage h-full', wrapperClassName].filter(Boolean).join(' ')} onPointerEnter={onEnter} onPointerMove={onMove} onPointerLeave={onLeave}>
      <Card {...rest} data-pressable={pressable || undefined} className="sg-card h-full"
        style={{ ...(live ? { rotateX: t.rotateX, rotateY: t.rotateY, scale } : null), ...(style as object) }}
        whileTap={pressable && !reduce ? tap : undefined} transition={SPRING}>
        {/* Raised shadow for hover: pre-painted, fades in by opacity (never an animated box-shadow). */}
        <span aria-hidden className="sg-elev" />
        <span aria-hidden className="sg-surface">
          {/* Specular glare, opposite the tilt; moved by transform only. */}
          {live && <motion.span className="sg-sheen" style={{ x: t.glareShiftX, y: t.glareShiftY }} />}
        </span>
        <div className={['sg-content h-full', className].filter(Boolean).join(' ')}>{children}</div>
      </Card>
    </div>
  );
}

/** Floats a badge, icon or primary CTA above the glass plane (translateZ). Flush on touch and with Reduce motion. */
export function GlassLift({ zDepth, className, style, ...rest }: HTMLAttributes<HTMLDivElement> & { zDepth?: number }) {
  // Without zDepth it inherits --sg-z from the card (SpatialCard depth), else the CSS default of 24px.
  return <div className={['sg-lift', className].filter(Boolean).join(' ')} style={{ ...(zDepth == null ? null : { '--sg-z': `${zDepth}px` }), ...style } as CSSProperties} {...rest} />;
}
