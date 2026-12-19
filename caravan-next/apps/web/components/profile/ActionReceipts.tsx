'use client';
/**
 * Activity: the Action Receipt feed (Dec 18, 2026, behind `actionReceipts`). Everything Caravan did for the member, newest
 * first, each with its way back: cancel an RSVP, revoke a pending intro, or set what happened with a Tsenta handoff.
 */
import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, Send, UserPlus } from 'lucide-react';
import { useFlag } from '@/lib/flags';
import { useToast } from '@/components/shell/Toast';
import { caravanStore } from '@/lib/caravanStore';
import { listReceipts, onReceiptsChange, revokeIntro, setReceiptStatus, setRsvp, type Receipt, type ReceiptStatus } from '@/lib/agentApi';
import { sayError } from '@/lib/sb';
import { GATE_LABEL, type RsvpGate } from '@/lib/agentPolicy';

const TITLE: Record<Receipt['kind'], string> = {
  tsenta_handoff: 'Sent to Tsenta', auto_rsvp: 'Auto-RSVP', rsvp_confirmed: 'RSVP you confirmed', intro_request: 'Intro request', auto_intro: 'Automatic intro request',
};
const STATUS: Partial<Record<ReceiptStatus, string>> = {
  sent: 'Sent', applied: 'You applied', not_applied: 'Didn’t apply', undone: 'Undone', done: 'Going', cancelled: 'Cancelled',
  pending: 'Waiting for them', accepted: 'Accepted', declined: 'Declined', revoked: 'Withdrawn',
};
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const str = (v: unknown) => (typeof v === 'string' ? v : '');

export function ActionReceipts() {
  const on = useFlag('actionReceipts'), toast = useToast();
  const [list, setList] = useState<Receipt[] | null>(null), [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => { listReceipts(50).then(setList, () => setList([])); }, []);
  useEffect(() => { if (!on) return; load(); return onReceiptsChange(load); }, [on, load]);
  if (!on) return null;

  const act = async (r: Receipt, status: ReceiptStatus) => {
    try {
      if (r.kind === 'auto_rsvp' || r.kind === 'rsvp_confirmed') { await caravanStore.toggleEventRsvp(r.ref).then(going => going && caravanStore.toggleEventRsvp(r.ref)); await setRsvp(r.ref, false).catch(() => {}); }
      if ((r.kind === 'intro_request' || r.kind === 'auto_intro') && !r.device) { await revokeIntro(r.ref); load(); return; }
      await setReceiptStatus(r, status);
    } catch (e) { toast(sayError(e)); }
  };

  return (
    <section aria-labelledby="activity-h" className="grid gap-2">
      <h2 id="activity-h" className="pf-ink text-[17px] font-semibold">Activity</h2>
      {list === null ? <p className="text-[14px] text-ink-soft">Loading…</p> : !list.length ? <p className="text-[14px] text-ink-soft">Nothing yet. When Caravan RSVPs, sends an intro or hands a job to Tsenta for you, it shows here.</p> : (
        <ul className="grid gap-2">
          {list.map(r => {
            const m = r.meta, gates = Array.isArray(m.gates) ? (m.gates as RsvpGate[]) : [];
            const icon = r.kind === 'tsenta_handoff' ? <Send size={16} /> : r.kind.includes('intro') ? <UserPlus size={16} /> : <CalendarCheck size={16} />;
            return (
              <li key={r.id} className="rounded-xl border border-white/10 p-3">
                <div className="flex items-start gap-2.5">
                  <span aria-hidden className="mt-0.5 text-brand">{icon}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-ink">{TITLE[r.kind]}{str(m.title) && <>: <span className="[overflow-wrap:anywhere]">{str(m.title)}</span></>}</p>
                    <p className="text-[13px] text-ink-soft">{when(r.created_at)} · {STATUS[r.status] ?? r.status}{str(m.company) && ` · ${str(m.company)}`}{gates.length > 0 && ` · ${gates.map(g => GATE_LABEL[g]).join(', ')}`}{r.device && ' · On this device'}</p>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(r.kind === 'auto_rsvp' || r.kind === 'rsvp_confirmed') && r.status === 'done' && <button type="button" className="btn-secondary h-11 px-3.5" onClick={() => act(r, 'cancelled')}>Cancel RSVP</button>}
                  {r.kind.includes('intro') && r.status === 'pending' && <button type="button" className="btn-secondary h-11 px-3.5" onClick={() => act(r, 'revoked')}>Withdraw request</button>}
                  {r.kind === 'tsenta_handoff' && <>
                    <button type="button" aria-expanded={open === r.id} className="btn-secondary h-11 px-3.5" onClick={() => setOpen(open === r.id ? null : r.id)}>Details</button>
                    {r.status === 'sent' && <>
                      <button type="button" className="btn-secondary h-11 px-3.5" onClick={() => act(r, 'applied')}>I applied</button>
                      <button type="button" className="btn-secondary h-11 px-3.5" onClick={() => act(r, 'not_applied')}>Didn’t apply</button>
                      <button type="button" className="btn-secondary h-11 px-3.5" onClick={() => act(r, 'undone')}>Undo</button>
                    </>}
                  </>}
                </div>
                {open === r.id && <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
                  {([['Role', str(m.title)], ['Company', str(m.company)], ['Location', str(m.location)], ['Work mode', str(m.workMode)],
                    ['Visas', Array.isArray(m.visas) ? (m.visas as string[]).join(', ') : ''], ['Sent', when(str(m.at) || r.created_at)]] as const)
                    .filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-soft">{k}</dt><dd className="text-ink">{v}</dd></div>)}
                  {str(m.url) && <div className="contents"><dt className="text-ink-soft">Posting</dt><dd><a className="underline [overflow-wrap:anywhere]" href={str(m.url)} target="_blank" rel="noopener noreferrer">{str(m.url)}</a></dd></div>}
                </dl>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
