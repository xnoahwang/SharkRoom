# Cursor Strategy & Tactics

The judges in the Final Round score "meaningful use of Cursor" as one of four criteria. This doc is your end-to-end plan for that — what to set up, how to work, and what to demo.

## The strategy in one paragraph

Cursor usage doesn't decide whether you reach the Top 8. It decides where you land in the Top 3 once you're there. So treat Cursor as **invisible during build** (just how you work), **visible at submission** (artifacts in your repo prove intention), and **demonstrable in the live demo** (one rehearsed moment that signals "we actually know this tool").

## Tiered tactics

```
Tier 1 — Repo artifacts (set up once, judges see them in your repo)
Tier 2 — Working habits (use them during the build, they make code better)
Tier 3 — The live demo moment (pick one, rehearse it)
```

You should do all of Tier 1, most of Tier 2, and exactly one Tier 3 thing.

---

## Tier 1 — Repo artifacts

These are things that live in your repository. When judges open the repo (or when AI screening crawls it), these signals show up immediately.

### 1.1 `.cursor/rules/` directory

The current Cursor rules system uses **multiple `.mdc` files** in a `.cursor/rules/` directory at the repo root. Each file has optional YAML frontmatter that controls when it's auto-injected into the model's context.

Inclusion modes:

- `alwaysApply: true` — included in every chat
- `description` + `globs` — included when matching files are touched (e.g., `**/*.tsx`)
- agent-requested — model decides when to pull it in
- manual only — only when you `@`-reference it

**Set up four rule files on Day 1, right after the prompt drops:**

#### `.cursor/rules/00-project.mdc`

```md
---
description: Project context and goals
alwaysApply: true
---

# Project

[Project name] solves [one-sentence problem] for [specific user].

## Core loop

1. User does X
2. System does Y
3. User gets Z

## Out of scope

- [Things you are explicitly NOT building]

## Hackathon constraints

- ~6 hours of build time. Prefer simple, working solutions over clever, partial ones.
- The demo path must run end-to-end without manual fudging.
- Repo must remain submission-ready: public, clean README, no secrets.
```

#### `.cursor/rules/10-stack.mdc`

```md
---
description: Stack and conventions
globs: ["**/*.ts", "**/*.tsx", "**/*.py"]
---

# Stack

- Frontend: [Next.js 15 / Vite + React / etc.]
- Backend: [FastAPI / Next.js route handlers / etc.]
- DB: [SQLite via Prisma / SQLModel / etc.]
- Auth: keep minimal for the demo

# Conventions

- Server code lives in `src/server/`
- Client components colocated with routes
- Shared types in `src/types/`
- All API routes return `{ ok: true, data }` or `{ ok: false, error }`
- No feature ships without a happy-path test
```

#### `.cursor/rules/20-style.mdc`

```md
---
description: Code style
alwaysApply: true
---

# Style

- Prefer named exports
- No default exports except Next.js page/layout files
- Early returns; avoid deep nesting
- Throw typed errors at boundaries; never silently catch
- Comments explain "why", not "what"
- Functions under 40 lines
- No `any`. Use `unknown` and narrow.
```

#### `.cursor/rules/30-cursor-usage.mdc`

```md
---
description: How we use Cursor on this project
alwaysApply: true
---

# Working in Cursor

- Multi-step features start in Plan sub-mode (Shift+Tab in Agent input).
  Save the plan to `docs/plans/<feature>.md` before executing.
- For inline edits, prefer Cmd+K over chat.
- For tricky reasoning, switch to Claude. For scaffolding, Composer 2.5.
- When invoking custom MCP tools, log the call so we can replay it later.
```

### 1.2 `docs/plans/` directory

One markdown file per feature, written before the feature is built. Use Plan sub-mode in Agent (Shift+Tab) to generate it, edit it inline, then save it to this folder.

Template:

```md
# Plan: <feature name>

## Goal
One sentence describing the user-visible outcome.

## Acceptance criteria
- [ ] Concrete check 1
- [ ] Concrete check 2
- [ ] Concrete check 3

## Steps
1. ...
2. ...
3. ...

## Out of scope
- ...

## Risks
- ...
```

After execution, commit the plan alongside the code that satisfies it. Now your repo has paired plans + commits, and that's a story you can point at during the demo.

### 1.3 `## Built with Cursor` section in the README

Drop this into the project README before submission. Don't write a thesis. Map directly to the artifacts in the repo.

```md
## Built with Cursor

We treated Cursor as a teammate, not autocomplete:

- **`.cursor/rules/`** — project, stack, style, and Cursor-usage rules so every
  agent run stayed on-brand.
- **`docs/plans/`** — every multi-step feature started as a saved plan.
  Look at `docs/plans/01-<feature>.md` and the matching commit.
- **Plan sub-mode → execute** — we used Shift+Tab to enter planning before any
  non-trivial change, then saved the plan and switched back to execute.
- **Parallel agents on git worktrees** — three Cursor windows on three branches
  building independent slices of the app. We merged at the end.
- **Custom MCP server** — see `tools/mcp-server/`. It exposes our app's own
  operations (seed, reset, queries) as tools Cursor can call directly.
- **Composer 2.5** for scaffolding, Claude for tricky reasoning.
```

