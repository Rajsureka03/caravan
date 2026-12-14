export function Reasons({ reasons }: { reasons: string[] }) {
  if (!reasons.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Why you're seeing this">
      {reasons.map(r => <li key={r} className="rounded-full bg-ink/[0.03] px-2.5 py-0.5 text-xs font-medium text-ink-soft ring-1 ring-inset ring-ink/10">{r}</li>)}
    </ul>
  );
}
