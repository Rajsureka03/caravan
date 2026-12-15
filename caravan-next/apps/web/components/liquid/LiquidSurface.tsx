import { createElement, type HTMLAttributes, type ReactNode } from 'react';

/** Liquid Glass tiers. Glass is for chrome and overlays; content stays solid so text never sits on a blur. */
export type LiquidTier = 'chrome' | 'overlay' | 'control' | 'feature' | 'solid';
type Tag = 'div' | 'section' | 'header' | 'footer' | 'nav' | 'aside' | 'article' | 'form' | 'li' | 'ul';

export interface LiquidSurfaceProps extends HTMLAttributes<HTMLElement> {
  tier: LiquidTier;
  as?: Tag;
  children?: ReactNode;
}

/**
 * A surface in one of the shared Liquid Glass tiers (.lg-chrome, .lg-overlay, .lg-control, .lg-feature, .lg-solid in
 * globals.css, values from liquid-tokens.css). Presentation only: children, handlers and ARIA pass straight through, so the
 * data it shows can come from the sample store today and the Worker API later. Radius and padding stay with the caller.
 */
export function LiquidSurface({ tier, as = 'div', className, children, ...rest }: LiquidSurfaceProps) {
  return createElement(as, { ...rest, 'data-tier': tier, className: [`lg-${tier}`, className].filter(Boolean).join(' ') }, children);
}
