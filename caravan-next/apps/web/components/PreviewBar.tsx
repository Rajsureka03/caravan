'use client';
import { isPreview } from '@/lib/api';

/** Static previews only: one muted "Sample data" badge, because the built-in events, posts and matches are samples until
    the Caravan API is connected. (The "View as" member switcher was removed with the other sample data, Dec 14, 2026.) */
export function PreviewBar() {
  if (!isPreview) return null;
  return (
    <div className="flex items-center gap-2 px-4 pt-2">
      <span className="glass-chip rounded-full px-2.5 py-1 text-[11px] font-medium text-ink-soft">Sample data</span>
    </div>
  );
}
