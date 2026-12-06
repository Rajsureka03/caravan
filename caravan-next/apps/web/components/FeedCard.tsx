'use client';
import { useState } from 'react';
import type { FeedItem, Ranked } from '@caravan/shared';
import { api } from '@/lib/api';
import { Reasons } from './Reasons';

const KIND: Record<string, string> = { post: 'Post', thread: 'Question', curated: 'Guide', resource: 'Resource', event_promo: 'Event', listing: 'Listing' };

function ago(iso: string) {
  const h = (Date.now() - Date.parse(iso)) / 3.6e6;
  return h < 1 ? 'just now' : h < 24 ? `${Math.round(h)}h ago` : `${Math.round(h / 24)}d ago`;
}

export function FeedCard({ r, topicLabel }: { r: Ranked<FeedItem>; topicLabel: (id: string) => string }) {
  const f = r.item; const [hidden, setHidden] = useState(false); const [saved, setSaved] = useState(false);
  if (hidden) return (
    <div className="rounded-xl2 border border-dashed border-paper-line p-4 text-sm text-ink-soft" role="status">Hidden. You’ll see less like this.</div>
  );
  const by = f.authorName ?? f.sourceName ?? 'Caravan';
  return (
    <article className="rounded-xl2 border border-paper-line bg-paper-card p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">
        {KIND[f.kind] ?? f.kind} · {by}{f.evergreen ? '' : ` · ${ago(f.publishedAt)}`}{f.audience !== 'public' ? ` · ${f.audience === 'campus' ? 'Campus only' : 'Connections only'}` : ''}
      </p>
      <h3 className="mt-1 text-base font-semibold text-ink">{f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{f.title}</a> : f.title}</h3>
      {f.body && <p className="mt-1 line-clamp-3 text-sm text-ink-soft">{f.body}</p>}
      {f.topics.length > 0 && <p className="mt-2 text-xs text-ink-faint">{f.topics.map(topicLabel).join(' · ')}</p>}
      <Reasons reasons={r.reasons} />
      <div className="mt-3 flex items-center gap-4 text-sm font-medium text-ink-soft">
        <button type="button" aria-pressed={saved} onClick={() => { setSaved(true); void api.interact('feed', f.id, 'save'); }} className="hover:text-ink">{saved ? 'Saved ✓' : 'Save'}</button>
        {f.replies > 0 && <span>{f.replies} replies</span>}
        <button type="button" onClick={() => { setHidden(true); void api.interact('feed', f.id, 'hide'); }} className="ml-auto hover:text-ink">Not for me</button>
      </div>
    </article>
  );
}
