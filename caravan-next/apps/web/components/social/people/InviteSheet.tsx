'use client';
import { useState } from 'react';
import { Copy, MessageSquare, Send, Share2, UserPlus } from 'lucide-react';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useToast } from '@/components/shell/Toast';

/** The invite link: this site's Events page (the first thing a new member sees). Nothing about the inviter is in it. */
const inviteLink = () => new URL('../events/', window.location.href).toString();
const TEXT = 'Join me on Caravan: events, jobs and people for international students.';

export function InviteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const link = typeof window === 'undefined' ? '' : inviteLink();
  const copy = async () => { try { await navigator.clipboard.writeText(link); toast('Invite link copied.'); } catch { toast('Couldn’t copy. Select the link and copy it.'); } };
  const share = async () => { try { if (navigator.share) await navigator.share({ title: 'Caravan', text: TEXT, url: link }); else await copy(); } catch { /* cancelled */ } };
  const row = 'btn-secondary h-11 justify-start px-4 font-medium';
  return (
    <GlassSheet open={open} onClose={onClose} title="Invite friends" description="Send your classmates a link to Caravan.">
      <div className="grid gap-3">
        <label className="grid gap-1 text-[13px] text-ink-faint">Invite link
          <input readOnly value={link} onFocus={e => e.currentTarget.select()} className="field h-11 rounded-xl px-3 text-[14px] text-ink" />
        </label>
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" className={row} onClick={copy}><Copy size={18} aria-hidden />Copy link</button>
          <button type="button" className={row} onClick={share}><Share2 size={18} aria-hidden />Share…</button>
          <a className={row} href={`https://wa.me/?text=${encodeURIComponent(`${TEXT} ${link}`)}`} target="_blank" rel="noopener noreferrer"><Send size={18} aria-hidden />WhatsApp</a>
          <a className={row} href={`sms:?&body=${encodeURIComponent(`${TEXT} ${link}`)}`}><MessageSquare size={18} aria-hidden />Messages</a>
        </div>
        <p className="text-[13px] text-ink-faint">For Instagram, use Share… on your phone, or copy the link into your story.</p>
      </div>
    </GlassSheet>
  );
}

export function InviteButton({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={compact ? 'Invite friends' : undefined}
        className={`btn-secondary h-11 font-medium ${compact ? 'w-11 justify-center px-0' : 'justify-start px-4'}`}>
        <UserPlus size={18} aria-hidden />{!compact && 'Invite friends'}
      </button>
      <InviteSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
