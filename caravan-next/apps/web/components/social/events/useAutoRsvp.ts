'use client';
/**
 * The auto-RSVP pass (Dec 18, 2026, behind `autoRsvp`). Runs once per list load for a signed-in member who switched
 * Auto-RSVP on. Only events canAutoRsvp allows (free, open, Caravan-hosted, a chosen tag, under the daily cap, no clash,
 * never undone before) are marked going; each one writes a receipt and a toast offers Undo. Gated events are left alone:
 * their RSVP button opens the confirmation dialog.
 */
import { useEffect, useRef } from 'react';
import { useToast } from '@/components/shell/Toast';
import { useSession } from '@/lib/auth';
import { useFlag } from '@/lib/flags';
import { caravanStore, useCaravan } from '@/lib/caravanStore';
import type { EventHit } from '@/lib/search';
import { canAutoRsvp, type AgentEvent } from '@/lib/agentPolicy';
import { fromEventHit } from '@/lib/agentAdapters';
import { autoRsvpsToday, listReceipts, loadAgentSettings, logReceipt, setReceiptStatus, setRsvp, undoneEvents } from '@/lib/agentApi';

export function useAutoRsvp(hits: EventHit[] | undefined) {
  const on = useFlag('autoRsvp'), session = useSession(), state = useCaravan(), toast = useToast();
  const ran = useRef<string>('');
  const rsvps = useRef(state.rsvps); rsvps.current = state.rsvps;
  useEffect(() => {
    if (!on || !session || !hits?.length) return;
    const key = `${session.user.id}:${hits.map(h => h.id).join(',')}`;
    if (ran.current === key) return;
    ran.current = key;
    let stop = false;
    (async () => {
      const prefs = await loadAgentSettings().catch(() => null);
      if (!prefs?.autoRsvpEnabled || stop) return;
      const receipts = await listReceipts(200).catch(() => []);
      const byId = new Map(hits.map(h => [h.id, fromEventHit(h)]));
      const going: AgentEvent[] = rsvps.current.map(id => byId.get(id)).filter((e): e is AgentEvent => !!e);
      let today = autoRsvpsToday(receipts);
      const undone = undoneEvents(receipts);
      const done: AgentEvent[] = [];
      for (const e of byId.values()) {
        if (stop) return;
        const d = canAutoRsvp(e, prefs, { going: [...going, ...done], autoToday: today, undone });
        if (!d.allowed) continue;
        try {
          await setRsvp(e.id, true);
          if (!rsvps.current.includes(e.id)) await caravanStore.toggleEventRsvp(e.id);
          const r = await logReceipt('auto_rsvp', e.id, { title: e.title, start: e.start, tags: e.tags }, 'done');
          done.push(e); today++;
          toast(`Auto-RSVP: you’re going to ${e.title}.`, { label: 'Undo', run: () => {
            void setRsvp(e.id, false).catch(() => {});
            void caravanStore.toggleEventRsvp(e.id).then(g => g && caravanStore.toggleEventRsvp(e.id));
            void setReceiptStatus(r, 'cancelled').catch(() => {});
          } });
        } catch { /* leave it for the member to RSVP by hand */ }
      }
    })();
    return () => { stop = true; };
  }, [on, session?.user.id, hits]); // eslint-disable-line react-hooks/exhaustive-deps
}
