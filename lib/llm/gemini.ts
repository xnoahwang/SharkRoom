import { GoogleGenerativeAI } from "@google/generative-ai"
import { GoogleAIFileManager } from "@google/generative-ai/server"
import { writeFileSync, unlinkSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { randomUUID } from "crypto"
import type {
  VideoAnalysis, PersonaFeedback, RoleGroup, ConsolidatedFeedback,
  PersonaDef, JudgeRole, CriterionScore, FactCheckResult, FactClaim, CustomerInsight,
} from "@/lib/types"
import { buildCustomerVoiceContext } from "@/lib/llm/customer-voice"
import { attachGroundingToClaims, isShallowSourceUrl } from "@/lib/llm/grounding-sources"

export { researchCustomerVoice } from "@/lib/llm/customer-voice"
import {
  INVESTOR_PERSONAS, CFO_PERSONAS, CTO_PERSONAS, COACH_PERSONAS,
} from "@/lib/types"
import { markCubanPrompt } from "@/lib/prompts/personas/mark-cuban"
import { barbaraCorcoranPrompt } from "@/lib/prompts/personas/barbara-corcoran"
import { kevinOLearyPrompt } from "@/lib/prompts/personas/kevin-oleary"
import { warrenBuffettPrompt } from "@/lib/prompts/personas/warren-buffett"
import { jensenHuangPrompt } from "@/lib/prompts/personas/jensen-huang"
import { elonMuskPrompt } from "@/lib/prompts/personas/elon-musk"
import { linusTorvaldsPrompt } from "@/lib/prompts/personas/linus-torvalds"
import { vinhGiangPrompt } from "@/lib/prompts/personas/vinh-giang"
import { simonSinekPrompt } from "@/lib/prompts/personas/simon-sinek"
import { endUserPrompt } from "@/lib/prompts/end-user"

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)
const fileManager = new GoogleAIFileManager(process.env.GEMINI_API_KEY!)

// ─── Token tracking ───────────────────────────────────────────────────────────

export interface TokenUsage { input: number; output: number; total: number }

export class TokenTracker {
  private input = 0
  private output = 0

  add(meta: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number } | undefined) {
    if (!meta) return
    this.input += meta.promptTokenCount ?? 0
    this.output += meta.candidatesTokenCount ?? 0
  }

  get(): TokenUsage {
    return { input: this.input, output: this.output, total: this.input + this.output }
  }
}

// Strip markdown fences and extract JSON from Gemini responses
function extractJSON(text: string): string {
  const trimmed = text.trim()
  // Remove ```json ... ``` or ``` ... ``` fences
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/)
  let raw = fenced ? fenced[1].trim() : trimmed

  // Fix common Gemini JSON issues:
  // 1. Single-quoted property names → double-quoted
  raw = raw.replace(/'([^']+)'(\s*:)/g, '"$1"$2')
  // 2. Trailing commas before } or ]
  raw = raw.replace(/,(\s*[}\]])/g, '$1')
  // 3. Unquoted property names (word chars followed by colon)
  raw = raw.replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)(\s*:)/g, '$1"$2"$3')

  return raw
}

// Module-level active tracker — set by API route before calling pipeline functions
let _activeTracker: TokenTracker | null = null
export function setActiveTracker(t: TokenTracker | null) { _activeTracker = t }
export function trackUsage(meta: { promptTokenCount?: number; candidatesTokenCount?: number } | undefined) {
  _activeTracker?.add(meta)
}

// ─── Persona prompt map ───────────────────────────────────────────────────────

type PromptFn = (analysis: VideoAnalysis, extra?: string) => string

const PERSONA_PROMPTS: Record<string, PromptFn> = {
  "mark-cuban": markCubanPrompt,
  "barbara-corcoran": barbaraCorcoranPrompt,
  "kevin-oleary": kevinOLearyPrompt,
  "warren-buffett": warrenBuffettPrompt,
  "jensen-huang": jensenHuangPrompt,
  "elon-musk": elonMuskPrompt,
  "linus-torvalds": linusTorvaldsPrompt,
  "vinh-giang": vinhGiangPrompt,
  "simon-sinek": simonSinekPrompt,
}

// ─── Video analysis prompt ────────────────────────────────────────────────────

