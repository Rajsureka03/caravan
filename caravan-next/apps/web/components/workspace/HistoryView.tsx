'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { MessageCircle, RotateCcw, Trash2 } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { Skeleton } from '@/components/States';
import { useSession } from '@/lib/auth';
import { archive, useArchive } from '@/lib/archive';
import { useAsync } from '@/lib/hooks';
import { useSaved, SAVED_LABEL } from '@/lib/saved';
import { ago, rpc, select } from '@/lib/sb';
import { searchWords } from '@/lib/router';
import { workspace } from '@/lib/workspace';
import { restoreChat } from '@/components/sections/AskSection';
import { price, type Listing } from '@/components/features/MarketPage';
import { Empty, LinkBtn, SignInCard } from '@/components/features/common';

type Part = 'all' | 'searches' | 'listings' | 'posts' | 'events' | 'saved' | 'messages';
const PARTS: [Part, string][] = [['all', 'All'], ['searches', 'Searches'], ['listings', 'Listings'], ['posts', 'Posts'], ['events', 'Events'], ['saved', 'Saved'], ['messages', 'Messages']];
/** The words that ask for history rather than say what to look for ("show my past searches about housing" → "housing"). */
const ASKING = /\b(history|past|previous|recent|old|own|searches|searched|search|prompts|questions|asked|ask|posts|posted|post|listings|listed|list|rsvps?|rsvpd|registrations|registered|saved|saves|bookmarks|bookmarked|liked|messages|inquiries|activity|check ?ins|what did|what have|did|have|things|events|about|show|before|earlier|yesterday|last|week|month)\b/g;
const PART_FOR: [Part, RegExp][] = [['searches', /\b(search|searches|searched|prompts|questions|asked)\b/], ['listings', /\b(listings?|listed|sold|selling)\b/],
  ['posts', /\b(posts?|posted|check ?ins)\b/], ['events', /\b(rsvps?|rsvpd|registrations?|registered|events?)\b/], ['saved', /\b(saved|saves|bookmarks?|bookmarked|liked)\b/],
  ['messages', /\b(messages?|inquiries|chats with|conversations?)\b/]];
export const historyPart = (q: string): Part => PART_FOR.find(([, r]) => r.test(q.toLowerCase()))?.[0] ?? 'all';

interface Reg { event_key: string; origin: string; title: string | null; starts_at: string | null; url: string | null }
interface Post { id: string; body: string | null; activity: string | null; place_name: string | null; created_at: string; mine: boolean }
interface Convo { friend_id: string; first_name: string | null; last_name: string | null; last_body: string | null; last_at: string | null; last_from_me: boolean }

/**
 * My history (Dec 15, 2026): opened only when a prompt asks for it. Self-only by construction: every source is the signed-in
 * member's own data — prompts and chats saved on this device under their account (lib/archive.ts), their listings
 * (seller_id = them), their posts (feed rows marked mine), their event registrations (user_id = them), their saved items,
 * and their own conversations (my_conversations). Nothing from friends' or other members' activity is read.
 */
export function HistoryView({ query }: { query: string }) {
  const s = useSession();
  const [part, setPart] = useState<Part>(() => historyPart(query));
  const words = useMemo(() => searchWords(query, ASKING), [query]);
  if (!s) return (
    <section aria-labelledby="hist-h" className="grid gap-3">
      <h1 id="hist-h" className="text-[26px] font-semibold tracking-display text-ink">My history</h1>
      <SignInCard text="Sign in to see your own history: past searches, posts, listings, saved items and registrations." />
    </section>
  );
  return <Mine uid={s.user.id} part={part} setPart={setPart} words={words} />;
}

