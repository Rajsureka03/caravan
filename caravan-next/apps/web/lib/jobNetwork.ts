'use client';
/**
 * Connections on the Jobs board (Dec 17, 2026): "Priya and Sam applied" on a job, for signed-in members only.
 * Data: `jobs_connections_applied` (supabase-migrations/20261217_job_connections.sql). The database decides who is shown:
 * only the member's own connections who switched on "Let my connections see jobs I've applied to" (off by default),
 * never blocked or hidden people, never withdrawn or not-selected applications. This file never widens that.
 * Until that function is installed the board simply shows nothing extra.
 *
 * Signed-in members' job stages are also kept in their account (`job_track_stage`, the main app's own function), so
 * the same key is used here as in the main app: `jobKey()` mirrors prototype-v2's `jobKey` (hashN of company|title|loc).
 */
import { useEffect, useState } from 'react';
import type { Job } from './jobs';
import type { JobStage } from './caravanStore';
import { missingFn, rpc } from './sb';

export interface JobFriend { id?: string; first_name: string; last_initial: string; avatar_url: string | null }
/** friends = your connections; others = their connections who chose Broader connections (names only). */
export interface JobMatch { friends: JobFriend[]; others: JobFriend[] }
const NONE: JobMatch = { friends: [], others: [] };

/** Same as the main app's hashN + jobKey, so applications tracked in either app line up. */
export function jobKey(j: Pick<Job, 'company' | 'title' | 'loc'>) {
  let h = 7;
  for (const ch of String(j.company + '|' + j.title + '|' + j.loc)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h >>> 0).toString(36);
}

/** /next stage → the account's status. 'closed' (rejected, withdrawn or no longer open) and "stop tracking" → withdrawn. */
const STATUS: Record<JobStage, string> = { applied: 'applied', interviewing: 'interviewing', offer: 'offer', closed: 'withdrawn' };

/** Saves the member's stage on this job to their account. Returns false when it couldn't (the device copy still stands). */
export async function syncJobStage(j: Job, stage: JobStage | null): Promise<boolean> {
  try {
    await rpc('job_track_stage', { p_key: jobKey(j), p_status: stage ? STATUS[stage] : 'withdrawn', p_title: j.title.slice(0, 300), p_company: j.company.slice(0, 200), p_url: j.apply_url });
    return true;
  } catch (e) {
    // Stopping tracking on a job the account never had is not an error.
    if (!stage && /bad_job/.test(String((e as Error)?.message))) return true;
    return false;
  }
}

/** Connections who applied, by job key, for up to 300 jobs. Missing function → empty (nothing to show yet). */
export async function loadJobConnections(jobs: Job[]): Promise<Map<string, JobMatch>> {
  const keys = [...new Set(jobs.slice(0, 300).map(jobKey))], out = new Map<string, JobMatch>();
  if (!keys.length) return out;
  try {
    const rows = await rpc<{ job_key: string; friends: JobFriend[] | null; others?: JobFriend[] | null }[] | null>('jobs_connections_applied', { p_keys: keys });
    for (const r of rows ?? []) { const m = { friends: r.friends ?? [], others: r.others ?? [] }; if (m.friends.length || m.others.length) out.set(r.job_key, m); }
  } catch (e) { if (!missingFn(e)) throw e; }
  return out;
}

export type JobConnections = { ready: boolean; error: boolean; get: (j: Job) => JobMatch };

/** The overlap for the jobs on screen. Signed out → nothing, and no request is made. Errors stay quiet on the cards. */
export function useJobConnections(jobs: Job[], signedIn: boolean): JobConnections {
  const [state, setState] = useState<{ map: Map<string, JobMatch>; ready: boolean; error: boolean }>({ map: new Map(), ready: false, error: false });
  const sig = jobs.map(jobKey).join('|');
  useEffect(() => {
    if (!signedIn || !jobs.length) { setState({ map: new Map(), ready: true, error: false }); return; }
    let live = true;
    setState(s => ({ ...s, ready: false }));
    loadJobConnections(jobs).then(map => { if (live) setState({ map, ready: true, error: false }); },
      () => { if (live) setState({ map: new Map(), ready: true, error: true }); });
    return () => { live = false; };
  }, [sig, signedIn]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ready: state.ready, error: state.error, get: (j: Job) => state.map.get(jobKey(j)) ?? NONE };
}

/** "Priya applied" / "Priya and Sam applied" / "Priya, Sam and 3 other connections applied". */
export function appliedLine(fr: { first_name: string }[]) {
  const n = fr.map(f => f.first_name);
  if (n.length === 1) return `${n[0]} applied`;
  if (n.length === 2) return `${n[0]} and ${n[1]} applied`;
  if (n.length === 3) return `${n[0]}, ${n[1]} and ${n[2]} applied`;
  return `${n[0]}, ${n[1]} and ${n.length - 2} other connections applied`;
}