function buildAnalysisPrompt(pitchContext?: string): string {
  const contextSection = pitchContext ? `
COMPETITION / EVALUATION CONTEXT PROVIDED BY THE USER:
${pitchContext}

Use this context to understand the specific criteria, audience, and standards this pitch will be judged against.
` : ""

  return `You are an expert pitch coach and business analyst. Analyze this pitch video thoroughly.
${contextSection}
Return a JSON object with exactly this structure:
{
  "transcript": "<full spoken transcript>",
  "is_tech_product": <true if the product involves significant technology — false for simple physical products>,
  "end_user_types": ["<specific end user type 1>", "<specific end user type 2>", "<specific end user type 3 if applicable>"],
  "overall_summary": "<2-3 sentence overall summary>",
  "content": {
    "problem_clarity": "<assessment>",
    "solution_clarity": "<assessment>",
    "market_opportunity": "<assessment>",
    "business_model": "<assessment>",
    "team_credibility": "<assessment>"
  },
  "delivery": {
    "pace": "<assessment>",
    "confidence": "<assessment>",
    "clarity": "<assessment>",
    "energy": "<assessment>"
  },
  "body_language": {
    "eye_contact": "<assessment>",
    "gestures": "<assessment>",
    "posture": "<assessment>"
  }
}

For end_user_types: identify 2-3 distinct types of people who would actually buy or use this product. Be specific (e.g. "recreational freshwater anglers", "home cooks interested in organic food", "small clinic owners"). Do not use generic terms like "consumers" or "customers".

Return only valid JSON, no markdown fences.`
}

// ─── File upload helpers ──────────────────────────────────────────────────────

async function waitForActive(fileName: string, maxWaitMs = 60000): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < maxWaitMs) {
    const file = await fileManager.getFile(fileName)
    if (file.state === "ACTIVE") return
    if (file.state === "FAILED") throw new Error("Gemini file processing failed")
    await new Promise((r) => setTimeout(r, 2000))
  }
  throw new Error("Timed out waiting for Gemini file to become ACTIVE")
}

// ─── Step 1: Analyze video ────────────────────────────────────────────────────

export async function analyzeVideo(videoBuffer: Buffer, mimeType: string, pitchContext?: string): Promise<VideoAnalysis> {
  const tmpPath = join(tmpdir(), `pitch-${randomUUID()}.mp4`)
  writeFileSync(tmpPath, videoBuffer)

  let fileUri: string
  let uploadedFileName: string

  try {
    const uploadResult = await fileManager.uploadFile(tmpPath, {
      mimeType,
      displayName: "pitch-video",
    })
    fileUri = uploadResult.file.uri
    uploadedFileName = uploadResult.file.name
    await waitForActive(uploadedFileName)
  } finally {
    try { unlinkSync(tmpPath) } catch { /* ignore */ }
  }

  const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })
  const result = await model.generateContent([
    buildAnalysisPrompt(pitchContext),
    { fileData: { mimeType, fileUri } },
  ])

  try { await fileManager.deleteFile(uploadedFileName) } catch { /* ignore */ }

  trackUsage(result.response.usageMetadata)
  const text = result.response.text().trim()
  return JSON.parse(extractJSON(text)) as VideoAnalysis
}

// ─── Step 2: Get feedback from a single persona ───────────────────────────────

function buildFactCheckContext(factCheck: FactCheckResult): string {
  if (factCheck.claims.length === 0) return ""
  const lines = factCheck.claims.map(c =>
    `- "${c.claim}" → ${c.verdict.toUpperCase()}${c.explanation ? `: ${c.explanation}` : ""}`
  )
  return `\nFACT CHECK RESULTS (verified against live sources — use this to inform your feedback):
${lines.join("\n")}
Overall: ${factCheck.summary}\n`
}

