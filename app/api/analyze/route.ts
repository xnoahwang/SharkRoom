import { NextRequest } from "next/server"
import { analyzeVideo, buildRoleGroups, consolidateFeedback, factCheckTranscript, researchCustomerVoice, TokenTracker, setActiveTracker } from "@/lib/llm/gemini"
import { GoogleGenerativeAI } from "@google/generative-ai"
import { isDemoMode, streamDemoAnalysis } from "@/lib/demo-mode"

export const maxDuration = 120

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)

function sseEvent(data: object): string {
    return `data: ${JSON.stringify(data)}\n\n`
}

async function extractPdfText(pdfBuffer: Buffer): Promise<string> {
    const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })
    const result = await model.generateContent([
        "Extract all text content from this PDF document. Return only the plain text, preserving structure where helpful. No commentary.",
        { inlineData: { data: pdfBuffer.toString("base64"), mimeType: "application/pdf" } },
    ])
    return result.response.text().trim()
}

export async function POST(req: NextRequest) {
    const formData = await req.formData()
    const file = formData.get("video") as File | null
    const contextText = (formData.get("contextText") as string | null) ?? ""
    const contextPdf = formData.get("contextPdf") as File | null

    if (!file) {
        return new Response(sseEvent({ type: "error", message: "No video file provided" }), { status: 400, headers: { "Content-Type": "text/event-stream" } })
    }

    const allowedTypes = ["video/mp4", "video/webm", "video/quicktime", "video/x-msvideo"]
    if (!allowedTypes.includes(file.type)) {
        return new Response(sseEvent({ type: "error", message: `Unsupported file type: ${file.type}` }), { status: 400, headers: { "Content-Type": "text/event-stream" } })
    }

    if (file.size > 200 * 1024 * 1024) {
        return new Response(sseEvent({ type: "error", message: "File too large. Max 200MB." }), { status: 400, headers: { "Content-Type": "text/event-stream" } })
    }

    // Defense-in-depth: cap context size on the server too
    if (contextText.length > 5000) {
        return new Response(sseEvent({ type: "error", message: "Context exceeds 5,000 character limit." }), { status: 400, headers: { "Content-Type": "text/event-stream" } })
    }
    if (contextPdf && contextPdf.size > 5 * 1024 * 1024) {
        return new Response(sseEvent({ type: "error", message: "Context PDF too large. Max 5MB." }), { status: 400, headers: { "Content-Type": "text/event-stream" } })
    }

    const buffer = Buffer.from(await file.arrayBuffer())

    const stream = new ReadableStream({
        async start(controller) {
            function push(data: object) {
                controller.enqueue(new TextEncoder().encode(sseEvent(data)))
            }

            try {
                if (isDemoMode()) {
                    await streamDemoAnalysis(push, contextText.trim().length > 0 || !!contextPdf)
                    return
                }

                const tracker = new TokenTracker()
                setActiveTracker(tracker)
                let lastPushedTotal = 0

                function pushTokenDelta() {
                    const current = tracker.get()
                    const delta = current.total - lastPushedTotal
                    if (delta > 0) {
                        const prev = lastPushedTotal
                        // Calculate incremental input/output proportionally
                        const ratio = delta / current.total
                        push({
                            type: "token_update", tokens: {
                                input: Math.round(current.input * ratio),
                                output: Math.round(current.output * ratio),
                                total: delta,
                            }
                        })
                        lastPushedTotal = current.total
                    }
                }

                // Step 0: Extract PDF text if provided
                let pitchContext = contextText.trim()
                if (contextPdf) {
                    push({ type: "progress", step: "reading_context", label: "Reading context document…", pct: 5 })
                    const pdfBuffer = Buffer.from(await contextPdf.arrayBuffer())
                    const pdfText = await extractPdfText(pdfBuffer)
                    pitchContext = [pitchContext, pdfText].filter(Boolean).join("\n\n")
                }

                const hasContext = pitchContext.length > 0

                // Step 1: Analyze video
                push({ type: "progress", step: "analyzing_video", label: "Analyzing video with Gemini…", pct: hasContext ? 15 : 10 })
                const analysis = await analyzeVideo(buffer, file.type, pitchContext || undefined)
                push({ type: "progress", step: "analyzed", label: "Video analyzed", pct: 30 })
                pushTokenDelta()

                // Step 2: Fact check + customer voice research (parallel)
                push({ type: "progress", step: "fact_checking", label: "Fact-checking claims & researching customers…", pct: 35 })
                const [factCheck, customerInsights] = await Promise.all([
                    factCheckTranscript(analysis.transcript),
                    researchCustomerVoice(analysis),
                ])
                push({
                    type: "progress",
                    step: "researched",
                    label: `Research complete — ${factCheck.claims.length} claims verified, ${customerInsights.filter(i => i.research_quality !== "none").length} segments with community signals`,
                    pct: 50,
                })
                pushTokenDelta()

                // Step 3: Judge feedback
                push({ type: "progress", step: "judges", label: "Getting judge feedback…", pct: 55 })
                const roles = await buildRoleGroups(
                    analysis,
                    factCheck,
                    (name: string, done: number, total: number) => {
                        const pct = 55 + Math.round((done / total) * 30)
                        push({ type: "progress", step: "judge_feedback", label: `${name} reviewed…`, pct })
                        pushTokenDelta()
                    },
                    pitchContext || undefined,
                    customerInsights,
                )

                // Step 4: Consolidate
                push({ type: "progress", step: "consolidating", label: "Consolidating feedback…", pct: 88 })
                const consolidated = await consolidateFeedback(roles)
                pushTokenDelta()

                push({ type: "done", data: { analysis, roles, consolidated, factCheck, customerInsights, hasContext } })
            } catch (err) {
                console.error("[/api/analyze SSE]", err)
                push({ type: "error", message: err instanceof Error ? err.message : "Analysis failed" })
            } finally {
                setActiveTracker(null)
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
