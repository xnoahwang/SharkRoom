import { z } from "zod"
import { clampScore } from "@/lib/llm/parse"

const score = z.coerce.number().transform(clampScore)

export const VideoAnalysisSchema = z.object({
  transcript: z.string(),
  is_tech_product: z.boolean(),
  end_user_types: z.array(z.string()).min(1),
  overall_summary: z.string(),
  content: z.object({
    problem_clarity: z.string(),
    solution_clarity: z.string(),
    market_opportunity: z.string(),
    business_model: z.string(),
    team_credibility: z.string(),
  }),
  delivery: z.object({
    pace: z.string(),
    confidence: z.string(),
    clarity: z.string(),
    energy: z.string(),
  }),
  body_language: z.object({
    eye_contact: z.string(),
    gestures: z.string(),
    posture: z.string(),
  }),
})

export const PersonaFeedbackRawSchema = z.object({
  criteria: z.array(z.object({
    criterion: z.string(),
    score,
    feedback: z.string(),
  })).min(1),
  top_concern: z.string(),
})

export const ConsolidatedFeedbackSchema = z.object({
  items: z.array(z.object({
    point: z.string(),
    type: z.enum(["strength", "weakness"]),
    raised_by: z.array(z.string()),
    priority: z.enum(["high", "medium", "low"]),
  })),
  overall_score: score,
  one_line_verdict: z.string(),
})

export const FactSourceSchema = z.object({
  url: z.string(),
  title: z.string().optional(),
})

export const FactClaimSchema = z.object({
  claim: z.string(),
  verdict: z.enum(["verified", "partial", "unverified", "disputed"]),
  explanation: z.string(),
  found_value: z.string().optional(),
  source: z.string().optional(),
  source_title: z.string().optional(),
  sources: z.array(FactSourceSchema).optional(),
})

export const FactCheckResultSchema = z.object({
  claims: z.array(FactClaimSchema),
  summary: z.string(),
})

export const CustomerInsightSchema = z.object({
  segment: z.string(),
  pain_points: z.array(z.object({
    point: z.string(),
    source: z.string().optional(),
  })),
  quotes: z.array(z.object({
    text: z.string(),
    source: z.string(),
    source_label: z.string().optional(),
  })),
  summary: z.string(),
  research_quality: z.enum(["strong", "limited", "none"]),
})

export const ClaimsArraySchema = z.array(z.string())
