import { Suspense } from 'react';
import { SettingsView } from '@/components/settings/SettingsView';

/** /settings?tab=profile | privacy (Dec 15, 2026). useSearchParams needs the Suspense boundary for the static export. */
export default function SettingsPage() {
  return <Suspense fallback={null}><SettingsView /></Suspense>;
}
