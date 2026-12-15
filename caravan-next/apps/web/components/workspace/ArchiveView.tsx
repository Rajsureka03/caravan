'use client';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, MessageCircle, RotateCcw, Search as SearchIcon, Sparkles, Trash2 } from 'lucide-react';
import { useArchive, archive } from '@/lib/archive';
import { useSession } from '@/lib/auth';
import { rpc, ago, sayError } from '@/lib/sb';
import { workspace } from '@/lib/workspace';
import { apple } from '@/components/motion/primitives';
import { restoreChat } from '@/components/sections/AskSection';
import { MessageSheet, SearchField } from '@/components/features/common';
import { useShell } from '@/components/shell/Shell';

type Filter = 'all' | 'chats' | 'searches' | 'members';
const FILTERS: [Filter, string][] = [['all', 'All'], ['chats', 'Chats'], ['searches', 'Searches'], ['members', 'Members']];
interface Convo { friend_id: string; first_name: string | null; last_name: string | null; school: string | null; last_body: string | null; last_at: string | null; last_from_me: boolean; unread: number }
interface Msg { id: string; from_me: boolean; body: string; created_at: string }

const when = (ms: number) => ago(new Date(ms).toISOString());

/**
 * The Archive (Dec 15, 2026): replaces the workspace with past Ask Caravan chats, past searches (both saved on this device,
 * lib/archive.ts) and chats with other members (live from Caravan's Messages: my_conversations / conversation). One search
 * box filters all three; Open puts a chat back in Ask, Search again re-asks, a member chat opens its messages here.
 */
export function ArchiveView() {
  const data = useArchive(), s = useSession(), shell = useShell();
  const [filter, setFilter] = useState<Filter>('all'), [q, setQ] = useState('');
  const [convos, setConvos] = useState<Convo[] | null>(null), [convErr, setConvErr] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!s) { setConvos(null); return; }
    let live = true; setConvErr('');
    rpc<Convo[]>('my_conversations').then(r => { if (live) setConvos(r ?? []); }).catch(e => { if (live) { setConvos([]); setConvErr(sayError(e, 'Couldn’t load your messages.')); } });
    return () => { live = false; };
  }, [s?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const t = q.trim().toLowerCase(), hit = (...xs: (string | null | undefined)[]) => !t || xs.some(x => x?.toLowerCase().includes(t));
  const chats = useMemo(() => data.chats.filter(c => hit(c.title)), [data.chats, t]); // eslint-disable-line react-hooks/exhaustive-deps
  const searches = useMemo(() => data.searches.filter(x => hit(x.q)), [data.searches, t]); // eslint-disable-line react-hooks/exhaustive-deps
  const members = useMemo(() => (convos ?? []).filter(c => hit(c.first_name, c.last_name, c.school, c.last_body)), [convos, t]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = (f: Filter) => filter === 'all' || filter === f;
  const nothing = filter !== 'members' && (!show('chats') || !chats.length) && (!show('searches') || !searches.length) && (!show('members') || !members.length) || (filter === 'members' && !!t && !members.length);

  return (
    <section aria-labelledby="arch-h" className="mx-auto grid w-full max-w-3xl gap-4 pb-6">
      <header className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => workspace.setView('ask')} className="btn-secondary h-11 gap-1.5 px-3"><ArrowLeft size={16} aria-hidden />Back to chat</button>
        <h1 id="arch-h" className="mr-auto text-[24px] font-semibold tracking-display text-ink">Archive</h1>
        {(data.chats.length > 0 || data.searches.length > 0) && <ClearAll />}
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex w-full min-w-0 sm:w-auto sm:flex-1"><SearchField value={q} onChange={setQ} label="Search the archive" placeholder="Search chats, searches and messages" /></div>
        <div role="group" aria-label="Show" className="flex gap-1">
          {FILTERS.map(([f, l]) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className="btn-tonal h-11 px-3.5">{l}</button>
          ))}
        </div>
      </div>

      {show('chats') && chats.length > 0 && (
        <Group title="Previous chats" n={chats.length}>
          {chats.map(c => (
            <Row key={c.id} icon={<Sparkles size={18} aria-hidden />} title={c.title} meta={`${c.questions} question${c.questions === 1 ? '' : 's'} · ${when(c.at)}`}
              action={<button type="button" onClick={() => restoreChat(c)} className="btn-tonal h-11 px-4">Open</button>}
              onRemove={() => archive.remove('chat', c.id)} removeLabel={`Remove chat “${c.title}”`} />
          ))}
        </Group>
      )}
      {show('searches') && searches.length > 0 && (
        <Group title="Previous searches" n={searches.length}>
          {searches.map(x => (
            <Row key={x.id} icon={<SearchIcon size={18} aria-hidden />} title={x.q} meta={[x.kinds.join(', '), when(x.at)].filter(Boolean).join(' · ')}
              action={<button type="button" onClick={() => workspace.askAgain(x.q)} className="btn-tonal h-11 min-w-11 gap-1.5 px-4 max-sm:px-0"><RotateCcw size={15} aria-hidden /><span className="max-sm:sr-only">Search again</span></button>}
              onRemove={() => archive.remove('search', x.id)} removeLabel={`Remove search “${x.q}”`} />
          ))}
        </Group>
      )}
      {show('members') && (
        !s ? (
          <Group title="Chats with members">
            <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <p className="text-[15px] text-ink-soft">Sign in to see your chats with other members.</p>
              <button type="button" onClick={shell.openSignIn} className="btn-tonal h-11 px-4">Sign in</button>
            </li>
          </Group>
        ) : convos === null ? (
          <Group title="Chats with members"><li className="px-4 py-3 text-[15px] text-ink-soft">Loading your messages…</li></Group>
        ) : convErr ? (
          <Group title="Chats with members"><li role="alert" className="px-4 py-3 text-[15px] text-warm">{convErr}</li></Group>
        ) : members.length > 0 ? (
          <Group title="Chats with members" n={members.length}>
            {members.map(c => <MemberRow key={c.friend_id} c={c} open={open === c.friend_id} onToggle={() => setOpen(o => (o === c.friend_id ? null : c.friend_id))} />)}
          </Group>
        ) : !t && filter === 'members' ? (
          <Group title="Chats with members"><li className="px-4 py-3 text-[15px] text-ink-soft">No chats with other members yet. Message someone from People and it shows up here.</li></Group>
        ) : null
      )}

      {nothing && (s ? convos !== null : true) && (
        <p className="glass rounded-xl2 px-4 py-6 text-center text-[15px] text-ink-soft">
          {t ? <>Nothing in your archive matches “{q.trim()}”. <button type="button" onClick={() => setQ('')} className="font-medium text-ink underline underline-offset-4">Clear search</button></>
            : 'Nothing here yet. Your chats and searches are saved here as you ask.'}
        </p>
      )}
      <p className="text-[13px] text-ink-faint">Chats and searches are saved on this device only. Messages with members come from your Caravan account.</p>
    </section>
  );
}