Cut the bullets that don't apply. Each remaining bullet should point at a real path or commit in your repo.

---

## Tier 2 — Working habits

These are how you actually use Cursor during the build. They produce better code and reinforce the artifacts in Tier 1.

### 2.1 Plan sub-mode workflow

Cursor 2.x rolled the old standalone Plan Mode under Agent. There are only three top-level modes (Agent, Ask, Manual), but Agent has a **Plan sub-mode** you toggle in the chat input.

How to enter Plan sub-mode:

1. New chat, Agent selected.
2. Click into the input. The placeholder says "Plan, search, build anything" — that's the new unified Agent.
3. Press **Shift + Tab**. The chip near the model name flips to indicate Plan sub-state.
4. Submit your prompt.

What it does:

- The agent is restricted to read + plan tools. It will not edit code.
- It produces a structured plan in an interactive bubble in the chat.
- You can edit steps inline before approving.
- Click "Save to workspace" at the top-right of the plan bubble to persist it as `.cursor/plans/<plan>.md` (or save it manually to `docs/plans/`).

Then press Shift+Tab again to flip back to normal Agent and execute.

**Optional:** Settings → Agents → enable **Auto-switch to Plan Mode** so Cursor flips into Plan automatically when it detects a complex request. Useful safety net at 2 AM when you're tired and would otherwise unleash Agent on a vague prompt.

### 2.2 The four-step feature loop

Use this for every non-trivial feature:

```
1. PRD       Write a 10-line markdown describing user, problem, core loop,
             acceptance criteria. Save to docs/prds/<feature>.md.
2. Plan      Open Agent in Plan sub-mode. Drop in the PRD. Get a plan.
             Edit it inline. Save to docs/plans/<feature>.md.
3. Execute   Switch to Agent normal. "Implement @docs/plans/<feature>.md
             step by step. Stop after each step and summarize. Do not
             deviate from the plan."
4. Verify    Run the app. Run the tests. Manual happy-path walk.
```

For tiny changes (one-line bugfixes, renames), skip straight to `Cmd+K` in Tier 2.3. The four-step loop is for anything that touches more than one file.

### 2.3 Cmd+K for surgical inline edits

Most teams overuse the chat panel. `Cmd+K` (Ctrl+K on Windows) is dramatically better for:

- Refactoring a single function
- Tightening types on a block
- Replacing one library call
- Fixing an isolated bug
- Renaming things across a selected region

Workflow: select the code → `Ctrl+K` → describe the change → review the inline diff → accept or reject.

The reason it produces better diffs than chat: Cursor knows exactly what region you're editing, so it doesn't wander.

### 2.4 `@`-references for context

In any chat or `Ctrl+K` prompt, use `@`:

- `@file:path/to/file.ts` — pin a file as context
- `@folder:src/server` — pin a directory
- `@docs` — query indexed library docs (set this up early; see 2.5)
- `@web` — pull current web docs into context
- `@git` — diffs and recent commit history
- `@<rule-name>` — manually inject a manual-mode rule

These are how you control context precisely. The default codebase index is fuzzy. `@`-references are exact.

### 2.5 Index docs on Day 1

Before you start coding, in Cursor Settings → Indexing (or the equivalent in 2.x):

1. Add the docs URL for your main framework (Next.js, FastAPI, whatever).
2. Add the docs URL for any SDK you'll call (Stripe, OpenAI, Supabase).
3. Wait for the index to finish (a few minutes).

Now `@docs` brings real, current documentation into the context. Cursor stops hallucinating method names.

### 2.6 Model selection per task

Cursor lets you pick the model per chat. Be intentional:

