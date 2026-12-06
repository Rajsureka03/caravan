import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Caravan', description: 'Events, a feed and people for international students: before you arrive, while you study, and after.' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#1F3D8C' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
