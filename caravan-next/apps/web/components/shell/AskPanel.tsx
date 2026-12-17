'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';
import { Maximize2, Minimize2, Sparkles, X } from 'lucide-react';
import { apple } from '../motion/primitives';
import { AskBar } from '@/components/nav/AskBar';
import { ABOVE_DOCK, AskHandle, SWIPE_PX, SWIPE_VELOCITY } from '@/components/nav/AskHandle';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { AskConversation, type AskConversationHandle } from '@/components/chat/ask/AskConversation';
import { ChatHeader, ContextPill } from '@/components/chat/kit/ChatHeader';
import { SECTION_LABEL, sectionOf } from '@/lib/askFilter';
import { useSession } from '@/lib/auth';
import { isCommunityStream, saveHandoff } from '@/lib/askHandoff';
import { primaryTabOf } from '@/components/nav/navModel';

/** Right-hand Ask Caravan rail (Dec 17, 2026, Raj): Feed, Discover, Messages and Account, on screens 1280px and wider. */
export const railPage = (path: string) => { const t = primaryTabOf(path); return t === 'feed' || t === 'discover' || t === 'messages' || t === 'account'; };
function subscribeXl(cb: () => void) { const m = matchMedia('(min-width: 1280px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }
export const useXl = () => useSyncExternalStore(subscribeXl, () => matchMedia('(min-width: 1280px)').matches, () => false);
/** The page leaves the rail's column free: 20vw, which is the rail (20vw minus the screen padding) plus that padding. */
export const ASK_RAIL_ROOM = 'xl:pr-[20vw]';

function subscribeLg(cb: () => void) { const m = matchMedia('(min-width: 1024px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }
export const useLg = () => useSyncExternalStore(subscribeLg, () => matchMedia('(min-width: 1024px)').matches, () => false);

/** Ask AI belongs to every page except Community (/, where the page is the conversation), /chat, Sign in and Sign up. */
export const askPage = (path: string) => path === '/' || path.startsWith('/chat') || path.startsWith('/askcaravan') || path.startsWith('/signin') || path.startsWith('/signup');

/** Room the page leaves at the bottom while the drawer is open, so its last lines can scroll up above it (on phones the
 *  drawer sits above the tab bar, so that room is added too). */
export const ASK_DRAWER_ROOM = 'pb-[calc(clamp(280px,34vh,45vh)+5.75rem+env(safe-area-inset-bottom))] lg:pb-[calc(clamp(280px,34vh,45vh)+1rem)]';

/** The keyboard opens by itself only where there's a mouse or trackpad; on touch screens the box waits for a tap. */
const finePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;

/** Keeps --kb (keyboard height) current while the drawer is open, so it rides above the phone keyboard. */
function KeyboardInset() { useKeyboardInset(); return null; }

/**
 * Ask Caravan drawer (Dec 16, 2026, Raj): the persistent Ask bar opens it over the bottom third of the screen (34vh,
 * 280px to 45vh), on phones and computers alike; the expand button grows it to most of the screen. It holds the page-aware
 * conversation (AskConversation: filters the page you're on, closest-first, answers questions). It doesn't block the page: no backdrop, no scroll lock, no focus trap, and
 * the page adds matching bottom padding (ASK_DRAWER_ROOM) so everything above stays readable and scrollable. Fixed
 * header, the conversation scrolls inside, the input stays pinned at the bottom. Escape or × closes it and focus goes
 * back to the button that opened it.
 */
export function AskPanel({ open, initial, onOpen, onClose }: { open: boolean; /** sent as soon as the drawer opens (typed in the Ask bar) */ initial?: string; onOpen: (q?: string) => void; onClose: () => void }) {
  const path = usePathname() || '/';
  const panel = useRef<HTMLElement>(null), opener = useRef<HTMLElement | null>(null), fab = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false), convo = useRef<AskConversationHandle>(null), sentInitial = useRef<string | undefined>(undefined);
  const [big, setBig] = useState(false);
  const lg = useLg(), drag = useDragControls();
  const hidden = askPage(path), section = sectionOf(path);
  const router = useRouter(), session = useSession(), handing = useRef(false);
  const xl = useXl(), rail = xl && railPage(path) && !hidden, railConvo = useRef<AskConversationHandle>(null);
  // With the rail on screen, "Ask Caravan" buttons elsewhere on the page ask in the rail instead of opening the drawer.
  useEffect(() => {
    if (!rail || !open) return;
    const q = initial;
    onClose();
    requestAnimationFrame(() => { if (q) railConvo.current?.send(q); else railConvo.current?.focus(); });
  }, [rail, open, initial, onClose]);
  /** On Feed, a question asked in the rail goes to Welcome Back (lib/askHandoff), like the bar does on smaller screens. */
  const handToWelcome = (q: string) => {
    if (!isCommunityStream(path)) return false;
    if (handing.current) return true;
    handing.current = true;
    const saved = saveHandoff(q);
    router.push(saved && !session ? '/signin/' : '/');
    return true;
  };
  useEffect(() => { handing.current = false; }, [path]);
  /** On the community stream (Feed) the bar hands the question to Welcome Back (/), which sends it at once and keeps the
   *  whole conversation (lib/askHandoff). Signed out, the question waits through Sign in / Sign up. One tap only: a second
   *  tap while the page changes does nothing. Every other page keeps the drawer that filters the page you're on. */
  const openFromBar = (q?: string) => {
    if (!isCommunityStream(path)) { onOpen(q); return; }
    if (handing.current) return;
    handing.current = true;
    const saved = !!q && saveHandoff(q);
    router.push(saved && !session ? '/signin/' : '/');
  };
  useEffect(() => { if (hidden && open) onClose(); }, [hidden, open, onClose]);
  useEffect(() => {
    if (!open) return;
    if (!wasOpen.current) opener.current = document.activeElement as HTMLElement | null;
    wasOpen.current = true;
    const t = requestAnimationFrame(() => {
      if (initial && sentInitial.current !== initial) { sentInitial.current = initial; convo.current?.send(initial); }
      // Typed in the bar, or a mouse/trackpad: straight into the box. A tap or swipe on a phone focuses the drawer itself,
      // so the keyboard doesn't cover it until the member taps the box.
      if (initial || finePointer()) panel.current?.querySelector<HTMLElement>('textarea')?.focus({ preventScroll: true });
      else panel.current?.focus({ preventScroll: true });
    });
    // Escape closes the drawer from inside it or from the page behind it (not from another dialog's field).
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const at = document.activeElement, other = at?.closest('[role="dialog"]');
      if (other && other !== panel.current) return;
      e.stopPropagation(); onClose();
    };
    document.addEventListener('keydown', key, true);
    return () => { cancelAnimationFrame(t); document.removeEventListener('keydown', key, true); };
  }, [open, onClose, initial]);
  useEffect(() => { if (!open) { sentInitial.current = undefined; setBig(false); } }, [open]);
  // After closing (Escape or ×), focus goes back to whatever opened the panel. The Ask Caravan button is
  // unmounted while the panel is open, so when it was the opener, the freshly mounted button takes the focus instead.
  useEffect(() => {
    if (open || !wasOpen.current) return;
    wasOpen.current = false;
    const o = opener.current; opener.current = null;
    const t = requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body && !panel.current?.contains(document.activeElement)) return; // user already moved on (e.g. a link)
      const target = o && document.contains(o) ? o : fab.current;
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(t);
  }, [open]);
  if (hidden) return null;
  if (rail) return (
    <aside aria-labelledby="ask-rail-title"
      className="glass-float fixed bottom-4 right-[var(--screen-padding-x)] top-4 z-30 flex w-[calc(20vw-var(--screen-padding-x))] flex-col overflow-hidden rounded-[24px] border border-white/15">
      <ChatHeader title="Ask Caravan" titleId="ask-rail-title" icon={<Sparkles size={18} aria-hidden className="shrink-0 text-brand" />} />
      {section !== 'other' && <p className="px-4 text-[13px] text-ink-faint">Filters {SECTION_LABEL[section]} as you ask.</p>}
      <div className="flex min-h-0 flex-1 flex-col px-3 pb-3 pt-1">
        <AskConversation ref={railConvo} intercept={handToWelcome} />
      </div>
    </aside>
  );
  return (
    <>
      <AnimatePresence>
        {!open && (lg ? <AskBar key="bar" ref={fab} onOpen={openFromBar} /> : <AskHandle key="handle" ref={fab} onOpen={() => openFromBar()} />)}
      </AnimatePresence>
      <AnimatePresence>
        {open && (
          <motion.aside key="ask" ref={panel} role="dialog" aria-labelledby="ask-drawer-title" tabIndex={-1}
            initial={{ opacity: 0, y: 48 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 48 }} transition={apple}
            // Swipe (Dec 17, 2026): only the top strip (grabber + header) starts a drag, so the conversation scrolls as
            // usual. Down past SWIPE_PX or fast closes; up expands; anything shorter springs back.
            drag="y" dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.08, bottom: 0.7 }} dragSnapToOrigin
            onDragEnd={(_, i) => {
              if (i.offset.y > SWIPE_PX || i.velocity.y > SWIPE_VELOCITY) onClose();
              else if (i.offset.y < -SWIPE_PX || i.velocity.y < -SWIPE_VELOCITY) setBig(true);
            }}
            style={lg
              ? (big ? { height: 'calc(100dvh - max(3.5rem, env(safe-area-inset-top)))' } : { height: '34vh', minHeight: 280, maxHeight: '45vh' })
              // Phones: above the tab bar (never over it), or above the keyboard while it's up.
              : { bottom: `max(${ABOVE_DOCK}, var(--kb, 0px))`, ...(big ? { height: `calc(100dvh - max(3.5rem, env(safe-area-inset-top)) - max(${ABOVE_DOCK}, var(--kb, 0px)))` } : { height: '34vh', minHeight: 280, maxHeight: `calc(100dvh - max(3.5rem, env(safe-area-inset-top)) - max(${ABOVE_DOCK}, var(--kb, 0px)))` }) }}
            className="glass-float fixed inset-x-2 z-[1000] flex flex-col overflow-hidden rounded-[24px] border border-white/15 shadow-[0_-12px_40px_-16px_rgba(0,0,0,0.6)] transition-[height] duration-200 ease-snap focus:outline-none motion-reduce:transition-none lg:inset-x-0 lg:bottom-0 lg:rounded-b-none lg:border-x-0 lg:border-b-0 lg:pb-[env(safe-area-inset-bottom)]">
            {!lg && <KeyboardInset />}
            <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
              <div onPointerDown={e => drag.start(e)} data-swipe-zone className="cursor-grab touch-none active:cursor-grabbing">
              <span aria-hidden className="mx-auto mt-2 block h-1 w-9 rounded-full bg-white/25" />
              <ChatHeader title="Ask Caravan" titleId="ask-drawer-title" icon={<Sparkles size={18} aria-hidden className="shrink-0 text-brand" />}
                pill={section !== 'other' ? <ContextPill label={`Filtering ${SECTION_LABEL[section]}`}>Filtering {SECTION_LABEL[section]}</ContextPill> : undefined}
                actions={<>
                  <button type="button" onClick={() => setBig(b => !b)} aria-pressed={big} aria-label={big ? 'Make Ask Caravan smaller' : 'Expand Ask Caravan'} className="btn-icon">{big ? <Minimize2 size={18} aria-hidden /> : <Maximize2 size={18} aria-hidden />}</button>
                  <button type="button" onClick={onClose} aria-label="Close Ask Caravan" className="btn-icon"><X size={20} aria-hidden /></button>
                </>} />
              </div>
              <div className="flex min-h-0 flex-1 flex-col px-3 pb-3 pt-1">
                <AskConversation ref={convo} onNavigate={() => setBig(false)} />
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
