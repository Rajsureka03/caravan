'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Check, CornerUpLeft, ImagePlus, MessageCircle, RotateCcw, Users, X } from 'lucide-react';
import { apple } from '@/components/motion/primitives';
import { ChatComposer, type ChatComposerHandle } from '@/components/chat/kit/ChatComposer';
import { ChatEmptyState } from '@/components/chat/kit/ChatEmptyState';
import { ChatHeader } from '@/components/chat/kit/ChatHeader';
import { JumpToLatest } from '@/components/chat/kit/JumpToLatest';
import { useStickToBottom } from '@/components/chat/kit/useStickToBottom';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { LinkBtn, PageHeader, SearchField, SignInCard } from '@/components/features/common';
import { ErrorBox, Skeleton } from '@/components/States';
import { useSession } from '@/lib/auth';
import { missingFn, rpc, sayError, shrinkPhoto, signedUrl, uploadPrivate } from '@/lib/sb';
import { useListMotion } from '@/components/motion/useListMotion';
import { useShell } from '@/components/shell/Shell';

export interface Convo { friend_id: string; first_name: string | null; last_name: string | null; school: string | null; last_body: string | null; last_at: string | null; last_from_me: boolean; unread: number }
export interface Group { group_id: string; name: string; members: number; last_body: string | null; last_at: string | null; last_from_me: boolean | null; last_sender: string | null; unread: number }
export interface Attachment { path: string; mime?: string; w?: number; h?: number }
interface Job { text: string; replyId?: string; blob?: Blob; w?: number; h?: number; path?: string }
export interface Msg {
  id: string; from_me: boolean; body: string; created_at: string; read_at?: string | null; state?: 'sending' | 'failed';
  kind?: 'text' | 'photo' | 'system' | string; sender_id?: string | null; sender_name?: string | null;
  reply_to?: string | null; reply_body?: string | null; reply_from_me?: boolean | null; reply_sender?: string | null;
  attachment?: Attachment | null; local?: string; job?: Job;
}
type Chan = { kind: 'dm'; c: Convo } | { kind: 'group'; g: Group };

/** Which of the Dec 16 database functions exist. Before the migration runs, Messages works exactly as it did (text only). */
const has = { v2: true, groups: true };

const nameOf = (c: Pick<Convo, 'first_name' | 'last_name'>) => [c.first_name, c.last_name?.[0] ? `${c.last_name[0]}.` : ''].filter(Boolean).join(' ') || 'Caravan member';
const initial = (s: string | null | undefined) => (s?.trim()[0] ?? '?').toUpperCase();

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

/**
 * Groups consecutive messages from the same person within 5 minutes; inserts a day divider when the day changes.
 * Group-chat notices ("Priya added Sam") stand on their own line.
 */
export function groupMessages(ms: Msg[]) {
  const out: ({ kind: 'day'; key: string; label: string } | { kind: 'note'; key: string; m: Msg } | { kind: 'group'; key: string; mine: boolean; sender?: string | null; name?: string | null; items: Msg[] })[] = [];
  let lastDay = '';
  for (const m of ms) {
    const day = new Date(m.created_at).toDateString();
    if (day !== lastDay) { out.push({ kind: 'day', key: `d-${day}`, label: dayLabel(m.created_at) }); lastDay = day; }
    if (m.kind === 'system') { out.push({ kind: 'note', key: `n-${m.id}`, m }); continue; }
    const g = out[out.length - 1];
    if (g && g.kind === 'group' && g.mine === m.from_me && g.sender === m.sender_id && Date.parse(m.created_at) - Date.parse(g.items[g.items.length - 1]!.created_at) < 5 * 60_000) g.items.push(m);
    else out.push({ kind: 'group', key: `g-${m.id}`, mine: m.from_me, sender: m.sender_id, name: m.sender_name, items: [m] });
  }
  return out;
}

function Avatar({ name, size = 40, group = false }: { name: string | null | undefined; size?: number; group?: boolean }) {
  return (
    <span aria-hidden style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-full border border-white/[0.12] bg-white/[0.08] text-[15px] font-semibold text-ink">
      {group ? <Users size={Math.round(size * 0.45)} /> : initial(name)}
    </span>
  );
}

