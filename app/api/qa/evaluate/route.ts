import { NextRequest, NextResponse } from "next/server"
import { GoogleGenerativeAI } from "@google/generative-ai"
import { GoogleAIFileManager } from "@google/generative-ai/server"
import { writeFileSync, unlinkSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { randomUUID } from "crypto"
import type { JudgeRole, QATurn, VideoAnalysis, GazeReport, ProsodyReport } from "@/lib/types"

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

function extractJSON(text: string): string {
    const t = text.trim()
    const fenced = t.match(/```(?:json)?\s*([\s\S]*?)```/)
    return fenced ? fenced[1].trim() : t
}

// Objective prosody analysis — only run for coach role to save tokens. Returns
// structured measurements with no subjective adjectives, so the persona prompt has
// real data to ground its delivery feedback in (instead of hallucinating "robotic").
async function analyzeProsody(
    mimeType: string,
    fileUri: string
): Promise<ProsodyReport | null> {
    try {
        const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })
        const prompt = `You are an objective vocal delivery analyst. Listen to this audio carefully and return STRUCTURED MEASUREMENTS only — no opinions, no adjectives like "robotic" or "engaging". Just measurements.

Return STRICT JSON (no markdown fences):
{
  "words_per_minute": <integer — actual measured pace>,
  "pitch_variation": "low" | "medium" | "high",
  "pause_count": <integer — count of intentional pauses longer than 0.5s>,
  "pause_variation": "low" | "medium" | "high",
  "volume_dynamics": "flat" | "moderate" | "wide",
  "energy_level": "low" | "medium" | "high",
  "emphasized_words": ["<up to 5 words audibly emphasized via stress, slowing, or volume>"],
  "filler_words": <integer — count of umm/uhh/like/you-know fillers>,
  "duration_sec": <integer>
}

Calibration:
- pitch_variation "low" = monotone for entire answer; "medium" = some natural variation; "high" = clear melodic contour with noticeable rises and drops
- volume_dynamics "flat" = same volume throughout; "moderate" = some emphasis; "wide" = clear soft/loud contrast
- energy_level reflects vocal force/intensity, not pitch
- emphasized_words: words that the speaker clearly stressed via slowing, volume increase, or pitch shift — even if subtle

Be FAIR and PRECISE. If the speaker did vary their delivery, accurately mark it as medium or high. Do not default to "low" — measure what you actually hear.

Return only valid JSON.`

        const result = await model.generateContent([
            prompt,
            { fileData: { mimeType, fileUri } },
        ])
        const text = result.response.text().trim()
        return JSON.parse(extractJSON(text)) as ProsodyReport
    } catch (err) {
        console.error("[analyzeProsody]", err)
        return null
    }
}

