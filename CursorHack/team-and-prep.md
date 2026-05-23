# Team & Pre-Event Prep

## Team formation

- Teams are 2–4 people. Solo is allowed but tougher under this rubric.
- Team lock is **May 23, 10:40 AM MDT**. After that, you can't change the roster.
- 80 builders are in the **Free Pool**. Send invites or accept invites early.
- Aim for complementary skills: at least one strong full-stack + one strong UI + one demo communicator.

### Ideal 4-person team shape

| Role | Responsibilities |
| --- | --- |
| **Lead / Architect** | Scope, repo setup, deployment, integration |
| **Frontend / UX** | UI, screenshots, demo polish |
| **Backend / AI** | APIs, models, agents, data layer |
| **Pitch + glue** | Pitch script, README, README screenshots, fixes blockers |

If you're 2 or 3, collapse roles but keep "pitch + screenshots" owned by someone explicitly.

## Pre-event environment checklist

- [ ] Cursor: latest version, signed in, `.cursorrules` template ready
- [ ] GitHub: signed in on laptop, can `git push` over HTTPS or SSH
- [ ] Node.js LTS installed
- [ ] Python 3.11+ installed (with `uv` or `pipx` if you use it)
- [ ] Package manager: `pnpm` or `npm` working
- [ ] Docker installed (only if you'll need it)
- [ ] A deploy target ready: Vercel, Netlify, Railway, Render, Fly.io — your pick
- [ ] An OpenAI / Anthropic / OpenRouter key, or at least know the Cursor credit flow
- [ ] Basic starter templates bookmarked (Next.js, FastAPI, Vite + React, etc.)

## Things to bring physically

- Laptop + charger + spare adapter
- Headphones
- Phone hotspot, in case venue Wi-Fi gets crowded
- Water bottle and snacks
- Notebook + pen for the prompt briefing

## Pre-bake these templates

Have them sitting in a folder on your laptop or as private GitHub templates so you can clone fast:

1. **Next.js + Tailwind + shadcn/ui** starter
2. **FastAPI + SQLite** starter
3. **Vite + React** minimal starter
4. **`.cursorrules`** template you like
5. A `README.md` template with the headings: Problem, Solution, Demo, Stack, How to run, Built with Cursor, Team

You can transcribe the prompt and idea into one of these in <10 minutes.

## Communication

- Pick a chat channel before Day 1 starts (Discord, Slack, or the event Chat).
- Pin: repo URL, deploy URL, submission link, screenshot folder.
- Agree on a "freeze" rule: at a set time on Day 2 morning, no new features.
