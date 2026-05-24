import { NextRequest } from "next/server"
import { analyzeVideo, buildRoleGroups, consolidateFeedback, factCheckTranscript } from "@/lib/llm/gemini"

export const maxDuration = 120

function sseEvent(data: object): string {
    return `data: ${JSON.stringify(data)}\n\n`
}

export async function POST(req: NextRequest) {
    const formData = await req.formData()
    const file = formData.get("video") as File | null

    if (!file) {
        return new Response(
            sseEvent({ type: "error", message: "No video file provided" }),
            { status: 400, headers: { "Content-Type": "text/event-stream" } }
        )
    }

    const allowedTypes = ["video/mp4", "video/webm", "video/quicktime", "video/x-msvideo"]
    if (!allowedTypes.includes(file.type)) {
        return new Response(
            sseEvent({ type: "error", message: `Unsupported file type: ${file.type}` }),
            { status: 400, headers: { "Content-Type": "text/event-stream" } }
        )
    }

    if (file.size > 200 * 1024 * 1024) {
        return new Response(
            sseEvent({ type: "error", message: "File too large. Max 200MB." }),
            { status: 400, headers: { "Content-Type": "text/event-stream" } }
        )
    }

    const buffer = Buffer.from(await file.arrayBuffer())

    const stream = new ReadableStream({
        async start(controller) {
            function push(data: object) {
                controller.enqueue(new TextEncoder().encode(sseEvent(data)))
            }

            try {
                // Step 1: Analyze video
                push({ type: "progress", step: "analyzing_video", label: "Analyzing video with Gemini…", pct: 10 })
                const analysis = await analyzeVideo(buffer, file.type)
                push({ type: "progress", step: "analyzed", label: "Video analyzed", pct: 30 })

                // Step 2: Fact check
                push({ type: "progress", step: "fact_checking", label: "Fact-checking claims with Google Search…", pct: 35 })
                const factCheck = await factCheckTranscript(analysis.transcript)
                push({ type: "progress", step: "fact_checked", label: `Fact check complete — ${factCheck.claims.length} claims verified`, pct: 50 })

                // Step 3: Judge feedback (with progress callback)
                push({ type: "progress", step: "judges", label: "Getting judge feedback…", pct: 55 })
                const roles = await buildRoleGroups(analysis, factCheck, (name: string, done: number, total: number) => {
                    const pct = 55 + Math.round((done / total) * 30)
                    push({ type: "progress", step: "judge_feedback", label: `${name} reviewed…`, pct })
                })

                // Step 4: Consolidate
                push({ type: "progress", step: "consolidating", label: "Consolidating feedback…", pct: 88 })
                const consolidated = await consolidateFeedback(roles)

                // Done
                push({ type: "done", data: { analysis, roles, consolidated, factCheck } })
            } catch (err) {
                console.error("[/api/analyze SSE]", err)
                push({ type: "error", message: err instanceof Error ? err.message : "Analysis failed" })
            } finally {
                controller.close()
            }
        },
    })

    return new Response(stream, {
        headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        },
    })
}
