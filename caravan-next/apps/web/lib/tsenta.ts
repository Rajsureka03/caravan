'use client';
/**
 * The Tsenta handoff (Dec 18, 2026). Tsenta has no API Caravan can call, so the handoff is: copy the job link, open Tsenta
 * in a new tab, and log a receipt. It runs ONLY from a member's click (triggerTsentaOnClick refuses anything else); a
 * search may rank jobs but never reaches this file.
 *
 * TSENTA_URL: confirm the exact address with Raj before switching the `tsentaHandoff` flag on.
 */
import { triggerTsentaOnClick, type TsentaJob, type UserGesture } from './agentPolicy';
import { logReceipt, metric, type Receipt } from './agentApi';

export const TSENTA_URL = 'https://www.tsenta.com/';

export async function sendToTsenta(gesture: UserGesture, job: TsentaJob): Promise<{ receipt: Receipt; copied: boolean }> {
  const plan = triggerTsentaOnClick(gesture, job, TSENTA_URL);
  // Open first, inside the click, so pop-up blockers allow it.
  window.open(plan.open, '_blank', 'noopener,noreferrer');
  let copied = false;
  try { await navigator.clipboard.writeText(plan.copy); copied = true; } catch { /* the link is still in the receipt */ }
  metric('tsenta_click', job.id);
  const receipt = await logReceipt(plan.receipt.kind, plan.receipt.ref, plan.receipt.meta, plan.receipt.status);
  return { receipt, copied };
}
