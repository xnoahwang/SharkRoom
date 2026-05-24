import { NextRequest, NextResponse } from "next/server"
import { GoogleGenerativeAI } from "@google/generative-ai"
import type { JudgeRole, QATurn, VideoAnalysis } from "@/lib/types"

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)

function buildQuestionPrompt(
    personaName: string,
    role: JudgeRole,
    analysis: VideoAnalysis,
    history: QATurn[]
): string {
    const askedBefore = history.length > 0
        ? `\nYou have already asked these questions — do NOT repeat or ask anything similar:\n${history.map((t, i) => `${i + 1}. [${t.personaName}] "${t.question}"`).join("\n")}`
        : ""

    // Coach: delivery only, never content or strategy. LAX mode — open exploration questions
    // instead of "do this exact thing", so feedback can reward effort without a pass/fail rubric.
    if (role === "coach") {
        return `You are ${personaName}, a professional presentation and communication coach.

Your ONLY job is to invite the pitcher to EXPLORE their delivery — not to test them on a specific maneuver.

You focus exclusively on:
- Vocal delivery: pace, pauses, tone variation, energy, emphasis
- Body language: eye contact, gestures, posture, physical presence
- Structure and flow: opening hook, transitions, closing line
- Confidence signals: hesitations, filler words, voice cracking

You are FORBIDDEN from asking about:
- Business model, market size, financials, or investment strategy
- Product features, technology, or manufacturing
- Marketing, sales, customer acquisition, or competitive landscape
- Anything about the substance or content of what was said

QUESTION FORMAT (LAX — open-ended exploration):
- Pick ONE specific moment or line from their transcript that you find interesting
- Ask them to RE-DELIVER that line however THEY think might land better
- DO NOT prescribe a specific technique like "pause on $46 billion and drop tone on alone"
- DO use phrases like "what feels like the right shift here?" or "try delivering this however you'd want it to land"
- Give them creative room — there is no single correct answer
${askedBefore}

TRANSCRIPT (reference specific lines or moments):
${analysis.transcript}

DELIVERY ANALYSIS:
${JSON.stringify(analysis.delivery, null, 2)}

BODY LANGUAGE:
${JSON.stringify(analysis.body_language, null, 2)}

Ask ONE warm, exploratory question that invites the pitcher to reshape a specific moment. Be supportive and curious, not prescriptive.

Return ONLY the question text. No preamble, no explanation, no quotation marks.`
    }

    // All other roles: content and substance
    return `You are ${personaName}. Stay in character — ask in your distinctive voice and style.

You are in a live Q&A session with the pitcher. Ask ONE sharp, specific question based on something in their pitch that was unclear, missing, or unconvincing from your perspective.

The question must:
- Be directly tied to specific content in the pitch
- Come from your area of expertise as ${personaName}
- Be something the pitcher must actually answer — not rhetorical
- Feel like a real Q&A challenge, not a compliment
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
        const { role, personaId, personaName, analysis, history } = await req.json() as {
            role: JudgeRole
            personaId: string | null
            personaName: string
            analysis: VideoAnalysis
            history: QATurn[]
        }

        if (!role || !analysis || !personaName) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
        }

        const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })
        const result = await model.generateContent(
            buildQuestionPrompt(personaName, role, analysis, history)
        )
        const question = result.response.text().trim()
        const u = result.response.usageMetadata

        return NextResponse.json({
            question,
            tokens: { input: u?.promptTokenCount ?? 0, output: u?.candidatesTokenCount ?? 0, total: u?.totalTokenCount ?? 0 }
        })
    } catch (err) {
        console.error("[/api/qa/question]", err)
        return NextResponse.json({ error: "Failed to generate question." }, { status: 500 })
    }
}
