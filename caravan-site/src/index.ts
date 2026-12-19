/* Caravan website Worker (Nov 18, 2026): the redesigned app at "/" plus the server features it uses.
 * The route handlers are the same files the old site uses (../../preview-site/src/routes), so there is one copy of each. */
import { handleCaravanAgent, type CaravanAgentEnv } from '../../preview-site/src/routes/caravanAgent';
import { handleShareApi, handleSharePage, type ShareEnv } from '../../preview-site/src/routes/share';
import { handleSocial, type SocialEnv } from '../../preview-site/src/routes/social';
import { handleVoice, type VoiceEnv } from '../../preview-site/src/routes/voice';
import { handleGuide, type GuideEnv } from '../../preview-site/src/routes/guide';
import { handleTeam, type TeamEnv } from './team';
import { handleResume, type ResumeEnv } from '../../preview-site/src/routes/resume';
import { handleEventVideos, type EventVideoEnv } from '../../preview-site/src/routes/eventVideos';
import { handleFrameCheck, type FrameCheckEnv } from '../../preview-site/src/routes/frameCheck';
import { handleTranslate, type TranslateEnv } from '../../preview-site/src/routes/translate';
import { handleFeedBad } from '../../preview-site/src/routes/feedBad';
import { handleJobSearch } from '../../preview-site/src/routes/jobSearch';
import { handleEventSearch } from '../../preview-site/src/routes/eventSearch';
import { handleSchoolVerify } from '../../preview-site/src/routes/schoolVerify';
import { handleH1bPosts, refreshH1bPosts } from '../../preview-site/src/routes/h1bPosts';
import { handleLinkedInFeed, type LinkedInFeedEnv } from '../../preview-site/src/routes/linkedinFeed';
import { handleCopilot, type CopilotEnv } from '../../preview-site/src/routes/copilot';
import { handleAdvisor, type AdvisorEnv } from '../../preview-site/src/routes/advisor';
import { handleMenu, type MenuEnv } from '../../preview-site/src/routes/menu';
import { handleCuratedFeed, type CuratedFeedEnv } from '../../preview-site/src/routes/curatedFeed';
import { handleFoodFeed, type FoodFeedEnv } from '../../preview-site/src/routes/foodFeed';   // Dec 11, 2026: Food › Videos
import { handleFoodLive, type FoodLiveEnv } from '../../preview-site/src/routes/foodLive';   // Pass 405: nationwide /food live details + public menus
import { handleFeedTopic, type FeedTopicEnv } from '../../preview-site/src/routes/feedTopic';   // Pass 406: /feed topic search
import { handleAskResearch, type AskResearchEnv } from '../../preview-site/src/routes/askResearch';   // Pass 407: /ask .edu-first Q&A
import { handleListingPills, type ListingPillsEnv } from '../../preview-site/src/routes/listingPills';
import { handleListingCheck, type ListingCheckEnv } from '../../preview-site/src/routes/listingCheck';
import { handleFeedTags } from '../../preview-site/src/routes/feedTags';   // Pass 186: Feed post category pills + place (members only)
import { handleFormHelp } from '../../preview-site/src/routes/formHelp';
import { handleBrowserSession, type BrowserSessionEnv } from '../../preview-site/src/routes/browserSession';
import { handleTeamListing } from './teamListing';
import { handleTeamEvent } from './teamEvent';
import { handleGeo } from '../../preview-site/src/routes/geo';
import { handleJobDetail } from '../../preview-site/src/routes/jobDetail';   // Pass 116: full postings inside Caravan
import { handleJobBrief } from '../../preview-site/src/routes/jobBrief';
import { handleSchoolIcon } from '../../preview-site/src/routes/schoolIcon';
import { handleFeedMedia } from '../../preview-site/src/routes/feedMedia';
import { handlePlaceMedia, type PlaceMediaEnv } from '../../preview-site/src/routes/placeMedia';
import { handleGPhotos, type GPhotosEnv } from './gphotos';   // Pass 368
import { handleVenueCards, handleVenuePhoto, type VenuesEnv } from '../../preview-site/src/routes/venues';   // Pass 284: Google Places + Tripadvisor venue cards (off until keys are set)   // Pass 208: restaurant / venue photos (Google Places if keyed, else free-licence Wikimedia)   // Pass 206: live Feed pictures (YouTube / Instagram / website og:image)   // Pass 197: University tab icon   // Pass 195: scannable role brief (members only)
import { handleSessionKeep } from './sessionKeep';   // Pass 217: stay signed in (HttpOnly refresh-token copy)
import { handleAgentMcp, handleEventbriteStatus } from '../../preview-site/src/routes/agentMcp';   // Pass 274: Caravan Agent MCP server (members only)
import { handleApplyStart, handleApplyCallback } from '../../preview-site/src/routes/applyPass';   // Pass 115: external apply pass-through   // Pass 111: address search for the Food & Nightlife location tool

