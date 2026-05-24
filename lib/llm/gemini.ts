import { GoogleGenerativeAI } from "@google/generative-ai"
import { GoogleAIFileManager } from "@google/generative-ai/server"
import { writeFileSync, unlinkSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { randomUUID } from "crypto"
import type {
  VideoAnalysis, PersonaFeedback, RoleGroup, ConsolidatedFeedback,
  PersonaDef, JudgeRole, CriterionScore, FactCheckResult, FactClaim,
} from "@/lib/types"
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

// Strip markdown fences and extract JSON from Gemini responses
function extractJSON(text: string): string {
  const trimmed = text.trim()
  // Remove ```json ... ``` or ``` ... ``` fences
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fenced) return fenced[1].trim()
  return trimmed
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
  pitchContext?: string
): Promise<PersonaFeedback> {
  const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })

  let prompt: string
  if (persona.role === "end_user") {
    prompt = endUserPrompt(analysis, extraContext ?? persona.name)
  } else {
    const fn = PERSONA_PROMPTS[persona.id]
    if (!fn) throw new Error(`No prompt for persona: ${persona.id}`)
    prompt = fn(analysis)
  }

  // Inject fact check context before the return instruction
  const factCheckContext = buildFactCheckContext(factCheck)

  // If pitchContext provided, override criteria with context-derived ones
  if (pitchContext) {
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

Return a JSON object with exactly this structure:
{
  "criteria": [
    { "criterion": "<criterion name from the override context>", "score": <1-10>, "feedback": "<one specific sentence in your voice>" },
    ...
  ],
  "top_concern": "<your single biggest concern based on the override criteria>"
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
  }

  const result = await model.generateContent(prompt)
  const text = result.response.text().trim()
  const parsed = JSON.parse(extractJSON(text))

  const criteria = parsed.criteria as CriterionScore[]
  const score = Math.round(
    criteria.reduce((sum, c) => sum + c.score, 0) / criteria.length * 10
  ) / 10

  return {
    id: persona.id,
    name: persona.name,
    emoji: persona.emoji,
    role: persona.role,
    criteria,
    top_concern: parsed.top_concern,
    score,
  }
}

// ─── Step 3: Build all role groups ───────────────────────────────────────────

export async function buildRoleGroups(
  analysis: VideoAnalysis,
  factCheck: FactCheckResult,
  onProgress?: (name: string, done: number, total: number) => void,
  pitchContext?: string
): Promise<RoleGroup[]> {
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
      const result = await getPersonaFeedback(p, analysis, factCheck, undefined, pitchContext)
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
  const text = result.response.text().trim()
  return JSON.parse(extractJSON(text)) as ConsolidatedFeedback
}

// ─── Step 5: Fact check with Google Search grounding ─────────────────────────

export async function factCheckTranscript(transcript: string): Promise<FactCheckResult> {
  // Step 5a: Extract verifiable claims from transcript (no search needed)
  const extractModel = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })

  const extractResult = await extractModel.generateContent(`
You are a fact-checking analyst. Extract all specific, verifiable factual claims from this pitch transcript.

Focus on:
- Market size numbers (e.g. "$46 billion market")
- Statistics and percentages
- Competitor or industry references
- Technical claims about the product
- Claims about customer traction or validation
- Investment ask and return projections

Ignore opinions, vague statements, and unverifiable personal claims.

TRANSCRIPT:
${transcript}

Return a JSON array of claim strings. Maximum 6 claims. Pick the most important and specific ones.
Example: ["Americans spend $46 billion on fishing equipment each year", "30 billion of that is spent on fishing lures alone"]
Return only valid JSON array, no markdown fences.`)

  const claimsText = extractResult.response.text().trim()
  const claims: string[] = JSON.parse(claimsText)

  if (claims.length === 0) {
    return {
      claims: [],
      summary: "No specific verifiable claims were found in this pitch.",
    }
  }

  // Step 5b: Verify each claim with Google Search grounding
  const groundedModel = genAI.getGenerativeModel({
    model: "gemini-3.1-flash-lite",
    tools: [{ googleSearch: {} } as never],
  })

  const verifyPrompt = `You are a fact-checker. Verify each of these claims using Google Search.

CLAIMS TO VERIFY:
${claims.map((c, i) => `${i + 1}. "${c}"`).join("\n")}

For each claim, search for evidence and return a JSON array:
[
  {
    "claim": "<exact claim text>",
    "verdict": "verified" | "partial" | "unverified" | "disputed",
    "explanation": "<one sentence: what you found, with specific numbers or sources if available>",
    "source": "<URL of the most relevant source, or null>"
  }
]

Verdict definitions:
- verified: claim is accurate based on search results
- partial: claim is roughly correct but numbers or details differ
- unverified: no reliable source found to confirm or deny
- disputed: search results contradict the claim

Return only valid JSON array, no markdown fences.`

  const verifyResult = await groundedModel.generateContent(verifyPrompt)
  const verifyText = verifyResult.response.text().trim()

  let verifiedClaims: FactClaim[]
  try {
    verifiedClaims = JSON.parse(verifyText)
  } catch {
    // If grounding returns non-JSON, build basic unverified results
    verifiedClaims = claims.map(c => ({
      claim: c,
      verdict: "unverified" as const,
      explanation: "Could not verify at this time.",
    }))
  }

  // Summary
  const verified = verifiedClaims.filter(c => c.verdict === "verified").length
  const disputed = verifiedClaims.filter(c => c.verdict === "disputed").length
  const total = verifiedClaims.length

  const summary = disputed > 0
    ? `${disputed} of ${total} claims appear to be disputed or inaccurate — review before pitching.`
    : verified === total
      ? `All ${total} verifiable claims checked out against current sources.`
      : `${verified} of ${total} claims verified; ${total - verified} could not be confirmed.`

  return { claims: verifiedClaims, summary }
}
