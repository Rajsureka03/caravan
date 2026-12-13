'use client';
import type { Visibility } from '@caravan/shared';

export const VIS_LABEL: Record<Visibility, string> = { public: 'Everyone', campus: 'My campus (verified)', connections: 'My connections', private: 'Only me' };

export function VisibilitySelect({ id, value, onChange, label }: { id: string; value: Visibility; onChange: (v: Visibility) => void; label: string }) {
  return (
    <label htmlFor={id} className="flex min-h-12 items-center justify-between gap-3 py-1.5">
      <span className="min-w-0 text-[15px] text-ink [overflow-wrap:anywhere]">{label}</span>
      <select id={id} value={value} onChange={e => onChange(e.target.value as Visibility)}
        className="field h-11 max-w-[55%] shrink-0 rounded-lg px-3 text-sm">
        {(Object.keys(VIS_LABEL) as Visibility[]).map(v => <option key={v} value={v}>{VIS_LABEL[v]}</option>)}
      </select>
    </label>
  );
}
