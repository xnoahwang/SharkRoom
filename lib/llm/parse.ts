import type { ZodType } from "zod"

/** Strip markdown code fences Gemini sometimes wraps around JSON. */
export function stripJsonFences(text: string): string {
  const trimmed = text.trim()
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return fenced ? fenced[1].trim() : trimmed
}

export function clampScore(n: number): number {
  if (!Number.isFinite(n)) return 1
  return Math.min(10, Math.max(1, Math.round(n * 10) / 10))
}

function isStrictValidation(): boolean {
  return process.env.LLM_STRICT === "true"
}

/**
 * Parse raw LLM text as JSON, optionally validate with Zod.
 * In dev (default): warn on schema mismatch but return parsed data.
 * With LLM_STRICT=true: throw on schema mismatch.
 */
export function parseLlmJson<T>(
  raw: string,
  schema?: ZodType<T>,
  label = "LLM response",
): T {
  let parsed: unknown
  try {
    parsed = JSON.parse(stripJsonFences(raw))
  } catch {
    throw new Error(`${label}: invalid JSON`)
  }

  if (!schema) return parsed as T

  const result = schema.safeParse(parsed)
  if (result.success) return result.data

  const detail = result.error.issues
    .map(i => `${i.path.join(".") || "root"}: ${i.message}`)
    .join("; ")

  if (isStrictValidation()) {
    throw new Error(`${label}: schema validation failed — ${detail}`)
  }

  console.warn(`[parseLlmJson] ${label}: schema warning — ${detail}`)
  return parsed as T
}
