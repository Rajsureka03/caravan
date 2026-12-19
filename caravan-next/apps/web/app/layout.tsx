import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { MotionProvider } from '@/components/motion/MotionProvider';
import { LookSync } from '@/components/shell/LookSync';
import { LOOK_SCRIPT } from '@/lib/look';
import './liquid-tokens.css';
import './globals.css';

/** Violet glass type (Dec 19, 2026): Barlow Condensed (SIL OFL, self-hosted in app/fonts) for upper-case display headings,
 *  Plus Jakarta Sans for body text. */
const display = localFont({ src: [{ path: './fonts/barlow-condensed-600.woff2', weight: '600' }, { path: './fonts/barlow-condensed-700.woff2', weight: '700' }], variable: '--font-display', display: 'swap' });
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-jakarta', display: 'swap' });

export const metadata: Metadata = { title: 'Caravan', description: 'Events, a feed and people for international students: before you arrive, while you study, and after.' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0F0720', colorScheme: 'dark' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-look="indigo" data-skin="violet" className={`${display.variable} ${jakarta.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} /></head>
      <body><LookSync /><MotionProvider>{children}</MotionProvider></body>
    </html>
  );
}
