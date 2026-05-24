// ─── Gemini video analysis output ───────────────────────────────────────────

export interface VideoAnalysis {
  transcript: string
  is_tech_product: boolean
  end_user_types: string[]  // e.g. ["professional chef", "home cook", "health-conscious parent"]
  overall_summary: string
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
}

// ─── Persona definitions ──────────────────────────────────────────────────────

export type PersonaId =
  | "mark-cuban"
  | "barbara-corcoran"
  | "kevin-oleary"
  | "warren-buffett"
  | "jensen-huang"
  | "elon-musk"
  | "linus-torvalds"
  | "vinh-giang"
  | "simon-sinek"

export type JudgeRole = "investor" | "cfo" | "cto" | "end_user" | "coach"

export interface PersonaDef {
  id: PersonaId
  name: string
  title: string
  emoji: string
  role: JudgeRole
}

export const INVESTOR_PERSONAS: PersonaDef[] = [
  { id: "mark-cuban", name: "Mark Cuban", title: "Shark Tank", emoji: "🦈", role: "investor" },
  { id: "barbara-corcoran", name: "Barbara Corcoran", title: "Shark Tank", emoji: "🌸", role: "investor" },
  { id: "kevin-oleary", name: "Kevin O'Leary", title: "Mr. Wonderful", emoji: "💰", role: "investor" },
]

export const CFO_PERSONAS: PersonaDef[] = [
  { id: "kevin-oleary", name: "Kevin O'Leary", title: "Mr. Wonderful", emoji: "💰", role: "cfo" },
  { id: "warren-buffett", name: "Warren Buffett", title: "Oracle of Omaha", emoji: "🎩", role: "cfo" },
]

export const CTO_PERSONAS: PersonaDef[] = [
  { id: "jensen-huang", name: "Jensen Huang", title: "NVIDIA CEO", emoji: "⚡", role: "cto" },
  { id: "elon-musk", name: "Elon Musk", title: "First Principles", emoji: "🚀", role: "cto" },
  { id: "linus-torvalds", name: "Linus Torvalds", title: "Linux Creator", emoji: "🐧", role: "cto" },
]

export const COACH_PERSONAS: PersonaDef[] = [
  { id: "vinh-giang", name: "Vinh Giang", title: "Communication Coach", emoji: "🎭", role: "coach" },
  { id: "simon-sinek", name: "Simon Sinek", title: "Start With Why", emoji: "🔵", role: "coach" },
]

export const ROLE_PERSONAS: Record<JudgeRole, PersonaDef[]> = {
  investor: INVESTOR_PERSONAS,
  cfo: CFO_PERSONAS,
  cto: CTO_PERSONAS,
  coach: COACH_PERSONAS,
  end_user: [], // dynamically generated from video analysis
}

export const ROLE_CONFIG: Record<JudgeRole, { label: string; emoji: string }> = {
  investor: { label: "Investor", emoji: "💼" },
  cfo: { label: "CFO", emoji: "📊" },
  cto: { label: "CTO", emoji: "⚙️" },
  end_user: { label: "End User", emoji: "👤" },
  coach: { label: "Presentation Coach", emoji: "🎤" },
}

// ─── Criteria score ───────────────────────────────────────────────────────────

export interface CriterionScore {
  criterion: string
  score: number       // 1–10
  feedback: string
}

// ─── Persona feedback ─────────────────────────────────────────────────────────

export interface PersonaFeedback {
  id: string          // PersonaId or end_user_type string
  name: string        // display name
  emoji: string
  role: JudgeRole
  criteria: CriterionScore[]
  top_concern: string
  score: number       // average of criteria
  tips_to_improve?: string[]  // 2-3 actionable tips in the persona's voice
}

// ─── Role group ───────────────────────────────────────────────────────────────

export interface RoleGroup {
  role: JudgeRole
  personas: PersonaFeedback[]
  avg_score: number
}

// ─── Consolidated output ─────────────────────────────────────────────────────

export interface FeedbackItem {
  point: string
  type: "strength" | "weakness"
  raised_by: string[]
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
  roles: RoleGroup[]
  consolidated: ConsolidatedFeedback
  factCheck: FactCheckResult
  customerInsights?: CustomerInsight[]
}

// ─── Fact check ───────────────────────────────────────────────────────────────

export type FactVerdict = "verified" | "partial" | "unverified" | "disputed"

export interface FactSource {
  url: string
  title?: string
}

export interface FactClaim {
  claim: string           // the specific claim extracted from the transcript
  verdict: FactVerdict
  explanation: string     // what was found
  found_value?: string    // the number or fact found in sources (if applicable)
  source?: string         // primary deep-link URL
  source_title?: string   // e.g. site name from Google grounding
  sources?: FactSource[]  // all citations (JSON + grounding metadata)
}

export interface FactCheckResult {
  claims: FactClaim[]
  summary: string         // one sentence overall assessment
}

// ─── Customer voice research ──────────────────────────────────────────────────

export interface CustomerPainPoint {
  point: string
  source?: string
}

export interface CustomerQuote {
  text: string
  source: string
  source_label?: string
}

export interface CustomerInsight {
  segment: string
  pain_points: CustomerPainPoint[]
  quotes: CustomerQuote[]
  summary: string
  research_quality: "strong" | "limited" | "none"
}

export interface GazeReport {
  eye_contact_pct: number    // % of frames looking at camera
  avg_head_tilt_deg: number  // average head tilt in degrees
  blink_count: number
  duration_sec: number
  frames_analyzed: number
}

// ─── Prosody report (vocal delivery measurements from QA video) ─────────────

export interface ProsodyReport {
  words_per_minute: number          // pace
  pitch_variation: "low" | "medium" | "high"      // monotone vs varied
  pause_count: number               // total intentional pauses (>500ms)
  pause_variation: "low" | "medium" | "high"      // are pauses used dynamically?
  volume_dynamics: "flat" | "moderate" | "wide"   // volume range across the answer
  energy_level: "low" | "medium" | "high"
  emphasized_words: string[]        // words audibly emphasized (max 5)
  filler_words: number              // umm/uhh/like count
  duration_sec: number
}

export interface QATurn {
  role: JudgeRole
  personaId: string | null
  personaName: string
  question: string
  answer_summary: string
  on_topic: boolean
  feedback: string
  gaze_report?: GazeReport | null
  prosody_report?: ProsodyReport | null
}

export interface QASession {
  turns: QATurn[]
}

export const QA_SESSION_KEY = "sharkroom_qa_session"
export const ANALYSIS_SESSION_KEY = "sharkroom_analysis"
export const RESULT_SESSION_KEY = "sharkroom_result"
export const CONTEXT_SESSION_KEY = "sharkroom_context"
