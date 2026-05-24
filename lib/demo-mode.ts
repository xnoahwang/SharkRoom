import goldenAnalysis from "@/fixtures/golden-analysis.json"
import type { AnalyzeResponse } from "@/lib/types"

const DEMO_STEPS = [
  { step: "analyzing_video", label: "Analyzing video with Gemini…", pct: 15 },
  { step: "analyzed", label: "Video analyzed", pct: 30 },
  { step: "fact_checking", label: "Fact-checking claims with Google Search…", pct: 35 },
  { step: "fact_checked", label: "Fact check complete — 3 claims verified", pct: 45 },
  { step: "researched", label: "Community research — 3 segments with online signals", pct: 50 },
  { step: "judges", label: "Getting judge feedback…", pct: 55 },
  { step: "judge_feedback", label: "Mark Cuban reviewed…", pct: 62 },
  { step: "judge_feedback", label: "Barbara Corcoran reviewed…", pct: 68 },
  { step: "judge_feedback", label: "Kevin O'Leary reviewed…", pct: 74 },
  { step: "judge_feedback", label: "Warren Buffett reviewed…", pct: 78 },
  { step: "judge_feedback", label: "Vinh Giang reviewed…", pct: 82 },
  { step: "judge_feedback", label: "Simon Sinek reviewed…", pct: 85 },
  { step: "consolidating", label: "Consolidating feedback…", pct: 88 },
] as const

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true"
}

/** Stream a pre-recorded golden analysis with realistic progress timing. */
export async function streamDemoAnalysis(
  push: (data: object) => void,
  hasContext = false,
): Promise<void> {
  for (const step of DEMO_STEPS) {
    push({ type: "progress", ...step })
    await sleep(600)
  }

  const data = goldenAnalysis as AnalyzeResponse & { hasContext?: boolean }
  push({
    type: "done",
    data: {
      analysis: data.analysis,
      roles: data.roles,
      consolidated: data.consolidated,
      factCheck: data.factCheck,
      customerInsights: data.customerInsights ?? [],
      hasContext,
    },
  })
}
