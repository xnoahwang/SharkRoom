# Cursor Hackathon SAIT — Prep Hub

Your single source of truth for the weekend. Open these in order.

## Quick facts

- **Event:** Cursor Hackathon SAIT
- **Venue:** SAIT Aldred Centre, Calgary, AB T2M 4W7
- **Starts:** May 23, 8:00 AM MDT (Day 1)
- **Submission deadline:** May 24, 11:00 AM MDT
- **Judging:** May 24, 12:15 PM MDT
- **Prompt:** TBD (revealed at 11:00 AM Day 1 during Prompt Briefing)
- **Tool:** Cursor (must be used meaningfully — judges weigh this)
- **Team size:** 2–4 builders
- **Field:** 16 teams, 80 in free pool, 128 active participants

## Documents in this folder

| File | What it's for |
| --- | --- |
| [event-overview.md](./event-overview.md) | Venue, format, key milestones |
| [schedule.md](./schedule.md) | Full Day 1 + Day 2 timeline |
| [rules-and-judging.md](./rules-and-judging.md) | Phases, AI screening, scoring rubric |
| [submission-checklist.md](./submission-checklist.md) | Exactly what to prepare and submit |
| [strategy.md](./strategy.md) | How to score high against the rubric |
| [cursor-mastery.md](./cursor-mastery.md) | Cutting-edge Cursor features that win the "meaningful Cursor use" criterion |
| [team-and-prep.md](./team-and-prep.md) | Pre-event setup, team formation, environment |
| [ideas-scratchpad.md](./ideas-scratchpad.md) | Brainstorm space for ideas + prompt notes |
| [day-of-playbook.md](./day-of-playbook.md) | Hour-by-hour playbook for both days |
| [product-tiers.md](./product-tiers.md) | Pitch Room Simulator — tiered feature spec |
| [todo.md](./todo.md) | Phase-ordered, role-tagged build checklist |

## Team roles (2-person split)

Two-person team. Roles are fixed for the weekend — no swapping mid-build.

### Person A — Backend / AI / orchestration

- **Owns:** API routes, LLM calls, agent prompts, debate orchestration, Gemini video pipeline, Q&A generation/evaluation, MCP server, `.cursor/rules/`, repo + branch hygiene
- **File ownership:** `src/lib/`, `src/app/api/`, `tools/mcp-server/`, prompts, `.cursor/rules/`, `docs/plans/` (drafts plans first)
- **Cursor pattern:** one main window most of the time. Use Agents Window with 2 parallel agents only during Phase 5 when Q&A backend and MCP server can ship in parallel.

### Person B — Frontend / UX / demo + deployment

- **Owns:** Next.js scaffold, all UI components, Vercel deploy, screenshots, demo script, sample pitch + cached video + Q&A answers, README
- **File ownership:** `src/app/(routes)/`, `src/components/`, `src/styles/`, `samples/`, `README.md`, demo assets
- **Cursor pattern:** one main window most of the time. Pull from main when A pushes API contracts.

### Coordination rules

- Default Cursor pattern: solo windows on parallel feature branches. Push and pull through `main`.
- Whoever pushed last resolves merge conflicts.
- One person blocked >15 min: pair on it, then split again.
- A drafts plans in Plan sub-mode and saves to `docs/plans/`. B reads them so the architecture isn't a black box.
- Hard freeze at 10:30 AM Day 2 — no new features, only bug fixes.

See `todo.md` for the full phase-by-phase split with [A] and [B] tags on every task.

## Top 5 things that matter most

1. **Make the repo PUBLIC before submitting.** Private repos can't be screened by AI.
2. **Upload screenshots** (up to 5). They directly drive your visual UX score.
3. **Solve a real, clearly-stated problem.** 65% of the rubric depends on it (Innovation + Tech + Functional + Problem-Solution Fit).
4. **Ship a working core loop.** A small demo that works beats a big demo that doesn't.
5. **Use Cursor meaningfully.** Judges look for evidence of clever AI-assisted engineering, not just typing in a chat.

## Countdown checklist (before you walk in)

- [ ] Cursor installed, signed in, latest version
- [ ] GitHub account ready, can create public repos
- [ ] Node, Python, or whatever stack you'd default to is installed
- [ ] Laptop charged, charger packed, backup adapter
- [ ] Read every doc in this folder once
- [ ] Idea seeds reviewed in `ideas-scratchpad.md`
- [ ] Submission template filled in `submission-checklist.md`
