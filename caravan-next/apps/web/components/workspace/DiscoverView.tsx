'use client';
import { useMemo, type ReactNode } from 'react';
import { Skeleton } from '@/components/States';
import { useSession } from '@/lib/auth';
import { useAsync } from '@/lib/hooks';
import { listEvents } from '@/lib/search';
import { ago, rpc } from '@/lib/sb';
import { workspace } from '@/lib/workspace';
import type { PrimaryIntent } from '@/lib/router';
import { EventHitCard } from '@/components/search/UniversalResults';
import { EventActions, useRegistrations } from '@/components/features/EventsPage';
import { FeedPage } from '@/components/features/FeedPage';
import { name, type Member } from '@/components/features/PeoplePage';
import { LinkBtn, SignInCard } from '@/components/features/common';

interface Post { id: string; author: string; body: string | null; activity: string | null; place_name: string | null; city: string | null; created_at: string; mine: boolean }

/** A few at random, the same ones until the view is opened again. */
function pick<T>(xs: T[], k: number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a.slice(0, k);
}

/**
 * Discover (Dec 15, 2026): for browsing with no target ("show me around", "anything going on?") and for prompts the router
 * can't place. A mix of member posts, a few upcoming events and a few members to connect with, each picked at random.
 * `share`: the prompt was "check me in" / "post an update", so the post box comes first.
 */
export function DiscoverView({ lowConfidence, share }: { lowConfidence: boolean; share: boolean }) {
  const session = useSession(), reg = useRegistrations();
  const posts = useAsync(() => session ? rpc<Post[]>('feed_checkins', { p_scope: 'all', p_lat: null, p_lng: null, p_miles: 25, p_limit: 60 }) : Promise.resolve([] as Post[]), [session?.user.id]);
  const events = useAsync(() => listEvents(''), []);
  const people = useAsync(() => session ? rpc<Member[]>('student_directory') : Promise.resolve([] as Member[]), [session?.user.id]);
  const somePosts = useMemo(() => pick((posts.data ?? []).filter(p => !p.mine && (p.body || p.activity)), 3), [posts.data]);
  const someEvents = useMemo(() => pick(events.data?.exact ?? [], 3), [events.data]);
  const somePeople = useMemo(() => pick((people.data ?? []).filter(m => !m.hidden && m.id !== session?.user.id && m.state !== 'connected'), 3), [people.data, session?.user.id]);

  return (
    <section aria-labelledby="disc-h" className="grid gap-5">
      <div className="grid gap-1">
        <h1 id="disc-h" className="text-[26px] font-semibold tracking-display text-ink">Discover</h1>
        <p className="text-[15px] text-ink-soft">{lowConfidence ? 'Here’s a bit of everything. To narrow it, type what you’re after, like “events this weekend” or “free desk”.' : 'Posts from members, things to do and people to meet. Browse again for a fresh mix.'}</p>
      </div>
      {share && <FeedPage compact share />}
      <Part title="From members" more="discover" moreLabel={null}>
        {!session ? <SignInCard text="Sign in to see what members are posting." />
          : posts.loading && !posts.data ? <Skeleton rows={2} />
          : somePosts.length ? <ul className="grid gap-2">{somePosts.map(p => (
              <li key={p.id} className="glass-card grid gap-1 rounded-xl2 px-4 py-3">
                <span className="text-[13px] text-ink-faint">{p.author} · {ago(p.created_at)}{p.place_name ? ` · ${p.place_name}` : ''}</span>
                <span className="text-[15px] text-ink [overflow-wrap:anywhere]">{p.body || p.activity}</span>
              </li>))}</ul>
          : <p className="text-[15px] text-ink-soft">No member posts yet.</p>}
      </Part>
      <Part title="Things to do" more="events" moreLabel="All events">
        {events.loading && !events.data ? <Skeleton rows={2} />
          : someEvents.length ? <ul className="grid gap-3">{someEvents.map(e => <li key={e.id}><EventHitCard e={e} actions={<EventActions e={e} reg={reg} />} /></li>)}</ul>
          : <p className="text-[15px] text-ink-soft">{events.error ? 'Events aren’t reachable right now.' : 'No upcoming events right now.'}</p>}
      </Part>
      <Part title="People to meet" more="people" moreLabel="Find people">
        {!session ? <SignInCard text="Sign in to meet other students." />
          : people.loading && !people.data ? <Skeleton rows={2} />
          : somePeople.length ? <ul className="grid gap-2 sm:grid-cols-3">{somePeople.map(m => (
              <li key={m.id} className="glass-card grid gap-0.5 rounded-xl2 px-4 py-3">
                <span className="text-[15px] font-medium text-ink">{name(m)}</span>
                <span className="text-[13px] text-ink-soft">{[m.major, m.school].filter(Boolean).join(' · ') || 'Caravan member'}</span>
                {m.country && <span className="text-[13px] text-ink-faint">From {m.country}</span>}
              </li>))}</ul>
          : <p className="text-[15px] text-ink-soft">No one new to suggest right now.</p>}
      </Part>
    </section>
  );
}

function Part({ title, more, moreLabel, children }: { title: string; more: PrimaryIntent; moreLabel: string | null; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
        {moreLabel && <LinkBtn onClick={() => workspace.setIntent(more)}>{moreLabel}</LinkBtn>}
      </div>
      {children}
    </section>
  );
}
