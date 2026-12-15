import Link from 'next/link';
import { AmbientMesh } from '@/components/glass/AmbientMesh';
import { ToastProvider } from '@/components/shell/Toast';
import { ShellProvider } from '@/components/shell/Shell';
import { HeaderActions } from '@/components/shell/HeaderActions';
import { AppNav } from '@/components/shell/AppNav';
import { Frame } from './Frame';

/** Brand + account actions, then one row of section links (Dec 14, 2026 migration). Ask AI floats on every other page. */
export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ShellProvider>
        <AmbientMesh />
        <Frame>
          <header className="flex items-center justify-between gap-2 px-4 pb-1 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <Link href="/chat" className="inline-flex min-h-11 items-center rounded-full text-lg font-semibold tracking-display text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Caravan</Link>
            <HeaderActions />
          </header>
          <AppNav />
          <main className="flex-1 px-4 pb-[calc(5rem+env(safe-area-inset-bottom))]">{children}</main>
        </Frame>
      </ShellProvider>
    </ToastProvider>
  );
}
