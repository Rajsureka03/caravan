'use client';
import { usePathname } from 'next/navigation';

/** Reading views keep one calm column; map and grid views (Discover, Market) get room to breathe. */
const WIDE = ['/discover', '/market', '/chat'];

export function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname(), wide = WIDE.some(p => path.startsWith(p));
  return <div className={`mx-auto flex min-h-dvh w-full flex-col overflow-x-clip ${wide ? 'max-w-6xl' : 'max-w-2xl'}`}>{children}</div>;
}
