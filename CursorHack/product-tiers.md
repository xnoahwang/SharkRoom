# Pitch Room Simulator — Feature Tiers

## Product in one sentence

A pitch room where AI stakeholders read your deck, watch your recorded pitch, **debate it with each other in front of you**, **comment on your delivery and body language**, and surface the objections that survived the debate.

Every feature below has to serve that sentence. If it doesn't, it's cut.

## Personal pain story

"I pitch a lot. Last month I [specific story]. I needed a way to stress-test a pitch with realistic stakeholders before the real thing. So we built this."

## Confirmed decisions

- **No browser recording.** Upload-only.
- **Personas:** Investor + Engineer + Customer + Coach (Coach only ships once T1 is in).
- **Models:** Gemini 3.5 Flash for video, Claude Sonnet 4.6 for the debate, Tavily for web search.
- **Skip-line at 5:30 PM Day 1:** if T1 isn't end-to-end working, T1.5 is automatically cut.

### API budget & accounts (no credit cards needed)

| Service | Plan | Limit | Card required? |
| --- | --- | --- | --- |
| Gemini API (3.5 Flash) | Free tier | Free for both input and output during preview, with rate limits | No |
| Claude API (Sonnet 4.6) | Existing credits | Burn down our pre-loaded credits | No |
| Tavily Search | Researcher (Free) | 1,000 API credits / month | No |

