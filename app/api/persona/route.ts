import { NextRequest, NextResponse } from "next/server"
import { GoogleGenerativeAI } from "@google/generative-ai"
import type { PersonaId, VideoAnalysis } from "@/lib/types"
import { markCubanPrompt } from "@/lib/prompts/personas/mark-cuban"
import { barbaraCorcoranPrompt } from "@/lib/prompts/personas/barbara-corcoran"
import { kevinOLearyPrompt } from "@/lib/prompts/personas/kevin-oleary"
import { jensenHuangPrompt } from "@/lib/prompts/personas/jensen-huang"
import { warrenBuffettPrompt } from "@/lib/prompts/personas/warren-buffett"
import { elonMuskPrompt } from "@/lib/prompts/personas/elon-musk"
import { linusTorvaldsPrompt } from "@/lib/prompts/personas/linus-torvalds"
import { vinhGiangPrompt } from "@/lib/prompts/personas/vinh-giang"
import { simonSinekPrompt } from "@/lib/prompts/personas/simon-sinek"

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)

const PROMPT_MAP: Record<PersonaId, (a: VideoAnalysis) => string> = {
    "mark-cuban": markCubanPrompt,
    "barbara-corcoran": barbaraCorcoranPrompt,
    "kevin-oleary": kevinOLearyPrompt,
    "jensen-huang": jensenHuangPrompt,
    "warren-buffett": warrenBuffettPrompt,
    "elon-musk": elonMuskPrompt,
    "linus-torvalds": linusTorvaldsPrompt,
    "vinh-giang": vinhGiangPrompt,
    "simon-sinek": simonSinekPrompt,
}

export async function POST(req: NextRequest) {
    try {
        const { personaId, analysis } = await req.json() as {
            personaId: PersonaId
            analysis: VideoAnalysis
        }

        if (!personaId || !analysis) {
            return NextResponse.json({ error: "Missing personaId or analysis" }, { status: 400 })
        }

        const promptFn = PROMPT_MAP[personaId]
        if (!promptFn) {
            return NextResponse.json({ error: `Unknown persona: ${personaId}` }, { status: 400 })
        }

        const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })
        const result = await model.generateContent(promptFn(analysis))
        const feedback = result.response.text().trim()

        return NextResponse.json({ feedback })
    } catch (err) {
        console.error("[/api/persona]", err)
        return NextResponse.json({ error: "Persona feedback failed." }, { status: 500 })
    }
}