async function getPersonaFeedback(
  persona: PersonaDef | { id: string; name: string; emoji: string; role: JudgeRole },
  analysis: VideoAnalysis,
  factCheck: FactCheckResult,
  extraContext?: string,
  pitchContext?: string,
  customerInsight?: CustomerInsight,
): Promise<PersonaFeedback> {
  const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })

  let prompt: string
  if (persona.role === "end_user") {
    prompt = endUserPrompt(analysis, extraContext ?? persona.name, customerInsight)
  } else {
    const fn = PERSONA_PROMPTS[persona.id]
    if (!fn) throw new Error(`No prompt for persona: ${persona.id}`)
    prompt = fn(analysis)
  }

  // Inject fact check context before the return instruction
  const factCheckContext = buildFactCheckContext(factCheck)

  // Coach role always uses hardcoded delivery criteria — competition rubrics rarely cover
  // delivery, and the coach's value is its consistent communication framework.
  const useOverride = pitchContext && persona.role !== "coach"

  // If pitchContext provided (and not coach), override criteria with context-derived ones
  if (useOverride) {
    // Append override AFTER the entire prompt — this takes precedence
    const override = `

===OVERRIDE: CUSTOM EVALUATION CONTEXT===
The user has provided specific competition/judging criteria. You MUST follow these instructions:

${pitchContext}

CRITICAL INSTRUCTIONS:
- DISCARD the scoring criteria listed above in this prompt entirely
- Instead, identify 4-6 criteria from the OVERRIDE context above that are most relevant to your role (${persona.role})
- Score ONLY on those criteria
- Use the exact names and framing from the override context
- Reflect any weights or priorities mentioned in the override context

${factCheckContext}
${persona.role === "end_user" ? buildCustomerVoiceContext(customerInsight) : ""}

Score on a 1-10 scale where 5-7 is the expected baseline for an early-stage pitch.
Default to that range unless concrete evidence justifies higher or lower. Be direct but constructive.

Return a JSON object with exactly this structure:
{
  "criteria": [
    { "criterion": "<criterion name from the override context>", "score": <1-10>, "feedback": "<one specific sentence in your voice>" }
  ],
  "top_concern": "<your single biggest concern based on the override criteria — frame as something to address>",
  "tips_to_improve": ["<actionable tip 1 in your voice>", "<tip 2>", "<tip 3>"]
}
Return only valid JSON, no markdown fences.`

    // Remove the original JSON return instruction to avoid confusion
    prompt = prompt.replace(/Return a JSON object[\s\S]*$/, override)
  } else {
    if (factCheckContext) {
      prompt = prompt.replace(
        /Return a JSON object/,
        `${factCheckContext}\nReturn a JSON object`
      )
    }
    if (persona.role === "end_user") {
      const voiceCtx = buildCustomerVoiceContext(customerInsight)
      if (voiceCtx) {
        prompt = prompt.replace(
          /Return a JSON object/,
          `${voiceCtx}\nReturn a JSON object`
        )
      }
    }
  }

  const result = await model.generateContent(prompt)
  trackUsage(result.response.usageMetadata)
  const text = result.response.text().trim()

  let parsed: { criteria: CriterionScore[]; top_concern: string; tips_to_improve?: string[] }
  try {
    parsed = JSON.parse(extractJSON(text))
  } catch (err) {
    // LLM returned malformed JSON. Don't crash the whole pipeline — return a degraded
    // panel for this persona so the rest of the analysis still completes.
    console.error(`[getPersonaFeedback] JSON parse failed for ${persona.name}:`, err)
    return {
      id: persona.id,
      name: persona.name,
      emoji: persona.emoji,
      role: persona.role,
      criteria: [],
      top_concern: "Feedback unavailable — model returned an invalid response.",
      score: 0,
      tips_to_improve: [],
    }
  }

  const criteria = (parsed.criteria ?? []) as CriterionScore[]
  const score = criteria.length === 0
    ? 0
    : Math.round(criteria.reduce((sum, c) => sum + c.score, 0) / criteria.length * 10) / 10

  return {
    id: persona.id,
    name: persona.name,
    emoji: persona.emoji,
    role: persona.role,
    criteria,
    top_concern: parsed.top_concern,
    score,
    tips_to_improve: Array.isArray(parsed.tips_to_improve) ? parsed.tips_to_improve : [],
  }
}

// ─── Step 3: Build all role groups ───────────────────────────────────────────