type Env = GPhotosEnv & PlaceMediaEnv & VenuesEnv & BrowserSessionEnv & CaravanAgentEnv & ShareEnv & SocialEnv & VoiceEnv & GuideEnv & TeamEnv & ResumeEnv & CopilotEnv & AdvisorEnv & MenuEnv & CuratedFeedEnv & FoodFeedEnv & FoodLiveEnv & FeedTopicEnv & AskResearchEnv & ListingPillsEnv & ListingCheckEnv & { ASSETS: { fetch(req: Request): Promise<Response> } };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

// Dec 2, 2026 (security audit): security headers on every response; CSP is report-only for now. Undo: restore backups/patches-20261130/index.ts.pre-headers
function withSecurity(res: Response): Response {
  if (res.status === 101 || (res.status >= 300 && res.status < 400)) return res;
  const r = new Response(res.body, res), h = r.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('X-Frame-Options', 'SAMEORIGIN');
  h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  h.set('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self), payment=()');
  h.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  h.set('Content-Security-Policy-Report-Only', "default-src 'self'; script-src 'self' 'unsafe-inline' https://accounts.google.com https://www.youtube.com https://*.daily.co https://www.eventbrite.com; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.daily.co wss://*.daily.co; img-src 'self' data: blob: https:; media-src 'self' blob: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; frame-src https:; frame-ancestors 'self'; base-uri 'self'; object-src 'none'");
  return r;
}

// Dec 2, 2026 (Pass 55): AI routes need a signed-in member. The site sends the member's Supabase token on every /api/
// call (build.sh wraps fetch); it is checked with Supabase and remembered for 5 minutes per Worker instance.
// AI routes need a signed-in member
const AI_ROUTES = ['/api/guide', '/api/copilotkit', '/api/menu', '/api/advisor', '/api/translate', '/api/resume', '/api/event-videos', '/api/event-search', '/api/job-search', '/api/h1b-posts', '/api/linkedin-feed', '/api/listing-pills', '/api/listing-check', '/api/feed-tags', '/api/form-help', '/api/job-brief', '/api/feed-topic', '/api/ask-research'];
const okTokens = new Map<string, number>();
async function signedIn(req: Request, env: { SUPABASE_URL: string; SUPABASE_ANON_KEY: string }): Promise<boolean> {
  const m = /^Bearer (.{20,4000})$/.exec(req.headers.get('authorization') || ''); if (!m) return false;
  const t = m[1], until = okTokens.get(t); if (until && until > Date.now()) return true;
  try { const r = await fetch(env.SUPABASE_URL + '/auth/v1/user', { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: 'Bearer ' + t } });
    if (!r.ok) return false; if (okTokens.size > 5000) okTokens.clear(); okTokens.set(t, Date.now() + 5 * 60e3); return true; } catch { return false; }
}
function needsMember(req: Request, p: string): boolean {
  if (req.method === 'OPTIONS') return false;
  if (p === '/api/caravan-agent/run') return true;   // the agent itself still answers GET status for everyone
  if (p === '/api/agent-mcp') return true;   // Pass 274
  return AI_ROUTES.some(r => p === r || p.startsWith(r + '/'));
}

