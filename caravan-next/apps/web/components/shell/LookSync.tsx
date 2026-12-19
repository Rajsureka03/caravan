'use client';
import { useEffect } from 'react';
import { useFlag } from '@/lib/flags';

/** Keeps html[data-look] in step with the `indigoGlass` switch after load (LOOK_SCRIPT in app/layout.tsx sets it before paint). */
export function LookSync() {
  const indigo = useFlag('indigoGlass'), violet = useFlag('violetGlass');
  useEffect(() => {
    const el = document.documentElement;
    if (indigo) el.dataset.look = 'indigo'; else if (el.dataset.look === 'indigo') delete el.dataset.look;
    if (violet) el.dataset.skin = 'violet'; else if (el.dataset.skin === 'violet') delete el.dataset.skin;
  }, [indigo, violet]);
  return null;
}
