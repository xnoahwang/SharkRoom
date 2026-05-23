/**
 * Quick test: send sample.mp4 to Gemini via Files API and print the analysis.
 * Run: node scripts/test-gemini.mjs
 */

import { GoogleGenerativeAI } from "@google/generative-ai"
import { GoogleAIFileManager } from "@google/generative-ai/server"
import { resolve, dirname } from "path"
import { fileURLToPath } from "url"
import { config } from "dotenv"

const __dirname = dirname(fileURLToPath(import.meta.url))
config({ path: resolve(__dirname, "../.env.local") })

const ANALYSIS_PROMPT = `
You are an expert pitch coach. Analyze this pitch video thoroughly.

Return a JSON object with exactly this structure:
{
  "transcript": "<full spoken transcript>",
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

Be specific and actionable. Return only valid JSON, no markdown fences.
`

async function main() {
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
        console.error("❌ GEMINI_API_KEY not set in .env.local")
        process.exit(1)
    }

    const videoPath = resolve(__dirname, "../../sample.mp4")
    console.log(`📹 Video: ${videoPath}`)

    const genAI = new GoogleGenerativeAI(apiKey)
    const fileManager = new GoogleAIFileManager(apiKey)
    const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })

    // Upload via Files API
    console.log("📤 Uploading via Files API...")
    const uploadResult = await fileManager.uploadFile(videoPath, {
        mimeType: "video/mp4",
        displayName: "pitch-video-test",
    })
    const fileUri = uploadResult.file.uri
    const fileName = uploadResult.file.name
    console.log(`✅ Uploaded: ${fileUri}`)

    // Wait for ACTIVE state
    console.log("⏳ Waiting for Gemini to process file...")
    let state = uploadResult.file.state
    while (state !== "ACTIVE") {
        await new Promise((r) => setTimeout(r, 2000))
        const file = await fileManager.getFile(fileName)
        state = file.state
        if (state === "FAILED") throw new Error("File processing failed")
        process.stdout.write(".")
    }
    console.log("\n✅ File is ACTIVE")
    console.log("🚀 Sending to Gemini 3.1 Flash Lite...")

    const result = await model.generateContent([
        ANALYSIS_PROMPT,
        { fileData: { mimeType: "video/mp4", fileUri } },
    ])

    // Cleanup
    await fileManager.deleteFile(fileName)

    const text = result.response.text().trim()
    console.log("\n✅ Gemini response received\n")

    try {
        const parsed = JSON.parse(text)
        console.log(JSON.stringify(parsed, null, 2))
    } catch {
        console.log("⚠️  Could not parse as JSON. Raw response:")
        console.log(text)
    }
}

main().catch((err) => {
    console.error("❌ Error:", err.message)
    process.exit(1)
})