function Group({ title, n, children }: { title: string; n?: number; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-2">
      <h2 className="text-[15px] font-semibold text-ink">{title}{n != null && <span className="ml-1.5 font-normal tabular-nums text-ink-faint">{n}</span>}</h2>
      <ul className="glass divide-y divide-white/[0.07] overflow-hidden rounded-xl2">{children}</ul>
    </section>
  );
}

function Row({ icon, title, meta, action, onRemove, removeLabel }: { icon: React.ReactNode; title: string; meta: string; action: React.ReactNode; onRemove: () => void; removeLabel: string }) {
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <span className="shrink-0 text-ink-faint">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium text-ink">{title}</p>
        <p className="truncate text-[13px] text-ink-soft">{meta}</p>
      </div>
      {action}
      <button type="button" onClick={onRemove} aria-label={removeLabel} className="btn-icon shrink-0 text-ink-faint"><Trash2 size={17} aria-hidden /></button>
    </li>
  );
}

function ClearAll() {
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t); }, [sure]);
  return (
    <button type="button" onClick={() => { if (sure) { archive.clear(); setSure(false); } else setSure(true); }} className="btn-secondary h-11 px-3.5">
      {sure ? 'Tap again to clear chats and searches' : 'Clear archive'}
    </button>
  );
}

/** A member conversation: tap to read it here (latest 30), Reply opens the same message sheet used across Caravan. */
function MemberRow({ c, open, onToggle }: { c: Convo; open: boolean; onToggle: () => void }) {
  const name = [c.first_name, c.last_name].filter(Boolean).join(' ') || 'Member';
  const [msgs, setMsgs] = useState<Msg[] | null>(null), [err, setErr] = useState(''), [reply, setReply] = useState(false);
  useEffect(() => {
    if (!open || msgs) return;
    rpc<Msg[]>('conversation', { p_with: c.friend_id }).then(r => setMsgs((r ?? []).slice(-30))).catch(e => setErr(sayError(e, 'Couldn’t load this chat.')));
  }, [open, msgs]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-150 hover:bg-white/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
        <MessageCircle size={18} aria-hidden className="shrink-0 text-ink-faint" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium text-ink">{name}{c.unread > 0 && <span className="ml-2 rounded-full bg-brand px-1.5 text-[12px] font-semibold tabular-nums text-zinc-950">{c.unread} new</span>}</span>
          <span className="block truncate text-[13px] text-ink-soft">{c.last_from_me ? 'You: ' : ''}{c.last_body ?? ''}{c.last_at ? ` · ${ago(c.last_at)}` : ''}</span>
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={apple} className="overflow-hidden">
            <div className="grid gap-2 px-4 pb-3">
              {err ? <p role="alert" className="text-[14px] text-warm">{err}</p> : !msgs ? <p className="text-[14px] text-ink-soft">Loading…</p> : (
                <ol className="grid max-h-80 gap-1.5 overflow-y-auto overscroll-contain">
                  {msgs.map(m => (
                    <li key={m.id} className={`max-w-[85%] rounded-2xl px-3 py-2 text-[15px] [overflow-wrap:anywhere] ${m.from_me ? 'ml-auto glass-pill [background-color:var(--gp-fill-on)] !text-zinc-100' : 'glass-chip'}`}>
                      {m.body}<span className="ml-2 text-[11px] text-ink-faint">{ago(m.created_at)}</span>
                    </li>
                  ))}
                </ol>
              )}
              <button type="button" onClick={() => setReply(true)} className="btn-tonal h-11 justify-self-start px-4">Reply to {c.first_name || 'them'}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <MessageSheet to={{ id: c.friend_id, name }} open={reply} onClose={() => { setReply(false); setMsgs(null); }} />
    </li>
  );
}
