import { NextRequest, NextResponse } from "next/server"
import { GoogleGenerativeAI } from "@google/generative-ai"
import { GoogleAIFileManager } from "@google/generative-ai/server"
import { writeFileSync, unlinkSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { randomUUID } from "crypto"
import type { JudgeRole, QATurn, VideoAnalysis, GazeReport } from "@/lib/types"

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)
const fileManager = new GoogleAIFileManager(process.env.GEMINI_API_KEY!)

async function waitForActive(fileName: string): Promise<void> {
    const start = Date.now()
    while (Date.now() - start < 60000) {
        const file = await fileManager.getFile(fileName)
        if (file.state === "ACTIVE") return
        if (file.state === "FAILED") throw new Error("File processing failed")
        await new Promise(r => setTimeout(r, 2000))
    }
    throw new Error("Timed out waiting for file")
}

function buildEvaluationPrompt(
    personaName: string,
    role: JudgeRole,
    question: string,
    analysis: VideoAnalysis,
    answerSummary: string,
    history: QATurn[],
    gazeReport?: GazeReport | null
): string {
    const historyContext = history.length > 0
        ? `\nPREVIOUS Q&A TURNS:\n${history.map((t, i) =>
            `Turn ${i + 1} [${t.personaName}]: Q: "${t.question}" | On topic: ${t.on_topic} | Feedback: "${t.feedback}"`
        ).join("\n")}`
        : ""

    const gazeSection = (role === "coach" && gazeReport)
        ? `\nGAZE TRACKING DATA (measured during their answer):
- Eye contact with camera: ${gazeReport.eye_contact_pct}% of the time
- Average head tilt: ${gazeReport.avg_head_tilt_deg}°
- Blinks: ${gazeReport.blink_count} in ${gazeReport.duration_sec} seconds

As a presentation coach, reference these specific numbers in your feedback. If eye contact is below 60%, call it out. If head tilt is high, mention it.\n`
        : ""

    return `You are ${personaName}. Stay in character — respond in your distinctive voice and style.

You asked this question during a Q&A session:
"${question}"

Here is a summary of what the pitcher said in their answer video:
${answerSummary}
${gazeSection}
ORIGINAL PITCH CONTEXT:
Transcript: ${analysis.transcript}
Overall: ${analysis.overall_summary}
${historyContext}

Your job:
1. Determine if the answer actually addressed your question (on_topic: true/false). Be strict — vague or evasive answers are off-topic.
2. Give feedback in your voice as ${personaName}. Reference both the original pitch AND the answer. Be specific. If they didn't answer the question, call it out directly. If they did, push deeper or raise the next concern.

Return a JSON object:
{
  "on_topic": true or false,
  "feedback": "<your response in character, 2-4 sentences>"
}
Return only valid JSON, no markdown fences.`
}

export async function POST(req: NextRequest) {
    try {
        const formData = await req.formData()
        const videoFile = formData.get("video") as File | null
        const role = formData.get("role") as JudgeRole
        const personaName = formData.get("personaName") as string
        const question = formData.get("question") as string
        const analysis = JSON.parse(formData.get("analysis") as string) as VideoAnalysis
        const history = JSON.parse(formData.get("history") as string) as QATurn[]
        const gazeRaw = formData.get("gazeReport") as string | null
        const gazeReport: GazeReport | null = gazeRaw ? JSON.parse(gazeRaw) : null

        if (!videoFile || !role || !question || !analysis || !personaName) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
        }

        const tmpPath = join(tmpdir(), `qa-answer-${randomUUID()}.mp4`)
        writeFileSync(tmpPath, Buffer.from(await videoFile.arrayBuffer()))

        let fileUri: string
        let uploadedFileName: string

        try {
            const upload = await fileManager.uploadFile(tmpPath, {
                mimeType: videoFile.type,
                displayName: "qa-answer",
            })
            fileUri = upload.file.uri
            uploadedFileName = upload.file.name
            await waitForActive(uploadedFileName)
        } finally {
            try { unlinkSync(tmpPath) } catch { /* ignore */ }
        }

        const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })

        const summaryResult = await model.generateContent([
            `Summarize what this person said in their video response. Be concise and factual — 2-4 sentences. Do not evaluate, just summarize.`,
            { fileData: { mimeType: videoFile.type, fileUri } },
        ])
        const answerSummary = summaryResult.response.text().trim()

        try { await fileManager.deleteFile(uploadedFileName) } catch { /* ignore */ }

        const evalResult = await model.generateContent(
            buildEvaluationPrompt(personaName, role, question, analysis, answerSummary, history, gazeReport)
        )
        const evalText = evalResult.response.text().trim()
        const { on_topic, feedback } = JSON.parse(evalText.trim().replace(/^```(?:json)?\\s*/, "").replace(/\\s*```$/, ""))

        const su = summaryResult.response.usageMetadata
        const eu = evalResult.response.usageMetadata
        const tokens = {
            input: (su?.promptTokenCount ?? 0) + (eu?.promptTokenCount ?? 0),
            output: (su?.candidatesTokenCount ?? 0) + (eu?.candidatesTokenCount ?? 0),
            total: (su?.totalTokenCount ?? 0) + (eu?.totalTokenCount ?? 0),
        }

        return NextResponse.json({ answer_summary: answerSummary, on_topic, feedback, tokens })
    } catch (err) {
        console.error("[/api/qa/evaluate]", err)
        return NextResponse.json({ error: "Evaluation failed." }, { status: 500 })
    }
}
