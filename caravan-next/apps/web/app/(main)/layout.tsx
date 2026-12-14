import Link from 'next/link';
import { PreviewBar } from '@/components/PreviewBar';
import { AmbientMesh } from '@/components/glass/AmbientMesh';
import { ToastProvider } from '@/components/shell/Toast';
import { ShellProvider } from '@/components/shell/Shell';
import { GlassFloatingDock } from '@/components/glass/GlassFloatingDock';
import { HeaderActions } from '@/components/shell/HeaderActions';
import { Frame } from './Frame';

/** White spatial canvas: faint ambient light, glass content, a floating dock and one floating layer at a time. */
export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ShellProvider>
        <AmbientMesh />
        <PreviewBar />
        <Frame>
          <header className="flex items-center justify-between gap-2 px-4 pb-1 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <Link href="/discover" className="inline-flex min-h-11 items-center rounded-full text-lg font-semibold tracking-display text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Caravan</Link>
            <HeaderActions />
          </header>
          <main className="flex-1 px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">{children}</main>
        </Frame>
        <GlassFloatingDock />
      </ShellProvider>
    </ToastProvider>
  );
}
