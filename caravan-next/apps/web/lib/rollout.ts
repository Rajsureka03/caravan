/**
 * Rollout stages for socialFeedV2 (Dec 18, 2026). The stage lives in public/rollout.json, served next to the app
 * (/next/rollout.json), so changing it is a one-line edit and a redeploy, with no code change:
 *
 *   "qa"   on only on devices that switched it on (?flags=socialFeedV2, saved in localStorage) — the starting stage
 *   "hub"  also on for everyone who has chosen Atlanta — Georgia Tech (?hub=atl or the chip); it stays on for that
 *          device after that, so tapping "All hubs" never takes the hub chips away
 *   "on"   on for everyone; a device can still save it off with {"socialFeedV2": false} in caravan-next.flags
 *   "off"  kill switch: off everywhere, even on devices that switched it on
 *
 * The last stage seen is kept on the device, so returning members get the right view straight away and the file is
 * re-read in the background. If the file can't be read, the last known stage is used (first visit: "qa").
 */
import { useEffect, useState } from 'react';
import { basePath } from './countries';
import { FLAGS } from './flags';
import { useHub } from './hubs';

export type Stage = 'off' | 'qa' | 'hub' | 'on';
const STAGES: Stage[] = ['off', 'qa', 'hub', 'on'];
const CACHE = 'caravan-next.rollout', FLAGS_KEY = 'caravan-next.flags', COHORT = 'caravan-next.hubCohort';
const isStage = (v: unknown): v is Stage => typeof v === 'string' && (STAGES as string[]).includes(v);

/** This device's own choice: true (switched on), false (saved off) or undefined. ?flags= is applied by lib/flags. */
function deviceChoice(): boolean | undefined {
  try {
    const q = new URLSearchParams(window.location.search).get('flags');
    if (q !== null) return q.split(',').includes('socialFeedV2') ? true : undefined;
    const v = JSON.parse(window.localStorage.getItem(FLAGS_KEY) || '{}');
    return typeof v?.socialFeedV2 === 'boolean' ? v.socialFeedV2 : undefined;
  } catch { return undefined; }
}

function cachedStage(): Stage {
  try { const v = window.localStorage.getItem(CACHE); return isStage(v) ? v : 'qa'; } catch { return 'qa'; }
}

/** Pure decision, exported for tests. */
export function decide(stage: Stage, device: boolean | undefined, hub: string, joined = false): boolean {
  if (stage === 'off') return false;
  if (device !== undefined) return device;
  if (stage === 'on') return true;
  if (stage === 'hub') return hub === 'atl' || joined;
  return FLAGS.socialFeedV2;
}

/** Whether this visitor gets the hub-first Feed, Community and Q&A. False on the server and the first render. */
export function useSocialFeedV2(): boolean {
  const [hub] = useHub();
  const [stage, setStage] = useState<Stage | null>(null);
  useEffect(() => {
    setStage(cachedStage());
    let live = true;
    fetch(`${basePath()}/rollout.json`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => { const s = j?.socialFeedV2; if (live && isStage(s)) { setStage(s); try { window.localStorage.setItem(CACHE, s); } catch { /* ignore */ } } })
      .catch(() => { /* offline or blocked: keep the last known stage */ });
    return () => { live = false; };
  }, []);
  // Remember that this device chose Atlanta, so the hub stage keeps it in after a switch to "All hubs".
  useEffect(() => { if (hub === 'atl') try { window.localStorage.setItem(COHORT, 'atl'); } catch { /* ignore */ } }, [hub]);
  if (stage === null) return false;
  let joined = hub === 'atl';
  try { joined = joined || window.localStorage.getItem(COHORT) === 'atl'; } catch { /* ignore */ }
  return decide(stage, deviceChoice(), hub, joined);
}
