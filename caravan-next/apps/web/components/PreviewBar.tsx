'use client';
import { useEffect, useState } from 'react';
import { isPreview, previewAs } from '@/lib/api';

const MEMBERS = [
  ['aaaaaaaa-0000-4000-8000-000000000001', 'Ananya · MS CS, Georgia Tech'],
  ['aaaaaaaa-0000-4000-8000-000000000003', 'Lucía · arriving Spring, Emory'],
  ['aaaaaaaa-0000-4000-8000-000000000005', 'Omar · BBA, Georgia State'],
  ['aaaaaaaa-0000-4000-8000-000000000004', 'Wei · STEM OPT, New York'],
] as const;

/** Static previews only: one muted "Sample data" badge + the "view as" switcher so the personalization is visible. */
export function PreviewBar() {
  const [as, setAs] = useState<string>(MEMBERS[0][0]);
  useEffect(() => { try { const v = sessionStorage.getItem('cv-preview-as'); if (v) setAs(v); } catch { /* ignore */ } }, []);
  if (!isPreview) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 pt-2 text-xs text-ink-faint">
      {/* The one sample-data notice for the whole preview (replaces per-item "Sample" tags here). */}
      <span className="glass-chip rounded-full px-2.5 py-1 text-[11px] font-medium text-ink-soft">Sample data</span>
      <label className="ml-auto flex items-center gap-2">View as
        <select value={as} onChange={async e => { setAs(e.target.value); await previewAs(e.target.value); location.reload(); }}
          className="field h-11 rounded-lg px-2 text-xs [&>option]:bg-[#18181B]">
          {MEMBERS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
        </select>
      </label>
    </div>
  );
}