- **Composer 2.5** (Cursor's in-house model) — fast, cheap, great at scaffolding and large multi-file edits. Default for routine work.
- **Claude (Sonnet/Opus)** — better at tricky reasoning, debugging, careful refactors.
- **GPT-5** — strong fallback when Claude gets stuck.

In your demo, you can credibly say "we used Composer 2.5 for the 80% scaffolding and Claude for the 20% hard reasoning." That's a sentence judges remember.

---

## Tier 3 — The live demo moment

Pick **exactly one** of these. Rehearse it. 10–20 seconds inside your demo, narrated in one breath.

### Option A — Parallel agents on git worktrees

What you show: three Cursor windows side by side, each on a different branch, each with an Agent shipping work. Then a clean merge commit on `main`.

How to set it up after the initial scaffold:

```bash
git worktree add ../proj-api    feature/api
git worktree add ../proj-ui     feature/ui
git worktree add ../proj-tests  feature/tests

cursor ../proj-api
cursor ../proj-ui
cursor ../proj-tests
```

In each window, give the Agent a scoped task. While they work, screen-record. After they finish:

```bash
git checkout main
git merge feature/api feature/ui feature/tests
```

Demo line: "We split the build across three Cursor agents on three git worktrees — API, UI, and tests in parallel. Merged at the end."

If your build has the `/multitask` slash command, you can use that instead and Cursor handles the worktrees for you. The demo story is the same.

### Option B — Custom MCP server

What you show: Cursor's chat calling a tool **you wrote** that operates on your app's domain. The tool call is visible in the chat panel.

Concrete idea: a 50-line MCP server that exposes 3–5 tools specific to your project. Examples:

For a study planner:

```
list_courses(student_id)
get_assignments(course_id)
seed_demo_student()
reset_db()
```

For an invoice generator:

```
create_invoice(customer, items)
list_invoices(filter)
inject_test_data(scenario_name)
```

Minimal Python implementation with `fastmcp`:

```python
# tools/mcp-server/server.py
from fastmcp import FastMCP
from app.db import reset_db, seed_demo_student
from app.queries import list_courses, get_assignments

mcp = FastMCP("study-planner")

@mcp.tool()
def reset_database() -> str:
    reset_db()
    return "Database reset."

@mcp.tool()
def seed_student() -> dict:
    return seed_demo_student()

@mcp.tool()
def courses_for(student_id: int) -> list[dict]:
    return list_courses(student_id)

if __name__ == "__main__":
    mcp.run()
```

Register it in Cursor:

1. Cursor Settings → MCP → Add new MCP server, OR
2. Edit `.cursor/mcp.json` in the repo:

```json
{
  "mcpServers": {
    "study-planner": {
      "command": "python",
      "args": ["tools/mcp-server/server.py"]
    }
  }
}
```

Restart Cursor. The tools appear in the agent's tool list.

Demo line: "We wrote our own MCP server. Cursor doesn't just edit our code, it talks to our app." Then trigger one of the tools live in chat.

This is the single most impressive option because almost no one at hackathons writes their own MCP server. Investment: 30–60 min. Wow factor: very high.

### Option C — Plan-driven feature

What you show: open `docs/plans/<feature>.md` in the editor, point at the steps, then `git log` showing the commit that implemented it. Done.

Demo line: "Every feature in this repo started as a saved plan. Here's the plan for [feature]. Here's the commit that shipped it. Cursor executed against the plan, we reviewed the diff, we shipped."

Lowest effort, lower wow factor than A or B, but rock-solid. Recommended if your team is small or short on time.

---

## What to skip in a 6-hour hackathon

These are real Cursor features but not worth the setup time:

- **Cursor Automations** (event/schedule triggers) — slow to demo, hard to make visible.
- **Cloud Agents with Computer Use** — fun but flaky for live demos.
- **Bugbot Autofix on PRs** — only worth it if your team is actually using a PR-based workflow, which most 6-hour hackathon teams aren't.
- **Team Marketplaces / private plugins** — overkill for 4 people for 1 day.
- **Background Agents (`Ctrl+E`)** — useful for long jobs, but local worktrees give you the same demo result with no cloud dependency.

---

## Day-1 setup checklist (15 minutes after the prompt drops)

- [ ] Update Cursor (Help → About → Check for Updates). Confirm 2.1 or newer.
- [ ] Settings → Beta → Update Frequency = Early Access (already done).
- [ ] Settings → Agents → enable Auto-switch to Plan Mode (optional).
- [ ] Index your main framework docs and any SDK docs.
- [ ] Pick your default model (Composer 2.5 is a fine default).
- [ ] Repo scaffolded, `.cursor/rules/` directory with the four files.
- [ ] `docs/plans/` directory created (empty, ready).
- [ ] First feature's PRD drafted in `docs/prds/01-<feature>.md`.
- [ ] First Plan sub-mode session: produce and save the first plan.
- [ ] Decide which Tier 3 demo option you'll do (A, B, or C).

## Demo script (60–90 seconds, including the Cursor moment)

```
0–10s   Hook: "Today, [user] has to [painful task]. They [bad outcome]."
10–20s  Solution: "We built [name], which [one-liner]."
20–80s  Demo: walk the core loop end to end.
80–90s  Cursor moment: pick one from Tier 3, narrate in one breath.
        Close: "That's [name]. Thanks."
```

## Sources

- Cursor docs — Modes: https://docs.cursor.com/chat/custom-modes
- Cursor docs — Rules: https://docs.cursor.com/context/rules
- Cursor docs — MCP: https://docs.cursor.com/en/context/mcp
- Cursor blog — Plan Mode: https://cursor.com/blog/plan-mode
- Cursor blog — Best practices for coding with agents: https://cursor.com/blog/agent-best-practices
- Cursor changelog — Multitask & Worktrees: https://cursor.com/changelog/04-24-26
- Cursor changelog (general): https://www.cursor.com/en/changelog

Content rephrased for compliance with licensing restrictions.
