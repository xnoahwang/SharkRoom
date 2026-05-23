# TODO — Pitch Room Simulator (2-person team)

## Roles

- **Person A — Backend / AI / orchestration**
  - Owns: API routes, LLM calls, agent prompts, debate orchestration, Gemini video pipeline, Q&A generation/evaluation, MCP server
  - File ownership: `src/lib/`, `src/app/api/`, `tools/mcp-server/`, prompts, `.cursor/rules/`

- **Person B — Frontend / UX / demo + deployment**
  - Owns: Next.js scaffold, all UI components, Vercel deploy, screenshots, demo script, sample pitch + cached video + Q&A answers, README
  - File ownership: `src/app/(routes)/`, `src/components/`, `src/styles/`, `samples/`, `README.md`

Whoever is freer also handles `docs/plans/` and `docs/prds/`.

## Cursor patterns

- **Default (solo windows on parallel branches):** each person owns their Cursor window and feature branch. Push and pull through main, coordinate via chat. Use this 80% of the time.
- **Burst mode (Agents Window with multiple agents):** when a phase has 3+ independent slices and you need wall-clock speed. Each person opens the Agents Window and supervises 2 agents working on scoped tasks in auto-managed worktrees. Use sparingly — supervising 2 agents at once is cognitively heavy.

---

## Phase 0 — Setup (11:00 – 11:30 AM Day 1)

After the prompt briefing. Hard cap 30 minutes.

- [ ] **[A+B]** Confirm idea, personas, stack, 5:30 PM skip-line out loud
- [ ] **[A+B]** Confirm API key access: Gemini, Claude (or OpenAI), Tavily. Use hackathon credits if provided.
- [ ] **[A]** Create public GitHub repo `pitch-room-simulator`
- [ ] **[A]** Add MIT license, basic `.gitignore`
- [ ] **[A]** Add `.env.example` with placeholders (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `TAVILY_API_KEY`)
- [ ] **[B]** Scaffold Next.js 15 + TypeScript + Tailwind + shadcn/ui
- [ ] **[B]** First commit: `chore: scaffold next + tailwind + shadcn`
- [ ] **[B]** Push, confirm repo public
- [ ] **[B]** Deploy to Vercel, set env vars in dashboard, verify a hello-world deploys live

## Phase 0.5 — Cursor setup (11:30 – 11:45 AM)

- [ ] **[A]** Create `.cursor/rules/00-project.mdc` (project description, user, core loop, out-of-scope)
- [ ] **[A]** Create `.cursor/rules/10-stack.mdc` (Next 15, Tailwind, shadcn, Gemini, Claude, Tavily, conventions)
- [ ] **[A]** Create `.cursor/rules/20-style.mdc` (TypeScript style, naming, error handling)
- [ ] **[A]** Create `.cursor/rules/30-cursor-usage.mdc` (Plan-mode-first, save plans to `docs/plans/`, MCP tools logged)
- [ ] **[A]** Create empty `docs/prds/` and `docs/plans/` directories with `.gitkeep`
- [ ] **[A]** Commit + push: `chore: add .cursor/rules and docs scaffolding`
- [ ] **[B]** Pull, confirm rules are loaded in Cursor (open chat, mention "What's our stack?" — should answer correctly)

---

## Phase 1 — Tier 0 build (11:45 AM – 2:00 PM)

Text-only debate, end-to-end.

### Plans first (10 min, A drives, B reads)

- [ ] **[A]** Open Cursor, Agent + Plan sub-mode (Shift+Tab). Generate `docs/plans/01-text-debate.md`. Save and commit.
- [ ] **[A]** Generate `docs/plans/02-personas.md` covering Investor, Engineer, Customer system prompts. Commit.

### Branches

```
git checkout -b feature/be-debate    # Person A
git checkout -b feature/fe-shell     # Person B
```

### Person A track — Backend debate orchestration

