import { NextRequest, NextResponse } from "next/server"
import { GoogleGenerativeAI } from "@google/generative-ai"
import type { JudgeRole, PersonaId, QATurn, VideoAnalysis } from "@/lib/types"
import { JUDGE_CONFIGS, PERSONAS } from "@/lib/types"

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)

function buildQuestionPrompt(
    role: JudgeRole,
    personaId: PersonaId | null,
    analysis: VideoAnalysis,
    history: QATurn[]
): string {
    const judgeLabel = JUDGE_CONFIGS[role].label
    const personaName = personaId ? PERSONAS.find(p => p.id === personaId)?.name : null
    const identity = personaName ?? `a ${judgeLabel}`

    const askedBefore = history.length > 0
        ? `\nYou have already asked these questions in this session — do NOT repeat them or ask anything similar:\n${history.map((t, i) => `${i + 1}. [${t.personaName}] "${t.question}"`).join("\n")}`
        : ""

    const personaVoice = personaId ? `You are ${personaName}. Stay in character — ask in your distinctive voice and style.` : `You are a ${judgeLabel} evaluating this pitch.`

    return `${personaVoice}

You are in a live Q&A session with the pitcher. Your job is to ask ONE sharp, specific question based on something in their pitch that was unclear, missing, or unconvincing from your perspective as ${identity}.

The question must:
- Be directly tied to specific content in the pitch (reference it)
- Come from your area of expertise (${judgeLabel})
- Be something the pitcher must actually answer — not a rhetorical question
- Feel like a real Q&A challenge, not a compliment or a comment
- Be 1-3 sentences maximum
${askedBefore}

ORIGINAL PITCH TRANSCRIPT:
${analysis.transcript}

PITCH CONTENT ANALYSIS:
${JSON.stringify(analysis.content, null, 2)}

OVERALL SUMMARY:
${analysis.overall_summary}

Return ONLY the question text. No preamble, no explanation, no quotation marks.`
}

export async function POST(req: NextRequest) {
    try {
        const { role, personaId, analysis, history } = await req.json() as {
            role: JudgeRole
            personaId: PersonaId | null
            analysis: VideoAnalysis
            history: QATurn[]
        }

        if (!role || !analysis) {
            return NextResponse.json({ error: "Missing role or analysis" }, { status: 400 })
        }

        const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })
        const result = await model.generateContent(
            buildQuestionPrompt(role, personaId, analysis, history)
        )
        const question = result.response.text().trim()

        return NextResponse.json({ question })
    } catch (err) {
        console.error("[/api/qa/question]", err)
        return NextResponse.json({ error: "Failed to generate question." }, { status: 500 })
    }
}
