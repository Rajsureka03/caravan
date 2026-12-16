import { Suspense } from 'react';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { AccountHome } from '@/components/nav/AccountHome';
import '@/components/profile/profile.css';

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-jakarta', display: 'swap' });

/** Account (Dec 16, 2026): Yours (profile, your posts, saved) then Compare options. ?u=<handle> = another student's profile. */
export default function Page() {
  return <div className={jakarta.variable}><Suspense fallback={null}><AccountHome /></Suspense></div>;
}
