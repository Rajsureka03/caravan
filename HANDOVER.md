# Caravan handover for cofounders (updated Nov 20, 2026)

Everything built in the founder's Claude Code sessions of Nov 18–20, 2026 is in this repo (branch
`prototype-v2-social-mobile`, pull request #1; until it is merged, `main` is still the Nov 15 starting point). You can't open those
sessions, but `CLAUDE.md` (read automatically by Claude Code) and the build log carry the same context.

- Build log (shared from claude.ai): "Caravan build log: Nov 18–19, 2026"
- Website: https://caravan.rajsureka03.workers.dev (new design, real accounts)
- Old site, unchanged: https://caravan-preview.rajsureka03.workers.dev
- App in claude.ai (owner's): https://claude.ai/artifact/KS87xTVHAsBKetnufp7sgm

**Added Nov 20** (details in `CLAUDE.md`):
- Ask Caravan creates marketplace listings from a voice or text request (team review before they go live).
- Apply Kit: members add their resume (PDF or text, also from inside the Ask Caravan chat), check the details, and get
  copy-ready form fields, answers written for each job, a resume tailored to that job (PDF) and "Jobs I'd be strong
  for". Caravan never submits applications. Jobright's free Chrome extension is linked for one-click form filling.
- Team chat guards: garbled voice text and "do this for me" requests are no longer sent to the Caravan team.
- Paperclip's coding agents now run on a daily schedule with written job descriptions (section 5).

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
| Shared server routes | `preview-site/src/routes/` | share, social, voice, guide (Ask Caravan agent), resume (Apply Kit) |
| Team questions route | `caravan-site/src/team.ts` | "Ask the Caravan team" |
| Database changes | `supabase/migrations/` | `20261118_v2_members.sql` is applied |
| Paperclip back office | `ops/paperclip/` | README, Member Help agent, agent job descriptions (`agents/`), schedule (`agent-hours/`) |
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

Paperclip (http://127.0.0.1:3100) and its four agents run only on the founder's Mac, and only while it is on and awake.
When it's off, "Ask the Caravan team" questions wait (instant Ask Caravan answers are unaffected).

| Agent | What it does | When it runs |
|---|---|---|
| Member Help | Answers members' "Ask the Caravan team" questions (web research only); the answer arrives in the member's Messages | Always: a collector checks every 2 minutes (launchd `com.caravan.member-help`) |
| Caravan CEO | Plans, task breakdowns, status notes, reviews | 8, 9, 10 and 11 AM daily, only if it has an open task (launchd `com.caravan.agent-hours`) |
| Community & Growth | Drafts member messages, partner outreach and growth plans; never sends | Same schedule |
| Product Engineer | Code changes on its own branch in `~/caravan-agents`; never pushes or deploys | Same schedule |

- **Giving them work:** create a task in Paperclip and assign it; it's picked up at the next hour between 8 AM and noon
  (or wake the agent from its page). Results are written on the task. Product Engineer's branches are reviewed and
  merged by a person.
- **Job descriptions:** `ops/paperclip/agents/*.md` (copied into each agent's Instructions in Paperclip). Member Help's
  instructions are in `ops/paperclip/member-help/agent.mjs`.
- **Safety:** the three coding agents run Claude Code with every permission approved (Paperclip's older `claude_local`
  runner, Sonnet 5.5), because the sandboxed runner in paperclipai@2026.1117.0 doesn't start runs yet. A blocklist
  (`~/caravan-agents/.claude/settings.local.json`) denies push, merge, deploy, `gh`, `npx`, Supabase, Gmail and Drive;
  their rules forbid touching member questions. Switch them back to the sandboxed runner when Paperclip fixes it
  (old settings in `backups/paperclip-agents-runner-20261120.json`, local only).
- **Only Member Help answers members:** it alone holds `TEAM_BRIDGE_KEY`, and the collector hands back any member
  question that another agent or person reassigned or closed.
- **Costs:** the agents use the founder's Claude subscription. The "block new work when usage has no reliable price"
  budget setting was switched off on Nov 19, so subscription runs aren't blocked.
- **Stop the schedule:** `launchctl bootout gui/$(id -u)/com.caravan.agent-hours`.

To run Paperclip somewhere everyone can reach:

1. On an always-on server, follow Paperclip's Docker guide
   (https://github.com/paperclipai/paperclip/blob/master/docs/deploy/docker.md): clone Paperclip and run
   `docker compose -f docker/docker-compose.quickstart.yml up --build`. Use its authenticated mode and a private
   network (for example Tailscale); never expose it publicly.
2. Restore the founder's backup (`~/.paperclip/instances/default/data/backups/*.sql.gz`, ask the founder) or
   recreate the company, goal, project and agents as listed in `ops/paperclip/README.md`, pasting in the job
   descriptions from `ops/paperclip/agents/`.
3. Copy `ops/paperclip/member-help/agent.mjs`, make a new `TEAM_BRIDGE_KEY`, put it in that machine's
   `caravan-member-help/.env`, and update the same secret on the `caravan` Worker.
4. Run the collector there every 2 minutes (`agent.mjs --collect`) and the agent-hours wake script (`ops/paperclip/agent-hours/wake.sh`)
   at 8–11 AM; on macOS use the plists in those folders.
5. Give the coding agents a server account that has no deploy or GitHub push rights, since they run with every
   permission approved.

## 6. House rules

- Work on a branch and open a pull request; only merged work is deployed.
- Deploys and database changes get a founder's OK first.
- No restaurant deals scraped from Instagram or the web; deals come only from partner restaurants.
- Members' journals stay private unless they share them.
- Twilio texting is built but stays switched off.
- All sample data is labelled "Sample".

## 7. Open items

Founder actions:
- Merge pull request #1 so `main` matches what is live.
- Invite cofounders to Cloudflare, Supabase and the Anthropic Console (GitHub invites went out Nov 19; they expire after 7 days).
- Supabase Auth: add `https://caravan.rajsureka03.workers.dev` as the Site URL / redirect URL, set up custom SMTP for
  confirmation and reset emails, and switch on leaked-password protection.
- Instagram app keys and review (posting to Instagram).

Product work:
- Test the new features (voice listings, resume upload, tailored resumes, team questions) with real members on phones.
- Deploy the 1,257-job list to the old site (or retire its job list); apply the listing-views migration; ship the
  marketplace follow-up agent (each needs a founder's OK).
- Add full job descriptions to the jobs data so matching and tailored resumes can use them.
- Sync journals and chats across devices; move Paperclip off the founder's Mac; switch the coding agents back to
  Paperclip's sandboxed runner once it works.
- Outreach: the Community & Growth plan for AI communities and international student groups is in Paperclip task CAR-16
  (drafts only; the founder decides and sends). This week's plan is CAR-15.
