/** SSE progress steps → cinematic copy for the deliberation screen. */

export type DeliberationStep =
  | "uploading"
  | "reading_context"
  | "analyzing_video"
  | "analyzed"
  | "fact_checking"
  | "researched"
  | "judges"
  | "judge_feedback"
  | "consolidating"

const STAGE_PHRASES: Record<DeliberationStep, string> = {
  uploading: "Your pitch is on stage…",
  reading_context: "Reading the brief…",
  analyzing_video: "Listening to your pitch…",
  analyzed: "The room has the transcript…",
  fact_checking: "Cross-checking the claims…",
  researched: "Pulling community signals…",
  judges: "Polling the panel…",
  judge_feedback: "The panel is deliberating…",
  consolidating: "The panel is comparing notes…",
}

/** Extract judge name from labels like "Mark Cuban reviewed…" */
export function parseJudgeNameFromLabel(label: string): string | null {
  const reviewed = label.match(/^(.+?)\s+reviewed/i)
  if (reviewed?.[1]) return reviewed[1].trim()
  return null
}

export function phraseForProgress(step: string | undefined, label: string): string {
  if (step === "judge_feedback") {
    const name = parseJudgeNameFromLabel(label)
    if (name) return `${name} is forming an opinion…`
  }

  if (step && step in STAGE_PHRASES) {
    return STAGE_PHRASES[step as DeliberationStep]
  }

  const lower = label.toLowerCase()
  if (lower.includes("context") || lower.includes("brief")) return STAGE_PHRASES.reading_context
  if (lower.includes("analyzing video") || lower.includes("gemini")) return STAGE_PHRASES.analyzing_video
  if (lower.includes("fact-check")) return STAGE_PHRASES.fact_checking
  if (lower.includes("community") || lower.includes("research complete")) return STAGE_PHRASES.researched
  if (lower.includes("consolidat")) return STAGE_PHRASES.consolidating
  if (lower.includes("upload")) return STAGE_PHRASES.uploading

  const name = parseJudgeNameFromLabel(label)
  if (name) return `${name} is forming an opinion…`

  return "Deliberating…"
}