async function route(req: Request, env: Env, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
    const url = new URL(req.url), p = url.pathname;
    if (needsMember(req, p) && !(await signedIn(req, env))) return json({ error: /^Bearer ./.test(req.headers.get('authorization') || '') ? 'session_expired' : 'sign_in', message: 'Sign in to Caravan to use this.' }, 401);   // Pass 335: a stale token says session_expired so the client refreshes and retries
    if (p === '/api/session-keep') return handleSessionKeep(req, env, url);   // Pass 217
    if (p === '/api/eventbrite-status') return handleEventbriteStatus(env);   // Pass 418: public health check (no secrets returned)
    if (p === '/api/agent-mcp') return handleAgentMcp(req, env);   // Pass 274: MCP tools over HTTP, the member's own token (RLS)
    if (p === '/api/caravan-agent' || p.startsWith('/api/caravan-agent/')) return handleCaravanAgent(req, env, url, {}, ctx);   // Caravan agent, web + mobile (Nov 29, 2026)
    if (p === '/api/share' || p.startsWith('/api/share/')) return handleShareApi(req, env, url);   // journal share links
    if (p.startsWith('/s/')) return handleSharePage(req, env, url);                                // a shared photo/video page
    if (p.startsWith('/api/social/')) return handleSocial(req, env, url);                           // Instagram posting (needs its secrets); Twilio stays off
    if (p === '/api/copilotkit' || p.startsWith('/api/copilotkit/')) return handleCopilot(req, env, url);   // Ask Caravan on CopilotKit (Nov 22, 2026)
    if (p === '/api/food-live' || p === '/api/food-menu') return handleFoodLive(req, env, url);   // Pass 405
    if (p === '/api/feed-topic') return handleFeedTopic(req, env, url);   // Pass 406
    if (p === '/api/ask-research') return handleAskResearch(req, env, url);   // Pass 407
    if (p === '/api/food-feed') return handleFoodFeed(req, env, url);   // Dec 11, 2026: Food › Videos (3 streams, confirmation-only tags)
    if (p === '/api/curated-feed') return handleCuratedFeed(req, env, url);   // Nov 27, 2026: Feed › Videos & events (YouTube + Instagram, fallback list)
    if (p === '/api/listing-pills') return handleListingPills(req, env, url);
    if (p === '/api/feed-tags') return handleFeedTags(req, env, url);   // Pass 186 (Dec 6, 2026): AI category pills + public place for a new Feed post
    if (p === '/api/form-help') return handleFormHelp(req, env as any, url);   // Dec 3, 2026: AI answers an event's sign-up questions from the member's profile (members only)
    if (p === '/api/listing-check') return handleListingCheck(req, env, url);   // Dec 2, 2026: does the photo match the title? (members only)   // Dec 2, 2026: Market listing pills (members only)
    if (p === '/api/school-icon') return handleSchoolIcon(req, env, url);
    if (p === '/api/feed-media') return handleFeedMedia(req, env, url, undefined, ctx);
    if (p === '/api/venue-cards') return handleVenueCards(req, env, url, undefined, ctx);   // Pass 284 (Dec 10, 2026): Food & Nightlife cards: dish photos + Google / Tripadvisor ratings
    if (p === '/api/venue-photo') return handleVenuePhoto(req, env, url);
    // Pass 390 (Raj): Sign In with LinkedIn removed (no LinkedIn connections on Caravan)
    if (p.startsWith('/api/gphotos/')) return handleGPhotos(req, env, url);   // Pass 368: Google Photos Picker for Marketplace photos
    if (p === '/api/place-media') return handlePlaceMedia(req, env, url, undefined, ctx);   // Pass 208 (Dec 7, 2026): Feed restaurant / event fallback photos   // Pass 206 (Dec 7, 2026): Feed meetup / food card pictures, cached 24 h   // Pass 197 (Dec 7, 2026): a college's own site icon, served by Caravan
    if (p === '/api/job-brief') return handleJobBrief(req, env, url);   // Pass 195 (Dec 7, 2026): AI scannable brief; notices kept verbatim
    if (p === '/api/job-detail') return handleJobDetail(req, env, url);   // Pass 116: Greenhouse / Lever / Ashby / Workday / Oracle / Eightfold postings
    if (p === '/api/apply/start') return handleApplyStart(req, env as any, url);   // Pass 115: single-use apply token + tracked URL
    if (p === '/apply/callback') return handleApplyCallback(req, env as any, url);   // Pass 115: return landing (serves the app)
    if (p === '/api/geo') return handleGeo(req, env, url);   // Pass 111 (Dec 4, 2026): address search + pin names (Photon / OpenStreetMap, no key)
    if (p === '/api/menu') return handleMenu(req, env, url);   // Nov 25, 2026: restaurant menus (Food & nightlife)
    if (p === '/api/advisor') return handleAdvisor(req, env, url);   // School advisor: answers from one school's .edu site (Nov 23, 2026)
    if (p === '/api/guide') return handleGuide(req, env, url);                                     // Ask Caravan agent (needs ANTHROPIC_API_KEY)
    if (p === '/api/voice' || p === '/api/where') return handleVoice(req, env, url);               // speech to text; approximate city
    if (p === '/api/resume') return handleResume(req, env, url);                                   // Apply Kit: read a resume, tailor answers to a job
    if (p === '/api/event-videos') return handleEventVideos(req, env, url);   // Nov 27, 2026: Feed event videos
    if (p === '/api/frame-check') return handleFrameCheck(req, env, url);   // Nov 27, 2026: registration inside Caravan
    if (p === '/api/h1b-posts') return handleH1bPosts(req, env as any, url);   // Nov 28, 2026: H-1B roles in LinkedIn posts
    if (p === '/api/school-verify') return handleSchoolVerify(req, env as any, url);   // Nov 28, 2026: school email codes by email
    if (p === '/api/event-search') return handleEventSearch(req, env as any, url);   // Nov 28, 2026: Events search across the web
    if (p === '/api/job-search') return handleJobSearch(req, env as any, url);   // Nov 28, 2026: Jobs search across job boards
    if (p === '/api/feed-bad') return handleFeedBad(req, env as any, url);   // Nov 27, 2026: unavailable Feed posts
    if (p === '/api/translate') return handleTranslate(req, env, url);   // Nov 27, 2026: Messages translation
    if (p === '/api/linkedin-feed') return handleLinkedInFeed(req, env, url);   // Nov 27, 2026: LinkedIn posts in the Feed
    if (p.startsWith('/api/team/')) return handleTeam(req, env, url);                               // "Ask the Caravan team" (answered by Paperclip's Member Help agent)
    if (p === '/team/event') return handleTeamEvent(req, env, url);   // Dec 3, 2026: approve / reject a member event from the team email
    if (p === '/team/listing') return handleTeamListing(req, env, url);   // Dec 3, 2026: approve / reject a Market listing from the team email
    if (p === '/api/browser/session') return handleBrowserSession(req, env);   // Dec 3, 2026 (Pass 99): live cloud browser for Workday / iCIMS / Oracle applications (needs BROWSERBASE_API_KEY)
    if (p === '/api/v1/integrations/whatsapp/webhook') return forwardWhatsAppWebhook(req, env, url);   // Dec 5, 2026 (Pass 154): Meta webhook alias → Supabase msg-wa-webhook
    if (p.startsWith('/api/')) return json({ error: 'not_found' }, 404);
    if (p === '/v2' || p === '/v2/') return Response.redirect(new URL('/', url).toString(), 301);   // old links to the side page
    // Dec 18, 2026: old welcome-orb links. /next is a static export, so its next.config redirects would not apply here.
    if (/^\/(revolve|orb)\/?$/.test(p)) return Response.redirect(new URL('/', url).toString(), 301);
    if (/^\/next\/(revolve|orb)\/?$/.test(p)) return Response.redirect(new URL('/next/', url).toString(), 301);
    if (/^\/(d|js|i)\//.test(p) || p.startsWith('/next/_next/static/')) {   // Pass 376 (Raj): a missing hashed file must never be cached for a year (it broke school search for a member; Dec 15, 2026: also /next's build files, a mid-deploy 404 blanked Privacy)
      const r = await env.ASSETS.fetch(req); if (r.status === 200 || r.status === 304) return r;
      const h = new Headers(r.headers); h.set('cache-control', 'no-store'); return new Response(r.body, { status: r.status, headers: h });
    }
    return env.ASSETS.fetch(req);
}

export default {
  async fetch(req: Request, env: Env, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
    return withSecurity(await route(req, env, ctx));
  },
  // Nov 28, 2026 (Raj): every 12 hours (wrangler.jsonc "triggers"), refresh the H-1B LinkedIn post searches members ran
  async scheduled(_c: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> { ctx.waitUntil(refreshH1bPosts(env as any)); },
} satisfies ExportedHandler<Env>;

// Dec 5, 2026 (Pass 154): the WhatsApp webhook can be registered in Meta under caravan's own domain. The body is passed through
// byte-for-byte so the X-Hub-Signature-256 check in the Edge Function still holds; nothing is logged or stored here.
async function forwardWhatsAppWebhook(req: Request, env: { SUPABASE_URL: string }, url: URL): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const r = await fetch(env.SUPABASE_URL + '/functions/v1/msg-wa-webhook' + url.search, {
    method: req.method,
    headers: { 'content-type': req.headers.get('content-type') || 'application/json', 'x-hub-signature-256': req.headers.get('x-hub-signature-256') || '' },
    body: req.method === 'POST' ? await req.arrayBuffer() : undefined,
  });
  return new Response(r.body, { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'text/plain', 'cache-control': 'no-store' } });
}
