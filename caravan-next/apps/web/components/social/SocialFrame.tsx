'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Info, Sparkles } from 'lucide-react';
import { HeaderActions } from '@/components/shell/HeaderActions';
import { useShell } from '@/components/shell/Shell';
import { ASK_DRAWER_ROOM, askPage } from '@/components/shell/AskPanel';
import { PrimaryNav } from '@/components/nav/PrimaryNav';
import { SubHeaderTabs } from '@/components/nav/SubHeaderTabs';
import { DISCOVER_TABS, discoverSubTabOf, messagesSubTabOf, pageTitleOf, primaryTabOf } from '@/components/nav/navModel';
import { MessagesSwitch } from '@/components/nav/MessagesSwitch';

/**
 * Dec 19, 2026 (violet glass shell): one centred phone-width column (max 430px) on every screen, so a computer shows the
 * same app as a phone. Header: About (left, a small glass pill), the page title in the condensed display face, and on the
 * right the 40px Ask Caravan button (opens the drawer over the page you're on) before History, Saved and the account.
 * The floating dock (PrimaryNav) is the only navigation; content keeps 7rem + safe area below it.
 *
 * Page frame (Dec 16, 2026): the one primary navigation (rail on desktop, 5-item dock on phones), a title header and the
 * Discover sub-tabs (Events · Jobs · People · Q&A). Content keeps 9rem + safe area of bottom padding on phones so the dock and
 * the Ask Caravan button never cover it, and more while the Ask Caravan drawer is open. Community (the conversation at /) has
 * no Ask button, sizes itself to the screen and only leaves room for the dock.
 */
export function SocialFrame({ children }: { children: React.ReactNode }) {
  const path = usePathname() || '/', shell = useShell();
  const primary = primaryTabOf(path), onAi = primary === 'ai';
  return (
    <div className={`app-frame relative mx-auto min-h-dvh w-full max-w-[430px] ${onAi ? 'ask-tint' : ''}`}>
      {/* First tab stop on every page: jump past the rail and header straight to the page (Dec 16, 2026 audit). */}
      <a href="#content" className="sr-only z-[60] rounded-full bg-white px-4 py-2 text-[15px] font-semibold text-black focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-white">Skip to content</a>
      <PrimaryNav />
      <div className="flex min-h-dvh w-full flex-col overflow-x-clip">
        {/* Dec 19, 2026: the header is a frosted white bar floating at the top, matching the dock. */}
        <div className="hdr-wrap sticky top-0 z-40 px-3 pb-1 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <header className="bar-light mx-auto flex max-w-[406px] items-center gap-1 rounded-full p-1.5">
          <Link href="/about/" aria-current={primary === 'about' ? 'page' : undefined} aria-label="About Caravan"
            className="glass-pill inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            <Info size={20} aria-hidden />
          </Link>
          <p className="font-display min-w-0 flex-1 truncate text-[clamp(18px,5.2vw,22px)] font-bold uppercase leading-none tracking-[0.03em] text-ink">{pageTitleOf(path)}</p>
          {!onAi && !askPage(path) && (
            <button type="button" onClick={() => shell.openAsk()} aria-haspopup="dialog" aria-label="Ask Caravan" title="Ask Caravan"
              className="ai-trigger grid h-11 w-11 shrink-0 place-items-center rounded-full text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              <span className="grid h-10 w-10 place-items-center rounded-full"><Sparkles size={18} aria-hidden /></span>
            </button>
          )}
          <HeaderActions />
        </header>
        </div>
        <main id="content" tabIndex={-1} className={`flex-1 px-4 focus:outline-none ${onAi ? 'pb-[calc(6.5rem+env(safe-area-inset-bottom)+var(--kb,0px))]' : shell.isAskCaravanOpen ? ASK_DRAWER_ROOM : 'pb-[calc(7rem+env(safe-area-inset-bottom))]'}`}>
          {primary === 'discover' && <SubHeaderTabs label="Discover" group="discover" tabs={DISCOVER_TABS} current={discoverSubTabOf(path)} />}
          {messagesSubTabOf(path) && <MessagesHead path={path} />}
          {children}
        </main>
      </div>
    </div>
  );
}

/**
 * Messages and Marketplace share one title row that lives here, outside the page's entrance animation, so the pill is
 * mounted once and never blinks, drops in or moves sideways when the page underneath changes. Phones: title, then the pill
 * right-aligned on its own line; from `sm`: the pill at the right end of the title's line. During an open conversation on a
 * phone the Messages page sets html[data-msg-thread] and the pill's slot is hidden (globals.css).
 */
function MessagesHead({ path }: { path: string }) {
  return (
    <div className="grid grid-cols-1 pt-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-4">
      <h1 className="sr-only">{pageTitleOf(path)}</h1>{/* shown in the header since Dec 19, 2026 */}
      <div data-msg-tabs-slot="" className="mt-2 justify-self-end sm:col-start-2 sm:row-start-1 sm:mt-0 sm:self-center">
        <MessagesSwitch current={messagesSubTabOf(path) ?? 'messages'} />
      </div>
    </div>
  );
}
