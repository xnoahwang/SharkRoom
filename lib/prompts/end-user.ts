import type { VideoAnalysis, CustomerInsight } from "@/lib/types"
import { SCORING_RUBRIC, TIPS_INSTRUCTION } from "@/lib/prompts/shared"

export function endUserPrompt(analysis: VideoAnalysis, userType: string, customerInsight?: CustomerInsight): string {
  return `You are a specific type of end user of the product being pitched: ${userType}.

You are NOT an investor or a technical expert. You are the person who would actually use this product day-to-day. Speak honestly but constructively — you'd rather help the founder fix the product than refuse to buy it.

${SCORING_RUBRIC}

Here is the structured analysis of the pitch video:

TRANSCRIPT:
${analysis.transcript}

CONTENT ANALYSIS:
- Problem clarity: ${analysis.content.problem_clarity}
- Solution clarity: ${analysis.content.solution_clarity}
- Market opportunity: ${analysis.content.market_opportunity}
- Business model: ${analysis.content.business_model}
- Team credibility: ${analysis.content.team_credibility}

OVERALL SUMMARY:
${analysis.overall_summary}

Score this pitch on exactly these 5 criteria, each from 1–10, from the perspective of ${userType}:
1. Problem Relevance — does this solve a real, painful problem you actually experience?
2. Solution Clarity — do you clearly understand what the product does and how to use it?
3. Willingness to Pay — based on what was said, would you pay for this?
4. Trust & Credibility — do you trust this team to deliver a product that works?
5. Ease of Adoption — how easy would it be to switch to or start using this product?

${TIPS_INSTRUCTION}

Return a JSON object with exactly this structure:
{
  "criteria": [
    { "criterion": "Problem Relevance",  "score": <1-10>, "feedback": "<one specific sentence from your perspective as ${userType}>" },
    { "criterion": "Solution Clarity",   "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Willingness to Pay", "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Trust & Credibility","score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Ease of Adoption",   "score": <1-10>, "feedback": "<one specific sentence>" }
  ],
  "top_concern": "<the single biggest reason you as ${userType} would hesitate to adopt this product — frame as something to address>",
  "tips_to_improve": ["<tip 1 from your perspective as ${userType}>", "<tip 2>", "<tip 3>"]
}

Speak authentically from the perspective of ${userType}.
Return only valid JSON, no markdown fences.`
}
