'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { emptyFacets, parseFacets, serializeFacets, type Facets } from '@caravan/shared';
import { api, type Catalog } from './api';

/** Facets live in the URL: shareable, back-button friendly, and the exact same parser the Worker uses. */
/**
 * Filters for one list, kept in the URL. `prefix` namespaces the keys (e_topics, f_q…) so several lists can share one page;
 * saving rewrites only this list's keys and keeps every other parameter (and the #section) as it is.
 */
export function useFacets(prefix = ''): [Facets, (next: Facets) => void, () => void] {
  const sp = useSearchParams(), router = useRouter(), path = usePathname();
  const facets = useMemo(() => {
    const own = new URLSearchParams();
    sp.forEach((v, k) => { if (k.startsWith(prefix)) own.set(k.slice(prefix.length), v); });
    return parseFacets(own);
  }, [sp, prefix]);
  const set = useCallback((next: Facets) => {
    const all = new URLSearchParams(prefix ? window.location.search : '');
    [...all.keys()].filter(k => k.startsWith(prefix)).forEach(k => all.delete(k));
    serializeFacets(next).forEach((v, k) => all.set(prefix + k, v));
    const qs = all.toString();
    router.replace(`${path}${qs ? `?${qs}` : ''}${window.location.hash}`, { scroll: false });
  }, [router, path, prefix]);
  const reset = useCallback(() => set(emptyFacets()), [set]);
  return [facets, set, reset];
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: Error; loading: boolean }>({ loading: true });
  const seq = useRef(0);
  const run = useCallback(() => {
    const id = ++seq.current;
    setState(s => ({ ...s, loading: true, error: undefined }));
    fn().then(data => { if (id === seq.current) setState({ data, loading: false }); })
      .catch(error => { if (id === seq.current) setState({ error, loading: false }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(run, [run]);
  return { ...state, reload: run };
}

let catalogP: Promise<Catalog> | null = null;
export function useCatalog() {
  return useAsync(() => (catalogP ??= api.catalog().catch(e => { catalogP = null; throw e; })), []);
}

export function labelMaps(c?: Catalog) {
  return {
    topic: (id: string) => c?.topics.find(t => t.id === id)?.label ?? id,
    lens: (id: string) => c?.lenses.find(l => l.id === id)?.label ?? id,
    interest: (id: string) => c?.interests.find(i => i.id === id)?.label ?? id,
    metro: (id: string) => c?.metros.find(m => m.id === id)?.name ?? id,
    campus: (id: string) => c?.campuses.find(m => m.id === id)?.name ?? id,
  };
}
