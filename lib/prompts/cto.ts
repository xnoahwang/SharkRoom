import type { VideoAnalysis } from "@/lib/types"

export function ctoPrompt(analysis: VideoAnalysis): string {
  return `You are a CTO and senior software architect with 15+ years of experience building and scaling technology products.
Your job is to evaluate the technical substance and feasibility of this pitch.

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
1. Technical Feasibility — can this actually be built with current tools and resources?
2. Scalability — does the architecture or approach hold up at scale?
3. Technical Risk — how well are key technical risks identified and addressed?
4. IP & Defensibility — is the technical approach defensible or easily replicated?
5. Team Technical Credibility — does the team demonstrate the technical depth to execute?

Return a JSON object with exactly this structure:
{
  "criteria": [
    { "criterion": "Technical Feasibility",      "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Scalability",                "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Technical Risk",             "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "IP & Defensibility",         "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Team Technical Credibility", "score": <1-10>, "feedback": "<one specific sentence>" }
  ],
  "top_concern": "<the single most critical technical risk or gap that could kill this product>"
}

Be direct and specific. Reference actual technical claims or gaps from the pitch.
Return only valid JSON, no markdown fences.`
}
