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

// ─── Personas ─────────────────────────────────────────────────────────────────

export type PersonaId =
  | "mark-cuban"
  | "barbara-corcoran"
  | "kevin-oleary"
  | "jensen-huang"
  | "warren-buffett"
  | "elon-musk"
  | "linus-torvalds"
  | "vinh-giang"
  | "simon-sinek"

export interface PersonaConfig {
  id: PersonaId
  name: string
  title: string
  emoji: string
  availableFor: JudgeRole[]
}

export const PERSONAS: PersonaConfig[] = [
  { id: "mark-cuban", name: "Mark Cuban", title: "Shark Tank", emoji: "🦈", availableFor: ["investor"] },
  { id: "barbara-corcoran", name: "Barbara Corcoran", title: "Shark Tank", emoji: "🌸", availableFor: ["investor"] },
  { id: "kevin-oleary", name: "Kevin O'Leary", title: "Mr. Wonderful", emoji: "💰", availableFor: ["investor", "cfo"] },
  { id: "jensen-huang", name: "Jensen Huang", title: "NVIDIA CEO", emoji: "⚡", availableFor: ["cto"] },
  { id: "warren-buffett", name: "Warren Buffett", title: "Oracle of Omaha", emoji: "🎩", availableFor: ["cfo"] },
  { id: "elon-musk", name: "Elon Musk", title: "First Principles", emoji: "🚀", availableFor: ["cto"] },
  { id: "linus-torvalds", name: "Linus Torvalds", title: "Linux Creator", emoji: "🐧", availableFor: ["cto"] },
  { id: "vinh-giang", name: "Vinh Giang", title: "Communication Coach", emoji: "🎩", availableFor: ["coach"] },
  { id: "simon-sinek", name: "Simon Sinek", title: "Start With Why", emoji: "🔵", availableFor: ["coach"] },
]

export interface PersonaFeedback {
  personaId: PersonaId
  personaName: string
  feedback: string  // free-form text, not structured
}

// ─── Q&A session ──────────────────────────────────────────────────────────────

export interface QATurn {
  role: JudgeRole
  personaId: PersonaId | null        // null = generic
  personaName: string                // display name
  question: string                   // question asked
  answer_summary: string             // Gemini's analysis of the answer video
  on_topic: boolean                  // did the answer address the question?
  feedback: string                   // persona-flavored feedback on the answer
}

export interface QASession {
  turns: QATurn[]
}

export const QA_SESSION_KEY = "sharkroom_qa_session"
export const ANALYSIS_SESSION_KEY = "sharkroom_analysis"


export interface AnalyzeResponse {
  analysis: VideoAnalysis
  judge_feedback: JudgeFeedback[]
  consolidated: ConsolidatedFeedback
}
