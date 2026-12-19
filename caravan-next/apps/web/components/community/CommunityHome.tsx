'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, GraduationCap, House, PenTool, Plane, ShoppingBasket, Sparkles, UsersRound, type LucideIcon } from 'lucide-react';
import { SocialCard } from '@/components/glass/SocialCard';
import { useHubCircles } from './CommunityHub';
import { HubChips } from './HubChips';
import { basePath } from '@/lib/countries';
import { HUB_IMAGES, hubOf, sourceHost, useHub, type HubChoice, type HubImage } from '@/lib/hubs';
import { hasHandoff } from '@/lib/askHandoff';
import { useSocialFeedV2 } from '@/lib/rollout';

const CIRCLE_ICON: Record<string, LucideIcon> = { housing: House, finds: ShoppingBasket, meetups: CalendarDays, visa: Plane, firstyear: GraduationCap, grad: GraduationCap, uxlab: PenTool };

/** The hero photo for each hub (credited, from lib/hubs); "All hubs" uses Atlanta's skyline, the first hub. */
const HERO: Record<HubChoice, HubImage> = {
  all: HUB_IMAGES['atl-piedmont'], atl: HUB_IMAGES['atl-techtower'], nyc: HUB_IMAGES['nyc-columbia'],
  bos: HUB_IMAGES['bos-dome'], bay: HUB_IMAGES['sf-berkeley'], aus: HUB_IMAGES['aus-tower'],
};

/**
 * Community (Dec 19, 2026, violet glass shell): Caravan's home page at /. A full-bleed photo of the hub fades into the
 * violet canvas behind a condensed header; frosted cards overlap its lower edge: the hub's circles (Feed channels with
 * their real post counts), the Caravan team's newest guides, and ways to find people or ask. Every number is counted from
 * real posts; nothing is invented. Old links that sent a question to / (?q=, or a question handed over from the Feed) are
 * forwarded to Ask Caravan at /askcaravan.
 */
export function CommunityHome() {
  const router = useRouter(), v2 = useSocialFeedV2();
  const [hubPick, setHub] = useHub(), hub: HubChoice = v2 ? hubPick : 'all';
  const { circles, guides } = useHubCircles(hub);
  // Pictures wait for the page's base path (/next), which only the browser knows; the static page would point at /hubs.
  const [base, setBase] = useState<string | null>(null), ready = base !== null;
  useEffect(() => {
    if (new URLSearchParams(location.search).has('q') || hasHandoff()) { router.replace(`/askcaravan/${location.search}`); return; }
    setBase(basePath());
  }, [router]);
  const where = hub === 'all' ? 'Caravan hubs' : `${hubOf(hub)?.label} · ${hubOf(hub)?.campus}`;
  const feed = (extra = '') => `/feed/?hub=${hub}${extra}`;
  const hero = HERO[hub];
  return (
    <div className="grid grid-cols-1 gap-4">
      <section aria-labelledby="community-h" className="community-hero relative -mx-4 -mt-1 h-[260px] overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element -- static export: pre-sized files in public/hubs */}
        {ready && <img src={`${base}${hero.src}`} alt={hero.alt} width={hero.w} height={hero.h} className="absolute inset-0 h-full w-full object-cover" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />}
        <span aria-hidden className="hero-fade absolute inset-0" />
        <div className="absolute inset-x-4 bottom-12">
          <p className="text-[13px] font-medium text-white/80">{where}</p>
          <h1 id="community-h" className="font-display text-[44px] font-bold uppercase leading-[0.95] tracking-[0.02em] text-white">Your community</h1>
        </div>
        <a href={hero.href} target="_blank" rel="noopener noreferrer" className="absolute right-3 top-2 inline-flex min-h-6 items-center rounded-full bg-black/40 px-2 text-[11px] text-white/80 underline-offset-2 hover:underline">
          Photo: {hero.credit}, {hero.license}
        </a>
      </section>

      <div className="relative -mt-14 grid grid-cols-1 gap-4">
        {v2 && <div className="glass-pill rounded-[22px] p-1.5"><HubChips hub={hubPick} setHub={setHub} /></div>}

        <section aria-labelledby="circles-h" className="grid grid-cols-1 gap-2">
          <h2 id="circles-h" className="font-display px-1 text-[18px] font-semibold uppercase tracking-[0.06em] text-ink">Circles</h2>
          {ready && circles.length === 0 && <p className="glass-card rounded-[22px] px-4 py-3 text-[15px] text-ink-soft">No posts in this hub yet. Start one in the Feed.</p>}
          <ul className="grid grid-cols-1 gap-2">
            {circles.map(c => {
              const Icon = CIRCLE_ICON[c.id] ?? UsersRound;
              return (
                <li key={c.id}>
                  <SocialCard href={feed(`&channel=${c.id}`)} avatar={<Icon size={20} />} title={c.name} subtitle={c.blurb} actionLabel="opens the Feed"
                    meta={<><span className="tabular-nums">{c.count}</span> {c.count === 1 ? 'post' : 'posts'}{hub !== 'all' ? ` · ${hubOf(hub)?.label}` : ''}</>} />
                </li>
              );
            })}
          </ul>
        </section>

        {guides.length > 0 && (
          <section aria-labelledby="guides-h" className="grid grid-cols-1 gap-2">
            <h2 id="guides-h" className="font-display px-1 text-[18px] font-semibold uppercase tracking-[0.06em] text-ink">From the Caravan team</h2>
            <ul className="grid grid-cols-1 gap-2">
              {guides.map(p => (
                <li key={p.id}>
                  <SocialCard href={`/feed/?post=${p.id}`} title={p.title} subtitle={`Caravan team · ${hubOf(p.hub)?.label ?? ''}`} actionLabel="opens the guide"
                    avatar={p.image && ready
                      // eslint-disable-next-line @next/next/no-img-element -- static export: pre-sized files in public/hubs
                      ? <img src={`${base}${p.image.src}`} alt="" width={44} height={44} loading="lazy" className="h-full w-full object-cover" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />
                      : <Sparkles size={18} />}
                    meta={p.sources?.[0] ? <>Source: {sourceHost(p.sources[0].url)}</> : undefined} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="more-h" className="grid grid-cols-1 gap-2">
          <h2 id="more-h" className="font-display px-1 text-[18px] font-semibold uppercase tracking-[0.06em] text-ink">Meet people</h2>
          <ul className="grid grid-cols-1 gap-2">
            <li><SocialCard href="/people/" avatar={<UsersRound size={20} />} title="Find students" subtitle="People from your school, country or field" meta="Opens People under Events" /></li>
            <li><SocialCard href="/askcaravan/" avatar={<Sparkles size={20} />} title="Ask Caravan" subtitle="Housing, visas, events, anything about your move" meta="Opens the full Ask Caravan page" /></li>
          </ul>
        </section>
      </div>
    </div>
  );
}
