'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Workspace } from '@/components/workspace/Workspace';
import { universalSearch } from '@/lib/search';

/** Caravan search, used only when the writer taps "Find official sources": checked official pages, never invented links. */
export async function findSources(text: string) {
  const r = await universalSearch(text, null, []);
  const all = [...(r.immigration?.sources ?? []), ...(r.general?.sources ?? [])];
  const seen = new Set<string>();
  return all.filter(s => !seen.has(s.url) && seen.add(s.url)).slice(0, 6).map(s => ({ title: s.title || s.host, url: s.url }));
}

/**
 * /chat (Dec 16, 2026, Raj: "Chat as Community"): Community at / is now the conversation, so plain /chat opens it and
 * /chat?q=… asks the question there. The older prompt workspace (Workspace, unchanged) still answers the deep links other
 * pages use: /chat#market, /chat?place=…#discover, /chat?e_q=…#events and the like.
 * The community moved to Feed and the hub's tabs to their own homes, so their old hash links are forwarded:
 * #yours → Account, #options → Account › Compare options, #discover (no query) → Discover › Events.
 * Every other hash or query (/chat#market, /chat?q=…, /chat?kind=…#discover, the guides' links) is an Ask Caravan link.
 */
// Dec 17, 2026 (Raj): the Ask-only addresses (#ask, #places, #checklist) open Welcome back · Ask me anything at / instead of
// the old "Find items, people, events, or ask…" bar. Items, people, events, saved and #reopen still open the workspace.
const MOVED: Record<string, string> = { '#yours': '/profile/', '#options': '/profile/', '#discover': '/events/', '#ask': '/', '#places': '/', '#checklist': '/' };

export function ChatHome() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const sp = new URLSearchParams(location.search), onlyQ = [...sp.keys()].every(k => k === 'q');
    if (!location.hash && onlyQ) { router.replace(sp.get('q') ? `/askcaravan/?q=${encodeURIComponent(sp.get('q')!)}` : '/askcaravan/'); return; }
    const to = location.search ? undefined : MOVED[location.hash];
    if (to) router.replace(to); else setReady(true);
  }, [router]);
  return ready ? <Workspace /> : null;
}
