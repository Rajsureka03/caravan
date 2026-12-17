import Link from 'next/link';
import { AmbientMesh } from '@/components/glass/AmbientMesh';
import { ToastProvider } from '@/components/shell/Toast';
import { ShellProvider } from '@/components/shell/Shell';
import { PlanSharePrompt } from '@/components/social/ActivityPrivacy';
import { HeaderActions } from '@/components/shell/HeaderActions';
import { Frame } from './Frame';

/** Brand + account actions (Dec 15, 2026: no section tabs; every section is an Ask Caravan answer). Ask AI floats on every other page. */
export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ShellProvider>
        <AmbientMesh />
        <Frame>
          <header className="flex items-center justify-between gap-2 px-4 pb-1 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <Link href="/" className="inline-flex min-h-11 items-center rounded-full text-lg font-semibold tracking-display text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Caravan</Link>
            <HeaderActions />
          </header>
          <main className="flex-1 px-4 pb-[calc(5rem+env(safe-area-inset-bottom))]">{children}</main>
        </Frame>
        <PlanSharePrompt />
      </ShellProvider>
    </ToastProvider>
  );
}
