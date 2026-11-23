# Paperclip: Caravan's AI back office

[Paperclip](https://github.com/paperclipai/paperclip) (MIT, self-hosted) runs a team of AI agents that do Caravan's
team work: tasks, routines, budgets and approvals in one dashboard. It is a separate app for the founder and team,
not part of the member-facing app.

Set up Nov 19, 2026 on the founder's Mac.

## Open it

- Dashboard: http://127.0.0.1:3100 (only reachable on this Mac; no login in local mode)
- Start it after a restart: `cd ~ && npx paperclipai@2026.1117.0 run`
- Data, config, logs and hourly backups: `~/.paperclip/instances/default/`

## What's set up

- Company **Caravan** (task prefix `CAR`), monthly budget $20 (hard stop; change under Company settings).
- Goal: "Help every newcomer in the US find their people, events, jobs and food on Caravan".
- Project **Caravan app**, workspace `~/caravan-agents` (a git worktree of this repo on branch `agents/work`).
- Agents, **all paused** until the founder resumes them:
  | Agent | Role | Model | Does |
  |---|---|---|---|
  | Caravan CEO | ceo | claude-sonnet-5-5 | Breaks goals into small tasks, weekly plans and status notes |
  | Product Engineer | engineer | claude-opus-5-5 | Builds/fixes features on its own branch, rebuilds, commits; never pushes or deploys |
  | Community & Growth | cmo | claude-sonnet-5-5 | Drafts copy, onboarding messages, event and restaurant-partner outreach for review; never sends |
- Agents run Claude Code (`claude_local`) with this Mac's Claude login.
- No routines (schedules) yet; nothing runs on its own.

## Guardrails

- Agents work only in `~/caravan-agents`, never in this folder.
- `~/caravan-agents/.claude/CLAUDE.md` lists the rules: no deploys, pushes, merges, database or live-service changes,
  no secrets, no scraping deals, no reading members' private journals.
- `~/caravan-agents/.claude/settings.local.json` allows reading, editing, building and committing, and blocks `git push`,
  `gh`, `wrangler`/`npx`, `supabase`, `curl` and the Supabase, Cloudflare, Gmail and Drive connectors.
  Caveat: Paperclip's runner does not accept a "no permission prompts off" switch, so whether this blocklist is
  enforced inside Paperclip runs is unconfirmed. Keep reviewing each agent's work before pushing anything.
- The founder (or Claude Code with the founder's OK) reviews each agent branch, then pushes and deploys.

## First run (suggested)

1. In the dashboard, open **Agents**, resume **Product Engineer** only.
2. **New task**, assign it to Product Engineer, for example: "On phones, make the Explore tiles' text larger. Commit on a new branch."
3. Watch the run, read its summary, then review the branch: `git -C ~/caravan-agents log --oneline agents/work..`.
4. Pause the agent again if you're done.

## Remove it

Stop the server, then delete `~/.paperclip` and the worktree (`git worktree remove ~/caravan-agents` from this repo).

## Ask the Caravan team (Member Help), Nov 19, 2026

Members ask in Ask Caravan (chat or voice) on the website; questions that need research or a person, or every question
while the website has no ANTHROPIC_API_KEY, go to the team:

1. Website stores the question privately (`caravan-site/src/team.ts`, R2 `team/q/`, 5 per member / 30 per connection a day).
2. The collector (`member-help/agent.mjs --collect`, every 2 min via `member-help/com.caravan.member-help.plist`,
   **not installed yet; founder's choice**) files it as a Paperclip task assigned to **Member Help**.
3. Paperclip wakes Member Help (process adapter running `agent.mjs`), which asks Claude with web search and web reading
   only (no shell, files, connectors or user settings), comments the answer on the task, closes it, and sends it back.
4. The member's app polls `/api/team/mine` every minute; the answer appears in Messages from "Caravan team".

Config: `~/caravan-member-help/.env` (600; TEAM_BRIDGE_KEY matches the `caravan` Worker secret of the same name).

Known blocker: Paperclip won't start new work while the company has a dollar budget and a run it can't price
(Member Help runs on the Claude subscription). Either remove the company budget in Company settings, or give Member Help
an AI connection with an API key so its runs are priced.

## Features switched on (Nov 19, 2026)

At the founder's request, every experimental feature that stays on this Mac and needs no outside account is on (26 of 51
switches): notebook, cases, combined inbox, conference-room chat, plan decompositions, file viewer, beta skills, summaries,
status cards, decisions, fast responses, goals sidebar link, simplified-English interactions, first-task plan proposals,
isolated agent workspaces (by default), plus the ones Paperclip ships on. Left off on purpose: public MCP, chat / Google /
AWS / GitHub-bot / memory / external-object connectors, Grok and OpenAI integrations, managed-sandbox-only, environments,
AI connection routers, built-in agents, worktree run execution, and legacy, debug and developer modes.
Settings before the change: `backups/paperclip-instance-settings-20261119-1716.json`
(restore with `PATCH /api/instance/settings/experimental` and the old `experimental` values).
CEO, Product Engineer and Community & Growth stay paused (they run with every permission approved).

## Agent hours (Nov 20, 2026)
The CEO, Community & Growth and Product Engineer agents work **around the clock** on the founder's Mac (24/7 since Nov 23, 2026; was 8 AM–12 PM):
launchd job `com.caravan.agent-hours` runs `agent-hours/wake.sh` at 8, 9, 10 and 11 AM. It starts Paperclip if it
isn't running and wakes only agents that have open (todo / in progress) tasks; log in `~/caravan-agent-hours/wake.log`.
Assigning a task doesn't wake an agent by itself, so new tasks are picked up at the next hour in the window.

- They run on Paperclip's older `claude_local` runner with Sonnet 5.5 (Paperclip's bundled Claude Code can't run Opus 5.5),
  because the sandboxed runner in paperclipai@2026.1117.0 doesn't start runs. Switch back when Paperclip fixes it.
- Their blocklist (`~/caravan-agents/.claude/settings.local.json`) still denies push, merge, deploy, `gh`, `npx`,
  Supabase, Gmail and Drive; `curl` is allowed so they can reach Paperclip.
- Stop the schedule: `launchctl bootout gui/$(id -u)/com.caravan.agent-hours`

## Only Member Help answers members (Nov 20, 2026)
- `member-help/agent.mjs` hands any unanswered "Member question" task that was reassigned or closed back to Member Help
  (every 2 minutes, in the collector). Only Member Help's script holds `TEAM_BRIDGE_KEY`, which the website requires
  before it accepts an answer.
- The other agents' rules (`~/caravan-agents/.claude/CLAUDE.md`) forbid touching member questions, their blocklist
  denies reading `~/caravan-member-help`, and `agent-hours/wake.sh` never wakes them for member questions.

## Job descriptions (Nov 20, 2026)
Each coding agent's instructions (Paperclip's `AGENTS.md` for that agent) are kept here: `agents/ceo.md`,
`agents/community-growth.md`, `agents/product-engineer.md`. To change one, edit the file here, then paste it into
Paperclip (agent › Instructions) or PUT `/api/agents/<id>/instructions-bundle/file` with `{path:"AGENTS.md", content,
baseRevisionId}`. Member Help's instructions live in `member-help/agent.mjs` (SYSTEM).

## Six-agent team and phases (Nov 23, 2026, founders' decision)
- Team: **Caravan CEO** (coordinates, morning review, enforces DESIGN.md), **Product** `50f07511` (specs, acceptance
  criteria, Phase 1 "Launch Ready" checklist), **Design** `a0672bdf` (glass/motion/accessibility reviews and specs, no code),
  **Product Engineer** (builds on branches), **Community & Growth** (marketing drafts), **Sales** `8740a29a` (Phase 2
  preparation: lists from public pages, pitch drafts). **Member Help** stays separate and is never assigned anything.
  New agents copy the existing runner setup (claude_local, Sonnet 5.5, workspace `~/caravan-agents`, same rules files).
- **Phase 1 (now):** glass UI, 2–3 ambient background effects per page, polish. **Phase 2 (locked):** student sign-ups via
  LinkedIn, Instagram and Facebook; only a founder can unlock it, and even then agents only draft: no posting, sending,
  messaging or scraping.
- Job descriptions: `agents/ceo.md`, `product.md`, `design.md`, `product-engineer.md`, `community-growth.md`, `sales.md`
  (loaded into Paperclip; backups of the previous CEO and Community & Growth versions in `backups/`).
- `agent-hours/wake.sh` now wakes all six (every 30 minutes, 24/7 since Nov 23, 2026; only agents with open tasks that are not already working) and at 8 AM files a "Morning review" task for the
  CEO listing work finished in the last 24 hours.

## Arena prototype track (Nov 23, 2026, founders' decision)
The founders' 3D sports-arena brief (`briefs/2026-11-23-ceo-3d-arena.md`) runs as a Phase 1 **prototype track**: Product
specs floors and journeys, Design specs the 3D/glass/HUD world, Product Engineer builds `arena/` on its own branch
(three.js from cdnjs allowed, plain-list fallback, sample people only). The live app keeps today's standards until the
founders decide to switch. References for feel only (no Club Penguin characters/art/names); Phase 2 still founder-unlocked.
