'use client';
import { CalendarDays, House, Info, MapPin, MessageCircle, ShieldCheck, Sparkles, UserRound, UsersRound } from 'lucide-react';
import { SocialCard } from '@/components/glass/SocialCard';
import { HUBS } from '@/lib/hubs';

/** What each part of Caravan does, in the dock's order. Plain descriptions of what's built, no claims or numbers. */
const PARTS = [
  { href: '/', icon: UsersRound, title: 'Community', sub: 'Your hub’s circles and the Caravan team’s guides' },
  { href: '/feed/', icon: House, title: 'Feed', sub: 'Posts, questions and meetups from students' },
  { href: '/askcaravan/', icon: Sparkles, title: 'Ask Caravan', sub: 'Ask about housing, visas, events or anything else' },
  { href: '/events/', icon: CalendarDays, title: 'Events', sub: 'Events, jobs, people and Q&A near you' },
  { href: '/messages/', icon: MessageCircle, title: 'Messages', sub: 'Chats with people you meet, and the marketplace' },
];

/**
 * About (Dec 19, 2026, violet glass shell): what Caravan is, where it is starting, how each tab works, and where your
 * account and privacy settings live. Frosted cards on the violet canvas, the same card as Community.
 */
export function AboutPage() {
  return (
    <div className="grid grid-cols-1 gap-5 pt-2">
      <section aria-labelledby="about-h" className="glass-card overflow-hidden rounded-[22px]">
        <div className="flex items-start gap-3 px-4 py-4">
          <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.08] text-ink"><Info size={20} /></span>
          <div className="min-w-0">
            <h1 id="about-h" className="font-display text-[30px] font-bold uppercase leading-none tracking-[0.03em] text-ink">Caravan</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">Events, a feed and people for international students: before you arrive, while you study, and after.</p>
          </div>
        </div>
        <p className="glass-card-footer px-4 py-2.5 text-[13px] text-ink-soft">Anything marked Sample is an example, not a real member or post.</p>
      </section>

      <section aria-labelledby="hubs-h" className="grid grid-cols-1 gap-2">
        <h2 id="hubs-h" className="font-display px-1 text-[18px] font-semibold uppercase tracking-[0.06em] text-ink">Where we’re starting</h2>
        <ul className="grid grid-cols-1 gap-2">
          {HUBS.map(h => (
            <li key={h.id}>
              <SocialCard href={`/feed/?hub=${h.id}`} avatar={<MapPin size={20} />} title={h.label} subtitle={h.campus} meta={h.city} actionLabel="opens this hub in the Feed" />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="how-h" className="grid grid-cols-1 gap-2">
        <h2 id="how-h" className="font-display px-1 text-[18px] font-semibold uppercase tracking-[0.06em] text-ink">How it works</h2>
        <ul className="grid grid-cols-1 gap-2">
          {PARTS.map(p => <li key={p.href}><SocialCard href={p.href} avatar={<p.icon size={20} />} title={p.title} subtitle={p.sub} /></li>)}
        </ul>
      </section>

      <section aria-labelledby="you-h" className="grid grid-cols-1 gap-2">
        <h2 id="you-h" className="font-display px-1 text-[18px] font-semibold uppercase tracking-[0.06em] text-ink">You</h2>
        <ul className="grid grid-cols-1 gap-2">
          <li><SocialCard href="/profile/" avatar={<UserRound size={20} />} title="Account" subtitle="Your profile, saved things and settings" /></li>
          <li><SocialCard href="/settings/privacy/" avatar={<ShieldCheck size={20} />} title="Privacy" subtitle="Who sees your plans and activity" /></li>
        </ul>
      </section>
    </div>
  );
}
