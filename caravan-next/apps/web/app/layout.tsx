import type { Metadata, Viewport } from 'next';
import { MotionProvider } from '@/components/motion/MotionProvider';
import { LookSync } from '@/components/shell/LookSync';
import { LOOK_SCRIPT } from '@/lib/look';
import './liquid-tokens.css';
import './globals.css';

export const metadata: Metadata = { title: 'Caravan', description: 'Events, a feed and people for international students: before you arrive, while you study, and after.' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#F7F8FA', colorScheme: 'light' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-look="light" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} /></head>
      <body><LookSync /><MotionProvider>{children}</MotionProvider></body>
    </html>
  );
}
