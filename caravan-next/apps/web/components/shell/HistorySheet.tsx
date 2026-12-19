'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { History as HistoryIcon, RotateCcw, Search, Trash2 } from 'lucide-react';
import { archive, useArchive, type ArchivedChat, type SyncState } from '@/lib/archive';
import { useSession } from '@/lib/auth';
import { TOPIC_LABEL, topicOf, type Topic } from '@/lib/topic';
import { restoreChat } from '@/components/sections/AskSection';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { apple } from '../motion/primitives';
import { useToast } from './Toast';

const SYNC: Record<SyncState, string> = {
  device: 'Saved on this device. Sign in to keep your history on every device.',
  syncing: 'Saving to your account…',
  synced: 'Saved on this device and in your account.',
  error: 'Saved on this device. Your account copy will update when Caravan can reach it.',
};

/** The parts of a saved search answer the preview reads. */
type Hits = { exact?: unknown[]; related?: unknown[] } | null;
type SavedRes = { immigration?: { shortAnswer?: string; sources?: { host: string }[] } | null; general?: { answer?: string } | null; events?: Hits; people?: Hits };

/** A short line of what the answer said, from the saved turns (questions and answers only, no raw data). */
export function chatPreview(turns: unknown[]): string {
  for (const t of [...turns].reverse() as { kind?: string; reply?: { intro?: string }; res?: SavedRes; text?: string }[]) {
    if (t.kind === 'ai' && t.reply?.intro) return t.reply.intro;
    if (t.kind === 'search' && t.res) {
      const r = t.res;
      if (r.immigration?.shortAnswer) return r.immigration.shortAnswer;
      if (r.general?.answer) return r.general.answer;
      if (r.immigration?.sources?.length) return `Official pages: ${r.immigration.sources.slice(0, 3).map((s: { host: string }) => s.host.replace(/^www\./, '')).join(', ')}`;
      const ev = (r.events?.exact?.length ?? 0) + (r.events?.related?.length ?? 0), pp = (r.people?.exact?.length ?? 0) + (r.people?.related?.length ?? 0);
      if (ev || pp) return [ev && `${ev} event${ev === 1 ? '' : 's'}`, pp && `${pp} ${pp === 1 ? 'person' : 'people'}`].filter(Boolean).join(' · ');
    }
  }
  return '';
}
const when = (at: number) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const label = (c: ArchivedChat) => TOPIC_LABEL[(c.topic as Topic) ?? topicOf(c.title) ?? 'other'] ?? 'General';

/** History (Dec 15, 2026): past Ask conversations and searches, from the header's History button. Reopen puts a chat back as it was. */
export function HistorySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { chats, searches, sync } = useArchive(), session = useSession(), toast = useToast();
  const router = useRouter(), path = usePathname() || '/';
  useEffect(() => { if (open) void archive.pull(); }, [open, session?.user.id]);
  // A past conversation reopens in the workspace it was kept from (/chat#reopen: plain /chat now forwards to Community);
  // a past search is asked again on Community, the conversation at / (Dec 16, 2026).
  const toChat = () => { onClose(); if (!path.startsWith('/chat')) router.push('/chat/#reopen'); };
  const reopen = (c: ArchivedChat) => { restoreChat(c); toChat(); };
  const again = (q: string) => { onClose(); router.push(`/askcaravan/?q=${encodeURIComponent(q)}`); };
  const drop = (c: ArchivedChat) => { archive.remove('chat', c.id); toast('Conversation removed', { label: 'Undo', run: () => archive.restore(c) }); };

  return (
    <GlassSheet open={open} onClose={onClose} title="History" description={SYNC[session ? sync : 'device']}>
      {!chats.length && !searches.length ? (
        <div className="grid justify-items-center gap-3 py-10 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-soft text-brand" aria-hidden><HistoryIcon size={24} /></span>
          <p className="max-w-xs text-[15px] text-ink-soft">Nothing here yet. Your questions and Caravan’s answers will be kept here, one conversation per topic.</p>
        </div>
      ) : (
        <div className="grid gap-5">
          {chats.length > 0 && (
            <section aria-labelledby="hs-chats">
              <h3 id="hs-chats" className="mb-2 text-[13px] font-semibold text-ink-soft">Conversations <span className="tabular-nums">({chats.length})</span></h3>
              <ul className="grid gap-2">
                <AnimatePresence initial={false}>
                  {chats.map(c => {
                    const preview = chatPreview(c.turns);
                    return (
                      <motion.li key={c.id} layout exit={{ opacity: 0, x: 24 }} transition={apple} className="glass flex items-start gap-1 rounded-2xl py-2 pl-4 pr-1">
                        <button type="button" onClick={() => reopen(c)} aria-label={`Reopen “${c.title}”`}
                          className="grid min-h-12 min-w-0 flex-1 content-center gap-0.5 rounded-xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                          <span className="line-clamp-2 text-[15px] font-semibold text-ink [overflow-wrap:anywhere]">{c.title}</span>
                          <span className="text-[13px] text-ink-faint"><span className="font-medium text-ink-soft">{label(c)}</span> · <span className="tabular-nums">{when(c.at)}</span>{c.questions > 1 ? <> · <span className="tabular-nums">{c.questions}</span> questions</> : null}</span>
                          {preview && <span className="line-clamp-2 text-[14px] text-ink-soft [overflow-wrap:anywhere]">{preview}</span>}
                        </button>
                        <button type="button" className="btn-icon" aria-label={`Reopen “${c.title}”`} onClick={() => reopen(c)}><RotateCcw size={18} aria-hidden /></button>
                        <button type="button" className="btn-icon" aria-label={`Remove “${c.title}” from History`} onClick={() => drop(c)}><Trash2 size={18} aria-hidden /></button>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            </section>
          )}
          {searches.length > 0 && (
            <section aria-labelledby="hs-searches">
              <h3 id="hs-searches" className="mb-2 text-[13px] font-semibold text-ink-soft">Searches on this device</h3>
              <ul className="grid gap-1">
                {searches.slice(0, 20).map(s => (
                  <li key={s.id}>
                    <button type="button" onClick={() => again(s.q)} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-ink/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                      <Search size={16} aria-hidden className="shrink-0 text-ink-faint" />
                      <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{s.q}</span>
                      <span className="shrink-0 text-[13px] tabular-nums text-ink-faint">{when(s.at)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </GlassSheet>
  );
}
