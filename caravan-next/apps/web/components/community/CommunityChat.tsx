'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, GraduationCap, House, MapPin } from 'lucide-react';
import { AskConversation, type AskConversationHandle, type Starter } from '@/components/chat/ask/AskConversation';
import { firstName, getUserMeta, refreshProfile, useSession } from '@/lib/auth';
import { splashText } from '@/components/shell/Splash';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { takeHandoff } from '@/lib/askHandoff';
import { useHubCircles, useLatestPosts } from './CommunityHub';
import { HubChips } from './HubChips';
import { basePath } from '@/lib/countries';
import { hubOf, useHub } from '@/lib/hubs';
import { useSocialFeedV2 } from '@/lib/rollout';

/** Dec 17, 2026: the heading the brief asks for, word for word. */
export const COMMUNITY_HEADING = 'Welcome to Caravan — Ask Me Anything';

/**
 * "From the community" (Dec 17, 2026): the three newest Feed posts under the welcome, so the discussion is one tap away.
 * Shown after mounting: the posts live on this device, so the server-built page can't know them.
 */
function FromCommunity() {
  const posts = useLatestPosts(3), [on, setOn] = useState(false), v2 = useSocialFeedV2();
  useEffect(() => setOn(true), []);
  if (v2) return <HubCommunity />;
  if (!on || !posts.length) return null;
  return (
    <section aria-labelledby="from-community-h" className="w-full max-w-xl text-left">
      <div className="mb-1.5 flex items-baseline justify-between px-1">
        <h2 id="from-community-h" className="text-[15px] font-semibold text-ink">From the community</h2>
        <Link href="/feed/" className="inline-flex min-h-11 items-center px-1 text-[15px] font-medium text-ink underline decoration-white/25 underline-offset-4 hover:decoration-white/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">See all</Link>
      </div>
      <ul className="grid gap-1.5">
        {posts.map(p => (
          <li key={p.id}>
            <Link href="/feed/" className="flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 transition-colors duration-150 hover:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
              <span className="min-w-0 flex-1">
                <span className="line-clamp-1 text-[15px] text-ink">{p.title}</span>
                <span className="text-[13px] text-ink-soft">{p.channel}</span>
              </span>
              {p.sample && <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[12px] text-ink-soft">Sample</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Dec 18, 2026 (socialFeedV2): Community under the welcome: the hub filter, the newest Caravan team guides with small
 *  photos, and the hub's circles (Feed channels with real post counts). Every link opens the Feed scoped to the same hub. */
function HubCommunity() {
  const [hub, setHub] = useHub(), { circles, guides } = useHubCircles(hub), base = basePath();
  const feed = (extra = '') => `/feed/?hub=${hub}${extra}`;
  const row = 'flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 transition-colors duration-150 hover:bg-white/[0.08] active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand';
  return (
    <section aria-labelledby="hub-community-h" className="grid w-full max-w-xl gap-3 text-left">
      <div className="flex items-baseline justify-between px-1">
        <h2 id="hub-community-h" className="text-[15px] font-semibold text-ink">From the community</h2>
        <Link href={feed()} className="inline-flex min-h-11 items-center px-1 text-[15px] font-medium text-ink underline decoration-white/25 underline-offset-4 hover:decoration-white/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">See all</Link>
      </div>
      <HubChips hub={hub} setHub={setHub} />
      <ul className="grid gap-1.5" aria-label="Guides">
        {guides.map(p => (
          <li key={p.id}>
            <Link href={`/feed/?post=${p.id}`} className={row}>
              {p.image && (
                // eslint-disable-next-line @next/next/no-img-element -- static export: pre-sized files in public/hubs
                <img src={`${base}${p.image.src}`} alt="" width={56} height={42} loading="lazy" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} className="h-[42px] w-14 shrink-0 rounded-lg bg-white/[0.06] object-cover" />
              )}
              <span className="min-w-0 flex-1">
                <span className="line-clamp-1 text-[15px] text-ink">{p.title}</span>
                <span className="line-clamp-1 text-[13px] text-ink-soft">Caravan team · {hubOf(p.hub)?.label}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {circles.length > 0 && <div className="grid gap-1.5">
        <h3 className="px-1 text-[13px] font-semibold text-ink-soft">Circles{hub !== 'all' ? ` in ${hubOf(hub)?.label}` : ''}</h3>
        <ul className="flex flex-wrap gap-1.5" aria-label="Circles">
          {circles.map(c => (
            <li key={c.id}><Link href={feed(`&channel=${c.id}`)} aria-label={`${c.name}, ${c.count} ${c.count === 1 ? 'post' : 'posts'}`} className="glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[14px] text-ink-soft hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
              {c.name}<span className="tabular-nums text-ink-faint">{c.count}</span></Link></li>
          ))}
        </ul>
      </div>}
    </section>
  );
}

/** One key for the Community conversation, so it survives moving between tabs (and a reload in the same browser tab). */
export const COMMUNITY_CONVO = 'caravan_community_chat_v1';

/** Welcome back's one-tap ways into browsing (Dec 17, 2026); the Ask box above is the way to ask. */
const BROWSE = [{ label: 'Market', href: '/market/' }, { label: 'People', href: '/people/' }, { label: 'Events', href: '/events/' }];

const STARTERS: Starter[] = [
  { label: 'Things to do nearby', q: 'What are some good things to do near me this week?', icon: <MapPin size={16} /> },
  { label: 'Housing & subleases', q: 'How do I find a room or sublease near campus?', icon: <House size={16} /> },
  { label: 'Events this weekend', q: 'Free events this weekend near me', icon: <CalendarDays size={16} /> },
  { label: 'Campus & visa questions', q: 'How do I apply for OPT?', icon: <GraduationCap size={16} /> },
];

/**
 * Community (Dec 16, 2026): Caravan's home page is the Ask Caravan conversation. Before the first message it is a
 * centred welcome (greeting, input, four starters); the first message or starter turns it into a scrolling thread with the
 * input pinned at the bottom, on the same page with no reload. The conversation is kept (COMMUNITY_CONVO) while you
 * visit other tabs. `?q=` from older links is asked once, then removed from the address.
 */
export function CommunityChat() {
  useKeyboardInset();
  const session = useSession(), router = useRouter(), path = usePathname() || '/';
  const convo = useRef<AskConversationHandle>(null), asked = useRef(false);
  const [greet, setGreet] = useState<string | null>(null);
  // Greeting (Dec 16, 2026, Raj): "Welcome back, {first name}" from Supabase (auth user_metadata, else the profiles row).
  // A session picked up from the main site may have neither loaded yet: fetch each once; the line updates in place when they
  // arrive. Signed in without a name: "Welcome back". Dec 17, 2026: that line sits above the heading COMMUNITY_HEADING,
  // which everyone sees; signed out there's no line above it.
  useEffect(() => { setGreet(session ? splashText(firstName(session)) : null); }, [session]);
  useEffect(() => {
    if (!session || firstName(session)) return;
    if (!session.meta) void getUserMeta().catch(() => null);
    if (session.profile === undefined) void refreshProfile();
  }, [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (asked.current) return;
    // A question handed over from the community stream (Feed), possibly from before signing in (lib/askHandoff): taken
    // (and so removed) before sending, so it goes out exactly once and a refresh doesn't repeat it.
    const handed = takeHandoff();
    const q = handed?.q ?? new URLSearchParams(location.search).get('q');
    // Arriving (Dec 17, 2026): the Ask box is ready to type in. Mouse/trackpad only: on a phone a focused box opens the
    // keyboard over the welcome, so there the box waits for a tap.
    if (!q) { if (window.matchMedia?.('(pointer: fine)').matches) requestAnimationFrame(() => convo.current?.focus()); return; }
    asked.current = true;
    if (location.search) router.replace(path, { scroll: false });
    convo.current?.send(q); // the conversation below is already mounted when this runs
  }, [router, path]);
  return (
    <section aria-labelledby="community-h"
      className="flex min-h-[420px] flex-col h-[calc(100dvh-4rem-env(safe-area-inset-top)-5.75rem-env(safe-area-inset-bottom)-var(--kb,0px))] lg:h-[calc(100dvh-5.5rem)]">
      <h1 id="community-h" className="sr-only">Community</h1>
      <AskConversation ref={convo} storeKey={COMMUNITY_CONVO} variant="page" starters={STARTERS}
        after={
          <div className="grid w-full justify-items-center gap-5">
          <nav aria-label="Browse Caravan" className="-mt-3 flex items-center gap-1 text-[15px] text-ink-soft">
            <span className="px-1">Or browse</span>
            {BROWSE.map((b, i) => (
              <span key={b.href} className="flex items-center">
                {i > 0 && <span aria-hidden className="text-ink-faint">·</span>}
                <Link href={b.href} className="inline-flex min-h-11 items-center rounded-lg px-2 font-medium text-ink underline decoration-white/25 underline-offset-4 transition-colors duration-150 hover:decoration-white/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{b.label}</Link>
              </span>
            ))}
          </nav>
          <FromCommunity />
          </div>
        }
        hero={
          <div className="grid max-w-xl gap-2 text-center">
            {greet && <p className="text-balance text-[clamp(18px,2.6vw,22px)] font-medium tracking-display text-ink-soft">{greet}</p>}
            <h2 className="text-balance text-[clamp(28px,5vw,40px)] font-semibold leading-tight tracking-display text-ink">{COMMUNITY_HEADING}</h2>
          </div>
        } />
    </section>
  );
}
