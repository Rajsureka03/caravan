'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, MessageCircle, RotateCcw } from 'lucide-react';
import { apple } from '@/components/motion/primitives';
import { ChatComposer, type ChatComposerHandle } from '@/components/chat/kit/ChatComposer';
import { ChatEmptyState } from '@/components/chat/kit/ChatEmptyState';
import { ChatHeader } from '@/components/chat/kit/ChatHeader';
import { JumpToLatest } from '@/components/chat/kit/JumpToLatest';
import { useStickToBottom } from '@/components/chat/kit/useStickToBottom';
import { LinkBtn, PageHeader, SearchField, SignInCard } from '@/components/features/common';
import { ErrorBox, Skeleton } from '@/components/States';
import { useSession } from '@/lib/auth';
import { rpc } from '@/lib/sb';

export interface Convo { friend_id: string; first_name: string | null; last_name: string | null; school: string | null; last_body: string | null; last_at: string | null; last_from_me: boolean; unread: number }
export interface Msg { id: string; from_me: boolean; body: string; created_at: string; read_at: string | null; state?: 'sending' | 'failed' }

const nameOf = (c: Pick<Convo, 'first_name' | 'last_name'>) => [c.first_name, c.last_name?.[0] ? `${c.last_name[0]}.` : ''].filter(Boolean).join(' ') || 'Caravan member';
const initial = (c: Pick<Convo, 'first_name'>) => (c.first_name?.trim()[0] ?? '?').toUpperCase();

/** "now", "5m", "3h", "Tue", "Dec 4": short relative times for the list. */
export function relTime(iso: string | null, now = Date.now()) {
  if (!iso) return '';
  const t = Date.parse(iso), s = (now - t) / 1000;
  if (!Number.isFinite(s)) return '';
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 6 * 86400) return new Date(t).toLocaleDateString(undefined, { weekday: 'short' });
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const dayLabel = (iso: string) => {
  const d = new Date(iso), today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
};

/** Groups consecutive messages from the same side within 5 minutes; inserts a day divider when the day changes. */
export function groupMessages(ms: Msg[]) {
  const out: ({ kind: 'day'; key: string; label: string } | { kind: 'group'; key: string; mine: boolean; items: Msg[] })[] = [];
  let lastDay = '';
  for (const m of ms) {
    const day = new Date(m.created_at).toDateString();
    if (day !== lastDay) { out.push({ kind: 'day', key: `d-${day}`, label: dayLabel(m.created_at) }); lastDay = day; }
    const g = out[out.length - 1];
    if (g && g.kind === 'group' && g.mine === m.from_me && Date.parse(m.created_at) - Date.parse(g.items[g.items.length - 1]!.created_at) < 5 * 60_000) g.items.push(m);
    else out.push({ kind: 'group', key: `g-${m.id}`, mine: m.from_me, items: [m] });
  }
  return out;
}

function Avatar({ c, size = 40 }: { c: Pick<Convo, 'first_name'>; size?: number }) {
  return <span aria-hidden style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-full border border-white/[0.12] bg-white/[0.08] text-[15px] font-semibold text-ink">{initial(c)}</span>;
}

/* ------------------------------------------------------------------ thread */

