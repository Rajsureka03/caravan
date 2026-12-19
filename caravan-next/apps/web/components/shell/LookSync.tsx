'use client';
import { useEffect } from 'react';
import { useFlag } from '@/lib/flags';

/** Keeps html[data-look] in step with the `lightTheme` switch after load (LOOK_SCRIPT in app/layout.tsx sets it before paint). */
export function LookSync() {
  const light = useFlag('lightTheme');
  useEffect(() => { document.documentElement.dataset.look = light ? 'light' : 'dark'; }, [light]);
  return null;
}
