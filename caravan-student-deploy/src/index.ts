/* Caravan preview Worker: /api/dm/calls/* and /api/market/checkout are handled here; everything else is the static site in ./site. */
import { handleDmCalls, type Env as CallsEnv } from './routes/dmMeetings';
import { handleMarketCheckout, type MarketEnv } from './routes/marketCheckout';
import { handleRtcIce, type RtcEnv } from './routes/rtcIce';
import { handleAgent, handleAgentMatch, handleAgentThreads, type AgentEnv } from './routes/agent';
// Nov 21, 2026: Prototype v2 is the app at "/". Its server features are the same files the standalone "caravan" Worker uses.
import { handleShareApi, handleSharePage, type ShareEnv } from '../../preview-site/src/routes/share';
import { handleSocial, type SocialEnv } from '../../preview-site/src/routes/social';
import { handleVoice, type VoiceEnv } from '../../preview-site/src/routes/voice';
import { handleGuide, type GuideEnv } from '../../preview-site/src/routes/guide';
import { handleResume, type ResumeEnv } from '../../preview-site/src/routes/resume';
import { handleTeam, type TeamEnv } from '../../caravan-site/src/team';
// Nov 21, 2026: Caravan Studio (CopilotKit runtime for the post & story creator at /studio/)
import { handleCopilot, type CopilotEnv } from './routes/copilot';

type Env = CallsEnv & MarketEnv & RtcEnv & AgentEnv & ShareEnv & SocialEnv & VoiceEnv & GuideEnv & ResumeEnv & TeamEnv & CopilotEnv
  & { GOOGLE_MAPS_KEY?: string; GOOGLE_MAPS_MAP_ID?: string };

// app tabs with their own address (index.html: CaravanRoute PATH / tabOf)
// Nov 12, 2026 (Phase 1): every app page has an address; old ones (/community, /map, /jobs, /market, /sublease, /caravan, /academics, /ask) are rewritten in the page
const APP_PATH = /^\/(people|colleges|threads|community|feed|explore|events|internships|full-time|on-campus|my-jobs|jobs|ask|map|deals|caravan|subleases?|market|marketplace|academics|textbooks|tutoring|class-help|academic-support)\/?$/;
// Nov 21, 2026: the v2 app uses #hash pages, so each old address opens the matching v2 page (bookmarks and shared links keep working)
const V2_PAGE: Record<string, string> = {
  people: 'people', colleges: 'explore', threads: 'feed', community: 'feed', feed: 'feed', explore: 'explore', events: 'events',
  internships: 'jobs', 'full-time': 'jobs', 'on-campus': 'jobs', 'my-jobs': 'jobs', jobs: 'jobs', ask: 'home', map: 'food',
  deals: 'food', caravan: 'home', sublease: 'market', subleases: 'market', market: 'market', marketplace: 'market',
  academics: 'explore', textbooks: 'explore', tutoring: 'explore', 'class-help': 'explore', 'academic-support': 'explore',
};

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const p = url.pathname;
    if (p === '/api/share' || p.startsWith('/api/share/')) return handleShareApi(req, env, url);   // journal share links
    if (p.startsWith('/s/')) return handleSharePage(req, env, url);                                // a shared photo/video page
    if (p.startsWith('/api/social/')) return handleSocial(req, env, url);                           // Instagram posting (needs its secrets); Twilio stays off
    if (p === '/api/guide') return handleGuide(req, env, url);                                     // v2 Ask Caravan agent (Claude with ANTHROPIC_API_KEY, else Workers AI)
    if (p === '/api/voice' || p === '/api/where') return handleVoice(req, env, url);               // speech to text; approximate city
    if (p === '/api/resume') return handleResume(req, env, url);                                   // Apply Kit
    if (p.startsWith('/api/team/')) return handleTeam(req, env, url);                               // "Ask the Caravan team"
    if (p === '/api/copilotkit' || p.startsWith('/api/copilotkit/')) return handleCopilot(req, env);   // Caravan Studio (CopilotKit; 503 until ANTHROPIC_API_KEY)
    if (url.pathname.startsWith('/api/dm/calls/')) return handleDmCalls(req, env, url);
    if (url.pathname === '/api/market/checkout') return handleMarketCheckout(req, env, url);
    if (url.pathname === '/api/agent/threads') return handleAgentThreads(req, env);   // Threads: AI ranking and thread summaries (caravan-threads.js)
    if (url.pathname === '/api/agent/match') return handleAgentMatch(req, env);   // resume-first Job board (resume-matcher.js); same JSON as the page's own engine
    if (url.pathname === '/api/agent') return handleAgent(req, env);   // Caravan Agent: one Claude step; tools run in the browser (caravan-agent.js)
    if (url.pathname === '/api/rtc/ice') return handleRtcIce(req, env);   // WebRTC: STUN, plus TURN when Cloudflare TURN keys are set   // Stripe Checkout (503 until keys + payouts exist)
    // Map page (caravan-map.js): tells the browser whether Google Maps is set up. GOOGLE_MAPS_KEY is a browser key (restrict
    // it in Google Cloud to this site's addresses and the Maps JavaScript API); GOOGLE_MAPS_MAP_ID is optional (cloud styling
    // + Advanced Markers). Without a key the page uses its free OpenStreetMap map.
    if (url.pathname === '/api/maps-config') {
      return new Response(JSON.stringify({ googleMapsKey: env.GOOGLE_MAPS_KEY || '', googleMapId: env.GOOGLE_MAPS_MAP_ID || '' }),
        { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    }
    if (url.pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    }
    // Nov 11, 2026: the app's own addresses (it switches to them with pushState when you change tab) open the app.
    // Without this, reloading or sharing e.g. /textbooks gave the static server's 404. Only these paths: missing files
    // such as data/*.json must still return 404, because the app reads that as "not there".
    if (APP_PATH.test(url.pathname) && (req.method === 'GET' || req.method === 'HEAD')) {
      const key = url.pathname.replace(/^\/|\/$/g, '');
      return Response.redirect(new URL('/#' + (V2_PAGE[key] || 'home'), url).toString(), 302);
    }
    if (p === '/v2' || p === '/v2/') return Response.redirect(new URL('/', url).toString(), 301);
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