/** A private photo: fetched through a short-lived signed link, sized from its stored width and height so nothing jumps. */
function Photo({ att, local, alt }: { att?: Attachment | null; local?: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(local ?? null), [bad, setBad] = useState(false);
  useEffect(() => {
    if (local || !att?.path) return;
    let live = true;
    signedUrl('dm-photos', att.path).then(u => { if (live) setUrl(u); }, () => { if (live) setBad(true); });
    return () => { live = false; };
  }, [att?.path, local]);
  const ratio = att?.w && att?.h ? `${att.w} / ${att.h}` : '4 / 3';
  if (bad) return <p className="rounded-xl bg-white/[0.06] px-3 py-2 text-[13px] text-ink-faint">Photo unavailable</p>;
  return (
    <span className="block w-[min(260px,60vw)] overflow-hidden rounded-xl bg-white/[0.06]" style={{ aspectRatio: ratio }}>
      {url && (
        <a href={url} target="_blank" rel="noreferrer" className="block h-full w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={alt} className="h-full w-full object-cover" />
        </a>
      )}
    </span>
  );
}

/** Reads an image's size and makes it small enough for the 2 MB private bucket. */
async function preparePhoto(file: File) {
  let blob: Blob = await shrinkPhoto(file);
  if (blob.size > 1_900_000) blob = await shrinkPhoto(new File([blob], 'p.jpg', { type: blob.type }), 1200);
  if (blob.size > 2_000_000) throw new Error('too_big');
  const bmp = await createImageBitmap(blob).catch(() => null);
  return { blob, w: bmp?.width ?? 0, h: bmp?.height ?? 0 };
}

/* ------------------------------------------------------------------ sizing */
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const FIT_MIN = 280;   // below this (a phone on its side) the page scrolls instead of squeezing the thread

/**
 * Sizes the conversations card to the space that is really left: from where the card starts down to the room <main> keeps
 * at the bottom (phones: tab bar + Ask Caravan button + safe area; the Ask drawer's height while it's open). A fixed
 * "100dvh minus N rem" guess broke on short phones, where the title wraps and the composer ended up under the tab bar.
 * Re-measured on resize, on keyboard/zoom changes (visualViewport), and whenever anything above the card changes height.
 */
function useFitHeight(ref: React.RefObject<HTMLElement | null>, deps: unknown[]) {
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const main = el.closest('main');
    const fit = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      const room = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0;
      el.style.height = `${Math.max(FIT_MIN, Math.floor(window.innerHeight - top - room))}px`;
    };
    fit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    if (ro && el.parentElement) for (const c of Array.from(el.parentElement.children)) if (c !== el) ro.observe(c);
    window.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('resize', fit);
    return () => { ro?.disconnect(); window.removeEventListener('resize', fit); window.visualViewport?.removeEventListener('resize', fit); };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}

/* ------------------------------------------------------------------ thread */