function buildEvaluationPrompt(
    personaName: string,
    role: JudgeRole,
    question: string,
    analysis: VideoAnalysis,
    answerSummary: string,
    history: QATurn[],
    gazeReport?: GazeReport | null,
    prosodyReport?: ProsodyReport | null
): string {
    const historyContext = history.length > 0
        ? `\nPREVIOUS Q&A TURNS:\n${history.map((t, i) =>
            `Turn ${i + 1} [${t.personaName}]: Q: "${t.question}" | On topic: ${t.on_topic} | Feedback: "${t.feedback}"`
        ).join("\n")}`
        : ""

    // ── Coach evaluation: LAX, exploration-based, reward effort ─────────────
    if (role === "coach") {
        const gazeBlock = gazeReport
            ? `\nGAZE TRACKING (for context):
- Eye contact: ${gazeReport.eye_contact_pct}%
- Average head tilt: ${gazeReport.avg_head_tilt_deg}°
- Blinks: ${gazeReport.blink_count} in ${gazeReport.duration_sec}s\n`
            : ""

        const prosodyBlock = prosodyReport
            ? `\nPROSODY MEASUREMENTS (for context):
- Words per minute: ${prosodyReport.words_per_minute}
- Pitch variation: ${prosodyReport.pitch_variation}
- Pauses: ${prosodyReport.pause_count} (variation: ${prosodyReport.pause_variation})
- Volume dynamics: ${prosodyReport.volume_dynamics}
- Energy level: ${prosodyReport.energy_level}
- Emphasized words: [${prosodyReport.emphasized_words.map(w => `"${w}"`).join(", ")}]
- Filler words: ${prosodyReport.filler_words}\n`
            : ""

        return `You are ${personaName}, a warm and supportive presentation coach.

You asked the pitcher to explore a delivery moment:
"${question}"

Here is what they re-delivered:
${answerSummary}
${gazeBlock}${prosodyBlock}
ORIGINAL PITCH CONTEXT:
Transcript: ${analysis.transcript}
${historyContext}

YOUR JOB — DISCOVERY MODE:
You are exploring delivery WITH the pitcher, not testing them. There is no "correct" answer to a delivery question.

LAX FEEDBACK RULES (you MUST follow):
- Always start by acknowledging something specific they did well (use the prosody/gaze data: emphasized words, eye contact %, pitch variation, pauses).
- If they showed ANY delivery variation (any emphasized words, pitch variation medium+, pauses >1, volume not flat) — call it effort and credit it.
- Never say they "completely bypassed" or "didn't follow" your instruction. The instruction was an invitation, not a test.
- End with ONE gentle suggestion for further experimentation, framed as "next time you might try…" or "another option to play with…".
- Keep tone warm, curious, encouraging — never adversarial.

ON-TOPIC RULE FOR COACH:
- Coach questions are exploratory. ALWAYS return on_topic: true unless the pitcher literally talked about something completely unrelated (like the weather).
- A re-delivery that isn't exactly what you suggested is STILL on topic.

Return a JSON object:
{
  "on_topic": true or false,
  "feedback": "<2-4 sentences in your warm coach voice — start with an acknowledgement, end with one gentle suggestion>"
}
Return only valid JSON, no markdown fences.`
    }

    // ── All other roles (investor / cfo / cto / end_user): substance-focused ──
    return `You are ${personaName}. Stay in character — respond in your distinctive voice and style.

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
2. Give feedback in your voice as ${personaName}. Reference both the original pitch AND the answer. Be specific. If they didn't answer the question, call it out directly. If they did, push deeper or raise the next concern.
3. Stay focused on substance — content, numbers, business logic.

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

        // Run summary and prosody (coach only) in parallel — both use the uploaded file
        const summaryPromise = model.generateContent([
            `Summarize ONLY the spoken words in this video response. Be concise and factual — 2-4 sentences capturing what was actually said out loud.

IMPORTANT RULES:
- If the person says nothing or is silent, return exactly: "No verbal response was given."
- Do NOT describe facial expressions, body language, emotions, or appearance.
- Do NOT infer feelings or mental states from visual cues.
- Only transcribe and summarize spoken content.`,
            { fileData: { mimeType: videoFile.type, fileUri } },
        ])

        const prosodyPromise: Promise<ProsodyReport | null> =
            role === "coach"
                ? analyzeProsody(videoFile.type, fileUri)
                : Promise.resolve(null)

        const [summaryResult, prosodyReport] = await Promise.all([summaryPromise, prosodyPromise])
        const answerSummary = summaryResult.response.text().trim()

        try { await fileManager.deleteFile(uploadedFileName) } catch { /* ignore */ }

        const evalResult = await model.generateContent(
            buildEvaluationPrompt(personaName, role, question, analysis, answerSummary, history, gazeReport, prosodyReport)
        )
        const evalText = evalResult.response.text().trim()
        const { on_topic, feedback } = JSON.parse(extractJSON(evalText))

        const su = summaryResult.response.usageMetadata
        const eu = evalResult.response.usageMetadata
        const tokens = {
            input: (su?.promptTokenCount ?? 0) + (eu?.promptTokenCount ?? 0),
            output: (su?.candidatesTokenCount ?? 0) + (eu?.candidatesTokenCount ?? 0),
            total: (su?.totalTokenCount ?? 0) + (eu?.totalTokenCount ?? 0),
        }

        return NextResponse.json({
            answer_summary: answerSummary,
            on_topic,
            feedback,
            tokens,
            prosody_report: prosodyReport,
        })
    } catch (err) {
        console.error("[/api/qa/evaluate]", err)
        return NextResponse.json({ error: "Evaluation failed." }, { status: 500 })
    }
}
