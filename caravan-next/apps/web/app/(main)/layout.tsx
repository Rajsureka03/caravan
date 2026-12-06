import Link from 'next/link';
import { NavLinks } from './NavLinks';
import { PreviewBar } from '@/components/PreviewBar';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <PreviewBar />
      <header className="flex items-center justify-between px-4 pt-4">
        <Link href="/feed" className="text-lg font-bold tracking-tight text-brand-ink">Caravan</Link>
        <Link href="/settings/privacy" className="text-sm font-medium text-ink-soft hover:text-ink">Privacy</Link>
      </header>
      <main className="flex-1 px-4 pb-24">{children}</main>
      <NavLinks />
    </div>
  );
}