export async function buildRoleGroups(
  analysis: VideoAnalysis,
  factCheck: FactCheckResult,
  onProgress?: (name: string, done: number, total: number) => void,
  pitchContext?: string,
  customerInsights: CustomerInsight[] = [],
): Promise<RoleGroup[]> {
  const insightBySegment = new Map(customerInsights.map(i => [i.segment, i]))
  const groups: { role: JudgeRole; personas: (PersonaDef | { id: string; name: string; emoji: string; role: JudgeRole })[] }[] = [
    { role: "investor", personas: INVESTOR_PERSONAS },
    { role: "cfo", personas: CFO_PERSONAS },
    { role: "coach", personas: COACH_PERSONAS },
    // End users — dynamically from analysis
    {
      role: "end_user",
      personas: analysis.end_user_types.map((t, i) => ({
        id: `end_user_${i}`,
        name: t,
        emoji: ["👤", "👥", "🧑‍💼"][i] ?? "👤",
        role: "end_user" as JudgeRole,
      })),
    },
  ]

  // Add CTO only for tech products
  if (analysis.is_tech_product) {
    groups.splice(2, 0, { role: "cto", personas: CTO_PERSONAS })
  }

  // Run all personas in parallel, calling onProgress after each
  const allPersonas = groups.flatMap(g => g.personas.map(p => ({ ...p, role: g.role as JudgeRole })))
  const total = allPersonas.length
  let done = 0

  const allFeedback = await Promise.all(
    allPersonas.map(async p => {
      const insight = p.role === "end_user" ? insightBySegment.get(p.name) : undefined
      const result = await getPersonaFeedback(p, analysis, factCheck, undefined, pitchContext, insight)
      done++
      onProgress?.(p.name, done, total)
      return result
    })
  )

  // Group results by role
  return groups.map(g => {
    const personas = allFeedback.filter(f => f.role === g.role)
    const avg = Math.round(
      personas.reduce((sum, p) => sum + p.score, 0) / personas.length * 10
    ) / 10
    return { role: g.role, personas, avg_score: avg }
  })
}

// ─── Step 4: Consolidate all feedback ────────────────────────────────────────

export async function consolidateFeedback(
  roles: RoleGroup[]
): Promise<ConsolidatedFeedback> {
  const summary = roles.flatMap(g =>
    g.personas.map(p => ({
      name: p.name,
      role: g.role,
      score: p.score,
      top_concern: p.top_concern,
      criteria: p.criteria,
    }))
  )

  const prompt = `Here is feedback from multiple judges on a startup pitch:

${JSON.stringify(summary, null, 2)}

Consolidate this into a unified, deduplicated feedback list.

Return a JSON object with exactly this structure:
{
  "items": [
    {
      "point": "<clear, actionable feedback point>",
      "type": "strength" or "weakness",
      "raised_by": ["<name 1>", "<name 2>"],
      "priority": "high" or "medium" or "low"
    }
  ],
  "overall_score": <average of all persona scores, one decimal>,
  "one_line_verdict": "<one sentence summary>"
}

Rules:
- Merge similar points, list all who raised it in raised_by
- Sort: high priority first, weaknesses before strengths within same priority
- Return only valid JSON, no markdown fences.`

  const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })
  const result = await model.generateContent(prompt)
  trackUsage(result.response.usageMetadata)
  const text = result.response.text().trim()
  return JSON.parse(extractJSON(text)) as ConsolidatedFeedback
}

// ─── Fact check helpers ──────────────────────────────────────────────────────

function sanitizeFactClaim(raw: FactClaim): FactClaim {
  const source = raw.source && !isShallowSourceUrl(raw.source) ? raw.source : undefined
  const sources = raw.sources
    ?.filter(s => s.url && !isShallowSourceUrl(s.url))
    .map(s => ({ url: s.url, ...(s.title ? { title: s.title } : {}) }))

  return {
    claim: raw.claim,
    verdict: raw.verdict,
    explanation: raw.explanation,
    ...(raw.found_value ? { found_value: raw.found_value } : {}),
    ...(source ? { source, ...(raw.source_title ? { source_title: raw.source_title } : {}) } : {}),
    ...(sources?.length ? { sources } : {}),
  }
}

// ─── Step 5: Fact check with Google Search grounding ─────────────────────────

