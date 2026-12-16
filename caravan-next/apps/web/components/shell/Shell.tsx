'use client';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { AskPanel } from './AskPanel';
import { SearchSheet } from './SearchSheet';
import { SavedSheet } from './SavedSheet';
import { HistorySheet } from './HistorySheet';
import { SignInSheet } from './SignInSheet';
import { Splash } from './Splash';

type Panel = null | { kind: 'ask' | 'search'; q?: string } | { kind: 'saved' } | { kind: 'history' } | { kind: 'signin' };
interface ShellApi { panel: Panel; /** The Ask Caravan bottom drawer is open (Dec 16, 2026). */ isAskCaravanOpen: boolean; openAsk: (q?: string) => void; openSearch: (q?: string) => void; openSaved: () => void; openHistory: () => void; openSignIn: () => void; close: () => void }
const Ctx = createContext<ShellApi | null>(null);

export function useShell() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useShell must be used inside <ShellProvider>');
  return c;
}

/** One floating layer at a time: the Ask AI panel, global search, Saved or Sign in. Opening one closes the others. */
export function ShellProvider({ children }: { children: ReactNode }) {
  const [panel, setPanel] = useState<Panel>(null);
  const router = useRouter(), path = usePathname() || '/';
  const close = useCallback(() => setPanel(null), []);
  const api = useMemo<ShellApi>(() => ({
    panel, close, isAskCaravanOpen: panel?.kind === 'ask',
    openAsk: q => setPanel({ kind: 'ask', q }),
    openSearch: q => setPanel({ kind: 'search', q }),
    openSaved: () => setPanel({ kind: 'saved' }),
    openHistory: () => setPanel({ kind: 'history' }),
    openSignIn: () => {
      if (getSession()) { setPanel({ kind: 'signin' }); return; }
      setPanel(null);
      if (path.startsWith('/signin') || path.startsWith('/signup')) return;
      router.push(`/signin/?next=${encodeURIComponent(path + (typeof location === 'undefined' ? '' : location.search))}`);
    },
  }), [panel, close, path, router]);
  return (
    <Ctx.Provider value={api}>
      {children}
      <AskPanel open={panel?.kind === 'ask'} initial={panel?.kind === 'ask' ? panel.q : undefined} onOpen={q => setPanel({ kind: 'ask', q })} onClose={close} />
      <SearchSheet open={panel?.kind === 'search'} initial={panel?.kind === 'search' ? panel.q : undefined} onClose={close} />
      <SavedSheet open={panel?.kind === 'saved'} onClose={close} />
      <HistorySheet open={panel?.kind === 'history'} onClose={close} />
      <SignInSheet open={panel?.kind === 'signin'} onClose={close} />
      <Splash />
    </Ctx.Provider>
  );
}
