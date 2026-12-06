export function Skeleton({ rows = 4 }: { rows?: number }) {
  return <div className="mt-4 grid gap-3" aria-busy="true" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-xl2 bg-paper-line/60" />)}</div>;
}
export function ErrorBox({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div role="alert" className="mt-4 rounded-xl2 border border-warm/30 bg-warm-soft p-4 text-sm text-ink">
      Couldn’t load this ({error.message}). <button type="button" onClick={retry} className="font-semibold underline">Try again</button>
    </div>
  );
}
