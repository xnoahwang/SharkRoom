// Pure heuristic for estimating Gemini token cost of an analysis. No API calls — runs
// instantly in the browser before submission so users can see the cost up front.
//
// Numbers are calibrated from observed runs. They will drift over time but are accurate
// enough for the user-facing "this will cost ~X tokens" estimate.

interface EstimateInput {
    videoDurationSec: number
    contextLength: number       // total characters in pasted text + extracted PDF
    hasContextPdf: boolean      // PDF extraction is one extra Gemini call
    isTechProduct?: boolean     // adds 3 more CTO personas if true (we don't know yet — assume true for safety)
}

const CHARS_PER_TOKEN = 4
const VIDEO_TOKENS_PER_SEC = 250
const ANALYSIS_PROMPT_BASE = 2000
const FACT_CHECK_BASE = 6000
const CUSTOMER_VOICE_BASE = 4000
const CONSOLIDATION_BASE = 3000
const PDF_EXTRACTION_BASE = 2500
const PERSONA_PROMPT_BASE = 3000
const PERSONA_OUTPUT = 800

const NUM_PERSONAS_BASE = 9       // investors (3) + cfo (2) + coach (2) + 2 end_user
const NUM_PERSONAS_TECH = 12      // adds 3 cto personas

export interface TokenEstimate {
    total: number
    breakdown: {
        pdfExtraction: number
        videoAnalysis: number
        factCheck: number
        customerVoice: number
        judgeFeedback: number
        consolidation: number
    }
}

export function estimateAnalysisTokens(input: EstimateInput): TokenEstimate {
    const isTech = input.isTechProduct ?? true
    const numPersonas = isTech ? NUM_PERSONAS_TECH : NUM_PERSONAS_BASE
    const contextTokensPerPersona = Math.ceil(input.contextLength / CHARS_PER_TOKEN)

    const breakdown = {
        pdfExtraction: input.hasContextPdf ? PDF_EXTRACTION_BASE : 0,
        videoAnalysis: ANALYSIS_PROMPT_BASE + Math.ceil(input.videoDurationSec * VIDEO_TOKENS_PER_SEC),
        factCheck: FACT_CHECK_BASE,
        customerVoice: CUSTOMER_VOICE_BASE,
        judgeFeedback: numPersonas * (PERSONA_PROMPT_BASE + contextTokensPerPersona + PERSONA_OUTPUT),
        consolidation: CONSOLIDATION_BASE,
    }

    const total = Object.values(breakdown).reduce((sum, n) => sum + n, 0)
    return { total, breakdown }
}

export function formatTokens(n: number): string {
    if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
    return String(n)
}