- [ ] **[A]** `src/lib/llm/claude.ts` — Anthropic SDK client wrapper, env auth
- [ ] **[A]** `src/lib/agents/types.ts` — `Persona`, `AgentMessage`, `DebateState` types
- [ ] **[A]** `src/lib/agents/run-round.ts` — given a persona and the current debate state, returns the next message
- [ ] **[A]** `src/lib/agents/orchestrate.ts` — runs Round 1 (parallel) → Round 2 (sequential, sees others) → Synthesis
- [ ] **[A]** `src/app/api/debate/route.ts` — POST endpoint, takes `{ pitchText }`, streams SSE responses
- [ ] **[A]** Investor system prompt — focus: moat, market, traction, ask
- [ ] **[A]** Engineer system prompt — focus: feasibility, scaling, tech debt
- [ ] **[A]** Customer system prompt — focus: would-I-buy-this, value, alternatives
- [ ] **[A]** Synthesis system prompt — input is full debate, output is ranked surviving objections + rebuttals
- [ ] **[A]** Test with curl that the route streams messages
- [ ] **[A]** Push `feature/be-debate`, merge to main when working

### Person B track — Frontend shell + sample pitch

- [ ] **[B]** Landing page: textarea for pitch input + "Start debate" button
- [ ] **[B]** Debate view layout: 3 persona columns or single transcript with color coding (pick one early, don't waver)
- [ ] **[B]** SSE client hook to consume `/api/debate`
- [ ] **[B]** Streaming message component with persona avatar (placeholder), name, content
- [ ] **[B]** Synthesis panel at bottom: ranked objections + rebuttals
- [ ] **[B]** Loading + error states for each phase
- [ ] **[B]** Write a sample pitch text (~150 words) to use during dev. Save to `samples/sample-pitch.txt`
- [ ] **[B]** "Try sample pitch" button that fills the textarea
- [ ] **[B]** Push `feature/fe-shell`, rebase on main when A's API is in

### Integration (last ~20 min of phase)

- [ ] **[A+B]** Wire B's frontend to A's `/api/debate` route. Test with sample pitch. Fix any contract mismatches.
- [ ] **[B]** Deploy to Vercel. Test the live URL with the sample pitch.
- [ ] **[A]** Tag `v0.1-tier0` once deployed and working

**Checkpoint at 2:00 PM:** does the deployed URL work end-to-end with sample pitch? YES → proceed to T1. NO → finish T0 first, revisit T1 timing later.

---

## Phase 2 — Tier 1 build (2:00 – 5:30 PM)

Deck + video upload, Gemini analysis, Coach persona.

### Plans first

- [ ] **[A]** Plan-mode session → `docs/plans/03-multimodal.md` (deck + video pipeline + Coach)

### Branches

```
git checkout -b feature/multimodal-be   # Person A
git checkout -b feature/multimodal-fe   # Person B
```

### Person A track — Video + deck backend + Coach

- [ ] **[A]** Install Google Generative AI SDK
- [ ] **[A]** `src/lib/llm/gemini.ts` — Files API client wrapper
- [ ] **[A]** `src/lib/video/upload-and-activate.ts` — uploads file, polls until ACTIVE, with timeout
- [ ] **[A]** `src/lib/video/analyze.ts` — calls `generateContent` with the structured-output schema (transcript + delivery + body language + audio)
- [ ] **[A]** Define the JSON schema for video analysis output (TypeScript type + Zod validator)
- [ ] **[A]** `src/app/api/analyze-video/route.ts` — POST endpoint, returns the analysis JSON
- [ ] **[A]** Cache layer: same file hash returns cached analysis
- [ ] **[A]** Install `pdf-parse`
- [ ] **[A]** `src/app/api/parse-deck/route.ts` — POST PDF, return text
- [ ] **[A]** Coach system prompt — input is debate context + analysis JSON, focus is delivery only, must cite timestamps
- [ ] **[A]** Update `orchestrate.ts` to add Coach as the 4th persona when video analysis is present
- [ ] **[A]** Synthesis prompt updated to include delivery objections from Coach in the ranking

### Person B track — Upload UI + analysis viewer + demo asset

- [ ] **[B]** Drag-and-drop component for both deck and video (size cap 50MB for video)
- [ ] **[B]** Video player component on the analysis page
- [ ] **[B]** Analysis panel: transcript with clickable timestamps + delivery summary
- [ ] **[B]** Loading state during 20–60s analysis (skeleton + reassuring copy + progress)
- [ ] **[B]** Wire upload UI to both `/api/parse-deck` and `/api/analyze-video`
- [ ] **[B]** Record a 60–90s demo pitch video at home or quietly at venue. Centered framing, good lighting, audible audio.
- [ ] **[B]** Run it through the analyze pipeline. Save the analysis JSON to `samples/demo-analysis.json`.
- [ ] **[B]** Commit the cached video + JSON for the bulletproof demo path
- [ ] **[B]** Add `?demo=1` URL flag that skips upload and uses the cached pair instantly

### Integration

- [ ] **[A+B]** Test end-to-end: upload demo video + sample deck + paste pitch text, watch all 4 personas debate with Coach citing timestamps
- [ ] **[B]** Deploy + verify live URL
- [ ] **[A]** Tag `v0.2-tier1`

**Skip-line check at 5:30 PM:** is T1 working end-to-end on the live deployment? YES → proceed to T1.5. NO → stop, polish T0+T1, sleep early.

---

## Phase 3 — Tier 1.5 build (5:30 – 9:00 PM, only if T1 shipped)

Citations and visible thinking. Anti "GPT in a hat."

- [ ] **[A]** Plan-mode session → `docs/plans/04-citations.md`
- [ ] **[A]** Tavily client wrapper. Auth via env var.
- [ ] **[A]** Modify `run-round.ts` to: do 1 search per turn if relevant, attach top 3 results, prompt requires citing at least 1 source
- [ ] **[A]** Output schema includes `citations: [{url, quote}]` per agent message
- [ ] **[A]** Add a "thinking" field to each agent message
- [ ] **[A]** Update Round 2 prompt so each agent explicitly references another by name when disagreeing
- [ ] **[B]** Render inline citations: footnote-style `[1]` with hover/click to show URL + quote
- [ ] **[B]** Render collapsible thinking trace before each agent's public message
- [ ] **[A+B]** End-to-end test on live URL. Watch for slow Tavily calls; cap to 4-second timeout per search.
- [ ] **[A]** Tag `v0.3-tier1.5`

---

## Phase 4 — Sleep (9:30 PM – 8:30 AM Day 2)

- [ ] **[A+B]** Hard stop time agreed
- [ ] No code commits past the stop time

---

## Phase 5 — Tier 2 (Day 2 9:00 – 10:30 AM)

Q&A mode + polish + Cursor signal. Hard freeze on new features at 10:30.

### Plan first

- [ ] **[A]** Plan-mode session → `docs/plans/05-qa-mode.md` (question generation, evaluation prompt, readiness score)
- [ ] **[A]** Plan-mode session → `docs/plans/06-mcp-server.md` (3 tools wrapping API routes)

### Branches

```
git checkout -b feature/qa     # Person A
git checkout -b feature/polish # Person B
```

### Person A track — Q&A backend + MCP server

- [ ] **[A]** `src/lib/agents/generate-question.ts` — input: persona + their strongest unresolved objection from the debate. Output: one Q&A question.
- [ ] **[A]** `src/lib/agents/evaluate-answer.ts` — input: persona, question, answer. Output: `{ verdict: 'resolved' | 'partial' | 'weak', feedback: string }`
- [ ] **[A]** `src/app/api/qa/question/route.ts` and `src/app/api/qa/evaluate/route.ts` — POST endpoints
- [ ] **[A]** Coach's question references a video timestamp ("at 0:32 your voice cracked — how do you stay grounded when an investor pushes hard at minute 30?")
- [ ] **[A]** Update synthesis prompt to also output a "killer question" + confidence score 0–100
- [ ] **[A]** Create `tools/mcp-server/` with `pyproject.toml` + venv (or Node equivalent)
- [ ] **[A]** Install `fastmcp`
- [ ] **[A]** Implement `seed_demo_pitch()` — primes app with cached demo state
- [ ] **[A]** Implement `run_debate(pitchText)` — POSTs to `/api/debate`, returns response
- [ ] **[A]** Implement `evaluate_answer(persona, question, answer)` — POSTs to `/api/qa/evaluate`, returns the verdict
- [ ] **[A]** Add `.cursor/mcp.json` at repo root registering the server
- [ ] **[A]** Test in Cursor: open chat, call each tool, confirm tool calls show in the chat panel

### Person B track — Q&A frontend + polish + demo prep

- [ ] **[B]** "Start Q&A practice" button on the synthesis panel
- [ ] **[B]** Q&A view: persona prompt at top, textarea, submit, evaluation badge ✓/⚠/✗ with feedback below
- [ ] **[B]** Sequential flow: Investor → Engineer → Customer → Coach (Coach if T1 shipped)
- [ ] **[B]** Final readiness score (0–100) computed from verdict counts
- [ ] **[B]** Persona avatars (shadcn Avatar with initials, or quick AI portraits if time)
- [ ] **[B]** Per-rubric breakdown panel (clarity, moat, traction, market, team, ask)
- [ ] **[B]** Render killer question + confidence score prominently on synthesis
- [ ] **[B]** Empty state: sample-pitch button that loads cached pitch + cached video → full demo path
- [ ] **[B]** Final CSS pass: spacing, font hierarchy, color contrast
- [ ] **[B]** Pre-rehearse 4 Q&A answers (one per persona) for the demo. Save to `samples/demo-qa-answers.md`. Memorize or have visible off-screen.
- [ ] **[B]** Optional: cached Q&A transcript for bulletproof demo path
- [ ] **[B]** Write `## Built with Cursor` README section pointing at `.cursor/rules/`, `docs/plans/`, `tools/mcp-server/`, parallel-branch workflow

### Integration + verify

- [ ] **[A+B]** Merge both branches to main. Resolve conflicts.
- [ ] **[A+B]** End-to-end test on live URL: paste pitch → debate → synthesis → Q&A → readiness score
- [ ] **[A]** Test MCP from Cursor: `seed_demo_pitch`, `run_debate`, `evaluate_answer` all fire visibly
- [ ] **[A]** Tag `v0.4-tier2`

### Demo prep (Person B leads, Person A helps)

- [ ] **[B]** Take all 5 screenshots in one consistent session: hero, upload, debate-with-Coach, Q&A in progress, Cursor calling MCP tools
- [ ] **[B]** Write the 90-second demo script per `product-tiers.md` final section
- [ ] **[B]** Rehearse 3 times against a stopwatch
- [ ] **[A+B]** Confirm cached demo video + cached analysis JSON wired so demo never depends on a live Gemini call
- [ ] **[B]** Confirm pre-rehearsed Q&A answers ready (or cached path as fallback)

---

## Phase 6 — Submission (Day 2 10:30 – 11:00 AM)

- [ ] **[A]** Hard freeze: no new features. Bug fixes only.
- [ ] **[A]** Pull a fresh clone, run setup from README, confirm it works
- [ ] **[A]** Confirm repo is public (open in incognito)
- [ ] **[A]** Confirm no secrets in repo history
- [ ] **[B]** Submit at Hackathon → Teams → Submit Project
  - Project name
  - Description (~150 words, mentions personal pain story)
  - Public GitHub repo URL
  - Demo URL (Vercel)
  - 5 screenshots
- [ ] **[A+B]** Verify submission appears on dashboard

---

## Phase 7 — Final demo (Day 2 12:15 – 1:35 PM, if Top 8)

- [ ] **[B]** Have laptop on stage with the cached demo path open in a fresh browser tab (`?demo=1` flag)
- [ ] **[A]** Phone hotspot ready as backup network
- [ ] **[B]** Deliver the 90-second demo: pain → upload → debate (30s) → synthesis+Q&A (20s) → Cursor MCP moment (15s) → close
- [ ] **[A+B]** Q&A: don't oversell. Acknowledge what's not in the demo.

---

## Emergency rules

- API down at demo: use cached demo path (`?demo=1`)
- Deploy broken: demo locally, mention once, move on
- Idea isn't working at 1:00 PM Day 1: one chance to pivot, after 1:30 PM ship what you have
- Tempted to skip the 5:30 PM skip-line check: don't. That's exactly when teams break their projects.
- One person blocked on something: pair on it for 15 min, then split again. Don't both stare at the same screen for 45 min.
- Merge conflict on shared file (e.g., `orchestrate.ts`, `package.json`): whoever pushed last resolves. Don't both fix at the same time.
