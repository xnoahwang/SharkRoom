import { NextRequest, NextResponse } from "next/server"
import { analyzeVideo, getJudgeFeedback, consolidateFeedback } from "@/lib/llm/gemini"
import type { AnalyzeResponse, JudgeRole } from "@/lib/types"

export const maxDuration = 120

export async function POST(req: NextRequest) {
    try {
        const formData = await req.formData()
        const file = formData.get("video") as File | null

        if (!file) {
            return NextResponse.json({ error: "No video file provided" }, { status: 400 })
        }

        const allowedTypes = ["video/mp4", "video/webm", "video/quicktime", "video/x-msvideo"]
        if (!allowedTypes.includes(file.type)) {
            return NextResponse.json({ error: `Unsupported file type: ${file.type}` }, { status: 400 })
        }

        const maxSize = 200 * 1024 * 1024
        if (file.size > maxSize) {
            return NextResponse.json({ error: "File too large. Max 200MB." }, { status: 400 })
        }

        // Step 1: Gemini analyzes the video once
        const buffer = Buffer.from(await file.arrayBuffer())
        const analysis = await analyzeVideo(buffer, file.type)

        // Step 2: Determine which judges to use
        const roles: JudgeRole[] = ["investor", "cfo", "end_user", "coach"]
        if (analysis.is_tech_product) {
            roles.push("cto")
        }

        // Step 3: All judges give feedback in parallel
        const judge_feedback = await Promise.all(
            roles.map((role) => getJudgeFeedback(role, analysis))
        )

        // Step 4: Consolidate and deduplicate
        const consolidated = await consolidateFeedback(judge_feedback)

        const response: AnalyzeResponse = { analysis, judge_feedback, consolidated }
        return NextResponse.json(response)
    } catch (err) {
        console.error("[/api/analyze]", err)
        return NextResponse.json({ error: "Analysis failed. Check server logs." }, { status: 500 })
    }
}
