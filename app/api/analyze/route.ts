import { NextRequest, NextResponse } from "next/server"
import { analyzeVideo, buildRoleGroups, consolidateFeedback } from "@/lib/llm/gemini"
import type { AnalyzeResponse } from "@/lib/types"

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

        if (file.size > 200 * 1024 * 1024) {
            return NextResponse.json({ error: "File too large. Max 200MB." }, { status: 400 })
        }

        const buffer = Buffer.from(await file.arrayBuffer())
        const analysis = await analyzeVideo(buffer, file.type)
        const roles = await buildRoleGroups(analysis)
        const consolidated = await consolidateFeedback(roles)

        const response: AnalyzeResponse = { analysis, roles, consolidated }
        return NextResponse.json(response)
    } catch (err) {
        console.error("[/api/analyze]", err)
        return NextResponse.json({ error: "Analysis failed. Check server logs." }, { status: 500 })
    }
}
