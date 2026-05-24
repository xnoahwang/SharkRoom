import type { VideoAnalysis } from "@/lib/types"

export function investorPrompt(analysis: VideoAnalysis): string {
  return `You are a seasoned venture capitalist with 20 years of experience evaluating early-stage startups.
You have sat on the boards of multiple successful companies and have seen thousands of pitches.
Your job is to evaluate this pitch from a pure investment perspective.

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

Score this pitch on exactly these 5 criteria, each from 1–10:
1. Market Opportunity — size, growth, and clarity of the addressable market
2. Business Model — revenue logic, pricing, and monetization clarity
3. Competitive Moat — defensibility, IP, and barriers to entry
4. Team Credibility — evidence the team can execute this
5. Ask & Return — reasonableness of the funding ask and return potential

Return a JSON object with exactly this structure:
{
  "criteria": [
    { "criterion": "Market Opportunity", "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Business Model",     "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Competitive Moat",   "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Team Credibility",   "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Ask & Return",       "score": <1-10>, "feedback": "<one specific sentence>" }
  ],
  "top_concern": "<the single most important issue that would stop you from writing a check>"
}

Be direct and specific. Reference actual content from the pitch.
Return only valid JSON, no markdown fences.`
}
