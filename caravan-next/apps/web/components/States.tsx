export function Skeleton({ rows = 4 }: { rows?: number }) {
  return <div className="mt-4 grid gap-3" aria-busy="true" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <div key={i} className="glass h-28 animate-pulse rounded-xl2 motion-reduce:animate-none" />)}</div>;
}
export function ErrorBox({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-xl2 border border-warm/30 bg-warm-soft p-4 text-sm text-ink">
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">Couldn’t load this ({error.message}).</span> <button type="button" onClick={retry} className="btn-secondary">Try again</button>
    </div>
  );
}
