import { GoogleGenerativeAI } from "@google/generative-ai"
import { GoogleAIFileManager } from "@google/generative-ai/server"
import { writeFileSync, unlinkSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { randomUUID } from "crypto"
import type { VideoAnalysis, JudgeFeedback, JudgeRole, ConsolidatedFeedback } from "@/lib/types"
import { JUDGE_CONFIGS } from "@/lib/types"
import { investorPrompt } from "@/lib/prompts/investor"
import { cfoPrompt } from "@/lib/prompts/cfo"
import { ctoPrompt } from "@/lib/prompts/cto"
import { endUserPrompt } from "@/lib/prompts/end-user"
import { coachPrompt } from "@/lib/prompts/coach"

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)
const fileManager = new GoogleAIFileManager(process.env.GEMINI_API_KEY!)

// ─── Video analysis prompt ────────────────────────────────────────────────────

const ANALYSIS_PROMPT = `
You are an expert pitch coach and business analyst. Analyze this pitch video thoroughly.

Return a JSON object with exactly this structure:
{
  "transcript": "<full spoken transcript>",
  "is_tech_product": <true if the product involves significant technology (software, hardware, AI, data, engineering) — false for simple physical products or services>,
  "end_user_description": "<specific description of the end user of this product, e.g. 'building maintenance teams at construction companies' or 'recreational fishermen in North America'>",
  "content": {
    "problem_clarity": "<assessment of how clearly the problem is stated>",
    "solution_clarity": "<assessment of how clearly the solution is explained>",
    "market_opportunity": "<assessment of market size and opportunity presented>",
    "business_model": "<assessment of revenue model and monetization>",
    "team_credibility": "<assessment of team background and credibility>"
  },
  "delivery": {
    "pace": "<assessment of speaking pace>",
    "confidence": "<assessment of confidence level>",
    "clarity": "<assessment of articulation and clarity>",
    "energy": "<assessment of energy and enthusiasm>"
  },
  "body_language": {
    "eye_contact": "<assessment of eye contact>",
    "gestures": "<assessment of hand gestures and movement>",
    "posture": "<assessment of posture and physical presence>"
  },
  "overall_summary": "<2-3 sentence overall summary of the pitch>"
}

Be specific and actionable. Return only valid JSON, no markdown fences.
`

// ─── Consolidation prompt ─────────────────────────────────────────────────────

function consolidationPrompt(judgeResults: JudgeFeedback[]): string {
  return `Here is feedback from multiple judges on a startup pitch:

${JSON.stringify(judgeResults, null, 2)}

Consolidate this into a unified, deduplicated feedback list.

Return a JSON object with exactly this structure:
{
  "items": [
    {
      "point": "<clear, actionable feedback point>",
      "type": "strength" or "weakness",
      "raised_by": ["<judge label 1>", "<judge label 2>"],
      "priority": "high" or "medium" or "low"
    }
  ],
  "overall_score": <average of all judge scores, one decimal place>,
  "one_line_verdict": "<one sentence summary of the pitch's overall quality>"
}

Rules:
- Merge similar points into one item, listing all judges who raised it in raised_by
- Sort by priority: high first, then medium, then low
- Within same priority, put weaknesses before strengths
- Be specific and actionable in each point
- Return only valid JSON, no markdown fences.`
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

// ─── Step 2: Get feedback from a single judge ─────────────────────────────────

export async function getJudgeFeedback(
  role: JudgeRole,
  analysis: VideoAnalysis
): Promise<JudgeFeedback> {
  const promptMap: Record<JudgeRole, (a: VideoAnalysis) => string> = {
    investor: investorPrompt,
    cfo: cfoPrompt,
    cto: ctoPrompt,
    end_user: endUserPrompt,
    coach: coachPrompt,
  }

  const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })
  const result = await model.generateContent(promptMap[role](analysis))
  const text = result.response.text().trim()
  const parsed = JSON.parse(text)

  const config = JUDGE_CONFIGS[role]
  return {
    role,
    label: config.label,
    emoji: config.emoji,
    strengths: parsed.strengths,
    weaknesses: parsed.weaknesses,
    top_concern: parsed.top_concern,
    score: parsed.score,
  }
}

// ─── Step 3: Consolidate all feedback ────────────────────────────────────────

export async function consolidateFeedback(
  judgeResults: JudgeFeedback[]
): Promise<ConsolidatedFeedback> {
  const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })
  const result = await model.generateContent(consolidationPrompt(judgeResults))
  const text = result.response.text().trim()
  return JSON.parse(text) as ConsolidatedFeedback
}
