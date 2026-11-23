/* Caravan website Worker (Nov 18, 2026): the redesigned app at "/" plus the server features it uses.
 * The route handlers are the same files the old site uses (../../preview-site/src/routes), so there is one copy of each. */
import { handleShareApi, handleSharePage, type ShareEnv } from '../../preview-site/src/routes/share';
import { handleSocial, type SocialEnv } from '../../preview-site/src/routes/social';
import { handleVoice, type VoiceEnv } from '../../preview-site/src/routes/voice';
import { handleGuide, type GuideEnv } from '../../preview-site/src/routes/guide';
import { handleTeam, type TeamEnv } from './team';
import { handleResume, type ResumeEnv } from '../../preview-site/src/routes/resume';
import { handleCopilot, type CopilotEnv } from '../../preview-site/src/routes/copilot';
import { handleAdvisor, type AdvisorEnv } from '../../preview-site/src/routes/advisor';
import { handlePersona, type PersonaEnv } from '../../preview-site/src/routes/persona';

type Env = ShareEnv & SocialEnv & VoiceEnv & GuideEnv & TeamEnv & ResumeEnv & CopilotEnv & AdvisorEnv & PersonaEnv & { ASSETS: { fetch(req: Request): Promise<Response> } };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url), p = url.pathname;
    if (p === '/api/share' || p.startsWith('/api/share/')) return handleShareApi(req, env, url);   // journal share links
    if (p.startsWith('/s/')) return handleSharePage(req, env, url);                                // a shared photo/video page
    if (p.startsWith('/api/social/')) return handleSocial(req, env, url);                           // Instagram posting (needs its secrets); Twilio stays off
    if (p === '/api/copilotkit' || p.startsWith('/api/copilotkit/')) return handleCopilot(req, env, url);   // Ask Caravan on CopilotKit (Nov 22, 2026)
    if (p === '/api/persona') return handlePersona(req, env, url);   // Sample members reply, labelled (Nov 23, 2026)
    if (p === '/api/advisor') return handleAdvisor(req, env, url);   // School advisor: answers from one school's .edu site (Nov 23, 2026)
    if (p === '/api/guide') return handleGuide(req, env, url);                                     // Ask Caravan agent (needs ANTHROPIC_API_KEY)
    if (p === '/api/voice' || p === '/api/where') return handleVoice(req, env, url);               // speech to text; approximate city
    if (p === '/api/resume') return handleResume(req, env, url);                                   // Apply Kit: read a resume, tailor answers to a job
    if (p.startsWith('/api/team/')) return handleTeam(req, env, url);                               // "Ask the Caravan team" (answered by Paperclip's Member Help agent)
    if (p.startsWith('/api/')) return json({ error: 'not_found' }, 404);
    if (p === '/v2' || p === '/v2/') return Response.redirect(new URL('/', url).toString(), 301);   // old links to the side page
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
