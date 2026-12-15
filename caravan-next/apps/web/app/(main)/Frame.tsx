'use client';
import { usePathname } from 'next/navigation';
import { useShell } from '@/components/shell/Shell';
import { askPage, useLg } from '@/components/shell/AskPanel';

/** Feature pages get room for grids; when Ask AI is docked on the right (1024px and up), the page makes room for it. */
export function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname() || '/', shell = useShell(), lg = useLg();
  const docked = lg && shell.panel?.kind === 'ask' && !askPage(path);
  return (
    <div className={`transition-[padding] duration-300 ease-out motion-reduce:transition-none ${docked ? 'pr-[440px]' : ''} ${askPage(path) ? '' : 'pb-20'}`}>
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col overflow-x-clip">{children}</div>
    </div>
  );
}
