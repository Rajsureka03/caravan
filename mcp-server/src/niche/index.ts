// Niche content agent entry points (Pass 282).
export * from './schemas.js';
export { normalize } from './normalize.js';
export { buildProfile } from './score.js';
export { suggestAngles, draft, critique, buildPrompt, draftTemplate, anthropicModel, type ModelCall } from './generate.js';
export { redact, surveillanceIssues } from './privacy.js';
import type { RawSources, NicheSettings, UserNicheProfile } from './schemas.js';
import { normalize } from './normalize.js';
import { buildProfile } from './score.js';
export function profileFrom(raw: RawSources, st: NicheSettings, now = Date.now()): UserNicheProfile {
  if (st.paused) return buildProfile({ visits: [], events: [], threads: [], dropped: { noise: 0, sensitive: 0, off_topic: 0, source_off: 0 } }, st, now);
  const ctx = [raw.profile?.city, raw.profile?.degree].filter(Boolean) as string[];
  return buildProfile(normalize(raw, st, now), st, now, ctx);
}
