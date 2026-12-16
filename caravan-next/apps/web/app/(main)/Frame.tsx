'use client';
import { usePathname } from 'next/navigation';
import { useShell } from '@/components/shell/Shell';
import { ASK_DRAWER_ROOM, askPage } from '@/components/shell/AskPanel';

/** Feature pages get room for grids; while the Ask Caravan drawer is open, the page leaves room for it at the bottom. */
export function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname() || '/', shell = useShell();
  const open = shell.isAskCaravanOpen && !askPage(path);
  return (
    <div className={`transition-[padding] duration-300 ease-out motion-reduce:transition-none ${open ? ASK_DRAWER_ROOM : askPage(path) ? '' : 'pb-20'}`}>
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col overflow-x-clip">{children}</div>
    </div>
  );
}
