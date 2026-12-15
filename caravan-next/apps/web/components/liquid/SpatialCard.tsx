'use client';
import type { CSSProperties } from 'react';
import { SpatialGlassCard, type SpatialGlassCardProps } from '../glass/SpatialGlassCard';

export interface SpatialCardProps extends SpatialGlassCardProps {
  /** How far lifted children (<GlassLift>) float above the plane: 0 flush, 1 = 12px, 2 = 24px, 3 = 36px. Default 2. */
  depth?: 0 | 1 | 2 | 3;
  /** Frosted feature-tier glass. Off by default: cards are content and stay solid; turn it on for one hero card per view. */
  glass?: boolean;
}

/**
 * SpatialGlassCard with a depth setting. Inherits everything else: 1200px perspective, cursor tilt (mouse only; off on touch
 * and with Reduce motion), cursor-tracking specular sheen. Solid by default; `glass` makes it feature-tier glass (solid again in every fallback mode)
 * for the one hero card in a view.
 */
export function SpatialCard({ depth = 2, glass = false, style, ...rest }: SpatialCardProps) {
  return <SpatialGlassCard {...rest} data-glass={glass || undefined} style={{ '--sg-z': `${depth * 12}px`, ...style } as CSSProperties} />;
}
