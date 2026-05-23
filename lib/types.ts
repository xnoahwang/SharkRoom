// ─── Gemini video analysis output ───────────────────────────────────────────

export interface VideoAnalysis {
  transcript: string
  is_tech_product: boolean
  end_user_description: string // e.g. "building maintenance teams at construction companies"
  content: {
    problem_clarity: string
    solution_clarity: string
    market_opportunity: string
    business_model: string
    team_credibility: string
  }
  delivery: {
    pace: string
    confidence: string
    clarity: string
    energy: string
  }
  body_language: {
    eye_contact: string
    gestures: string
    posture: string
  }
  overall_summary: string
}

// ─── Judge roles ─────────────────────────────────────────────────────────────

export type JudgeRole = "investor" | "cfo" | "end_user" | "cto" | "coach"

export interface JudgeConfig {
  role: JudgeRole
  label: string       // display name, e.g. "Investor"
  emoji: string
}

export const JUDGE_CONFIGS: Record<JudgeRole, JudgeConfig> = {
  investor: { role: "investor", label: "Investor", emoji: "💼" },
  cfo: { role: "cfo", label: "CFO", emoji: "📊" },
  end_user: { role: "end_user", label: "End User", emoji: "👤" },
  cto: { role: "cto", label: "CTO", emoji: "⚙️" },
  coach: { role: "coach", label: "Presentation Coach", emoji: "🎤" },
}

// ─── Judge feedback ──────────────────────────────────────────────────────────

export interface JudgeFeedback {
  role: JudgeRole
  label: string
  emoji: string
  strengths: string[]
  weaknesses: string[]
  top_concern: string
  score: number // 1–10
}

// ─── Consolidated output ─────────────────────────────────────────────────────

export interface FeedbackItem {
  point: string
  type: "strength" | "weakness"
  raised_by: string[]   // judge labels
  priority: "high" | "medium" | "low"
}

export interface ConsolidatedFeedback {
  items: FeedbackItem[]
  overall_score: number
  one_line_verdict: string
}

// ─── Full API response ────────────────────────────────────────────────────────

export interface AnalyzeResponse {
  analysis: VideoAnalysis
  judge_feedback: JudgeFeedback[]
  consolidated: ConsolidatedFeedback
}
