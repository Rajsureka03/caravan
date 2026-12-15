'use client';
import { Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CalendarDays, Compass, Newspaper, ShoppingBag, Sparkles, Users, type LucideIcon } from 'lucide-react';
import { Skeleton } from '@/components/States';
import { DiscoverSection } from './DiscoverSection';
import { FeedSection } from './FeedSection';
import { EventsSection } from './EventsSection';
import { MarketSection } from './MarketSection';
import { PeopleSection } from './PeopleSection';
import { AskSection } from './AskSection';

export const SECTIONS: { id: string; label: string; short?: string; icon: LucideIcon }[] = [
  { id: 'ask', label: 'Ask AI', icon: Sparkles },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'feed', label: 'Feed', icon: Newspaper },
  { id: 'events', label: 'Events', icon: CalendarDays },
  { id: 'market', label: 'Marketplace', short: 'Market', icon: ShoppingBag },
  { id: 'people', label: 'People', icon: Users },
];

const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth') as ScrollBehavior;
function go(id: string) {
  const el = document.getElementById(id); if (!el) return;
  el.scrollIntoView({ behavior: smooth(), block: 'start' });
  // Lists above may still be loading and growing while we scroll: once scrolling settles, land exactly on the section.
  let t = 0;
  const settle = () => { clearTimeout(t); t = window.setTimeout(() => { window.removeEventListener('scroll', settle); el.scrollIntoView({ block: 'start' }); }, 160); };
  window.addEventListener('scroll', settle, { passive: true }); settle();
  history.replaceState(history.state, '', `${location.pathname}${location.search}#${id}`);
}

/**
 * Every Caravan screen on one page, the Ask Caravan AI page at /chat (Dec 14, 2026, Raj): Ask AI first, then Discover, Feed, Events, Marketplace, People and Ask AI as full
 * sections, each with its own filters (namespaced in the URL so they never collide). A sticky glass jump bar marks where you
 * are; old addresses (/events, /market …) land on their section. Content is solid; glass is only the bar and the Ask pill.
 */
export function OnePage() {
  const bar = useRef<HTMLElement>(null);
  const [jumpH, setJumpH] = useState(64);
  const [active, setActive] = useState('ask');

  useEffect(() => {
    const el = bar.current; if (!el) return;
    const ro = new ResizeObserver(() => setJumpH(Math.round(el.getBoundingClientRect().height)));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  // The section whose top has passed just under the bar is the current one.
  useEffect(() => {
    let raf = 0;
    const pick = () => {
      raf = 0;
      const line = jumpH + 24;
      let cur = SECTIONS[0]!.id;
      for (const s of SECTIONS) { const t = document.getElementById(s.id)?.getBoundingClientRect().top; if (t != null && t <= line) cur = s.id; }
      if (window.scrollY > 40 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = SECTIONS[SECTIONS.length - 1]!.id;
      setActive(cur);
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(pick); };
    pick(); window.addEventListener('scroll', queue, { passive: true }); window.addEventListener('resize', queue);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', queue); window.removeEventListener('resize', queue); };
  }, [jumpH]);

  // Arriving with #events (or an old /events link): wait for the lists above it to load, then land on it.
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1)); if (!id) return;
    const t = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 450);
    return () => clearTimeout(t);
  }, []);

  // Keep the active tab visible in the bar on phones, where the bar scrolls sideways.
  useEffect(() => { bar.current?.querySelector(`[data-sec="${active}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [active]);

  return (
    <div style={{ '--jump-h': `${jumpH}px` } as CSSProperties}>
      <h1 className="sr-only">Caravan</h1>
      <nav ref={bar} aria-label="Sections" className="lg-chrome sticky top-0 z-30 -mx-4 border-x-0 border-t-0 px-2 py-1.5 sm:rounded-b-2xl">
        <ul className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {SECTIONS.map(s => {
            const on = active === s.id, Icon = s.icon;
            return (
              <li key={s.id} className="shrink-0">
                <a href={`#${s.id}`} data-sec={s.id} aria-current={on ? 'location' : undefined}
                  onClick={e => { e.preventDefault(); go(s.id); }}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand ${on ? 'bg-ink text-white' : 'text-ink-soft hover:bg-ink/[0.05] hover:text-ink'}`}>
                  <Icon aria-hidden size={16} strokeWidth={on ? 2.2 : 1.9} />
                  {s.short ? <><span className="sm:hidden">{s.short}</span><span className="hidden sm:inline">{s.label}</span></> : s.label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <Section id="ask"><AskSection /></Section>
      <Section id="discover"><DiscoverSection /></Section>
      <Section id="feed" narrow><FeedSection /></Section>
      <Section id="events" narrow><EventsSection /></Section>
      <Section id="market"><MarketSection /></Section>
      <Section id="people" narrow><PeopleSection /></Section>

      {active !== 'ask' && (
        <button type="button" onClick={() => { go('ask'); window.setTimeout(() => document.getElementById('cv-q')?.focus({ preventScroll: true }), 450); }}
          className="lg-overlay fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-30 inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-[15px] font-semibold text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          <Sparkles aria-hidden size={18} />Ask AI
        </button>
      )}
    </div>
  );
}

function Section({ id, narrow, children }: { id: string; narrow?: boolean; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-[var(--jump-h)] border-t border-ink/[0.08] pb-6 pt-10 first-of-type:border-t-0 first-of-type:pt-6">
      <div className={narrow ? 'max-w-3xl' : undefined}>
        <Suspense fallback={<Skeleton />}>{children}</Suspense>
      </div>
    </section>
  );
}
