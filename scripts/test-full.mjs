/**
 * Full pipeline test: video → analysis → judges → consolidation
 * Run: node scripts/test-full.mjs
 */

import { GoogleGenerativeAI } from "@google/generative-ai"
import { GoogleAIFileManager } from "@google/generative-ai/server"
import { resolve, dirname } from "path"
import { fileURLToPath } from "url"
import { config } from "dotenv"

const __dirname = dirname(fileURLToPath(import.meta.url))
config({ path: resolve(__dirname, "../.env.local") })

const apiKey = process.env.GEMINI_API_KEY
const genAI = new GoogleGenerativeAI(apiKey)
const fileManager = new GoogleAIFileManager(apiKey)
const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })

// ─── Prompts (inline for test script) ────────────────────────────────────────

const ANALYSIS_PROMPT = `You are an expert pitch coach and business analyst. Analyze this pitch video thoroughly.

Return a JSON object with exactly this structure:
{
  "transcript": "<full spoken transcript>",
  "is_tech_product": <true if the product involves significant technology — false for simple physical products>,
  "end_user_description": "<specific description of the end user>",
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
  },
  "overall_summary": "<2-3 sentence summary>"
}
Return only valid JSON, no markdown fences.`

function judgePrompt(role, analysis) {
    const personas = {
        investor: `You are a seasoned venture capitalist. Evaluate this pitch from a pure investment perspective: market size, business model, moat, team, ask, and return potential.`,
        cfo: `You are a CFO and financial analyst. Evaluate the financial substance: revenue model, unit economics, funding ask, valuation, and path to profitability.`,
        end_user: `You are the end user of this product: ${analysis.end_user_description}. Evaluate from a user perspective: does it solve a real pain? Would you use it? What would stop you?`,
        cto: `You are a CTO. Evaluate technical feasibility, risks, scalability, and whether the team has technical credibility.`,
        coach: `You are a presentation coach. Evaluate ONLY the delivery: pace, tone, body language, structure, confidence, and engagement.`,
    }

    const context = role === "coach"
        ? `DELIVERY: ${JSON.stringify(analysis.delivery)}\nBODY LANGUAGE: ${JSON.stringify(analysis.body_language)}`
        : `CONTENT: ${JSON.stringify(analysis.content)}`

    return `${personas[role]}

TRANSCRIPT: ${analysis.transcript}
${context}
OVERALL: ${analysis.overall_summary}

Return JSON only:
{
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>"],
  "weaknesses": ["<weakness 1>", "<weakness 2>", "<weakness 3>"],
  "top_concern": "<single most important issue>",
  "score": <1-10>
}
No markdown fences.`
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
    const videoPath = resolve(__dirname, "../../sample.mp4")

    // Step 1: Upload
    console.log("📤 Uploading video...")
    const upload = await fileManager.uploadFile(videoPath, { mimeType: "video/mp4", displayName: "test" })
    const fileUri = upload.file.uri
    const fileName = upload.file.name

    let state = upload.file.state
    process.stdout.write("⏳ Processing")
    while (state !== "ACTIVE") {
        await new Promise(r => setTimeout(r, 2000))
        state = (await fileManager.getFile(fileName)).state
        process.stdout.write(".")
    }
    console.log(" ACTIVE\n")

    // Step 2: Analyze video
    console.log("🎬 Analyzing video...")
    const r1 = await model.generateContent([ANALYSIS_PROMPT, { fileData: { mimeType: "video/mp4", fileUri } }])
    await fileManager.deleteFile(fileName)
    const analysis = JSON.parse(r1.response.text().trim())
    console.log(`✅ is_tech_product: ${analysis.is_tech_product}`)
    console.log(`✅ end_user: ${analysis.end_user_description}\n`)

    // Step 3: Judge roles
    const roles = ["investor", "cfo", "end_user", "coach"]
    if (analysis.is_tech_product) roles.push("cto")
    console.log(`👥 Judges: ${roles.join(", ")}\n`)

    // Step 4: Parallel judge feedback
    console.log("⚖️  Getting judge feedback (parallel)...")
    const judgeResults = await Promise.all(roles.map(async (role) => {
        const r = await model.generateContent(judgePrompt(role, analysis))
        const parsed = JSON.parse(r.response.text().trim())
        console.log(`  ✅ ${role} — score: ${parsed.score}/10`)
        return { role, ...parsed }
    }))

    // Step 5: Consolidate
    console.log("\n🔀 Consolidating feedback...")
    const consolidateP = `Consolidate this judge feedback into a unified deduplicated list:
${JSON.stringify(judgeResults, null, 2)}

Return JSON:
{
  "items": [{ "point": "<point>", "type": "strength|weakness", "raised_by": ["<role>"], "priority": "high|medium|low" }],
  "overall_score": <average score>,
  "one_line_verdict": "<one sentence>"
}
No markdown fences.`

    const r5 = await model.generateContent(consolidateP)
    const consolidated = JSON.parse(r5.response.text().trim())

    console.log(`\n✅ Overall score: ${consolidated.overall_score}/10`)
    console.log(`✅ Verdict: ${consolidated.one_line_verdict}`)
    console.log(`✅ Feedback items: ${consolidated.items.length}`)
    console.log("\n" + JSON.stringify(consolidated, null, 2))
}

main().catch(err => { console.error("❌", err.message); process.exit(1) })
