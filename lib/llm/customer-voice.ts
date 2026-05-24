import { GoogleGenerativeAI } from "@google/generative-ai"
import type { CustomerInsight, VideoAnalysis } from "@/lib/types"
import { trackUsage } from "@/lib/llm/gemini"

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)

function extractJSON(text: string): string {
  const trimmed = text.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fenced) return fenced[1].trim()
  return trimmed
}

function isShallowSourceUrl(url: string): boolean {
  try {
    const { pathname } = new URL(url)
    return pathname === "/" || pathname === ""
  } catch {
    return true
  }
}

function sanitizeInsight(raw: CustomerInsight): CustomerInsight {
  return {
    ...raw,
    pain_points: (raw.pain_points ?? []).map(p => ({
      point: p.point,
      source: p.source && !isShallowSourceUrl(p.source) ? p.source : undefined,
    })),
    quotes: (raw.quotes ?? [])
      .filter(q => q.text?.trim())
      .map(q => ({
        text: q.text.trim(),
        source: q.source && !isShallowSourceUrl(q.source) ? q.source : "",
        ...(q.source_label ? { source_label: q.source_label } : {}),
      }))
      .filter(q => q.source),
  }
}

/** Grounded voice-of-customer research via Google Search (forums, reviews, articles). */
export async function researchCustomerVoice(analysis: VideoAnalysis): Promise<CustomerInsight[]> {
  const segments = analysis.end_user_types
  if (segments.length === 0) return []

  const productHint = [
    analysis.overall_summary,
    analysis.content.solution_clarity,
    analysis.content.problem_clarity,
  ].join(" ")

  const groundedModel = genAI.getGenerativeModel({
    model: "gemini-3.1-flash-lite",
    tools: [{ googleSearch: {} } as never],
  })

  const prompt = `You are a voice-of-customer researcher. Use Google Search to find REAL community sentiment about products like the one described below.

PRODUCT / PITCH CONTEXT:
${productHint}

TRANSCRIPT EXCERPT:
${analysis.transcript.slice(0, 1200)}${analysis.transcript.length > 1200 ? "…" : ""}

CUSTOMER SEGMENTS TO RESEARCH (one object per segment, same order):
${segments.map((s, i) => `${i + 1}. "${s}"`).join("\n")}

For EACH segment, search for discussions on Reddit, forums, review sites, Facebook groups, or niche blogs where this type of buyer talks about:
- pain points and frustrations
- what they look for when buying
- skepticism about new products in this category
- price / trust / performance concerns

Rules:
- pain_points: 3–5 bullets grounded in what you found online. Each may include "source" (full URL to a specific page/thread, NOT a homepage).
- quotes: 0–2 short paraphrased quotes reflecting real sentiment. Each MUST have "source" URL to the specific page.
- summary: 1–2 sentences on how this segment typically talks about this product category.
- research_quality: "strong" if you found clear forum/review evidence; "limited" if thin or generic; "none" if almost nothing relevant.
- Do NOT invent Reddit threads or URLs. If search finds little, say so with research_quality "limited" or "none".
- Prefer recent, specific discussions over generic marketing articles.

Return a JSON array with exactly ${segments.length} objects:
[
  {
    "segment": "<exact segment label from list>",
    "pain_points": [{ "point": "<pain>", "source": "<optional url>" }],
    "quotes": [{ "text": "<paraphrase>", "source": "<url>", "source_label": "<e.g. Reddit r/bassfishing>" }],
    "summary": "<1-2 sentences>",
    "research_quality": "strong" | "limited" | "none"
  }
]

Return only valid JSON array, no markdown fences.`

  try {
    const result = await groundedModel.generateContent(prompt)
    trackUsage(result.response.usageMetadata)
    const text = result.response.text().trim()
    const parsed = JSON.parse(extractJSON(text)) as CustomerInsight[]
    if (!Array.isArray(parsed)) return fallbackInsights(segments)

    return segments.map((segment, i) => {
      const match = parsed.find(p => p.segment === segment) ?? parsed[i]
      if (!match) return emptyInsight(segment)
      return sanitizeInsight({ ...emptyInsight(segment), ...match, segment })
    })
  } catch {
    return fallbackInsights(segments)
  }
}

function emptyInsight(segment: string): CustomerInsight {
  return {
    segment,
    pain_points: [],
    quotes: [],
    summary: "Could not complete community research for this segment.",
    research_quality: "none",
  }
}

function fallbackInsights(segments: string[]): CustomerInsight[] {
  return segments.map(s => ({
    segment: s,
    pain_points: [],
    quotes: [],
    summary: "Community research unavailable — end-user scores use pitch inference only.",
    research_quality: "none",
  }))
}

export function buildCustomerVoiceContext(insight?: CustomerInsight): string {
  if (!insight) return ""

  const pains = insight.pain_points
    .map(p => `- ${p.point}${p.source ? ` (source: ${p.source})` : ""}`)
    .join("\n")

  const quotes = insight.quotes
    .map(q => `- "${q.text}" — ${q.source_label ?? "community"} (${q.source})`)
    .join("\n")

  return `

===COMMUNITY RESEARCH (from Google Search — real discussions)===
Research quality: ${insight.research_quality}
Summary: ${insight.summary}
${pains ? `\nPain points people raise online:\n${pains}` : ""}
${quotes ? `\nRepresentative community sentiment:\n${quotes}` : ""}

When scoring this pitch, react as ${insight.segment} IN LIGHT OF the research above.
Reference specific pains where relevant. If research_quality is "limited" or "none", say what you would still need to hear in the pitch.
Do not pretend you personally read the URLs unless the pain/quote came from the research block above.
`
}
