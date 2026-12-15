'use client';
import { useState } from 'react';
import type { FeedItem, Ranked } from '@caravan/shared';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';
import { Reasons } from './Reasons';
import { tap } from './motion/primitives';
import { SpatialGlassCard } from './glass/SpatialGlassCard';
import { useSaved } from '@/lib/saved';
import { useToast } from './shell/Toast';

const KIND: Record<string, string> = { post: 'Post', thread: 'Question', curated: 'Guide', resource: 'Resource', event_promo: 'Event', listing: 'Listing' };

function ago(iso: string) {
  const h = (Date.now() - Date.parse(iso)) / 3.6e6;
  return h < 1 ? 'just now' : h < 24 ? `${Math.round(h)}h ago` : `${Math.round(h / 24)}d ago`;
}

export function FeedCard({ r, topicLabel }: { r: Ranked<FeedItem>; topicLabel: (id: string) => string }) {
  const f = r.item; const [hidden, setHidden] = useState(false);
  const store = useSaved(), toast = useToast(), saved = store.has('feed', f.id);
  if (hidden) return (
    <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="rounded-xl2 border border-dashed border-ink/15 p-4 text-sm text-ink-soft" role="status">Hidden. You’ll see less like this.</motion.div>
  );
  const by = f.authorName ?? f.sourceName ?? 'Caravan';
  return (
    <SpatialGlassCard className="p-4 sm:p-5 [--sg-pad:1rem] sm:[--sg-pad:1.25rem]">
      <p className="text-[13px] font-medium text-ink-faint [overflow-wrap:anywhere]">
        {KIND[f.kind] ?? f.kind} · {by}{f.evergreen ? '' : ` · ${ago(f.publishedAt)}`}{f.audience !== 'public' ? ` · ${f.audience === 'campus' ? 'Campus only' : 'Connections only'}` : ''}
      </p>
      <h3 className="mt-1 text-[17px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer" className="-my-3 block rounded py-3 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{f.title}</a> : f.title}</h3>
      {f.body && <p className="mt-1 line-clamp-3 text-[15px] leading-relaxed text-ink-soft [overflow-wrap:anywhere]">{f.body}</p>}
      {f.topics.length > 0 && <p className="mt-2 text-xs text-ink-faint">{f.topics.map(topicLabel).join(' · ')}</p>}
      <Reasons reasons={r.reasons} />
      <div className="-mb-2 mt-2 flex items-center gap-2 text-sm font-medium text-ink-soft">
        <motion.button type="button" aria-pressed={saved} whileTap={tap} onClick={() => { const on = store.toggle({ kind: 'feed', id: f.id, title: f.title, meta: f.authorName ?? f.sourceName ?? 'Caravan', href: `/chat/?f_item=${f.id}#feed` }); if (on) void api.interact('feed', f.id, 'save'); toast(on ? 'Saved' : 'Removed from Saved'); }} className={`-ml-3 inline-flex min-h-11 items-center rounded-full px-3 transition-colors duration-150 hover:bg-ink/5 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${saved ? 'text-brand' : ''}`}>{saved ? 'Saved ✓' : 'Save'}</motion.button>
        {f.replies > 0 && <span className="tabular-nums">{f.replies} replies</span>}
        <motion.button type="button" whileTap={tap} onClick={() => { setHidden(true); void api.interact('feed', f.id, 'hide'); }} className="-mr-3 ml-auto inline-flex min-h-11 items-center rounded-full px-3 transition-colors duration-150 hover:bg-ink/5 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Not for me</motion.button>
      </div>
    </SpatialGlassCard>
  );
}