function Thread({ c, onBack, onChanged }: { c: Convo; onBack: () => void; onChanged: () => void }) {
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [err, setErr] = useState<Error | null>(null);
  const [draft, setDraft] = useState('');
  const composer = useRef<ChatComposerHandle>(null);
  const scroll = useStickToBottom<HTMLDivElement>(msgs?.length ?? 0);
  const first = useRef(true);

  const load = useCallback(async () => {
    try {
      const rows = await rpc<Msg[]>('conversation', { p_with: c.friend_id });
      setErr(null);
      setMsgs(prev => {
        const pending = (prev ?? []).filter(m => m.state); // keep optimistic ones not yet on the server
        return [...rows, ...pending.filter(p => !rows.some(r => r.from_me && r.body === p.body && Math.abs(Date.parse(r.created_at) - Date.parse(p.created_at)) < 60_000))];
      });
      if (rows.some(r => !r.from_me && !r.read_at)) { await rpc('mark_read', { p_with: c.friend_id }).catch(() => {}); onChanged(); }
    } catch (e) { setErr(e instanceof Error ? e : new Error(String(e))); }
  }, [c.friend_id, onChanged]);

  useEffect(() => { setMsgs(null); first.current = true; void load(); const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 5000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (msgs && first.current) { first.current = false; requestAnimationFrame(() => scroll.jump(false)); } }, [msgs]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (body: string, retryId?: string) => {
    const text = body.trim(); if (!text) return;
    const id = retryId ?? `local-${Math.random().toString(36).slice(2)}`;
    const temp: Msg = { id, from_me: true, body: text, created_at: new Date().toISOString(), read_at: null, state: 'sending' };
    setMsgs(ms => retryId ? (ms ?? []).map(m => m.id === id ? temp : m) : [...(ms ?? []), temp]);
    if (!retryId) setDraft('');
    requestAnimationFrame(() => scroll.jump());
    try {
      await rpc('send_message', { p_to: c.friend_id, p_body: text });
      setMsgs(ms => (ms ?? []).filter(m => m.id !== id));
      await load(); onChanged();
    } catch { setMsgs(ms => (ms ?? []).map(m => m.id === id ? { ...m, state: 'failed' } : m)); }
  };

  const groups = useMemo(() => groupMessages(msgs ?? []), [msgs]);
  const lastMine = [...(msgs ?? [])].reverse().find(m => m.from_me && !m.state);

  return (
    <section aria-label={`Conversation with ${nameOf(c)}`} className="flex h-full min-h-0 flex-col">
      <ChatHeader title={nameOf(c)} sub={c.school ?? undefined}
        leading={<button type="button" onClick={onBack} aria-label="Back to conversations" className="btn-icon lg:hidden"><ArrowLeft size={20} aria-hidden /></button>}
        icon={<Avatar c={c} size={32} />} />
      <div className="relative min-h-0 flex-1">
        <div ref={scroll.ref} className="h-full overflow-y-auto overscroll-contain px-3 py-3" aria-live="polite" aria-relevant="additions">
          {err && !msgs ? <ErrorBox error={err} retry={load} /> : !msgs ? <Skeleton rows={3} /> : msgs.length === 0 ? (
            <ChatEmptyState title={`Say hello to ${c.first_name ?? 'them'}`} text="Messages are private between the two of you." />
          ) : (
            <ol className="grid gap-3">
              {groups.map(g => g.kind === 'day' ? (
                <li key={g.key} className="py-1 text-center text-[12px] font-medium text-ink-faint">{g.label}</li>
              ) : (
                <li key={g.key} className={`flex flex-col gap-1 ${g.mine ? 'items-end' : 'items-start'}`}>
                  {g.items.map((m, i) => (
                    <motion.div key={m.id} layout="position" initial={m.state ? { opacity: 0, y: 6 } : false} animate={{ opacity: 1, y: 0 }} transition={apple}
                      className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-[15px] leading-6 [overflow-wrap:anywhere] ${g.mine ? 'bg-white text-black' : 'bg-white/[0.08] text-ink'} ${g.mine && i === g.items.length - 1 ? 'rounded-br-md' : ''} ${!g.mine && i === g.items.length - 1 ? 'rounded-bl-md' : ''} ${m.state === 'sending' ? 'opacity-60' : ''}`}>
                      {m.body}
                    </motion.div>
                  ))}
                  <p className="flex items-center gap-2 px-1 text-[11px] text-ink-faint">
                    <time dateTime={g.items[g.items.length - 1]!.created_at}>{clock(g.items[g.items.length - 1]!.created_at)}</time>
                    {g.items.some(m => m.state === 'failed') && (
                      <button type="button" onClick={() => { const f = g.items.find(m => m.state === 'failed')!; void send(f.body, f.id); }}
                        className="inline-flex min-h-8 items-center gap-1 font-medium text-[#FF8A80] underline underline-offset-2"><RotateCcw size={12} aria-hidden />Not sent · Retry</button>
                    )}
                    {g.items.some(m => m.state === 'sending') && <span>Sending…</span>}
                    {lastMine && g.items.includes(lastMine) && lastMine.read_at && <span>Seen</span>}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
        <JumpToLatest show={scroll.away} unseen={scroll.unseen} onJump={() => scroll.jump()} />
      </div>
      <div className="shrink-0 border-t border-white/[0.08] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <ChatComposer ref={composer} value={draft} onChange={setDraft} onSend={() => void send(draft)} label={`Message ${nameOf(c)}`} placeholder={`Message ${c.first_name ?? ''}`.trim()} />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ list + layout */

/**
 * Messages (Dec 16, 2026): one-to-one conversations with your Caravan connections, using the database's own functions
 * (my_conversations, conversation, send_message, mark_read: each checks the member). Sends show at once and offer Retry
 * if they fail; the open conversation checks for new messages every 5 seconds, the list every 30. "Seen" shows when the
 * other person has read your last message. Group chats, replies and attachments come later.
 */
export function MessagesHub() {
  const session = useSession(), router = useRouter(), path = usePathname() || '/messages/', sp = useSearchParams();
  const [list, setList] = useState<Convo[] | null>(null), [err, setErr] = useState<Error | null>(null), [q, setQ] = useState('');
  const openId = sp.get('with');
  const load = useCallback(async () => {
    if (!session) return;
    try { setList(await rpc<Convo[]>('my_conversations')); setErr(null); } catch (e) { setErr(e instanceof Error ? e : new Error(String(e))); }
  }, [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 30_000); return () => clearInterval(t); }, [load]);
  const open = (id: string | null) => router.replace(id ? `${path}?with=${id}` : path, { scroll: false });
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (list ?? []).filter(c => words.every(w => `${c.first_name ?? ''} ${c.last_name ?? ''} ${c.school ?? ''} ${c.last_body ?? ''}`.toLowerCase().includes(w)));
  const cur = (list ?? []).find(c => c.friend_id === openId) ?? null;
  const unread = (list ?? []).reduce((n, c) => n + c.unread, 0);

  if (!session) return (
    <div className="grid gap-5"><PageHeader title="Messages" intro="Private conversations with the people you’ve connected with on Caravan." /><SignInCard text="Sign in to read and send messages." /></div>
  );

  return (
    <div className="grid gap-4">
      <PageHeader title="Messages" intro={unread ? `${unread} unread` : 'Private conversations with your Caravan connections.'} />
      <div className="glass-card grid h-[calc(100dvh-15rem)] min-h-[420px] overflow-hidden rounded-xl2 lg:grid-cols-[320px_1fr]">
        <section aria-label="Conversations" className={`min-h-0 flex-col border-white/[0.08] lg:flex lg:border-r ${cur ? 'hidden' : 'flex'}`}>
          <div className="shrink-0 p-3"><SearchField value={q} onChange={setQ} label="Search conversations" placeholder="Search conversations" /></div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {err && !list ? <div className="p-3"><ErrorBox error={err} retry={load} /></div> : !list ? <div className="p-3"><Skeleton rows={4} /></div> : shown.length === 0 ? (
              <div className="p-3"><ChatEmptyState title={list.length ? 'No conversations match' : 'No conversations yet'}
                text={list.length ? undefined : 'Connect with someone on People, then message them here.'}
                action={list.length ? <LinkBtn onClick={() => setQ('')}>Clear search</LinkBtn> : <Link href="/people/" className="btn-secondary h-11 w-fit px-4">Find people</Link>} /></div>
            ) : (
              <ul role="list">
                {shown.map(c => (
                  <li key={c.friend_id}>
                    <button type="button" onClick={() => open(c.friend_id)} aria-current={c.friend_id === openId ? 'true' : undefined}
                      aria-label={`${nameOf(c)}${c.unread ? `, ${c.unread} unread` : ''}`}
                      className="flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors duration-150 hover:bg-white/[0.05] focus-visible:bg-white/[0.06] focus-visible:outline-none aria-[current=true]:bg-white/[0.08]">
                      <Avatar c={c} />
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <span className="flex items-baseline gap-2">
                          <span className={`truncate text-[15px] text-ink ${c.unread ? 'font-semibold' : 'font-medium'}`}>{nameOf(c)}</span>
                          <span className="ml-auto shrink-0 text-[12px] tabular-nums text-ink-faint">{relTime(c.last_at)}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className={`truncate text-[13px] ${c.unread ? 'text-ink' : 'text-ink-faint'}`}>{c.last_body ? `${c.last_from_me ? 'You: ' : ''}${c.last_body}` : 'No messages yet'}</span>
                          {c.unread > 0 && <span className="ml-auto grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-white px-1.5 text-[11px] font-semibold tabular-nums text-black">{c.unread}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
        <AnimatePresence mode="wait" initial={false}>
          {cur ? (
            <motion.div key={cur.friend_id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="min-h-0">
              <Thread c={cur} onBack={() => open(null)} onChanged={load} />
            </motion.div>
          ) : (
            <div key="none" className="hidden place-items-center p-6 text-center lg:grid">
              <p className="grid justify-items-center gap-2 text-[14px] text-ink-soft"><MessageCircle size={28} aria-hidden className="text-ink-faint" />Choose a conversation to read it.</p>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
