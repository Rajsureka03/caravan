'use client';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { AskDrawer } from './AskDrawer';
import { SearchSheet } from './SearchSheet';
import { SavedSheet } from './SavedSheet';
import { SignInSheet } from './SignInSheet';

type Panel = null | { kind: 'ask' | 'search'; q?: string } | { kind: 'saved' } | { kind: 'signin' };
interface ShellApi { panel: Panel; openAsk: (q?: string) => void; openSearch: (q?: string) => void; openSaved: () => void; openSignIn: () => void; close: () => void }
const Ctx = createContext<ShellApi | null>(null);

export function useShell() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useShell must be used inside <ShellProvider>');
  return c;
}

/** One floating layer at a time: the Ask drawer, global search, Saved or Sign in. Opening one closes the others. */
export function ShellProvider({ children }: { children: ReactNode }) {
  const [panel, setPanel] = useState<Panel>(null);
  const close = useCallback(() => setPanel(null), []);
  const api = useMemo<ShellApi>(() => ({
    panel, close,
    openAsk: q => setPanel({ kind: 'ask', q }),
    openSearch: q => setPanel({ kind: 'search', q }),
    openSaved: () => setPanel({ kind: 'saved' }),
    openSignIn: () => setPanel({ kind: 'signin' }),
  }), [panel, close]);
  return (
    <Ctx.Provider value={api}>
      {children}
      <AskDrawer open={panel?.kind === 'ask'} initial={panel?.kind === 'ask' ? panel.q : undefined} onClose={close} />
      <SearchSheet open={panel?.kind === 'search'} initial={panel?.kind === 'search' ? panel.q : undefined} onClose={close} />
      <SavedSheet open={panel?.kind === 'saved'} onClose={close} />
      <SignInSheet open={panel?.kind === 'signin'} onClose={close} />
    </Ctx.Provider>
  );
}
