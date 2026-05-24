# Cursor Implementation — SharkRoom

This document describes how **SharkRoom** was built and hardened using **Cursor** — project rules, hooks, and a runtime harness. It is written so anyone (or any AI) reviewing this repository can understand the engineering decisions.

---

## What SharkRoom Is

SharkRoom is a pitch analysis app: upload a video pitch, get AI judge feedback (Shark Tank-style personas), fact-checking, and consolidated scores. Built for a hackathon demo with real Gemini API calls.

**Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind, shadcn/ui, Gemini (video + judges + fact-check).

---

## Cursor Project Rules (`.cursor/rules/`)

Shared agent context checked into the repo so every teammate gets the same Cursor behavior:

| Rule file             | Purpose                                                             |
| --------------------- | ------------------------------------------------------------------- |
| `00-project.mdc`      | App overview, architecture, key directories                         |
| `10-stack.mdc`        | Next.js 16, React 19, Tailwind 4, LLM clients                       |
| `20-style.mdc`        | TypeScript/React conventions, naming, imports                       |
| `30-cursor-usage.mdc` | Agent behavior — read before write, minimal diffs, no surprise deps |

These are **prompt-level guardrails** for development. They do not affect runtime or the demo.

---

## Cursor Hook — Typecheck on Save

**Location:** `.cursor/hooks.json` + `.cursor/hooks/typecheck-on-save.js`

**Event:** `afterFileEdit` — fires when the agent or user saves a file.

**Behavior:** Notify-only. Runs `tsc --noEmit` when a `.ts` or `.tsx` file was edited. If there are type errors, surfaces them as `additional_context` for the agent.

**Does NOT:**

- Block saves
- Block git commits
- Stop the agent mid-task
- Run on non-TypeScript files

This helps pair development — type bugs get surfaced early without interrupting flow.

---

## Runtime Harness (3 pieces)

These protect against **LLM failures** and **demo-day API outages**.

### 1. DEMO_MODE + Golden Fixture

**Problem:** Live demo depends on Gemini. Quota, network, or latency kills the presentation.

**Solution:**

- `fixtures/golden-analysis.json` — pre-recorded full analysis response (Shakenbait pitch example)
- `lib/demo-mode.ts` — streams fake SSE progress steps, then returns the golden payload
- `app/api/analyze/route.ts` — if `DEMO_MODE=true`, bypasses all Gemini calls

**Usage:**

```bash
# .env.local
DEMO_MODE=true
```

Off by default. Flip on only for demo day. The UI behaves identically — progress bar, judges, fact check, scores.

### 2. parseLlmJson() + Zod Schemas

**Problem:** Every Gemini call returns text parsed with bare `JSON.parse()`. Markdown fences, wrong shapes, or out-of-range scores crash the pipeline or render broken UI.

**Solution:**

- `lib/llm/parse.ts` — strips markdown fences, parses JSON, optional Zod validation
- `lib/llm/schemas.ts` — runtime schemas mirroring `lib/types.ts` (VideoAnalysis, PersonaFeedback, FactCheck, ConsolidatedFeedback)
- `clampScore()` — keeps judge scores in 1–10 range

**Validation modes:**
| Env | Behavior |
|-----|----------|
| Default (dev) | Warn on schema mismatch, use parsed data anyway |
| `LLM_STRICT=true` | Throw on schema mismatch — useful pre-demo |

Wired into all Gemini parse points in `lib/llm/gemini.ts`.

### 3. Fact-Check Classification (prior work)

Fact-checking uses a two-step Gemini pipeline:

1. **Classify** — extract only external facts (market stats, industry numbers). Skip product features, pitch terms, forward-looking plans.
2. **Verify** — Google Search grounding with `found_value`, deep-link sources, measured verdicts (`verified` / `partial` / `unverified` / `disputed`).

Homepage-only URLs are stripped via `isShallowSourceUrl()`.

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────┐
│                    CURSOR (dev time)                     │
│  .cursor/rules/*.mdc  →  agent follows project conventions │
│  afterFileEdit hook   →  tsc notify-only on .ts saves     │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│                   RUNTIME (demo time)                    │
│                                                          │
│  POST /api/analyze                                       │
│    ├─ DEMO_MODE=true  → fixtures/golden-analysis.json   │
│    └─ DEMO_MODE=false → Gemini pipeline:                │
│         analyzeVideo → factCheck → judges → consolidate  │
│              ↑ each step uses parseLlmJson + Zod         │
└─────────────────────────────────────────────────────────┘
```

---

## Key Files

| File                                 | Role                                                 |
| ------------------------------------ | ---------------------------------------------------- |
| `fixtures/golden-analysis.json`      | Demo fallback data                                   |
| `lib/demo-mode.ts`                   | DEMO_MODE detection + fake SSE stream                |
| `lib/llm/parse.ts`                   | JSON fence stripping, Zod validation, score clamping |
| `lib/llm/schemas.ts`                 | Zod schemas for LLM outputs                          |
| `lib/llm/gemini.ts`                  | Full analysis pipeline                               |
| `app/api/analyze/route.ts`           | SSE endpoint, DEMO_MODE branch                       |
| `.cursor/hooks.json`                 | Hook configuration                                   |
| `.cursor/hooks/typecheck-on-save.js` | Notify-only typecheck                                |
| `.env.example`                       | Documents `DEMO_MODE` and `LLM_STRICT`               |

---

## Environment Variables

```bash
GEMINI_API_KEY=          # Required for live mode
ANTHROPIC_API_KEY=       # QA routes (if used)
DEMO_MODE=false          # true = golden fixture, no API calls
LLM_STRICT=false         # true = throw on invalid LLM shape
```

---

## Design Principles

1. **Non-blocking by default** — hooks notify, Zod warns in dev. Nothing stops pair programming unless you opt into strict mode.
2. **Fixtures double as demo insurance** — the same golden response used for DEMO_MODE can later power regression tests.
3. **Classify before verify** — fact-check only external claims, not product features or pitch terms.
4. **Rules in repo** — `.cursor/rules/` and hooks are version-controlled so the whole team shares the same Cursor setup.

## For Judges / Reviewers

This repo demonstrates a practical **Cursor harness pattern**:

> Write the quality tooling you'd want anyway (validation, fixtures, rules) — then reuse the fixtures as demo fallback so the presentation never depends on a flaky live API.

The hook keeps development clean. The harness keeps the demo alive.
