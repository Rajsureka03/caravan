import type { ReactNode } from 'react';
import { SpatialOrb, type OrbState } from './SpatialOrb';

export interface CommandDockProps {
  /** What the assistant is doing. Leave out when the page already shows the orb elsewhere (one orb per page). */
  orb?: OrbState;
  /** Chips row above the input; shown full width. */
  top?: ReactNode;
  /** The input row: field, mic, send. The caller owns the form, its state and its handlers. */
  children: ReactNode;
  /** Lines under the input (errors, hints). */
  bottom?: ReactNode;
  className?: string;
}

/**
 * The floating command dock: overlay-tier glass holding the orb and the composer. Layout only. It takes no data and makes
 * no requests, so the same dock serves /askcaravan and /chat today and a Worker-backed agent later.
 */
export function CommandDock({ orb, top, children, bottom, className }: CommandDockProps) {
  return (
    <div className={['lg-overlay min-w-0 rounded-[26px] p-2', className].filter(Boolean).join(' ')}>
      {top}
      <div className="flex min-w-0 items-end gap-2">
        {orb && <span className="grid h-11 shrink-0 place-items-center pl-1"><SpatialOrb state={orb} size={32} /></span>}
        {children}
      </div>
      {bottom}
    </div>
  );
}
