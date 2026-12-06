'use client';
import type { Visibility } from '@caravan/shared';

export const VIS_LABEL: Record<Visibility, string> = { public: 'Everyone', campus: 'My campus (verified)', connections: 'My connections', private: 'Only me' };

export function VisibilitySelect({ id, value, onChange, label }: { id: string; value: Visibility; onChange: (v: Visibility) => void; label: string }) {
  return (
    <label htmlFor={id} className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm text-ink">{label}</span>
      <select id={id} value={value} onChange={e => onChange(e.target.value as Visibility)}
        className="h-9 rounded-lg border border-paper-line bg-paper px-2 text-sm text-ink">
        {(Object.keys(VIS_LABEL) as Visibility[]).map(v => <option key={v} value={v}>{VIS_LABEL[v]}</option>)}
      </select>
    </label>
  );
}
