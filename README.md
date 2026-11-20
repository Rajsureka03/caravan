# Caravan

Caravan connects immigrants and international students across the US with their people, culture events,
visa-sponsored jobs, a neighborhood marketplace, and food and nightlife.

**Live website:** https://caravan.rajsureka03.workers.dev

## Start here

- **New to the project?** Read [HANDOVER.md](HANDOVER.md): setup, where things live, deploying and the house rules.
- **Working with Claude Code?** It reads [CLAUDE.md](CLAUDE.md) automatically: what's built, decisions and open issues.
- **Quickest start:** open [claude.ai/code](https://claude.ai/code), connect GitHub, choose this repo and start a session.

## What's in this repo

| Folder | What it is |
|---|---|
| [`prototype-v2/`](prototype-v2) | The app. All screens, styles and logic are in `src.html`; `python3 build.py countries-110m.json` builds it |
| [`caravan-site/`](caravan-site) | The website (Cloudflare Worker `caravan`); `npx wrangler deploy` deploys it |
| [`preview-site/`](preview-site) | The previous site and the shared server routes (Ask Caravan, sharing, voice) |
| [`supabase/`](supabase) | Database migrations and functions |
| [`ops/paperclip/`](ops/paperclip) | The Paperclip AI back office and its Member Help agent |
| [`events-pipeline/`](events-pipeline), [`jobs-pipeline/`](jobs-pipeline) | Scripts that collect events and visa-sponsored jobs |

## Run it locally

```sh
git clone https://github.com/Rajsureka03/caravan.git
cd caravan/prototype-v2
python3 build.py countries-110m.json
open index.html
```

## Working together

Work on a branch, open a pull request, and deploy from `main` only after the founders agree. Keys live only in the
Cloudflare and Supabase dashboards, never in this repo.