function Thread({ chan, me, onBack, onChanged, onMembers }: { chan: Chan; me: string; onBack: () => void; onChanged: () => void; onMembers: () => void }) {
  const isGroup = chan.kind === 'group';
  const id = isGroup ? chan.g.group_id : chan.c.friend_id;
  const title = isGroup ? chan.g.name : nameOf(chan.c);
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [err, setErr] = useState<Error | null>(null);
  const [draft, setDraft] = useState('');
  const [reply, setReply] = useState<Msg | null>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; w: number; h: number; url: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [rich, setRich] = useState(isGroup || has.v2);
  const composer = useRef<ChatComposerHandle>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const scroll = useStickToBottom<HTMLDivElement>(msgs?.length ?? 0);
  const first = useRef(true), seenOthers = useRef(-1);

  const load = useCallback(async () => {
    try {
      let rows: Msg[];
      if (isGroup) rows = (await rpc<Msg[] | null>('group_messages', { p_group: id })) ?? [];
      else if (has.v2) {
        try { rows = (await rpc<Msg[] | null>('conversation_v2', { p_with: id })) ?? []; }
        catch (e) { if (!missingFn(e)) throw e; has.v2 = false; setRich(false); rows = (await rpc<Msg[] | null>('conversation', { p_with: id })) ?? []; }
      } else rows = (await rpc<Msg[] | null>('conversation', { p_with: id })) ?? [];
      setErr(null);
      setMsgs(prev => {
        const pending = (prev ?? []).filter(m => m.state); // optimistic ones not yet on the server
        return [...rows, ...pending.filter(p => !rows.some(r => r.from_me && (p.job?.path ? r.attachment?.path === p.job.path : r.body === p.body && !r.attachment) && Math.abs(Date.parse(r.created_at) - Date.parse(p.created_at)) < 60_000))];
      });
      if (isGroup) {
        const others = rows.filter(r => !r.from_me && r.kind !== 'system').length;
        if (others !== seenOthers.current) { seenOthers.current = others; await rpc('mark_group_read', { p_group: id }).catch(() => {}); onChanged(); }
      } else if (rows.some(r => !r.from_me && !r.read_at)) { await rpc('mark_read', { p_with: id }).catch(() => {}); onChanged(); }
    } catch (e) { setErr(e instanceof Error ? e : new Error(String(e))); }
  }, [id, isGroup, onChanged]);

  useEffect(() => {
    setMsgs(null); setReply(null); setPhoto(null); setNote(null); first.current = true; seenOthers.current = -1; void load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 5000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => { if (msgs && first.current) { first.current = false; requestAnimationFrame(() => scroll.jump(false)); } }, [msgs]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (mid: string, job: Job) => {
    try {
      let att: Attachment | null = null;
      if (job.blob) {
        if (!job.path) {
          const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.jpg`;
          job.path = await uploadPrivate('dm-photos', isGroup ? `g/${id}/${me}/${name}` : `${me}/${id}/${name}`, job.blob);
        }
        att = { path: job.path, w: job.w, h: job.h };
      }
      if (isGroup) await rpc('send_group_message', { p_group: id, p_body: job.text, p_reply_to: job.replyId ?? null, p_attachment: att });
      else if (!job.replyId && !att) await rpc('send_message', { p_to: id, p_body: job.text }); // plain text: the original function, unchanged
      else await rpc('send_message_v2', { p_to: id, p_body: job.text, p_reply_to: job.replyId ?? null, p_attachment: att });
      setMsgs(ms => (ms ?? []).filter(m => m.id !== mid));
      await load(); onChanged();
    } catch (e) {
      setMsgs(ms => (ms ?? []).map(m => m.id === mid ? { ...m, state: 'failed', job } : m));
      const why = e instanceof Error && e.message === 'too_big' ? 'That photo is too large. Try a smaller one.' : sayError(e, '');
      if (why) setNote(why);
    }
  };

  const send = () => {
    const text = draft.trim();
    if (!text && !photo) return;
    const mid = `local-${Math.random().toString(36).slice(2)}`;
    const job: Job = { text, replyId: reply?.id, blob: photo?.blob, w: photo?.w, h: photo?.h };
    const temp: Msg = {
      id: mid, from_me: true, body: text, created_at: new Date().toISOString(), read_at: null, state: 'sending', sender_id: me,
      kind: photo ? 'photo' : 'text', local: photo?.url, attachment: photo ? { path: '', w: photo.w, h: photo.h } : null,
      reply_to: reply?.id ?? null, reply_body: reply ? (reply.body || 'Photo') : null, reply_from_me: reply?.from_me ?? null, reply_sender: reply?.sender_name ?? null, job,
    };
    setMsgs(ms => [...(ms ?? []), temp]);
    setDraft(''); setReply(null); setPhoto(null); setNote(null);
    requestAnimationFrame(() => scroll.jump());
    void run(mid, job);
  };
  const retry = (m: Msg) => {
    setMsgs(ms => (ms ?? []).map(x => x.id === m.id ? { ...x, state: 'sending' } : x));
    void run(m.id, m.job ?? { text: m.body });
  };

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setNote(null);
    try { const p = await preparePhoto(f); setPhoto({ ...p, url: URL.createObjectURL(p.blob) }); composer.current?.focus(); }
    catch { setNote('That photo couldn’t be read. Try a JPEG or PNG under 10 MB.'); }
  };

  const groups = useMemo(() => groupMessages(msgs ?? []), [msgs]);
  const lastMine = [...(msgs ?? [])].reverse().find(m => m.from_me && !m.state);
  const quoteWho = (m: Msg) => m.from_me ? 'yourself' : (m.sender_name ?? (chan.kind === 'dm' ? chan.c.first_name : null) ?? 'them');
  const firstName = isGroup ? null : chan.c.first_name;

  return (
    <section aria-label={isGroup ? `Group chat ${title}` : `Conversation with ${title}`} className="flex h-full min-h-0 flex-col">
      <ChatHeader title={title} sub={isGroup ? `${chan.g.members} people` : chan.c.school ?? undefined}
        leading={<button type="button" onClick={onBack} aria-label="Back to conversations" className="btn-icon lg:hidden"><ArrowLeft size={20} aria-hidden /></button>}
        icon={<Avatar name={title} size={32} group={isGroup} />}
        actions={isGroup ? <button type="button" onClick={onMembers} aria-label="People in this group" className="btn-icon"><Users size={18} aria-hidden /></button> : undefined} />
      <div className="relative min-h-0 flex-1">
        <div ref={scroll.ref} className="h-full overflow-y-auto overscroll-contain px-3 py-3" aria-live="polite" aria-relevant="additions">
          {err && !msgs ? <ErrorBox error={err} retry={load} /> : !msgs ? <Skeleton rows={3} /> : msgs.length === 0 ? (
            <ChatEmptyState title={isGroup ? `Say hello to ${title}` : `Say hello to ${firstName ?? 'them'}`} text={isGroup ? 'Only people in this group can read it.' : 'Messages are private between the two of you.'} />
          ) : (
            <ol className="grid gap-3">
              {groups.map(g => g.kind === 'day' ? (
                <li key={g.key} className="py-1 text-center text-[12px] font-medium text-ink-faint">{g.label}</li>
              ) : g.kind === 'note' ? (
                <li key={g.key} className="text-center text-[12px] text-ink-faint">{g.m.from_me ? 'You' : g.m.sender_name ?? 'Someone'} {g.m.body}</li>
              ) : (
                <li key={g.key} className={`flex flex-col gap-1 ${g.mine ? 'items-end' : 'items-start'}`}>
                  {isGroup && !g.mine && <p className="px-1 text-[12px] font-medium text-ink-soft">{g.name ?? 'Caravan member'}</p>}
                  {g.items.map((m, i) => (
                    <motion.div key={m.id} layout="position" initial={m.state ? { opacity: 0, y: 6 } : false} animate={{ opacity: 1, y: 0 }} transition={apple}
                      className={`group/msg flex max-w-[86%] items-center gap-1 ${g.mine ? 'flex-row-reverse' : ''}`}>
                      <div className={`min-w-0 whitespace-pre-wrap rounded-2xl text-[15px] leading-6 [overflow-wrap:anywhere] ${m.attachment && !m.body ? 'p-1' : 'px-3.5 py-2'} ${g.mine ? 'bg-white text-black' : 'bg-white/[0.08] text-ink'} ${g.mine && i === g.items.length - 1 ? 'rounded-br-md' : ''} ${!g.mine && i === g.items.length - 1 ? 'rounded-bl-md' : ''} ${m.state === 'sending' ? 'opacity-60' : ''}`}>
                        {m.reply_to && (
                          <span className={`mb-1.5 block border-l-2 pl-2 text-[13px] leading-5 ${g.mine ? 'border-black/30 text-black/65' : 'border-white/30 text-ink-soft'} ${m.attachment && !m.body ? 'mx-2.5 mt-1.5' : ''}`}>
                            <span className="block font-medium">{m.reply_from_me ? 'You' : m.reply_sender ?? firstName ?? 'Them'}</span>
                            <span className="line-clamp-2">{m.reply_body ?? 'Message no longer available'}</span>
                          </span>
                        )}
                        {m.attachment && <Photo att={m.attachment.path ? m.attachment : null} local={m.local} alt={`Photo from ${m.from_me ? 'you' : m.sender_name ?? firstName ?? 'them'}`} />}
                        {m.body && <span className={m.attachment ? 'mt-1 block px-2.5 pb-1' : ''}>{m.body}</span>}
                      </div>
                      {rich && !m.state && (
                        <button type="button" onClick={() => { setReply(m); composer.current?.focus(); }} aria-label={`Reply to ${quoteWho(m)}: ${(m.body || 'Photo').slice(0, 40)}`}
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-faint opacity-0 transition-opacity duration-150 hover:bg-white/[0.08] hover:text-ink focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white group-hover/msg:opacity-100 [@media(hover:none)]:opacity-60">
                          <CornerUpLeft size={16} aria-hidden />
                        </button>
                      )}
                    </motion.div>
                  ))}
                  <p className="flex items-center gap-2 px-1 text-[11px] text-ink-faint">
                    <time dateTime={g.items[g.items.length - 1]!.created_at}>{clock(g.items[g.items.length - 1]!.created_at)}</time>
                    {g.items.some(m => m.state === 'failed') && (
                      <button type="button" onClick={() => retry(g.items.find(m => m.state === 'failed')!)}
                        className="inline-flex min-h-8 items-center gap-1 font-medium text-[#FF8A80] underline underline-offset-2"><RotateCcw size={12} aria-hidden />Not sent · Retry</button>
                    )}
                    {g.items.some(m => m.state === 'sending') && <span>Sending…</span>}
                    {!isGroup && lastMine && g.items.includes(lastMine) && lastMine.read_at && <span>Seen</span>}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
        <JumpToLatest show={scroll.away} unseen={scroll.unseen} onJump={() => scroll.jump()} />
      </div>
      <div className="shrink-0 border-t border-white/[0.08] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {rich && <input ref={fileIn} type="file" accept="image/*" hidden onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} />}
        <ChatComposer ref={composer} value={draft} onChange={setDraft} onSend={send} ready={!!photo}
          label={isGroup ? `Message ${title}` : `Message ${title}`} placeholder={isGroup ? `Message ${title}` : `Message ${firstName ?? ''}`.trim()}
          leading={rich ? <button type="button" onClick={() => fileIn.current?.click()} aria-label="Add a photo" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft transition-colors duration-150 hover:bg-white/[0.08] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><ImagePlus size={19} aria-hidden /></button> : undefined}
          hint={note ? <span role="alert" className="text-[#FF8A80]">{note}</span> : undefined}
          top={(reply || photo) ? (
            <div className="grid gap-2 px-1">
              {reply && (
                <div className="flex items-center gap-2 rounded-xl bg-white/[0.06] px-3 py-2 text-[13px]">
                  <CornerUpLeft size={14} aria-hidden className="shrink-0 text-ink-faint" />
                  <span className="min-w-0 flex-1 truncate text-ink-soft">Replying to <span className="font-medium text-ink">{reply.from_me ? 'yourself' : reply.sender_name ?? firstName ?? 'them'}</span>: {reply.body || 'Photo'}</span>
                  <button type="button" onClick={() => setReply(null)} aria-label="Cancel reply" className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-white/[0.08]"><X size={14} aria-hidden /></button>
                </div>
              )}
              {photo && (
                <div className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt="Photo to send" className="h-16 w-16 rounded-lg object-cover" />
                  <button type="button" onClick={() => setPhoto(null)} className="inline-flex min-h-9 items-center gap-1 rounded-full px-2 text-[13px] text-ink-soft hover:bg-white/[0.08]"><X size={14} aria-hidden />Remove photo</button>
                </div>
              )}
            </div>
          ) : undefined} />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ group sheets */

interface Friend { id: string; first_name: string | null; last_name: string | null; school: string | null }
interface Member { user_id: string; first_name: string | null; last_name: string | null; school: string | null; role: string; is_me: boolean }

function PersonRow({ name, sub, right }: { name: string; sub?: string | null; right?: ReactNode }) {
  return (
    <span className="flex min-h-12 items-center gap-3">
      <Avatar name={name} size={36} />
      <span className="grid min-w-0 flex-1"><span className="truncate text-[15px] text-ink">{name}</span>{sub && <span className="truncate text-[12px] text-ink-faint">{sub}</span>}</span>
      {right}
    </span>
  );
}

function NewGroupSheet({ open, onClose, onMade }: { open: boolean; onClose: () => void; onMade: (id: string) => void }) {
  const friendsRef = useListMotion();
  const [friends, setFriends] = useState<Friend[] | null>(null), [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState(''), [sel, setSel] = useState<string[]>([]), [busy, setBusy] = useState(false), [q, setQ] = useState('');
  useEffect(() => {
    if (!open) return;
    setName(''); setSel([]); setErr(null); setQ('');
    rpc<Friend[] | null>('my_friends').then(f => setFriends(f ?? []), e => { setFriends([]); setErr(sayError(e)); });
  }, [open]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (friends ?? []).filter(f => words.every(w => `${f.first_name ?? ''} ${f.last_name ?? ''} ${f.school ?? ''}`.toLowerCase().includes(w)));
  const make = async () => {
    setBusy(true); setErr(null);
    try { const id = await rpc<string>('create_group', { p_name: name.trim(), p_members: sel }); onMade(id); }
    catch (e) { setErr(sayError(e)); }
    finally { setBusy(false); }
  };
  const ready = name.trim().length > 0 && sel.length >= 2;
  return (
    <GlassSheet open={open} onClose={onClose} variant="dialog" title="New group" description="Pick at least two of your connections. Only people in the group can read it."
      footer={<div className="grid gap-2">
        {err && <p role="alert" className="text-[13px] text-[#FF8A80]">{err}</p>}
        <button type="button" disabled={!ready || busy} onClick={() => void make()} className="btn-primary h-11 w-full disabled:opacity-40">{busy ? 'Creating…' : sel.length >= 2 ? `Create group with ${sel.length} people` : 'Create group'}</button>
      </div>}>
      <div className="grid gap-3">
        <label className="grid gap-1 text-[13px] text-ink-soft">Group name
          <input value={name} onChange={e => setName(e.target.value)} maxLength={60} placeholder="e.g. Fall move-in crew" className="field h-11 rounded-xl px-3 text-[16px] text-ink sm:text-[15px]" />
        </label>
        <SearchField value={q} onChange={setQ} label="Search your connections" placeholder="Search your connections" />
        {!friends ? <Skeleton rows={3} /> : friends.length < 2 ? (
          <p className="text-[14px] text-ink-soft">You need at least two connections to start a group. <Link href="/people/" className="underline underline-offset-2">Find people</Link></p>
        ) : (
          <ul ref={friendsRef} role="list" className="grid">
            {shown.map(f => {
              const on = sel.includes(f.id), n = nameOf(f);
              return (
                <li key={f.id}>
                  <button type="button" role="checkbox" aria-checked={on} onClick={() => setSel(s => on ? s.filter(x => x !== f.id) : [...s, f.id])}
                    className="w-full rounded-xl px-2 text-left transition-colors duration-150 hover:bg-white/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                    <PersonRow name={n} sub={f.school} right={<span aria-hidden className={`grid h-6 w-6 place-items-center rounded-full border ${on ? 'border-white bg-white text-black' : 'border-white/30'}`}>{on && <Check size={14} />}</span>} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </GlassSheet>
  );
}

function MembersSheet({ g, open, onClose, onLeft }: { g: Group | null; open: boolean; onClose: () => void; onLeft: () => void }) {
  const [list, setList] = useState<Member[] | null>(null), [sure, setSure] = useState(false), [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open || !g) return;
    setSure(false); setErr(null); setList(null);
    rpc<Member[] | null>('group_members', { p_group: g.group_id }).then(m => setList(m ?? []), e => { setList([]); setErr(sayError(e)); });
  }, [open, g]);
  const leave = async () => {
    if (!g) return;
    if (!sure) { setSure(true); return; }
    try { await rpc('leave_group', { p_group: g.group_id }); onLeft(); } catch (e) { setErr(sayError(e)); }
  };
  return (
    <GlassSheet open={open} onClose={onClose} variant="dialog" title={g?.name ?? 'Group'} description={list ? `${list.length} people` : undefined}
      footer={<div className="grid gap-2">
        {err && <p role="alert" className="text-[13px] text-[#FF8A80]">{err}</p>}
        <button type="button" onClick={() => void leave()} className="btn-secondary h-11 w-full text-[#FF8A80]">{sure ? 'Tap again to leave the group' : 'Leave group'}</button>
      </div>}>
      {!list ? <Skeleton rows={3} /> : (
        <ul role="list" className="grid">
          {list.map(m => <li key={m.user_id}><PersonRow name={m.is_me ? 'You' : nameOf(m)} sub={[m.role === 'owner' ? 'Started the group' : null, m.school].filter(Boolean).join(' · ') || null} /></li>)}
        </ul>
      )}
    </GlassSheet>
  );
}

/* ------------------------------------------------------------------ list + layout */

type Row = { key: string; kind: 'dm'; c: Convo; at: string | null } | { key: string; kind: 'group'; g: Group; at: string | null };

/**
 * Messages (Dec 16, 2026): one-to-one and group conversations with your Caravan connections, through the database's own
 * functions (each checks the member). Replies quote the message they answer; photos go to a private bucket and are shown
 * through short-lived links. Sends show at once and offer Retry if they fail; the open conversation checks for new messages
 * every 5 seconds, the list every 30. "Seen" shows when the other person has read your last 1:1 message.
 * Until the Dec 16 migration is applied, the page works as before: 1:1 text only, no groups.
 */
export function MessagesHub() {
  const convosRef = useListMotion();
  const session = useSession(), router = useRouter(), path = usePathname() || '/messages/', sp = useSearchParams();
  const [list, setList] = useState<Convo[] | null>(null), [groups, setGroups] = useState<Group[]>([]), [groupsOn, setGroupsOn] = useState(has.groups);
  const [err, setErr] = useState<Error | null>(null), [q, setQ] = useState('');
  const [making, setMaking] = useState(false), [members, setMembers] = useState(false);
  const openId = sp.get('with'), openGroup = sp.get('group');
  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [c, g] = await Promise.all([
        rpc<Convo[] | null>('my_conversations'),
        has.groups ? rpc<Group[] | null>('my_groups').catch(e => { if (missingFn(e)) { has.groups = false; setGroupsOn(false); } return null; }) : Promise.resolve(null),
      ]);
      setList(c ?? []); if (g) setGroups(g); setErr(null);
    } catch (e) { setErr(e instanceof Error ? e : new Error(String(e))); }
  }, [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 30_000); return () => clearInterval(t); }, [load]);
  const open = (r: { kind: 'dm' | 'group'; id: string } | null) => router.replace(r ? `${path}?${r.kind === 'dm' ? 'with' : 'group'}=${r.id}` : path, { scroll: false });

  const rows: Row[] = useMemo(() => [
    ...(list ?? []).map(c => ({ key: `d-${c.friend_id}`, kind: 'dm' as const, c, at: c.last_at })),
    ...groups.map(g => ({ key: `g-${g.group_id}`, kind: 'group' as const, g, at: g.last_at })),
  ].sort((a, b) => (b.at ? Date.parse(b.at) : 0) - (a.at ? Date.parse(a.at) : 0)), [list, groups]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = rows.filter(r => words.every(w => (r.kind === 'dm' ? `${r.c.first_name ?? ''} ${r.c.last_name ?? ''} ${r.c.school ?? ''} ${r.c.last_body ?? ''}` : `${r.g.name} ${r.g.last_body ?? ''}`).toLowerCase().includes(w)));
  const cur: Chan | null = openGroup ? (() => { const g = groups.find(x => x.group_id === openGroup); return g ? { kind: 'group' as const, g } : null; })()
    : (() => { const c = (list ?? []).find(x => x.friend_id === openId); return c ? { kind: 'dm' as const, c } : null; })();
  const curKey = cur ? (cur.kind === 'dm' ? `d-${cur.c.friend_id}` : `g-${cur.g.group_id}`) : null;
  const cardRef = useRef<HTMLDivElement>(null), shell = useShell();
  useFitHeight(cardRef, [curKey, shell.isAskCaravanOpen, !!session]);
  useEffect(() => {                         // tells SocialFrame's pill slot a conversation is open (phones hide it)
    const html = document.documentElement;
    if (curKey) html.dataset.msgThread = ''; else delete html.dataset.msgThread;
    return () => { delete html.dataset.msgThread; };
  }, [curKey]);
  const unread = rows.reduce((n, r) => n + (r.kind === 'dm' ? r.c.unread : r.g.unread), 0);

  if (!session) return (
    <div className="grid gap-5"><PageHeader framed title="Messages" intro="Private conversations with the people you’ve connected with on Caravan." /><SignInCard text="Sign in to read and send messages." /></div>
  );

  return (
    <div className="grid gap-4">
      {/* The title and the Messages/Marketplace pill are SocialFrame's (one row for both pages). On phones, while a conversation
          is open, the description and the pill step aside so the thread gets the room; its Back arrow brings both back.
          The card's height is measured (useFitHeight); the class height is only the first-paint estimate. */}
      <PageHeader framed title="Messages" intro={unread ? `${unread} unread` : 'Private conversations with your Caravan connections.'} compactOnPhone={!!cur} />
      <div ref={cardRef} className="glass-card grid h-[calc(100dvh-17rem)] overflow-hidden rounded-xl2 lg:grid-cols-[320px_1fr]">
        <section aria-label="Conversations" className={`min-h-0 flex-col border-white/[0.08] lg:flex lg:border-r ${cur ? 'hidden' : 'flex'}`}>
          <div className="flex shrink-0 items-center gap-2 p-3">
            <div className="min-w-0 flex-1"><SearchField value={q} onChange={setQ} label="Search conversations" placeholder="Search conversations" /></div>
            {groupsOn && <button type="button" onClick={() => setMaking(true)} aria-label="New group" title="New group" className="btn-icon shrink-0"><Users size={18} aria-hidden /></button>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {err && !list ? <div className="p-3"><ErrorBox error={err} retry={load} /></div> : !list ? <div className="p-3"><Skeleton rows={4} /></div> : shown.length === 0 ? (
              <div className="p-3"><ChatEmptyState title={rows.length ? 'No conversations match' : 'No conversations yet'}
                text={rows.length ? undefined : 'Connect with someone on People, then message them here.'}
                action={rows.length ? <LinkBtn onClick={() => setQ('')}>Clear search</LinkBtn> : <Link href="/people/" className="btn-secondary h-11 w-fit px-4">Find people</Link>} /></div>
            ) : (
              <ul ref={convosRef} role="list" className="grid gap-2">
                {shown.map(r => {
                  const name = r.kind === 'dm' ? nameOf(r.c) : r.g.name, n = r.kind === 'dm' ? r.c.unread : r.g.unread;
                  const last = r.kind === 'dm'
                    ? (r.c.last_body ? `${r.c.last_from_me ? 'You: ' : ''}${r.c.last_body}` : 'No messages yet')
                    : (r.g.last_body ? `${r.g.last_from_me ? 'You: ' : r.g.last_sender ? `${r.g.last_sender}: ` : ''}${r.g.last_body}` : `${r.g.members} people`);
                  return (
                    <li key={r.key}>
                      <button type="button" onClick={() => open(r.kind === 'dm' ? { kind: 'dm', id: r.c.friend_id } : { kind: 'group', id: r.g.group_id })} aria-current={r.key === curKey ? 'true' : undefined}
                        aria-label={`${r.kind === 'group' ? 'Group ' : ''}${name}${n ? `, ${n} unread` : ''}`}
                        className="glass-card flex min-h-16 w-full items-center gap-3 rounded-[18px] px-3 py-2.5 text-left transition-colors duration-150 hover:bg-white/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white aria-[current=true]:border-[#A78BFA]">
                        <Avatar name={name} group={r.kind === 'group'} />
                        <span className="grid min-w-0 flex-1 gap-0.5">
                          <span className="flex items-baseline gap-2">
                            <span className={`truncate text-[15px] text-ink ${n ? 'font-semibold' : 'font-medium'}`}>{name}</span>
                            <span className="ml-auto shrink-0 text-[12px] tabular-nums text-ink-faint">{relTime(r.at)}</span>
                          </span>
                          <span className="flex items-center gap-2">
                            <span className={`truncate text-[13px] ${n ? 'text-ink' : 'text-ink-faint'}`}>{last}</span>
                            {n > 0 && <span className="ml-auto grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-white px-1.5 text-[11px] font-semibold tabular-nums text-black">{n}</span>}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
        <AnimatePresence mode="wait" initial={false}>
          {cur ? (
            <motion.div key={curKey} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="min-h-0">
              <Thread chan={cur} me={session.user.id} onBack={() => open(null)} onChanged={load} onMembers={() => setMembers(true)} />
            </motion.div>
          ) : (
            <div key="none" className="hidden place-items-center p-6 text-center lg:grid">
              <p className="grid justify-items-center gap-2 text-[14px] text-ink-soft"><MessageCircle size={28} aria-hidden className="text-ink-faint" />Choose a conversation to read it.</p>
            </div>
          )}
        </AnimatePresence>
      </div>
      {groupsOn && <NewGroupSheet open={making} onClose={() => setMaking(false)} onMade={async id => { setMaking(false); await load(); open({ kind: 'group', id }); }} />}
      <MembersSheet g={cur?.kind === 'group' ? cur.g : null} open={members && cur?.kind === 'group'} onClose={() => setMembers(false)}
        onLeft={async () => { setMembers(false); open(null); await load(); }} />
    </div>
  );
}
