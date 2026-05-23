import Anthropic from "@anthropic-ai/sdk"
import type { VideoAnalysis, JudgeFeedback, JudgeRole, ConsolidatedFeedback, FeedbackItem } from "@/lib/types"

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

// ─── Judge system prompts ─────────────────────────────────────────────────────

const JUDGE_PROMPTS: Record<JudgeRole, string> = {
    business: `You are a seasoned venture capitalist and business strategist evaluating a startup pitch.
Your focus areas: market size, business model, competitive moat, revenue path, go-to-market strategy, customer acquisition, unit economics.
You care deeply about whether this can become a large, defensible business.`,

    technical: `You are a senior software engineer and CTO evaluating a startup pitch.
Your focus areas: technical feasibility, architecture choices, scalability, data strategy, technical risks, build vs buy decisions, team's technical credibility.
You care deeply about whether this can actually be built and scaled.`,

    customer: `You are a potential customer and UX researcher evaluating a startup pitch.
Your focus areas: whether the problem is real and painful, product usability, value proposition clarity, willingness to pay, alternatives already available, onboarding friction.
You care deeply about whether real people will actually use and pay for this.`,
}

const JUDGE_LABELS: Record<JudgeRole, string> = {
    business: "Business Judge",
    technical: "Technical Judge",
    customer: "Customer Judge",
}

// ─── Single judge feedback ────────────────────────────────────────────────────

export async function getJudgeFeedback(
    role: JudgeRole,
    analysis: VideoAnalysis
): Promise<JudgeFeedback> {
    const prompt = `Here is a structured analysis of a startup pitch video:

${JSON.stringify(analysis, null, 2)}

Based on this analysis, provide your feedback as this judge role.

Return a JSON object with exactly this structure:
{
  "strengths": ["<specific strength 1>", "<specific strength 2>", "<specific strength 3>"],
  "weaknesses": ["<specific weakness 1>", "<specific weakness 2>", "<specific weakness 3>"],
  "top_concern": "<the single most important issue they must address>",
  "score": <integer 1-10>
}

Be specific, direct, and actionable. Reference actual content from the pitch.
Return only valid JSON, no markdown fences.`

    const message = await client.messages.create({
        model: "claude-sonnet-4-5",
        max_tokens: 1024,
        system: JUDGE_PROMPTS[role],
        messages: [{ role: "user", content: prompt }],
    })

    const text = (message.content[0] as { type: string; text: string }).text.trim()
    const parsed = JSON.parse(text)

    return {
        judge: role,
        judge_label: JUDGE_LABELS[role],
        strengths: parsed.strengths,
        weaknesses: parsed.weaknesses,
        top_concern: parsed.top_concern,
        score: parsed.score,
    }
}

// ─── Consolidation ────────────────────────────────────────────────────────────

export async function consolidateFeedback(
    judgeResults: JudgeFeedback[]
): Promise<ConsolidatedFeedback> {
    const prompt = `Here is feedback from three judges on a startup pitch:

${JSON.stringify(judgeResults, null, 2)}

Consolidate this into a unified, deduplicated feedback list.

Return a JSON object with exactly this structure:
{
  "items": [
    {
      "point": "<clear, actionable feedback point>",
      "type": "strength" or "weakness",
      "raised_by": ["business", "technical", "customer"] (include only judges who raised this point),
      "priority": "high" or "medium" or "low"
    }
  ],
  "overall_score": <average of the three judge scores, one decimal>,
  "one_line_verdict": "<one sentence summary of the pitch's overall quality>"
}

Rules:
- Merge similar points into one item
- Sort by priority: high first, then medium, then low
- Within same priority, put weaknesses before strengths
- Be specific and actionable in each point
- Return only valid JSON, no markdown fences.`

    const message = await client.messages.create({
        model: "claude-sonnet-4-5",
        max_tokens: 2048,
        system: "You are an expert facilitator synthesizing feedback from multiple expert judges.",
        messages: [{ role: "user", content: prompt }],
    })

    const text = (message.content[0] as { type: string; text: string }).text.trim()
    return JSON.parse(text) as ConsolidatedFeedback
}
