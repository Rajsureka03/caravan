import type { Metadata, Viewport } from 'next';
import { MotionProvider } from '@/components/motion/MotionProvider';
import './liquid-tokens.css';
import './globals.css';

export const metadata: Metadata = { title: 'Caravan', description: 'Events, a feed and people for international students: before you arrive, while you study, and after.' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#FFFFFF', colorScheme: 'light' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><MotionProvider>{children}</MotionProvider></body></html>;
}
