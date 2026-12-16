'use client';
import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Workspace } from '@/components/workspace/Workspace';
import { CommunityHub, type View } from './CommunityHub';
import { YoursHub } from '@/components/profile/YoursHub';
import { universalSearch } from '@/lib/search';

/** Caravan search, used only when the writer taps "Find official sources": checked official pages, never invented links. */
async function findSources(text: string) {
  const r = await universalSearch(text, null, []);
  const all = [...(r.immigration?.sources ?? []), ...(r.general?.sources ?? [])];
  const seen = new Set<string>();
  return all.filter(s => !seen.has(s.url) && seen.add(s.url)).slice(0, 6).map(s => ({ title: s.title || s.host, url: s.url }));
}

/**
 * /chat (Dec 16, 2026, Raj): opens on the Community hub. Ask Caravan (the existing workspace, unchanged) is one tap away,
 * and every old deep link (/chat#market, /chat?q=…, the guides' links, the Ask panel) still lands in it.
 */
export function ChatHome() {
  const [mode, setMode] = useState<'community' | 'yours' | 'ask' | null>(null);
  // #yours opens the personal hub (your profile, posts, events, saved); any other hash or query is an Ask Caravan link.
  useEffect(() => { setMode(location.hash === '#yours' ? 'yours' : location.hash || location.search ? 'ask' : 'community'); }, []);
  if (!mode) return null;
  if (mode !== 'ask') return (
    <CommunityHub findSources={findSources} initialView={mode === 'yours' ? 'mine' : 'feed'}
      yours={ctx => <YoursHub {...ctx} />}
      onView={(v: View) => history.replaceState(null, '', `${location.pathname}${v === 'mine' ? '#yours' : ''}`)}
      onAsk={() => { history.replaceState(null, '', `${location.pathname}#ask`); setMode('ask'); window.scrollTo({ top: 0 }); }} />
  );
  return (
    <div className="grid gap-2">
      <button type="button" onClick={() => { history.replaceState(null, '', location.pathname); setMode('community'); window.scrollTo({ top: 0 }); }}
        className="inline-flex h-11 items-center gap-2 justify-self-start rounded-full border border-white/15 px-4 text-[14px] font-semibold text-ink hover:border-white/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        <ArrowLeft size={16} aria-hidden />Community
      </button>
      <Workspace />
    </div>
  );
}