**Tavily fact-check:** confirmed against [tavily.com/pricing](https://tavily.com/pricing) and [docs.tavily.com/guides/quickstart](https://docs.tavily.com/guides/quickstart). Researcher tier is 1,000 credits/month with no credit card. Pay-as-you-go is $0.008/credit only if we exceed it.

**Expected Tavily usage at T1.5 cap:** max 1 search per agent turn × 4 personas × ~30 dev/demo runs ≈ 120 credits. Comfortably under 1k. We will not hit the limit.

**Action for whoever sets up Tavily:** apply for the [Tavily students plan](https://tavily.com/) too, free upgrade for SAIT students if approved before Day 1. Not blocking, just upside.

## Runtime vs. build time, called out

**Runtime per 1-minute video (what the user/judges feel):** 20–60 seconds total. Upload (5–15s) + Files API activation (5–20s) + Gemini analysis (10–25s).

**Build time:** roughly 3 hours of wall-clock work for T1's multimodal pipeline if 3 people work in parallel on 3 worktrees. ~5 hours if solo.

To make the runtime invisible in the demo:

1. Cache a pre-analyzed sample video in the repo for the demo path.
2. Pre-warm the upload during the pitch intro (10s of your demo).
3. Show a loading state with the video preview while analysis runs.

---

## Tier 0 — Must have (the protected baseline, text-only)

If everything fancy fails on demo day, this still ships and still wins. Do NOT compromise these.

| # | Feature | Notes |
| --- | --- | --- |
| T0.1 | Paste pitch as text input | The single guaranteed input. |
| T0.2 | 3 fixed personas: Investor, Engineer, Customer | The cast of the demo. |
| T0.3 | Round 1: each agent gives independent first reaction | Establishes baseline opinions. |
| T0.4 | Round 2: each agent reads the others and responds | The deliberation feature. |
| T0.5 | Synthesis: ranked list of surviving objections | The user's takeaway. |
| T0.6 | One suggested rebuttal per surviving objection | Turns critique into action. |
| T0.7 | Streaming responses (agents type live) | Without streaming, the demo is dead air. |
| T0.8 | Color-coded transcript per persona | Debate is unreadable otherwise. |
| T0.9 | Loading and error states everywhere | Otherwise a slow API kills the demo. |
| T0.10 | Single deployed URL (Vercel or equivalent) | Submission requires a public demo URL. |

**Build target:** Tier 0 working end-to-end by **2:00 PM Day 1**.

---

## Tier 1 — Multimodal differentiator (THIS is the demo magic)

Upload deck + video, get body language and tone analysis in one Gemini call, feed it to a 4th persona who joins the debate with timestamped delivery notes.

| # | Feature | Wall-clock build (3 ppl parallel) |
| --- | --- | --- |
| T1.1 | Upload deck (PDF) → extract text via `pdf-parse` | 30 min |
| T1.2 | Upload pitch video (mp4/webm/mov) | 30 min |
| T1.3 | Server route: forward to Gemini Files API + poll for ACTIVE state | 30 min |
| T1.4 | Single Gemini 3.5 Flash call with structured-JSON output schema (transcript + delivery + body language + audio) | 30 min |
| T1.5 | New 4th persona: **The Coach**, focused only on delivery | 30 min |
| T1.6 | Coach cites timestamps from the video in its critiques | included in T1.5 |
| T1.7 | UI: video player + analysis panel (readable, scrubbable) | 30 min |
| T1.8 | Cached demo video + cached analysis JSON committed to repo | 15 min |
| T1.9 | Loading states for upload + analysis (15–30s wait is real) | 15 min |
| T1.10 | Files API quirk buffer (state polling, retries) | 30 min |

**Stack confirmed:** Gemini 3.5 Flash for video, `pdf-parse` for decks, Claude Sonnet 4.6 for debate.

**Build target:** Tier 1 working by **5:30 PM Day 1**.

---

## Tier 1.5 — Citations & web search (only if T1 ships on time)

Anti "GPT in a hat." Receipts in the transcript.

**Hard rule:** if Tier 1 isn't done by 5:30 PM Day 1, Tier 1.5 is automatically cut. Whole team agrees out loud.

| # | Feature | Notes |
| --- | --- | --- |
| T1.5.1 | Per-agent web search via Tavily (max 1 search/turn, 3 results) | Anchors agents to reality. |
| T1.5.2 | Citations attached to claims (URL + 1-line quote, clickable) | Receipts. |
| T1.5.3 | Visible "thinking" per agent before each public message | Shows deliberation. |
| T1.5.4 | Cross-references in debate ("Engineer, you said X, but…") | Real deliberation, not parallel monologues. |

**Build target:** Tier 1.5 working by **9:00 PM Day 1** OR cut.

---

## Tier 2 — Q&A mode + Polish + Cursor-criterion (Day 2 morning)

Direct hits on Functional Completeness (20%), Innovation (25%), UX/Design (5%), Demo (5%), and meaningful-use-of-Cursor in human judging.

### T2 — Q&A mode (the Day 2 headline feature)

After the debate finishes, the user practices defending their pitch by answering one question from each persona. Questions are **generated from the persona's strongest unresolved objection in the debate**, so the Q&A feels narratively continuous, not generic.

| # | Feature | Notes |
| --- | --- | --- |
| T2.A1 | "Start Q&A practice" button after synthesis | Entry point. |
| T2.A2 | Generate one question per persona from their strongest unresolved objection | Narrative continuity. Demo line: "These aren't generic — they're the exact things this panel is still unconvinced about." |
| T2.A3 | One persona at a time, sequential. Persona asks → user types answer → persona evaluates | Shape A. Predictable, demoable. |
| T2.A4 | 3-state evaluation: ✓ resolved / ⚠ partial / ✗ still weak | Visual progress, feels like a quiz. |
| T2.A5 | Coach-flavored Q&A linked to a video timestamp | "How will you stay grounded when an investor pushes hard at minute 30 like I did at 0:32?" Big wow line. |
| T2.A6 | Final readiness score (0–100) based on resolved/partial/weak counts | The user's takeaway after the loop. |
| T2.A7 | Pre-rehearsed answer cache for the demo path | Bulletproof: demo person doesn't have to type fluently on stage. |

### T2 — Polish

| # | Feature | Notes |
| --- | --- | --- |
| T2.B1 | Per-rubric breakdown (clarity, moat, traction, market, team, ask) | Adds tangible takeaway. |
| T2.B2 | "Killer question to prepare for" — the single hardest thing | The line every founder remembers. |
| T2.B3 | Confidence score (overall 0–100) — distinct from readiness score | Cheap, judges love numbers. |
| T2.B4 | Persona avatars + clean layout (shadcn) | UX score. |
| T2.B5 | Empty state with sample-pitch button | One-click demo path. |

### T2 — Cursor signal

| # | Feature | Notes |
| --- | --- | --- |
| T2.C1 | Custom MCP server (`tools/mcp-server/`) exposing 3 tools as thin wrappers over existing API routes | Direct hit on "meaningful use of Cursor." |
| T2.C1a | Tool: `seed_demo_pitch()` — primes the app with the cached demo pitch + analysis | Useful internally + demoable. |
| T2.C1b | Tool: `run_debate(pitchText)` — invokes the full debate pipeline | The headline tool. |
| T2.C1c | Tool: `evaluate_answer(persona, question, answer)` — returns ✓/⚠/✗ verdict | Ties MCP into the Q&A feature. |
| T2.C2 | `.cursor/rules/` files committed to the repo | Visible artifact for judges. |
| T2.C3 | `docs/plans/` directory with one plan per major feature | Visible artifact. |
| T2.C4 | `## Built with Cursor` README section pointing at C1, C2, C3, and parallel-agent worktrees | Closes the loop for judges. |

**T2 time budget recheck (3 ppl parallel, 9:00–10:30 AM Day 2):**
- Q&A mode (T2.A1–A7): ~80 min parallel
- Polish (T2.B1–B5): ~30 min parallel
- MCP + Cursor signal (T2.C1–C4): ~30 min serial (one person)
- Total: ~2 hours

**Build target:** Tier 2 done by **10:30 AM Day 2** (hard freeze).

---

## Tier 3 — Stretch goals (only if T0–T2 are SOLID)

| # | Feature | Skip if… |
| --- | --- | --- |
| T3.1 | "Add real panel members by name" → cached profiles + style-of disclaimer | …public-figure framing isn't bulletproof. |
| T3.2 | "Before vs. After" suggested rewrite diff | …rewrite quality is mid. |
| T3.3 | Save/replay session via shareable URL | …persistence adds bugs. |
| T3.4 | Per-persona "personality dial" | …prompts get hard to keep stable. |
| T3.5 | Export report as PDF | …PDF formatter is finicky. |
| T3.6 | AssemblyAI/Deepgram for word-level prosody | …Gemini's audio analysis is already good enough. |
| T3.7 | Visual deck reading (Gemini reads slide images) | …text extraction already covers it. |

---

## What's cut (do not build)

- Browser recording (MediaRecorder)
- Realtime voice interruption
- User interjection during debate
- Compare two pitches side by side
- Track improvements over time
- Citation confidence indicators
- Speaking AS named real people (only "in the style of" with disclaimer at T3)

---

## Time budget

```
T0 (text MVP):              ~3 hours    (11:30 AM – 2:00 PM Day 1)
T1 (video + deck + Coach):  ~3 hours    (2:00 PM – 5:30 PM Day 1)
T1.5 (citations, IF on):    ~3 hours    (5:30 PM – 9:00 PM Day 1, hard cut)
Sleep:                      ~9 hours
T2 (polish + Cursor):       ~2 hours    (9:30 AM – 10:30 AM Day 2)
Submission + screenshots + README:  30 min
Demo rehearsal:             30 min
```

## Demo (90 seconds)

1. **Personal pain (10s):** "I pitch a lot. Last month I [specific story]. So we built this."
2. **Show the upload (5s):** drag in a pre-recorded pitch + the deck. Loading state visible briefly, then loaded.
3. **Watch the debate (30s):** Investor opens, Engineer disagrees, Customer raises a use case, Coach drops a timestamped delivery note.
4. **Synthesis + Q&A practice (20s):** ranked objections appear, demo person clicks "Start Q&A," one persona asks a debate-driven question, demo person types a (rehearsed) answer, persona evaluates ⚠ partial, readiness score updates.
5. **Cursor moment (15s):** switch to Cursor, type "reset, seed the demo pitch, run the debate, evaluate this answer to the Investor's question…", three MCP tool calls fire visibly. Say: "Cursor isn't just helping us write code — it can drive the app itself through tools we wrote."
6. **Close (5s):** "Pitch Room. Stress-test your pitch before reality does."

If a feature isn't visible in those 90 seconds, it's not earning its keep.
