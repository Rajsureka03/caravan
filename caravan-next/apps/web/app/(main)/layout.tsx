import Link from 'next/link';
import { NavLinks } from './NavLinks';
import { PreviewBar } from '@/components/PreviewBar';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col overflow-x-clip">
      <PreviewBar />
      <header className="flex items-center justify-between px-4 pb-1 pt-[max(1rem,env(safe-area-inset-top))]">
        <Link href="/feed" className="inline-flex min-h-11 items-center text-lg font-semibold tracking-display text-ink">Caravan</Link>
        <Link href="/settings/privacy" className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-ink-soft transition-colors duration-150 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Privacy</Link>
      </header>
      <main className="flex-1 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">{children}</main>
      <NavLinks />
    </div>
  );
}
