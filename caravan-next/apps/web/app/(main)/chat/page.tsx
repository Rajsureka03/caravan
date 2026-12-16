import { Suspense } from 'react';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { ChatHome } from '@/components/community/ChatHome';

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-jakarta', display: 'swap' });

/**
 * /chat (Dec 16, 2026): the Community hub for international students, with the Ask Caravan workspace (components/workspace/
 * Workspace.tsx, unchanged) one tap away and still the target of every old /chat#section and /chat?q= link.
 */
export default function ChatPage() { return <div className={jakarta.variable}><Suspense fallback={null}><ChatHome /></Suspense></div>; }
