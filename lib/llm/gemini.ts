import { GoogleGenerativeAI } from "@google/generative-ai"
import { GoogleAIFileManager } from "@google/generative-ai/server"
import { writeFileSync, unlinkSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { randomUUID } from "crypto"
import type {
  VideoAnalysis, PersonaFeedback, RoleGroup, ConsolidatedFeedback,
  PersonaDef, JudgeRole, CriterionScore,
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

const ANALYSIS_PROMPT = `You are an expert pitch coach and business analyst. Analyze this pitch video thoroughly.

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

export async function analyzeVideo(videoBuffer: Buffer, mimeType: string): Promise<VideoAnalysis> {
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
    ANALYSIS_PROMPT,
    { fileData: { mimeType, fileUri } },
  ])

  try { await fileManager.deleteFile(uploadedFileName) } catch { /* ignore */ }

  const text = result.response.text().trim()
  return JSON.parse(text) as VideoAnalysis
}

// ─── Step 2: Get feedback from a single persona ───────────────────────────────

async function getPersonaFeedback(
  persona: PersonaDef | { id: string; name: string; emoji: string; role: JudgeRole },
  analysis: VideoAnalysis,
  extraContext?: string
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

  const result = await model.generateContent(prompt)
  const text = result.response.text().trim()
  const parsed = JSON.parse(text)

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

export async function buildRoleGroups(analysis: VideoAnalysis): Promise<RoleGroup[]> {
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

  // Run all personas in parallel
  const allPersonas = groups.flatMap(g => g.personas.map(p => ({ ...p, role: g.role as JudgeRole })))
  const allFeedback = await Promise.all(
    allPersonas.map(p => getPersonaFeedback(p, analysis))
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
  return JSON.parse(text) as ConsolidatedFeedback
}
