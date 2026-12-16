'use client';
import { useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { DiscoverHub } from '@/components/discover/DiscoverHub';
import { createLocalStore } from '@/lib/localStore';

const openStore = createLocalStore<boolean>('caravan_v3_events_foryou_open', true);

/**
 * Personalized picks (the Dec 16 Discover modules: for your stage, events for you, groups, people who walked a similar
 * path) at the top of Discover › Events. One tap folds them away; the choice is remembered on this device.
 */
export function EventsForYou() {
  const router = useRouter();
  const open = openStore.use();
  return (
    <section aria-labelledby="ev-foryou" className="mb-6 grid gap-3">
      <button type="button" id="ev-foryou" aria-expanded={open} aria-controls="ev-foryou-body" onClick={() => openStore.set(!open)}
        className="inline-flex min-h-11 items-center gap-2 justify-self-start rounded-full px-1 text-[15px] font-semibold text-ink active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        Picked for you<ChevronDown size={18} aria-hidden className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div id="ev-foryou-body"><DiscoverHub embedded swipe={null} openYours={() => router.push('/profile/')} /></div>}
    </section>
  );
}
