/* Caravan preview Worker: /api/dm/calls/* and /api/market/checkout are handled here; everything else is the static site in ./site. */
import { handleDmCalls, type Env as CallsEnv } from './routes/dmMeetings';
import { handleMarketCheckout, type MarketEnv } from './routes/marketCheckout';
import { handleRtcIce, type RtcEnv } from './routes/rtcIce';
import { handleAgent, handleAgentMatch, handleAgentThreads, type AgentEnv } from './routes/agent';
import { handlePlaces, type PlacesEnv } from './routes/places';
import { handleShareApi, handleSharePage, type ShareEnv } from './routes/share';
import { handleSocial, type SocialEnv } from './routes/social';
import { handleVoice, type VoiceEnv } from './routes/voice';
import { handleGuide, type GuideEnv } from './routes/guide';

type Env = CallsEnv & MarketEnv & RtcEnv & AgentEnv & PlacesEnv & ShareEnv & SocialEnv & VoiceEnv & GuideEnv & { GOOGLE_MAPS_KEY?: string; GOOGLE_MAPS_MAP_ID?: string };

// app tabs with their own address (index.html: CaravanRoute PATH / tabOf)
// Nov 12, 2026 (Phase 1): every app page has an address; old ones (/community, /map, /jobs, /market, /sublease, /caravan, /academics, /ask) are rewritten in the page
const APP_PATH = /^\/(people|colleges|threads|community|feed|explore|events|sponsored-jobs|internships|full-time|on-campus|my-jobs|jobs|ask|map|deals|caravan|subleases?|market|marketplace|academics|textbooks|tutoring|class-help|academic-support)\/?$/;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/dm/calls/')) return handleDmCalls(req, env, url);
    if (url.pathname === '/api/market/checkout') return handleMarketCheckout(req, env, url);
    if (url.pathname === '/api/agent/threads') return handleAgentThreads(req, env);   // Threads: AI ranking and thread summaries (caravan-threads.js)
    if (url.pathname === '/api/agent/match') return handleAgentMatch(req, env);   // resume-first Job board (resume-matcher.js); same JSON as the page's own engine
    if (url.pathname === '/api/agent') return handleAgent(req, env);   // Caravan Agent: one Claude step; tools run in the browser (caravan-agent.js)
    if (url.pathname === '/api/places') return handlePlaces(req, env, url);   // Food & nightlife: live Google Places, nearest first (503 until GOOGLE_PLACES_KEY is set)
    if (url.pathname === '/api/share' || url.pathname.startsWith('/api/share/')) return handleShareApi(req, env, url);   // journal share links (503 until the R2 bucket SHARE_BUCKET exists; see routes/share.ts)
    if (url.pathname.startsWith('/s/')) return handleSharePage(req, env, url);
    if (url.pathname.startsWith('/api/social/')) return handleSocial(req, env, url);   // WhatsApp + Instagram sending (503 until their secrets are set; see routes/social.ts)   // share page + media (needs "/s/*" in run_worker_first)
    if (url.pathname === '/api/guide') return handleGuide(req, env, url);   // Nov 18, 2026: Ask Caravan agent on the website (/v2); 503 until ANTHROPIC_API_KEY (routes/guide.ts)
    if (url.pathname === '/api/voice' || url.pathname === '/api/where') return handleVoice(req, env, url);   // Nov 18, 2026: speech to text (Workers AI) + approximate city, so no browser/system setting is needed (routes/voice.ts)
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
      return env.ASSETS.fetch(new Request(new URL('/', url).toString(), req));
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
