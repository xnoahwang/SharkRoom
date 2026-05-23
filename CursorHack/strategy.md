# Strategy — How to Score High

The rubric tells you exactly where points live. Spend your time accordingly.

## Weighted reality check

```
Innovation & Originality      25%  ┃████████████▌
Technical Execution           20%  ┃██████████
Functional Completeness       20%  ┃██████████
Problem-Solution Fit          20%  ┃██████████
UX & Design                    5%  ┃██▌
Demo & Communication           5%  ┃██▌
Learning & Ambition            5%  ┃██▌
```

**85% of your score is decided by four things:** a real problem, a novel angle, a working core loop, and clever engineering. Polish, demo, and ambition together are only 15%.

## What to optimize per category

### Innovation & Originality (25%)

- Aim for a "huh, I haven't seen that" reaction in the first 10 seconds.
- Combine two unrelated domains (e.g., agentic AI + boring back-office task).
- Avoid generic chatbots, generic to-do apps, generic note takers.
- If your idea is common, the **angle** must be unusual (data source, UX, deployment, target user).

### Technical Execution (20%)

- Show a non-trivial piece of engineering: streaming, agents, retrieval, real-time, on-device, clever data structure, neat use of types, etc.
- Keep code readable. Judges may scan it.
- A single, well-built feature beats five half-built ones.

### Functional Completeness (20%)

- The core loop must run end-to-end without manual fudging during a demo.
- Cut scope ruthlessly. Pick one user, one problem, one flow.
- Add a hardcoded fallback path so the demo never depends on a flaky API.

### Problem-Solution Fit (20%)

- State the problem in one sentence in both the README and the description.
- Name the user concretely (a SAIT student, a small clinic owner, a junior dev, etc.).
- Explain why existing tools don't already solve it.

### UX & Design (5%)

- Clean defaults beat custom design. Use a sensible component library (shadcn, Mantine, Tailwind UI, etc.).
- One consistent theme. No mixed font families. Reasonable spacing.
- Empty states and loading states actually filled in.

### Demo & Communication (5%)

- Prepare a 60-second pitch and a 90-second demo path.
- Open with the problem, not the tech.
- Show, don't describe. Get to the demo within 20 seconds.

### Learning & Ambition (5%)

- Pick at least one thing your team hasn't shipped before.
- Mention it in the README ("this was our first time using X").

## How to use Cursor "meaningfully"

The rules call this out explicitly, **and human judges in the Final Round score "meaningful use of Cursor" as one of their four criteria** (alongside problem relevance, execution, and product quality). It's not in the AI screening rubric, so it doesn't help you reach the Top 8 — but once you're in the Top 8, it directly affects your final ranking.

Things that count:

- Using Cursor agents to scaffold and refactor large chunks
- Multi-file edits driven by Cursor
- Using `.cursorrules` to encode project conventions
- Letting Cursor write tests against your spec
- Using Cursor's terminal/agent for repetitive ops

Things that don't count as meaningful:

- Treating Cursor like autocomplete only
- Copy-pasting from another LLM into Cursor

Document Cursor usage briefly in your README under a `## Built with Cursor` heading.

**For the cutting-edge features that actually impress judges (parallel agents on worktrees, custom MCP servers, Plan Mode workflow, project-scoped rules), see [cursor-mastery.md](./cursor-mastery.md).**

## Time budget (rough)

| Block | Spend |
| --- | --- |
| Idea + scoping after prompt drop | 30 min, hard cap |
| Architecture + scaffolding | 45 min |
| Build core loop end-to-end | 3h |
| First polish + edge cases | 1h |
| Sleep / break | as needed |
| Day 2 polish + screenshots + README | 90 min |
| Submission buffer | 30 min |

**Rule of thumb:** if you're still adding features 2 hours before submission, you're losing points. Polish wins.

## Demo script template

1. **Hook (10s):** "Today, [user] has to [painful task]. They [bad outcome]."
2. **Solution (10s):** "We built [name], which [one-liner]."
3. **Demo (60s):** Walk the core loop. Don't narrate every click.
4. **Tech highlight (15s):** Name the clever piece.
5. **Cursor moment (10s):** "Cursor let us [specific meaningful use]."
6. **Close (5s):** "That's [name]. Thanks."
