import Link from 'next/link';
import { PreviewBar } from '@/components/PreviewBar';
import { AmbientMesh } from '@/components/glass/AmbientMesh';
import { ToastProvider } from '@/components/shell/Toast';
import { ShellProvider } from '@/components/shell/Shell';
import { HeaderActions } from '@/components/shell/HeaderActions';
import { Frame } from './Frame';

/** Minimal white canvas: one page (/chat) with a glass jump bar; the floating dock is retired (Dec 14, 2026). */
export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ShellProvider>
        <AmbientMesh />
        <PreviewBar />
        <Frame>
          <header className="flex items-center justify-between gap-2 px-4 pb-1 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <Link href="/chat" className="inline-flex min-h-11 items-center rounded-full text-lg font-semibold tracking-display text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Caravan</Link>
            <HeaderActions />
          </header>
          <main className="flex-1 px-4 pb-[calc(5rem+env(safe-area-inset-bottom))]">{children}</main>
        </Frame>
      </ShellProvider>
    </ToastProvider>
  );
}
