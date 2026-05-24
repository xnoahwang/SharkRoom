/**
 * Quick harness smoke tests — run: node scripts/test-harness.mjs
 */
import { readFileSync } from "fs"
import { pathToFileURL } from "url"
import { join, dirname } from "path"
import { fileURLToPath } from "url"

const __dir = dirname(fileURLToPath(import.meta.url))
const root = join(__dir, "..")

// Dynamic import TS modules via tsx if available, else skip TS tests
async function loadTs(relativePath) {
  const full = join(root, relativePath).replace(/\\/g, "/")
  return import(pathToFileURL(full).href)
}

let passed = 0
let failed = 0

function assert(name, cond) {
  if (cond) { console.log(`  ✓ ${name}`); passed++ }
  else { console.log(`  ✗ ${name}`); failed++ }
}

console.log("\n=== Golden fixture ===")
const golden = JSON.parse(readFileSync(join(root, "fixtures/golden-analysis.json"), "utf8"))
assert("has analysis", !!golden.analysis?.transcript)
assert("has 3 fact claims", golden.factCheck?.claims?.length === 3)
assert("has investor role", golden.roles?.some(r => r.role === "investor"))
assert("has consolidated score", typeof golden.consolidated?.overall_score === "number")
assert("has customer insights", Array.isArray(golden.customerInsights) && golden.customerInsights.length >= 2)

console.log("\n=== DEMO_MODE stream ===")
process.env.DEMO_MODE = "true"
const { isDemoMode, streamDemoAnalysis } = await loadTs("lib/demo-mode.ts")
assert("isDemoMode true", isDemoMode() === true)

const events = []
await streamDemoAnalysis((e) => events.push(e), false)
assert("streamed progress events", events.filter(e => e.type === "progress").length >= 5)
const done = events.find(e => e.type === "done")
assert("streamed done event", !!done)
assert("done has analysis", !!done?.data?.analysis?.transcript)
assert("done has roles", Array.isArray(done?.data?.roles) && done.data.roles.length > 0)
assert("done has factCheck", !!done?.data?.factCheck?.summary)
assert("done has consolidated", !!done?.data?.consolidated?.one_line_verdict)
assert("done has customerInsights", Array.isArray(done?.data?.customerInsights))

console.log("\n=== Fact-check sources ===")
const { attachGroundingToClaims } = await loadTs("lib/llm/grounding-sources.ts")
const bare = [{ claim: "x", verdict: "disputed", explanation: "bad" }]
const withMeta = attachGroundingToClaims(bare, {
  groundingChunks: [{ web: { uri: "https://example.com/report/2024", title: "Example Report" } }],
})
assert("attaches grounding URL", withMeta[0]?.source === "https://example.com/report/2024")
assert("attaches sources array", withMeta[0]?.sources?.length === 1)

console.log("\n=== Deliberation phrases ===")
const { phraseForProgress, parseJudgeNameFromLabel } = await loadTs("lib/deliberation-phrases.ts")
assert("judge step phrase", phraseForProgress("judge_feedback", "Mark Cuban reviewed…").includes("Mark Cuban"))
assert("fact-check phrase", phraseForProgress("fact_checking", "…").includes("Cross-checking"))
assert("parse judge name", parseJudgeNameFromLabel("Vinh Giang reviewed…") === "Vinh Giang")

console.log("\n=== parseLlmJson + Zod ===")
const { parseLlmJson, stripJsonFences, clampScore } = await loadTs("lib/llm/parse.ts")
const { VideoAnalysisSchema, PersonaFeedbackRawSchema, ClaimsArraySchema, FactClaimSchema } = await loadTs("lib/llm/schemas.ts")
const { z } = await import("zod")

assert("stripJsonFences", stripJsonFences("```json\n{\"a\":1}\n```") === '{"a":1}')
assert("clampScore caps at 10", clampScore(11) === 10)
assert("clampScore floors NaN to 1", clampScore(NaN) === 1)

const pf = parseLlmJson(
  "```json\n" + JSON.stringify({ criteria: [{ criterion: "x", score: "8", feedback: "ok" }], top_concern: "c" }) + "\n```",
  PersonaFeedbackRawSchema,
  "persona",
)
assert("coerces string score", pf.criteria[0].score === 8)

let threw = false
try { parseLlmJson("not json", undefined, "bad") } catch { threw = true }
assert("invalid JSON throws", threw)

delete process.env.LLM_STRICT
const incomplete = parseLlmJson(
  JSON.stringify({ criteria: [{ criterion: "x", score: 5, feedback: "ok" }] }),
  PersonaFeedbackRawSchema,
  "incomplete",
)
assert("warn mode still returns data", !!incomplete)

const FactClaimsArray = z.array(FactClaimSchema)
const fc = parseLlmJson(
  JSON.stringify([{ claim: "x", verdict: "partial", explanation: "y" }]),
  FactClaimsArray,
  "verify",
)
assert("fact claims array parses", fc[0].verdict === "partial")

console.log("\n=== Typecheck hook ===")
const { execSync } = await import("child_process")
const hookInput = JSON.stringify({ file_path: "lib/demo-mode.ts" })
try {
  execSync(`node .cursor/hooks/typecheck-on-save.js`, {
    cwd: root,
    input: hookInput,
    encoding: "utf8",
    timeout: 60000,
  })
  assert("hook exits 0", true)
} catch (e) {
  assert("hook exits 0", false)
  console.log("    hook error:", e.message)
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`)
process.exit(failed > 0 ? 1 : 0)
