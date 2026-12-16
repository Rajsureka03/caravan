import { Suspense } from 'react';
import { ProfileScreen } from '@/components/profile/ProfileScreen';
import '@/components/profile/profile.css';

/** Profile (Dec 16, 2026): student profile with Edit and Privacy sheets. Device-local, Supabase-ready (lib/profile). */
export default function Page() {
  return <Suspense fallback={null}><ProfileScreen /></Suspense>;
}
