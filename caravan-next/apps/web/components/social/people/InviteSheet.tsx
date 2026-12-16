'use client';
import { useState } from 'react';
import { Copy, MessageSquare, Send, Share2, UserPlus } from 'lucide-react';
import { GlassSheet } from '@/components/glass/GlassSheet';
import { useToast } from '@/components/shell/Toast';
import { caravanStore, useCaravan } from '@/lib/caravanStore';

/** The invite link: this site's Events page (the first thing a new member sees). Nothing about the inviter is in it. */
const inviteLink = () => new URL('../events/', window.location.href).toString();
const TEXT = 'Join me on Caravan: events, jobs and people for international students.';

/** Copy / share / WhatsApp / Messages, each logged on this device (caravanStore.invites) when used. */
function useInviteActions() {
  const toast = useToast();
  const link = typeof window === 'undefined' ? '' : inviteLink();
  const copy = async () => { try { await navigator.clipboard.writeText(link); await caravanStore.logInvite('copy'); toast('Invite link copied.'); } catch { toast('Couldn’t copy. Select the link and copy it.'); } };
  const share = async () => {
    try { if (navigator.share) { await navigator.share({ title: 'Caravan', text: TEXT, url: link }); await caravanStore.logInvite('share'); } else await copy(); } catch { /* cancelled */ }
  };
  const wa = `https://wa.me/?text=${encodeURIComponent(`${TEXT} ${link}`)}`, sms = `sms:?&body=${encodeURIComponent(`${TEXT} ${link}`)}`;
  return { link, copy, share, wa, sms, log: (via: string) => { void caravanStore.logInvite(via); } };
}

/**
 * Optml-style invite banner for the People page: the link and the four ways to send it in one place, and how many invites
 * this device has shared. Caravan doesn't track who joins from an invite yet, so it says so instead of inventing a count.
 */
export function InviteBanner() {
  const a = useInviteActions(), n = useCaravan().invites.length;
  const btn = 'btn-secondary h-11 justify-center px-3 font-medium';
  return (
    <section aria-labelledby="invite-h" className="glass-card grid gap-3 rounded-xl2 p-4 sm:p-5">
      <div className="grid gap-1">
        <h2 id="invite-h" className="text-[17px] font-semibold tracking-display text-ink">Bring your people</h2>
        <p className="text-[14px] text-ink-soft">Classmates, roommates, people from home: send them one link to Caravan.</p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <button type="button" className={btn} onClick={a.copy}><Copy size={18} aria-hidden />Copy link</button>
        <a className={btn} href={a.wa} target="_blank" rel="noopener noreferrer" onClick={() => a.log('whatsapp')}><Send size={18} aria-hidden />WhatsApp</a>
        <a className={btn} href={a.sms} onClick={() => a.log('sms')}><MessageSquare size={18} aria-hidden />Messages</a>
        <button type="button" className={btn} onClick={a.share}><Share2 size={18} aria-hidden />Share…</button>
      </div>
      <p className="text-[13px] tabular-nums text-ink-faint" aria-live="polite">
        {n ? `${n} ${n === 1 ? 'invite' : 'invites'} shared from this device.` : 'No invites shared yet.'} Caravan doesn’t track who joins from them yet.
      </p>
    </section>
  );
}

export function InviteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { link, copy, share, wa, sms, log } = useInviteActions();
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
          <a className={row} href={wa} target="_blank" rel="noopener noreferrer" onClick={() => log('whatsapp')}><Send size={18} aria-hidden />WhatsApp</a>
          <a className={row} href={sms} onClick={() => log('sms')}><MessageSquare size={18} aria-hidden />Messages</a>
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
