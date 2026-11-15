/**
 * Caravan "Active now" Messages drawer: React 18 + Tailwind 3 reference (Nov 8, 2026).
 * The live prototype implements the same behaviour in caravan-chat.js (plain JS, no Tailwind).
 *
 * Structure
 *   <MessagesButton>  header trigger: unread badge + green "someone is online" dot
 *   <MessagesDrawer>  slide-over dialog (focus trap, Esc, click-outside, Alt+M, restores focus)
 *     <ListView>      title, Online now / All messages toggle, search ("/" focuses), Active now strip, rows
 *     <ChatView>      header (back, avatar, live status, View profile), stream, typing dots, offline banner, composer
 *
 * Data comes from a `useMessaging()` hook you implement against your backend. The Supabase version is sketched at
 * the bottom: Realtime presence for who's online, broadcast for typing, RPCs for messages.
 * Accent colour: CSS variable --accent (the student's school colour, or Caravan coral #F97316).
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

// ---------- types ----------
export type PresenceState = 'online' | 'idle' | 'offline';
export interface Presence { state: PresenceState; page?: string; at?: number }
export interface Person { id: string; name: string; school?: string; role?: string }
export interface Conversation { personId: string; lastBody: string; lastAt: string; lastFromMe: boolean; unread: number }
export interface Message { id: string; fromMe: boolean; body: string; createdAt: string; readAt?: string | null; pending?: boolean; failed?: boolean }

export interface Messaging {
  loading: boolean;
  error?: string;
  people: Person[];
  conversations: Conversation[];
  presence: Record<string, Presence>;
  typing: Record<string, boolean>;
  messages: (personId: string) => Message[];
  open: (personId: string) => void;            // join typing channel, load + mark read
  send: (personId: string, body: string) => Promise<void>;
  setTyping: (personId: string, on: boolean) => void;
}

// ---------- helpers ----------
const ago = (t?: number | string) => {
  if (!t) return '';
  const m = (Date.now() - (typeof t === 'number' ? t : Date.parse(t))) / 6e4;
  if (m < 1) return 'just now';
  if (m < 60) return `${Math.floor(m)}m ago`;
  if (m < 1440) return `${Math.floor(m / 60)}h ago`;
  return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
};
export const statusText = (p: Presence = { state: 'offline' }, long = true) =>
  p.state === 'online' ? (long && p.page ? `Online · Viewing ${p.page}` : 'Online')
    : p.state === 'idle' ? `Idle · active ${ago(p.at)}`
    : p.at ? `Offline · last seen ${ago(p.at)}` : 'Offline';
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
const hue = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

// ---------- atoms ----------
function Avatar({ person, presence, size = 'md' }: { person: Person; presence?: Presence; size?: 'md' | 'lg' }) {
  const s = size === 'lg' ? 'h-12 w-12 text-base' : 'h-11 w-11 text-sm';
  return (
    <span aria-hidden className={cx('relative grid shrink-0 place-items-center rounded-full font-bold text-white', s,
      presence?.state === 'online' && size === 'lg' && 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-[#07090E]')}
      style={{ background: `hsl(${hue(person.id)} 45% 30%)` }}>
      {initials(person.name)}
      {presence && presence.state !== 'offline' && (
        <span className={cx('absolute -bottom-px -right-px h-3.5 w-3.5 rounded-full border-[2.5px] border-[#07090E]',
          presence.state === 'online' ? 'bg-emerald-400' : 'bg-amber-400')}>
          {presence.state === 'online' && <span className="absolute inset-[-2.5px] animate-ping rounded-full border-2 border-emerald-400 motion-reduce:hidden" />}
        </span>
      )}
    </span>
  );
}

function Zero({ icon, title, children, action }: { icon?: ReactNode; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-4 my-7 flex flex-col items-center gap-2 text-center text-sm leading-relaxed text-gray-400">
      {icon}<b className="text-[15px] text-gray-100">{title}</b><span>{children}</span>{action}
    </div>
  );
}

function Skeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-hidden className="flex flex-col gap-3.5 px-4 py-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <span className="h-11 w-11 animate-pulse rounded-full bg-gray-800" />
          <span className="flex flex-1 flex-col gap-1.5"><i className="h-2.5 animate-pulse rounded bg-gray-800" /><i className="h-2.5 w-3/5 animate-pulse rounded bg-gray-800" /></span>
        </div>
      ))}
    </div>
  );
}

// ---------- header trigger ----------
export function MessagesButton({ unread, anyoneOnline, open, onToggle }: { unread: number; anyoneOnline: boolean; open: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-haspopup="dialog" aria-expanded={open} title="Messages (Alt + M)"
      aria-label={`Messages${unread ? `, ${unread} unread` : ''}${anyoneOnline ? ', people online' : ''}`}
      className="relative inline-flex h-10 w-10 items-center justify-center gap-2 rounded-xl border border-gray-700 bg-gray-900 text-gray-100 transition duration-150 ease-out hover:bg-gray-800 active:translate-y-px 2xl:w-auto 2xl:px-3">
      <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 5h16v11H9l-5 4z" /></svg>
      <span className="hidden text-sm font-semibold 2xl:inline">Messages</span>
      {unread > 0 && <b className="absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-[#07090E] bg-[color:var(--accent)] px-1 text-[11px] text-[#07090E]">{unread > 99 ? '99+' : unread}</b>}
      {anyoneOnline && <span className="absolute bottom-1.5 left-1.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#07090E]" />}
    </button>
  );
}

// ---------- drawer ----------
type View = { kind: 'list' } | { kind: 'chat'; personId: string };

export function MessagesDrawer({ open, onClose, m, onViewProfile, initial }: {
  open: boolean; onClose: () => void; m: Messaging; onViewProfile: (id: string) => void; initial?: View;
}) {
  const [view, setView] = useState<View>(initial ?? { kind: 'list' });
  const [dir, setDir] = useState<'push' | 'pop'>('push');
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => { if (initial) setView(initial); }, [initial]);
  // Remember where focus was, lock page scroll, give focus back on close.
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement;
    const html = document.documentElement; const prev = html.style.overflow; html.style.overflow = 'hidden';
    return () => { html.style.overflow = prev; opener.current?.focus?.({ preventScroll: true }); };
  }, [open]);

  const go = (v: View) => { setDir(v.kind === 'chat' ? 'push' : 'pop'); setView(v); if (v.kind === 'chat') m.open(v.personId); };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    if (e.altKey && e.key === 'ArrowLeft' && view.kind === 'chat') { e.preventDefault(); go({ kind: 'list' }); return; }
    const t = e.target as HTMLElement;
    if (e.key === '/' && view.kind === 'list' && !/INPUT|TEXTAREA/.test(t.tagName)) { e.preventDefault(); panel.current?.querySelector<HTMLInputElement>('#msg-search')?.focus(); return; }
    if (e.key !== 'Tab' || !panel.current) return;   // focus trap
    const f = [...panel.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([type=file]),textarea')].filter((n) => n.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1)!.focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0]!.focus(); }
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" onKeyDown={onKeyDown}>
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] motion-safe:animate-[fade_.2s_ease-out]" onClick={onClose} aria-hidden />
      <aside ref={panel} role="dialog" aria-modal="true" aria-labelledby="msg-h"
        className="absolute inset-y-0 right-0 flex w-full max-w-[440px] flex-col overflow-hidden border-l border-gray-800 bg-[#07090E] text-gray-100 shadow-2xl motion-safe:animate-[slideIn_.26s_cubic-bezier(.2,.9,.3,1)]">
        <div key={view.kind === 'chat' ? view.personId : 'list'}
          className={cx('flex min-h-0 flex-1 flex-col', dir === 'push' ? 'motion-safe:animate-[push_.22s_ease-out]' : 'motion-safe:animate-[pop_.22s_ease-out]')}>
          {view.kind === 'list'
            ? <ListView m={m} onClose={onClose} onOpen={(id) => go({ kind: 'chat', personId: id })} />
            : <ChatView m={m} personId={view.personId} onBack={() => go({ kind: 'list' })} onViewProfile={() => { onClose(); onViewProfile(view.personId); }} />}
        </div>
      </aside>
    </div>
  );
}
/* tailwind.config.js -> theme.extend.keyframes:
   fade: { from: { opacity: 0 } }, slideIn: { from: { transform: 'translateX(104%)' } },
   push: { from: { transform: 'translateX(24px)', opacity: 0 } }, pop: { from: { transform: 'translateX(-24px)', opacity: 0 } } */

