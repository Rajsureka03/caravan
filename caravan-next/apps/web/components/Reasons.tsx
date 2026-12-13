export function Reasons({ reasons }: { reasons: string[] }) {
  if (!reasons.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Why you're seeing this">
      {reasons.map(r => <li key={r} className="rounded-md bg-white/[0.04] px-2 py-0.5 text-xs font-medium text-ink-soft ring-1 ring-inset ring-white/10">{r}</li>)}
    </ul>
  );
}