function Mine({ uid, part, setPart, words }: { uid: string; part: Part; setPart: (p: Part) => void; words: string[] }) {
  const local = useArchive(), saved = useSaved();
  const res = useAsync(async () => {
    const safe = <T,>(p: Promise<T>, empty: T) => p.catch(() => empty);
    const [listings, posts, regs, convos] = await Promise.all([
      safe(select<Listing[]>(`market_listings?seller_id=eq.${uid}&select=id,seller_id,seller_first,kind,school,title,description,price_cents,details,media,status,created_at&order=created_at.desc`, true), []),
      safe(rpc<Post[]>('feed_checkins', { p_scope: 'all', p_lat: null, p_lng: null, p_miles: 25, p_limit: 200 }), []),
      safe(select<Reg[]>(`event_registrations?user_id=eq.${uid}&select=event_key,origin,title,starts_at,url&order=starts_at.desc.nullslast`, true), []),
      safe(rpc<Convo[]>('my_conversations'), []),
    ]);
    return { listings: listings.filter(l => l.seller_id === uid), posts: posts.filter(p => p.mine), regs, convos };
  }, [uid]);
  const hit = (...xs: (string | null | undefined)[]) => !words.length || words.every(w => xs.some(x => x?.toLowerCase().includes(w)));
  const d = res.data;
  const lists = {
    searches: local.searches.filter(x => hit(x.q)), chats: local.chats.filter(c => hit(c.title)),
    listings: (d?.listings ?? []).filter(l => hit(l.title, l.description)), posts: (d?.posts ?? []).filter(p => hit(p.body, p.activity, p.place_name)),
    events: (d?.regs ?? []).filter(r => hit(r.title)), saved: saved.items.filter(x => hit(x.title, x.meta)),
    messages: (d?.convos ?? []).filter(c => hit(c.first_name, c.last_name, c.last_from_me ? c.last_body : null)),
  };
  const show = (p: Part) => part === 'all' || part === p;
  const total = (show('searches') ? lists.searches.length + lists.chats.length : 0) + (['listings', 'posts', 'events', 'saved', 'messages'] as const).reduce((n, k) => n + (show(k) ? lists[k].length : 0), 0);

  return (
    <section aria-labelledby="hist-h" className="grid gap-4">
      <div className="grid gap-1">
        <h1 id="hist-h" className="text-[26px] font-semibold tracking-display text-ink">My history</h1>
        <p className="text-[15px] text-ink-soft">Only your own activity{words.length ? <> matching “{words.join(' ')}”</> : null}. Nobody else’s posts or activity show here.</p>
      </div>
      <div role="group" aria-label="Show" className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {PARTS.map(([k, l]) => <Chip key={k} on={part === k} onClick={() => setPart(k)}>{l}</Chip>)}
      </div>
      {res.loading && !d ? <Skeleton rows={3} /> : (
        <div className="grid gap-5">
          {show('searches') && (lists.searches.length > 0 || lists.chats.length > 0) && (
            <Group title="Your searches and questions">
              {lists.chats.map(c => <Row key={c.id} title={c.title} meta={`Chat · ${c.questions} question${c.questions === 1 ? '' : 's'} · ${ago(new Date(c.at).toISOString())}`}
                action={<button type="button" className="btn-tonal h-11 px-4" onClick={() => restoreChat(c)}>Open</button>} />)}
              {lists.searches.map(x => <Row key={x.id} title={x.q} meta={`Searched ${ago(new Date(x.at).toISOString())}`}
                action={<span className="flex gap-1">
                  <button type="button" className="btn-tonal h-11 gap-1.5 px-4" onClick={() => workspace.askAgain(x.q)}><RotateCcw size={15} aria-hidden />Search again</button>
                  <button type="button" className="btn-icon" aria-label={`Remove “${x.q}”`} onClick={() => archive.remove('search', x.id)}><Trash2 size={16} aria-hidden /></button>
                </span>} />)}
            </Group>
          )}
          {show('listings') && lists.listings.length > 0 && (
            <Group title="Your listings">{lists.listings.map(l => <Row key={l.id} title={l.title} meta={`${price(l)} · ${l.status === 'live' ? 'Live' : l.status === 'pending' ? 'In review' : l.status} · ${ago(l.created_at)}`} />)}</Group>
          )}
          {show('posts') && lists.posts.length > 0 && (
            <Group title="Your posts">{lists.posts.map(p => <Row key={p.id} title={p.body || p.activity || p.place_name || 'Post'} meta={`${p.place_name ? `${p.place_name} · ` : ''}${ago(p.created_at)}`} />)}</Group>
          )}
          {show('events') && lists.events.length > 0 && (
            <Group title="Events you registered for">{lists.events.map(r => <Row key={r.event_key} title={r.title || 'Event'} meta={`${r.starts_at ? new Date(r.starts_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date not saved'} · ${r.origin === 'manual' ? 'Marked by you' : 'From your event account'}`}
              action={r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="btn-tonal h-11 px-4">Event page</a> : undefined} />)}</Group>
          )}
          {show('saved') && lists.saved.length > 0 && (
            <Group title="Saved by you">{lists.saved.map(x => <Row key={`${x.kind}${x.id}`} title={x.title} meta={`${SAVED_LABEL[x.kind]}${x.meta ? ` · ${x.meta}` : ''}`} />)}</Group>
          )}
          {show('messages') && lists.messages.length > 0 && (
            <Group title="Your conversations">{lists.messages.map(c => <Row key={c.friend_id} title={[c.first_name, c.last_name].filter(Boolean).join(' ') || 'Caravan member'}
              meta={`${c.last_from_me && c.last_body ? `You: ${c.last_body}` : 'Conversation'}${c.last_at ? ` · ${ago(c.last_at)}` : ''}`} icon={<MessageCircle size={16} aria-hidden className="text-ink-faint" />} />)}</Group>
          )}
          {!total && <Empty action={part !== 'all' ? <LinkBtn onClick={() => setPart('all')}>Show all your history</LinkBtn> : undefined}>
            {words.length ? `Nothing in your history matches “${words.join(' ')}”.` : 'Nothing here yet. Your searches, posts, listings and registrations will show up here.'}
          </Empty>}
        </div>
      )}
    </section>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-2">
      <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
      <ul className="grid gap-2">{children}</ul>
    </section>
  );
}
function Row({ title, meta, action, icon }: { title: string; meta: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <li className="glass-card flex items-center gap-3 rounded-xl2 px-4 py-3">
      {icon}
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="truncate text-[15px] text-ink">{title}</span>
        <span className="truncate text-[13px] text-ink-faint">{meta}</span>
      </span>
      {action}
    </li>
  );
}