// ---------- list view ----------
function ListView({ m, onClose, onOpen }: { m: Messaging; onClose: () => void; onOpen: (id: string) => void }) {
  const [filter, setFilter] = useState<'online' | 'all'>('online');
  const [q, setQ] = useState('');
  const firstBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => { firstBtn.current?.focus(); }, []);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return m.people
      .filter((p) => !needle || `${p.name} ${p.school ?? ''} ${p.role ?? ''}`.toLowerCase().includes(needle))
      .map((p) => ({ p, pr: m.presence[p.id] ?? { state: 'offline' as const }, cv: m.conversations.find((c) => c.personId === p.id) }));
  }, [m.people, m.presence, m.conversations, q]);
  const active = rows.filter((r) => r.pr.state !== 'offline').sort((a, b) => Number(a.pr.state !== 'online') - Number(b.pr.state !== 'online') || a.p.name.localeCompare(b.p.name));
  const onlineCount = active.filter((r) => r.pr.state === 'online').length;
  const shown = filter === 'online' ? active : rows.filter((r) => r.cv).sort((a, b) => b.cv!.lastAt.localeCompare(a.cv!.lastAt));

  const stripKeys = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const sib = (e.key === 'ArrowRight' ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling) as HTMLElement | null;
    sib?.focus();
  };

  return (
    <>
      <div className="flex items-center justify-between px-4 pb-2.5 pt-4">
        <h2 id="msg-h" className="text-xl font-semibold text-white">Messages</h2>
        <button type="button" onClick={onClose} className="h-9 rounded-lg border border-gray-700 px-3 text-sm font-semibold hover:bg-gray-800">Close</button>
      </div>
      <div role="group" aria-label="Show" className="mx-4 grid grid-cols-2 gap-1 rounded-xl bg-gray-900 p-1">
        {(['online', 'all'] as const).map((f, i) => (
          <button key={f} ref={i === 0 ? firstBtn : undefined} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={cx('h-9 rounded-lg text-[13.5px] font-semibold transition-colors duration-150', filter === f ? 'bg-gray-800 text-white shadow' : 'text-gray-400 hover:text-gray-200')}>
            {f === 'online' ? `Online now${onlineCount ? ` (${onlineCount})` : ''}` : 'All messages'}
          </button>
        ))}
      </div>
      <label className="mx-4 mb-1 mt-2.5 flex h-10 items-center gap-2 rounded-xl border border-gray-700 bg-gray-900 px-3 text-gray-400 focus-within:border-[color:var(--accent)]">
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} aria-hidden><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4-4" /></svg>
        <input id="msg-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, school or role" aria-label="Search people"
          className="min-w-0 flex-1 bg-transparent text-sm text-gray-100 outline-none placeholder:text-gray-500" />
      </label>

      {m.loading ? <Skeleton /> : (
        <>
          {active.length > 0 && (
            <div className="pb-1 pt-2.5">
              <span className="block px-4 pb-2 text-xs font-bold uppercase tracking-wider text-gray-400">Active now · {onlineCount} online</span>
              <div role="list" aria-label="Active now" className="flex gap-1.5 overflow-x-auto px-3 pb-1.5 [scrollbar-width:none]">
                {active.slice(0, 16).map(({ p, pr }) => (
                  <button key={p.id} role="listitem" type="button" onClick={() => onOpen(p.id)} onKeyDown={stripKeys}
                    aria-label={`Message ${p.name}, ${statusText(pr)}`} title={`${p.name} · ${statusText(pr)}`}
                    className="flex w-16 shrink-0 flex-col items-center gap-1.5 rounded-xl py-1 text-xs font-medium text-gray-300 transition-transform duration-150 hover:-translate-y-0.5">
                    <Avatar person={p} presence={pr} size="lg" />
                    <span className="max-w-[60px] truncate">{p.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div role="list" aria-label={filter === 'online' ? 'Online now' : 'All messages'} className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-4 pt-1">
            {shown.map(({ p, pr, cv }) => (
              <button key={p.id} role="listitem" type="button" onClick={() => onOpen(p.id)}
                aria-label={`${p.name}, ${statusText(pr)}${cv?.unread ? `, ${cv.unread} unread` : ''}`}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors duration-150 hover:bg-gray-800/70">
                <Avatar person={p} presence={pr} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-baseline justify-between gap-2"><b className="truncate text-[15px] font-semibold text-white">{p.name}</b>{cv && <span className="shrink-0 text-xs text-gray-500">{ago(cv.lastAt)}</span>}</span>
                  <span className={cx('truncate text-[12.5px]', pr.state === 'online' ? 'text-emerald-400' : pr.state === 'idle' ? 'text-amber-400' : 'text-gray-400')}>{statusText(pr)}{p.school ? ` · ${p.school}` : ''}</span>
                  {cv && <span className={cx('truncate text-[13.5px]', cv.unread ? 'font-semibold text-white' : 'text-gray-400')}>{cv.lastFromMe ? 'You: ' : ''}{cv.lastBody}</span>}
                </span>
                {!!cv?.unread && <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-[color:var(--accent)] px-1.5 text-xs font-bold text-[#07090E]">{cv.unread}</span>}
              </button>
            ))}
            {!shown.length && (
              !m.people.length ? <Zero title="No one to message yet">Connect with students on Community, then chat with them here.</Zero>
                : q ? <Zero title={`No one matches “${q}”`}>Try a different name or school.</Zero>
                : filter === 'online' ? <Zero title="No one’s online right now">You’ll see classmates here the moment they open Caravan. You can still message anyone from All messages.</Zero>
                : <Zero title="No messages yet">Pick someone from Active now to say hello.</Zero>
            )}
          </div>
          {m.error && <div role="alert" className="mx-3 my-1.5 rounded-lg bg-red-400/15 px-3 py-2 text-sm">{m.error}</div>}
        </>
      )}
    </>
  );
}

// ---------- chat view ----------
const EMOJI = ['👋', '😊', '😂', '🙌', '👍', '🙏', '🎉', '❤️', '🔥', '😅', '🤔', '👀', '📚', '☕', '✈️', '🎓'];

function ChatView({ m, personId, onBack, onViewProfile }: { m: Messaging; personId: string; onBack: () => void; onViewProfile: () => void }) {
  const person = m.people.find((p) => p.id === personId) ?? { id: personId, name: 'Student' };
  const pr = m.presence[personId] ?? { state: 'offline' as const };
  const msgs = m.messages(personId);
  const typing = !!m.typing[personId];
  const [draft, setDraft] = useState('');
  const [emoji, setEmoji] = useState(false);
  const [banner, setBanner] = useState('');
  const ta = useRef<HTMLTextAreaElement>(null);
  const stream = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLDivElement>(null);
  const prevState = useRef(pr.state);
  const first = person.name.split(' ')[0];

  useEffect(() => { ta.current?.focus(); }, [personId]);
  // Keep the newest message in view (only when already near the bottom, so reading history isn't interrupted).
  useEffect(() => { const s = stream.current; if (s && s.scrollHeight - s.scrollTop - s.clientHeight < 120) s.scrollTop = s.scrollHeight; }, [msgs.length, typing]);
  // Edge case: the other person goes offline (or comes back) while the chat is open.
  useEffect(() => {
    if (prevState.current !== 'offline' && pr.state === 'offline') { setBanner(`${first} went offline. They’ll see your messages next time they open Caravan.`); say(`${first} went offline`); }
    if (prevState.current === 'offline' && pr.state !== 'offline') { setBanner(''); say(`${first} is online`); }
    prevState.current = pr.state;
  }, [pr.state, first]);
  const say = (t: string) => { if (live.current) { live.current.textContent = ''; setTimeout(() => { live.current && (live.current.textContent = t); }, 30); } };

  const grow = () => { const t = ta.current; if (t) { t.style.height = '40px'; t.style.height = `${Math.min(t.scrollHeight, 140)}px`; } };
  const insert = (text: string, caretBack = 0) => {
    const t = ta.current!; const at = t.selectionStart ?? draft.length;
    const next = draft.slice(0, at) + text + draft.slice(at); setDraft(next);
    requestAnimationFrame(() => { t.focus(); const p = at + text.length - caretBack; t.setSelectionRange(p, p); grow(); });
  };
  const submit = async () => {
    const body = draft.trim(); if (!body) return;
    setDraft(''); m.setTyping(personId, false); requestAnimationFrame(grow);
    await m.send(personId, body);   // optimistic: the hook appends {pending:true} and flips to sent/failed
  };

  return (
    <>
      <div className="flex items-center gap-2.5 border-b border-gray-800 px-3 pb-2.5 pt-3">
        <button type="button" onClick={onBack} aria-label="Back to all messages" title="Back (Alt + ←)" className="grid h-10 w-10 place-items-center rounded-lg hover:bg-gray-800">
          <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} aria-hidden><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <Avatar person={person} presence={pr} />
        <span className="flex min-w-0 flex-1 flex-col">
          <b id="msg-h" className="truncate text-base font-semibold text-white">{person.name}</b>
          <span className={cx('truncate text-[12.5px]', pr.state === 'online' ? 'text-emerald-400' : pr.state === 'idle' ? 'text-amber-400' : 'text-gray-400')}>{typing ? 'typing…' : statusText(pr)}</span>
        </span>
        <button type="button" onClick={onViewProfile} className="h-8 rounded-lg border border-gray-700 px-3 text-[12.5px] font-semibold hover:bg-gray-800">View profile</button>
      </div>
      {banner && <div role="status" className="mx-3 mt-2 rounded-lg border border-amber-400/40 bg-amber-400/15 px-3 py-2 text-sm">{banner}</div>}

      <div ref={stream} role="log" aria-label={`Conversation with ${person.name}`} className="flex flex-1 flex-col gap-1.5 overflow-y-auto p-3">
        {!msgs.length && <Zero title={`Say hello to ${first}`}>{pr.state === 'online' ? `${first} is online now${pr.page ? `, on ${pr.page}` : ''}.` : 'They’ll see your message next time they open Caravan.'}</Zero>}
        {msgs.map((x) => (
          <div key={x.id} className={cx('max-w-[82%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-[14.5px] leading-snug motion-safe:animate-[push_.18s_ease-out]',
            x.fromMe ? 'self-end rounded-br-md bg-[color:var(--accent)] text-[#07090E]' : 'self-start rounded-bl-md border border-gray-800 bg-gray-900',
            x.pending && 'opacity-60', x.failed && 'ring-2 ring-red-400')}>
            <RichText body={x.body} />
          </div>
        ))}
        {msgs.length > 0 && (() => { const l = msgs.at(-1)!; return (
          <span className={cx('text-[11.5px] text-gray-500', l.fromMe && 'self-end')}>
            {new Date(l.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}{l.fromMe ? (l.failed ? ' · Not sent, tap to retry' : l.pending ? ' · Sending…' : l.readAt ? ' · Seen' : ' · Sent') : ''}
          </span>); })()}
        {typing && (
          <div className="flex gap-1 self-start rounded-2xl border border-gray-800 bg-gray-900 px-3.5 py-3" aria-label={`${first} is typing`}>
            {[0, 150, 300].map((d) => <i key={d} className="h-[7px] w-[7px] animate-bounce rounded-full bg-gray-500 motion-reduce:animate-none" style={{ animationDelay: `${d}ms` }} />)}
          </div>
        )}
      </div>

      <form className="border-t border-gray-800 px-2.5 pb-2.5 pt-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {emoji && (
          <div role="group" aria-label="Emoji" className="mb-1.5 grid grid-cols-8 gap-0.5 rounded-xl border border-gray-800 bg-gray-900 p-1.5">
            {EMOJI.map((x) => <button key={x} type="button" aria-label={`Insert ${x}`} onClick={() => { insert(x); setEmoji(false); }} className="h-9 rounded-lg text-xl hover:bg-gray-800">{x}</button>)}
          </div>
        )}
        <div className="flex items-end gap-1">
          <ToolBtn label="Add emoji" expanded={emoji} onClick={() => setEmoji((v) => !v)} d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2M9 9.8h.01M15 9.8h.01" circle />
          <ToolBtn label="Send a photo" onClick={() => {/* open file picker -> upload to storage -> send image message */}} d="M3.5 5h17v14h-17zM20.5 16l-5-5-8 8" />
          <ToolBtn label="Insert a code block" onClick={() => insert('```\n\n```', 4)} d="M9 8l-4 4 4 4M15 8l4 4-4 4" />
          <textarea ref={ta} rows={1} maxLength={2000} value={draft} aria-label={`Message ${person.name}`} placeholder={`Message ${first}…`}
            onChange={(e) => { setDraft(e.target.value); grow(); m.setTyping(personId, !!e.target.value.trim()); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } if (e.key === 'Escape' && emoji) { e.stopPropagation(); setEmoji(false); } }}
            className="h-10 max-h-[140px] min-w-0 flex-1 resize-none rounded-xl border border-gray-700 bg-gray-900 px-3 py-[9px] text-[15px] leading-snug outline-none focus:border-[color:var(--accent)]" />
          <button type="submit" aria-label="Send" disabled={!draft.trim()} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[color:var(--accent)] text-[#07090E] transition active:translate-y-px disabled:opacity-50">
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><path d="M5 12h13M13 6l6 6-6 6" /></svg>
          </button>
        </div>
      </form>
      <div ref={live} aria-live="polite" className="sr-only" />
    </>
  );
}

function ToolBtn({ label, onClick, d, circle, expanded }: { label: string; onClick: () => void; d: string; circle?: boolean; expanded?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} aria-expanded={expanded} onClick={onClick} className="grid h-10 w-9 shrink-0 place-items-center rounded-lg text-gray-300 hover:bg-gray-800">
      <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{circle && <circle cx="12" cy="12" r="8.5" />}<path d={d} /></svg>
    </button>
  );
}

/** Text, https links and ``` code ``` blocks as React nodes. Never dangerouslySetInnerHTML. */
function RichText({ body }: { body: string }) {
  return (
    <>
      {body.split(/(```[\s\S]*?```)/).map((part, i) => /^```[\s\S]*```$/.test(part)
        ? <pre key={i} className="my-1.5 overflow-x-auto rounded-lg bg-black/30 px-2.5 py-2 font-mono text-[12.5px]"><code>{part.replace(/^```\w*\n?/, '').replace(/```$/, '')}</code></pre>
        : part.split(/(https:\/\/[^\s<>"]+)/).map((seg, j) => j % 2
          ? <a key={`${i}-${j}`} href={seg} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{seg.length > 48 ? `${seg.slice(0, 46)}…` : seg}</a>
          : seg.split(/(`[^`\n]+`)/).map((s, k) => k % 2 ? <code key={`${i}-${j}-${k}`} className="rounded bg-black/20 px-1 font-mono text-[12.5px]">{s.slice(1, -1)}</code> : s)))}
    </>
  );
}

/* ---------- useMessaging() with Supabase (sketch) ----------
   Presence (who's online, idle, which page). No table needed:
     const ch = supabase.channel('caravan-presence', { config: { presence: { key: me.id } } });
     ch.on('presence', { event: 'sync' }, () => setPresence(fromState(ch.presenceState())))
       .subscribe((s) => s === 'SUBSCRIBED' && ch.track({ state: 'online', page, at: Date.now() }));
     - idle: after 2 minutes with no pointer/key/scroll, or document.hidden -> ch.track({ state: 'idle', ... })
     - page: re-track when the route changes ("Viewing Feed")
     - offline: the key drops out of presenceState (tab closed, network lost). Remember the time as "last seen".
     - privacy: only show presence for accepted connections; add a "Show me as offline" setting that skips track().
   Typing: per-pair broadcast channel `dm:${[a, b].sort().join(':')}`, send { from, on } at most every 2.5 s while typing,
     { on: false } on send/blur; the receiver auto-clears after 5 s (covers a sender who closed the tab mid-word).
   Messages: send_message / conversation / mark_read RPCs (friends only, RLS-checked), plus a postgres_changes
     subscription on messages where recipient = me so new messages arrive without polling.
   Edge cases:
     - Send while offline (navigator.onLine false or RPC error): keep the bubble with failed:true, "Not sent, tap to retry".
     - Recipient goes offline mid-chat: banner + aria-live announcement (handled in ChatView above); the message still sends.
     - Reconnect: on SUBSCRIBED after CHANNEL_ERROR/TIMED_OUT, re-track presence and refetch the open conversation.
     - Several tabs: presence key is the user id, so pick the "most online" meta (online beats idle).
     - Blocked / not connected: the RPC raises not_friends; show "You can only message students you’re connected with."
*/
