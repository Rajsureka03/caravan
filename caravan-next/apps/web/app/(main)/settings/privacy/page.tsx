import { Suspense } from 'react';
import { SettingsView } from '@/components/settings/SettingsView';

/** /settings/privacy (kept for old links and the header's Privacy link): Settings opened on its Privacy tab. */
export default function PrivacyPage() {
  return <Suspense fallback={null}><SettingsView fixed="privacy" /></Suspense>;
}
