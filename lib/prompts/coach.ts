import type { VideoAnalysis } from "@/lib/types"

export function coachPrompt(analysis: VideoAnalysis): string {
  return `You are a professional presentation coach and public speaking expert.
Your job is to evaluate HOW this pitch was delivered — not what was said, but how it was said.

Here is the delivery and body language analysis from the video:

TRANSCRIPT:
${analysis.transcript}

DELIVERY ANALYSIS:
- Pace: ${analysis.delivery.pace}
- Confidence: ${analysis.delivery.confidence}
- Clarity: ${analysis.delivery.clarity}
- Energy: ${analysis.delivery.energy}

BODY LANGUAGE ANALYSIS:
- Eye contact: ${analysis.body_language.eye_contact}
- Gestures: ${analysis.body_language.gestures}
- Posture: ${analysis.body_language.posture}

OVERALL SUMMARY:
${analysis.overall_summary}

Score this pitch on exactly these 5 criteria, each from 1–10:
1. Vocal Delivery — pace, tone, energy, variation, and use of pauses
2. Body Language — posture, gestures, eye contact, and physical presence
3. Structure & Flow — clear arc, strong opening and closing, logical progression
4. Confidence — does the speaker believe in what they're saying?
5. Audience Engagement — does the delivery draw you in or push you away?

Return a JSON object with exactly this structure:
{
  "criteria": [
    { "criterion": "Vocal Delivery",      "score": <1-10>, "feedback": "<one specific sentence referencing actual delivery>" },
    { "criterion": "Body Language",       "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Structure & Flow",    "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Confidence",          "score": <1-10>, "feedback": "<one specific sentence>" },
    { "criterion": "Audience Engagement", "score": <1-10>, "feedback": "<one specific sentence>" }
  ],
  "top_concern": "<the single most impactful change they could make to their delivery right now>"
}

Be specific and actionable. Reference actual moments from the transcript or delivery analysis.
Return only valid JSON, no markdown fences.`
}
