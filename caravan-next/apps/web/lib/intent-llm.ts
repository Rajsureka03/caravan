/**
 * LLM version of the search intent classifier (Dec 14, 2026). Same output as lib/intent.ts (`Intent`), so the UI never
 * knows which one answered.
 *
 * How to switch it on: run the request below from a server (a Cloudflare Worker route such as POST /v1/intent), never
 * from the browser, so the API key stays secret. Then set NEXT_PUBLIC_INTENT_URL to that route at build time. Until then
 * `classifyRemote` returns the on-device result straight away. Any slow, failed or invalid remote answer also falls back
 * to the on-device classifier, so search never waits more than INTENT_TIMEOUT_MS and never shows an empty state.
 */
import { CATEGORIES, classify, profileContext, type Category, type Intent, type Profile } from './intent';

export const INTENT_TIMEOUT_MS = 2500;

export const INTENT_SYSTEM_PROMPT = `You classify one search query typed into Caravan, an app that connects international students and immigrants in the U.S. and abroad.

Return only the JSON object the schema describes.

Categories (choose a primary one, plus up to two secondary ones when the query asks for more than one thing):
- events: meetups, campus activities, workshops, concerts, festivals, location-based gatherings.
- feed: community posts, updates, discussions, announcements, news, media.
- marketplace: buying or selling, housing and sublets, textbooks, furniture, student deals.
- people: one-to-one discovery of classmates, mentors, alumni, language partners, other international students.
- groups: clubs, study groups, cultural associations, interest communities, circles.

Rules:
- confidence is 0 to 1 for primary_category. Set ambiguous to true when two categories are about equally likely or the query names none; the app then blends the top categories.
- extracted_entities: copy only what the query says. location is a city or country named as a place. home_country is where the person is from ("from Nigeria", "Indian students"). host_country is where they study or live now when it is not the United States. language only when the query is about speaking a language. study_status is one of F-1, J-1, OPT, CPT, Exchange, Study abroad, Alumni, Incoming. price_max is a number in U.S. dollars, 0 for free. Leave out anything not stated; never guess.
- location_scope: source "explicit" when the query names a place, "near_me" for near me / nearby / on campus, otherwise "profile" with the member's campus city given below. region is "us" or "abroad".
- is_international_student_query is true when the query is about meeting peers across countries, cultural exchange, relocation, study abroad, visas, languages, or global networking.
- suggested_followups: two or three short searches the member might run next, built from this query. No generic filler.`;

const STR = { type: 'string' } as const;
/** JSON schema for structured output (Claude API output_config.format). */
export const INTENT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['primary_category', 'secondary_categories', 'confidence', 'ambiguous', 'extracted_entities', 'location_scope', 'is_international_student_query', 'suggested_followups'],
  properties: {
    primary_category: { type: 'string', enum: [...CATEGORIES] },
    secondary_categories: { type: 'array', items: { type: 'string', enum: [...CATEGORIES] } },
    confidence: { type: 'number' },
    ambiguous: { type: 'boolean' },
    extracted_entities: {
      type: 'object', additionalProperties: false,
      properties: {
        location: STR, university: STR, home_country: STR, host_country: STR, language: STR, major: STR, time: STR, item: STR,
        study_status: { type: 'string', enum: ['F-1', 'J-1', 'OPT', 'CPT', 'Exchange', 'Study abroad', 'Alumni', 'Incoming'] },
        price_max: { type: 'number' },
      },
    },
    location_scope: {
      type: 'object', additionalProperties: false, required: ['source', 'place', 'region'],
      properties: { source: { type: 'string', enum: ['explicit', 'near_me', 'profile'] }, place: STR, region: { type: 'string', enum: ['us', 'abroad'] } },
    },
    is_international_student_query: { type: 'boolean' },
    suggested_followups: { type: 'array', items: STR },
  },
} as const;

/**
 * The Claude Messages API request body for one query (for the server route). Model and settings follow the project's
 * conventions: Claude Opus 5.5, structured output, low effort (a short classification), server-side refusal fallback.
 * Send with headers: x-api-key, anthropic-version: 2023-06-01, anthropic-beta: server-side-fallback-2026-07-01.
 */
export function buildClaudeRequest(query: string, profile: Profile) {
  return {
    model: 'claude-opus-5-5',
    max_tokens: 1024,
    system: INTENT_SYSTEM_PROMPT,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: INTENT_JSON_SCHEMA } },
    fallbacks: 'default',
    messages: [{ role: 'user', content: `Member's campus: ${profile.campus}, ${profile.city} (${profile.region === 'us' ? 'U.S.' : 'abroad'}).\nQuery: ${query.slice(0, 500)}` }],
  };
}

const isCat = (x: unknown): x is Category => typeof x === 'string' && (CATEGORIES as readonly string[]).includes(x);

/** Checks a remote payload field by field. Returns null if anything required is missing or the wrong type. */
export function parseIntent(raw: unknown, query: string): Intent | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>, loc = r.location_scope as Record<string, unknown> | undefined;
  if (!isCat(r.primary_category) || !Array.isArray(r.secondary_categories) || typeof r.confidence !== 'number'
    || typeof r.ambiguous !== 'boolean' || typeof r.is_international_student_query !== 'boolean' || !loc
    || !['explicit', 'near_me', 'profile'].includes(loc.source as string) || typeof loc.place !== 'string'
    || !['us', 'abroad'].includes(loc.region as string)) return null;
  const ents = (r.extracted_entities && typeof r.extracted_entities === 'object' ? r.extracted_entities : {}) as Intent['extracted_entities'];
  return {
    query: query.trim(),
    primary_category: r.primary_category,
    secondary_categories: r.secondary_categories.filter(isCat).filter(c => c !== r.primary_category).slice(0, 2),
    confidence: Math.max(0, Math.min(1, r.confidence)),
    ambiguous: r.ambiguous,
    extracted_entities: ents,
    location_scope: loc as unknown as Intent['location_scope'],
    is_international_student_query: r.is_international_student_query,
    suggested_followups: Array.isArray(r.suggested_followups) ? r.suggested_followups.filter((s): s is string => typeof s === 'string').slice(0, 3) : [],
  };
}

const REMOTE = process.env.NEXT_PUBLIC_INTENT_URL ?? '';
/** True when a server-side LLM classifier is configured. */
export const hasRemoteIntent = !!REMOTE;

/** Remote classifier when configured, on-device otherwise. Never throws, never waits longer than the timeout. */
export async function classifyRemote(query: string, profile: Profile = profileContext()): Promise<Intent> {
  const local = classify(query, profile);
  if (!REMOTE) return local;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), INTENT_TIMEOUT_MS);
  try {
    const res = await fetch(REMOTE, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, profile }), signal: ctl.signal });
    if (!res.ok) return local;
    return parseIntent(await res.json(), query) ?? local;
  } catch { return local; } finally { clearTimeout(timer); }
}
