'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, GraduationCap, House, MapPin } from 'lucide-react';
import { AskConversation, type AskConversationHandle, type Starter } from '@/components/chat/ask/AskConversation';
import { firstName, getUserMeta, refreshProfile, useSession } from '@/lib/auth';
import { splashText } from '@/components/shell/Splash';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { takeHandoff } from '@/lib/askHandoff';

/** One key for the Community conversation, so it survives moving between tabs (and a reload in the same browser tab). */
export const COMMUNITY_CONVO = 'caravan_community_chat_v1';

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
  const [greet, setGreet] = useState('Welcome to Caravan');
  // Greeting (Dec 16, 2026, Raj): "Welcome back, {first name}" from Supabase (auth user_metadata, else the profiles row).
  // A session picked up from the main site may have neither loaded yet: fetch each once; the line updates in place when they
  // arrive. Signed in without a name: "Welcome back". Signed out: "Welcome to Caravan".
  useEffect(() => { setGreet(session ? splashText(firstName(session)) : 'Welcome to Caravan'); }, [session]);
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
    if (!q) return;
    asked.current = true;
    if (location.search) router.replace(path, { scroll: false });
    convo.current?.send(q); // the conversation below is already mounted when this runs
  }, [router, path]);
  return (
    <section aria-labelledby="community-h"
      className="flex min-h-[420px] flex-col h-[calc(100dvh-4rem-env(safe-area-inset-top)-5.75rem-env(safe-area-inset-bottom)-var(--kb,0px))] lg:h-[calc(100dvh-5.5rem)]">
      <h1 id="community-h" className="sr-only">Community</h1>
      <AskConversation ref={convo} storeKey={COMMUNITY_CONVO} variant="page" starters={STARTERS}
        hero={
          <div className="grid max-w-xl gap-2 text-center">
            <p className="text-balance text-[clamp(28px,5vw,40px)] font-semibold leading-tight tracking-display text-ink">{greet}</p>
            <p className="text-balance text-[16px] text-ink-soft">Ask about places, housing, events or campus life, and get answers from Caravan and official sources.</p>
          </div>
        } />
    </section>
  );
}
