'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { apple } from '../motion/primitives';

interface ToastMsg { id: number; text: string; action?: { label: string; run: () => void } }
const Ctx = createContext<(text: string, action?: ToastMsg['action']) => void>(() => {});
export const useToast = () => useContext(Ctx);
/** Clears whatever message is showing, e.g. when a dialog opens over it. */
export const TOAST_CLEAR_EVENT = 'caravan:toast-clear';
export const clearToast = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(TOAST_CLEAR_EVENT)); };

/** Short confirmations above the dock. Announced politely; one at a time; 3.5 s, or 6 s when there's an Undo. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const show = useCallback((text: string, action?: ToastMsg['action']) => {
    clearTimeout(timer.current);
    setMsg({ id: Date.now(), text, action });
    timer.current = setTimeout(() => setMsg(null), action ? 6000 : 3500);
  }, []);
  useEffect(() => {
    const clear = () => { clearTimeout(timer.current); setMsg(null); };
    window.addEventListener(TOAST_CLEAR_EVENT, clear);
    return () => window.removeEventListener(TOAST_CLEAR_EVENT, clear);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4"
        style={{ bottom: 'calc(env(safe-area-inset-bottom) + 6.25rem)' }}>
        <AnimatePresence mode="popLayout">
          {msg && (
            <motion.div key={msg.id} initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }} transition={apple}
              className="glass-float pointer-events-auto flex max-w-md items-center gap-3 rounded-full py-1.5 pl-5 pr-1.5 text-sm font-medium text-ink">
              <span className="min-w-0 py-2 [overflow-wrap:anywhere]">{msg.text}</span>
              {msg.action ? (
                <button type="button" onClick={() => { msg.action!.run(); setMsg(null); }}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-full px-4 font-semibold text-brand hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{msg.action.label}</button>
              ) : <span className="w-3.5" aria-hidden />}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