export async function factCheckTranscript(transcript: string): Promise<FactCheckResult> {
  const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })

  // Step 5a: Classify transcript statements — extract ONLY external facts worth verifying
  const classifyResult = await model.generateContent(`
You are a fact-checking analyst reviewing a startup pitch transcript.

Your job is to identify statements that are EXTERNAL FACTS — claims about the world that can be checked against independent sources.

INCLUDE (worth fact-checking):
- Market size, industry statistics, growth rates (e.g. "$46 billion market", "7 out of 10 doctors recommend")
- Percentages and numerical claims about industries, demographics, or trends
- Named companies, retailers, or competitors referenced as factual context (e.g. "Gander Mountain operates 200 stores")
- Traction or validation claims with numbers (e.g. "we have 500 paying customers", "40% month-over-month growth")
- Scientific, medical, or regulatory claims (e.g. "FDA approved", "clinically proven")

EXCLUDE — do NOT include these (they are not external facts):
- Product features or how the product works (e.g. "uses a vibrating DC motor", "our app has AI-powered recommendations")
- Forward-looking plans or intentions (e.g. "we plan to launch in Q3", "we will partner with Walmart")
- Pitch terms stated by the presenter (e.g. "seeking $50,000 investment", "offering 10% equity")
- Return projections or financial forecasts (e.g. "investors can expect 2x return in three years")
- Opinions, beliefs, or subjective statements (e.g. "we believe this is the future of fishing")
- Vague statements without specific numbers or named entities

TRANSCRIPT:
${transcript}

Return a JSON array of claim strings — only external facts that warrant verification. Include all that qualify; do not cap the count.
If none qualify, return an empty array [].
Example: ["Americans spend $46 billion on fishing equipment each year", "30 billion of that is spent on fishing lures alone"]
Return only valid JSON array, no markdown fences.`)

  trackUsage(classifyResult.response.usageMetadata)
  const claimsText = classifyResult.response.text().trim()
  let claims: string[]
  try {
    claims = JSON.parse(extractJSON(claimsText))
    if (!Array.isArray(claims)) claims = []
  } catch {
    claims = []
  }

  if (claims.length === 0) {
    return {
      claims: [],
      summary: "No external factual claims found that require verification.",
    }
  }

  // Step 5b: Verify each external fact with Google Search grounding
  const groundedModel = genAI.getGenerativeModel({
    model: "gemini-3.1-flash-lite",
    tools: [{ googleSearch: {} } as never],
  })

  const verifyPrompt = `You are a fact-checker for startup pitches. Verify each external factual claim using Google Search.

CLAIMS TO VERIFY:
${claims.map((c, i) => `${i + 1}. "${c}"`).join("\n")}

For each claim, search for independent evidence and return a JSON array:
[
  {
    "claim": "<exact claim text>",
    "verdict": "verified" | "partial" | "unverified" | "disputed",
    "found_value": "<the specific number, statistic, or fact you found in sources — e.g. '$14.2 billion' or 'chain closed in 2017'. Omit if not applicable.>",
    "explanation": "<one sentence explaining what you found and how it compares to the claim>",
    "source": "<full URL to the specific page containing the evidence — NOT a homepage. Omit if no specific page found.>"
  }
]

Verdict definitions (be measured — do not over-flag):
- verified: a credible source reports a similar number or confirms the claim
- partial: a credible source exists but the number or detail differs meaningfully (e.g. claim says $46B, source says $14B)
- unverified: no reliable independent source found — this is neutral, not a failure
- disputed: ONLY when the claim is clearly wrong or implausible given credible sources (e.g. a sub-segment exceeds the total market)

Source rules:
- For partial or disputed verdicts you MUST include a "source" URL — never leave those without a citation
- Provide a deep link to the specific article, report, or data page — never just a domain homepage (e.g. NOT "https://statista.com")
- Optional "source_title" with the site or report name (e.g. "ASA Sportfishing in America")
- If you cannot find a specific page, set verdict to unverified instead of partial/disputed without a source

Return only valid JSON array, no markdown fences.`

  const verifyResult = await groundedModel.generateContent(verifyPrompt)
  trackUsage(verifyResult.response.usageMetadata)
  const verifyText = verifyResult.response.text().trim()
  const groundingMeta = verifyResult.response.candidates?.[0]?.groundingMetadata

  let verifiedClaims: FactClaim[]
  try {
    verifiedClaims = attachGroundingToClaims(
      (JSON.parse(extractJSON(verifyText)) as FactClaim[]).map(sanitizeFactClaim),
      groundingMeta,
    )
  } catch {
    verifiedClaims = claims.map(c => ({
      claim: c,
      verdict: "unverified" as const,
      explanation: "Could not verify at this time.",
    }))
  }

  const verified = verifiedClaims.filter(c => c.verdict === "verified").length
  const partial = verifiedClaims.filter(c => c.verdict === "partial").length
  const disputed = verifiedClaims.filter(c => c.verdict === "disputed").length
  const total = verifiedClaims.length

  let summary: string
  if (disputed > 0) {
    summary = `${disputed} of ${total} external factual claims appear inaccurate — review before pitching.`
  } else if (partial > 0) {
    summary = `${partial} of ${total} claims have numbers that differ from sources — worth double-checking.`
  } else if (verified === total) {
    summary = `All ${total} external factual claims checked out against current sources.`
  } else {
    summary = `${verified} of ${total} claims verified; ${total - verified - partial} could not be confirmed from available sources.`
  }

  return { claims: verifiedClaims, summary }
}
