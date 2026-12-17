'use client';
import { useCallback, useRef, useState } from 'react';
import { signOut } from '@/lib/auth';
import { useToast } from '@/components/shell/Toast';

/**
 * Sign out (Dec 17, 2026): one handler for every Sign out button. The session ends on this device at once (the header
 * and every page switch to signed out without a reload); `busy` is true while Supabase is told, so the button can't be
 * pressed twice. The toast says when the server couldn't confirm it.
 */
export function useSignOut(after?: () => void) {
  const toast = useToast(), [busy, setBusy] = useState(false), going = useRef(false);
  const run = useCallback(async () => {
    if (going.current) return;
    going.current = true; setBusy(true);
    try {
      const { server } = await signOut();
      toast(server ? 'You’re signed out.' : 'Signed out on this device. Caravan couldn’t reach the server, so check your connection.');
      after?.();
    } finally { going.current = false; setBusy(false); }
  }, [toast, after]);
  return { busy, run };
}
