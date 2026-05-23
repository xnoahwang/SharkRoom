import { NextRequest, NextResponse } from "next/server"
import { GoogleGenerativeAI } from "@google/generative-ai"
import { GoogleAIFileManager } from "@google/generative-ai/server"
import { writeFileSync, unlinkSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { randomUUID } from "crypto"
import type { JudgeRole, PersonaId, QATurn, VideoAnalysis } from "@/lib/types"
import { JUDGE_CONFIGS, PERSONAS } from "@/lib/types"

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
    role: JudgeRole,
    personaId: PersonaId | null,
    question: string,
    analysis: VideoAnalysis,
    answerSummary: string,
    history: QATurn[]
): string {
    const judgeLabel = JUDGE_CONFIGS[role].label
    const personaName = personaId ? PERSONAS.find(p => p.id === personaId)?.name : null
    const identity = personaName ?? `a ${judgeLabel}`
    const personaVoice = personaId
        ? `You are ${personaName}. Stay in character — respond in your distinctive voice and style.`
        : `You are a ${judgeLabel}.`

    const historyContext = history.length > 0
        ? `\nPREVIOUS Q&A TURNS:\n${history.map((t, i) =>
            `Turn ${i + 1} [${t.personaName}]: Q: "${t.question}" | On topic: ${t.on_topic} | Feedback: "${t.feedback}"`
        ).join("\n")}`
        : ""

    return `${personaVoice}

You asked this question during a Q&A session:
"${question}"

Here is a summary of what the pitcher said in their answer video:
${answerSummary}

ORIGINAL PITCH CONTEXT:
Transcript: ${analysis.transcript}
Overall: ${analysis.overall_summary}
${historyContext}

Your job:
1. Determine if the answer actually addressed your question (on_topic: true/false). Be strict — vague or evasive answers are off-topic.
2. Give feedback in your voice as ${identity}. Reference both the original pitch AND the answer. Be specific. If they didn't answer the question, call it out directly. If they did, push deeper or acknowledge it and raise the next concern.

Return a JSON object:
{
  "on_topic": true or false,
  "feedback": "<your response in character, 2-4 sentences, referencing the specific question and answer>"
}

Return only valid JSON, no markdown fences.`
}

export async function POST(req: NextRequest) {
    try {
        const formData = await req.formData()
        const videoFile = formData.get("video") as File | null
        const role = formData.get("role") as JudgeRole
        const personaId = (formData.get("personaId") as PersonaId | null) || null
        const question = formData.get("question") as string
        const analysis = JSON.parse(formData.get("analysis") as string) as VideoAnalysis
        const history = JSON.parse(formData.get("history") as string) as QATurn[]

        if (!videoFile || !role || !question || !analysis) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
        }

        // Step 1: Upload answer video to Gemini Files API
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

        // Step 2: Gemini summarizes the answer video
        const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })

        const summaryResult = await model.generateContent([
            `Summarize what this person said in their video response. Be concise and factual — 2-4 sentences capturing the key points they made. Do not evaluate, just summarize.`,
            { fileData: { mimeType: videoFile.type, fileUri } },
        ])
        const answerSummary = summaryResult.response.text().trim()

        // Cleanup
        try { await fileManager.deleteFile(uploadedFileName) } catch { /* ignore */ }

        // Step 3: Persona evaluates the answer
        const evalResult = await model.generateContent(
            buildEvaluationPrompt(role, personaId, question, analysis, answerSummary, history)
        )
        const evalText = evalResult.response.text().trim()
        const { on_topic, feedback } = JSON.parse(evalText)

        return NextResponse.json({ answer_summary: answerSummary, on_topic, feedback })
    } catch (err) {
        console.error("[/api/qa/evaluate]", err)
        return NextResponse.json({ error: "Evaluation failed." }, { status: 500 })
    }
}
