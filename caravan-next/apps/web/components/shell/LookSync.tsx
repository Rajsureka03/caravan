'use client';
import { useEffect } from 'react';
import { useFlag } from '@/lib/flags';

/** Keeps html[data-look] in step with the `indigoGlass` switch after load (LOOK_SCRIPT in app/layout.tsx sets it before paint). */
export function LookSync() {
  const indigo = useFlag('indigoGlass');
  useEffect(() => {
    const el = document.documentElement;
    if (indigo) el.dataset.look = 'indigo'; else if (el.dataset.look === 'indigo') delete el.dataset.look;
  }, [indigo]);
  return null;
}
