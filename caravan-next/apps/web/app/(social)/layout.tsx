import { AmbientMesh } from '@/components/glass/AmbientMesh';
import { ToastProvider } from '@/components/shell/Toast';
import { ShellProvider } from '@/components/shell/Shell';
import { PlanSharePrompt } from '@/components/social/ActivityPrivacy';
import { SocialFrame } from '@/components/social/SocialFrame';
import './social.css';

/**
 * Caravan v3 social tabs (Dec 16, 2026): Events, Jobs, People and Questions share this layout (left rail on desktop,
 * bottom dock on phones). /chat keeps its own (main) layout, untouched; the rail's Chat tab links to it.
 */
export default function SocialLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="cv-social">
      <ToastProvider>
        <ShellProvider>
          <AmbientMesh />
          <SocialFrame>{children}</SocialFrame>
          <PlanSharePrompt />
        </ShellProvider>
      </ToastProvider>
    </div>
  );
}
