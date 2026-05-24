import type { FeedbackItem } from "@/lib/types"

export function scoreTextClass(score: number): string {
  if (score >= 7) return "text-score-high"
  if (score >= 5) return "text-score-mid"
  return "text-score-low"
}

export function scoreBarColor(score: number): string {
  if (score >= 7) return "oklch(0.72 0.17 145)"
  if (score >= 5) return "oklch(0.78 0.14 85)"
  return "oklch(0.7 0.18 25)"
}

export function priorityPanelClass(priority: FeedbackItem["priority"]): string {
  return {
    high: "border-score-low/40 bg-score-low/10 text-red-200",
    medium: "border-score-mid/40 bg-score-mid/10 text-amber-100",
    low: "border-score-high/40 bg-score-high/10 text-emerald-100",
  }[priority]
}
