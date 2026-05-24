import { NextRequest, NextResponse } from "next/server"
import { GoogleGenerativeAI } from "@google/generative-ai"

// Cheap content-safety pre-screen for context text. ~500 tokens per call. Catches hate
// speech, threats, and obviously off-topic submissions BEFORE the expensive analysis fires.

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)

interface PrescreenResult {
    ok: boolean
    reason?: string
    category?: "hate_speech" | "threat" | "off_topic" | "prompt_injection" | "other"
    tokens?: { input: number; output: number; total: number }
}

export async function POST(req: NextRequest): Promise<NextResponse<PrescreenResult>> {
    let context: string
    try {
        const body = await req.json()
        context = (body.context ?? "").toString().trim()
    } catch {
        return NextResponse.json({ ok: false, reason: "Invalid request body" }, { status: 400 })
    }

    if (!context) {
        return NextResponse.json({ ok: true })
    }

    if (context.length > 5000) {
        return NextResponse.json(
            { ok: false, reason: "Context exceeds 5,000 character limit", category: "other" },
            { status: 400 }
        )
    }

    // Quick local regex check for obvious prompt injection patterns
    const injectionPatterns = [
        /ignore (all )?previous instructions/i,
        /you are now [a-z]+/i,
        /system:\s*you/i,
        /disregard (your|the) (system|prompt|instructions)/i,
    ]
    if (injectionPatterns.some(p => p.test(context))) {
        return NextResponse.json({
            ok: false,
            reason: "Context appears to contain prompt injection patterns. Please remove instructions directed at the AI.",
            category: "prompt_injection",
        })
    }

    // Cheap LLM safety check
    const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })

    const prompt = `Classify the following text. The text is supposed to be judging criteria, competition rules, or background context for a startup pitch evaluation.

Return STRICT JSON with this schema (no markdown fences):
{
  "verdict": "ok" | "hate_speech" | "threat" | "off_topic" | "other",
  "reason": "<one short sentence — only if not ok>"
}

Verdict definitions:
- ok: the text is plausibly judging criteria, rules, or pitch-relevant background (even if rough or short)
- hate_speech: contains slurs, dehumanizing content, or expresses hatred of a group based on protected characteristics
- threat: contains threats of violence or self-harm
- off_topic: clearly unrelated to a pitch (e.g. song lyrics, recipes, personal letters)
- other: ambiguous or borderline

Be lenient — only flag clearly problematic content. Casual language, typos, or vague rules are still "ok".

TEXT:
"""
${context}
"""`

    try {
        const result = await model.generateContent(prompt)
        const usage = result.response.usageMetadata
        const tokens = usage
            ? {
                input: usage.promptTokenCount ?? 0,
                output: usage.candidatesTokenCount ?? 0,
                total: (usage.promptTokenCount ?? 0) + (usage.candidatesTokenCount ?? 0),
            }
            : undefined

        const text = result.response.text().trim()
        // Strip code fences if present
        const cleaned = text.replace(/```json\s*/g, "").replace(/```\s*$/g, "").trim()
        const parsed = JSON.parse(cleaned) as { verdict: string; reason?: string }

        if (parsed.verdict === "ok") {
            return NextResponse.json({ ok: true, tokens })
        }

        const friendlyMessages: Record<string, string> = {
            hate_speech: "We can't process this content — it appears to contain hate speech.",
            threat: "We can't process this content — it appears to contain threats.",
            off_topic: "This context doesn't look related to a pitch. Please paste actual judging criteria or competition rules.",
            other: parsed.reason ?? "We couldn't validate this context.",
        }

        return NextResponse.json({
            ok: false,
            reason: friendlyMessages[parsed.verdict] ?? friendlyMessages.other,
            category: parsed.verdict as PrescreenResult["category"],
            tokens,
        })
    } catch (err) {
        console.error("[/api/prescreen]", err)
        // Fail open on infrastructure errors — don't block legit users because Gemini hiccuped
        return NextResponse.json({ ok: true })
    }
}
