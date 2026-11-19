# Caravan handover for cofounders (Nov 19, 2026)

Everything built in the founder's Claude Code sessions of Nov 18–19, 2026 is in this repo. You can't open those
sessions, but `CLAUDE.md` (read automatically by Claude Code) and the build log carry the same context.

- Build log (shared from claude.ai): "Caravan build log: Nov 18–19, 2026"
- Website: https://caravan.rajsureka03.workers.dev (new design, real accounts)
- Old site, unchanged: https://caravan-preview.rajsureka03.workers.dev
- App in claude.ai (owner's): https://claude.ai/artifact/KS87xTVHAsBKetnufp7sgm

## 1. Get set up (pick one)

**No install:** open https://claude.ai/code, connect GitHub, choose `Rajsureka03/caravan`, start a session and ask
for what you want. Claude reads `CLAUDE.md` first.

**Your own computer:** install git, Node.js 24+, Python 3 and Claude Code, then:

```sh
git clone https://github.com/Rajsureka03/caravan
cd caravan/prototype-v2 && python3 build.py countries-110m.json   # builds index.html + artifact.html
open index.html                                                    # preview (sample data, no server)
```

## 2. Where things live

| Part | Path | Notes |
|---|---|---|
| The whole app (UI, CSS, JS) | `prototype-v2/src.html` | Edit only this, then rebuild with `build.py` |
| Website Worker | `caravan-site/` | `build.sh` copies the built app; server routes in `src/` |
| Shared server routes | `preview-site/src/routes/` | share, social, voice, guide (Ask Caravan agent) |
| Team questions route | `caravan-site/src/team.ts` | "Ask the Caravan team" |
| Database changes | `supabase/migrations/` | `20261118_v2_members.sql` is applied |
| Paperclip back office | `ops/paperclip/` | README, Member Help agent, collector job file |
| Project handbook | `CLAUDE.md` | Rules, decisions, open issues |

## 3. Deploying the website

Needs a Cloudflare account invite from the founder (Manage Account › Members).

```sh
cd caravan-site
npx wrangler login      # once
npx wrangler deploy     # rebuilds site/ from prototype-v2, then deploys
```

One person deploys at a time, from `main`, after the change is merged. Check https://caravan.rajsureka03.workers.dev/api/guide
afterwards (`{"enabled":true,"engine":"claude"}`).

Secrets live only in the Cloudflare dashboard (Workers & Pages › caravan › Settings › Variables and Secrets):
`ANTHROPIC_API_KEY`, `TEAM_BRIDGE_KEY`, optional `INSTAGRAM_APP_ID` / `INSTAGRAM_APP_SECRET`. They can't be read back;
to use one elsewhere, create a new value and update it there. Never put keys in chat, email or files.

## 4. Accounts the founder invites you to

| Service | For | Where the founder invites |
|---|---|---|
| GitHub | Code | Repo › Settings › Collaborators |
| Cloudflare | Deploys, logs, secrets | Manage Account › Members |
| Supabase | Accounts, database | Organization › Settings › Team |
| Anthropic Console | AI keys and billing | Settings › Members |
| Meta developer app | Instagram posting | App roles |

## 5. What still runs on the founder's Mac

Paperclip (http://127.0.0.1:3100) with its agents, the Member Help agent and the 2-minute collector run only on the
founder's Mac. When it's off, "Ask the Caravan team" questions wait (instant Ask Caravan answers are unaffected).

To run it somewhere everyone can reach:

1. On an always-on server, follow Paperclip's Docker guide
   (https://github.com/paperclipai/paperclip/blob/master/docs/deploy/docker.md): clone Paperclip and run
   `docker compose -f docker/docker-compose.quickstart.yml up --build`. Use its authenticated mode and a private
   network (for example Tailscale); never expose it publicly.
2. Restore the founder's backup (`~/.paperclip/instances/default/data/backups/*.sql.gz`, ask the founder) or
   recreate the company, goal, project and agents as listed in `ops/paperclip/README.md`.
3. Copy `ops/paperclip/member-help/agent.mjs`, make a new `TEAM_BRIDGE_KEY`, put it in that machine's
   `caravan-member-help/.env`, and update the same secret on the `caravan` Worker.
4. Run the collector there every 2 minutes (`agent.mjs --collect`; on macOS use the plist in `ops/paperclip/member-help/`).
5. Keep the coding agents (CEO, Product Engineer, Community & Growth) paused: Paperclip runs them with every
   permission approved.

## 6. House rules

- Work on a branch and open a pull request; only merged work is deployed.
- Deploys and database changes get a founder's OK first.
- No restaurant deals scraped from Instagram or the web; deals come only from partner restaurants.
- Members' journals stay private unless they share them.
- Twilio texting is built but stays switched off.
- All sample data is labelled "Sample".

## 7. Open items

See the "Open items" list in the build log: Paperclip budget approval, Supabase Auth redirect URL, leaked-password
protection, Instagram keys, syncing journals and chats across devices, and moving Paperclip off the founder's Mac.
