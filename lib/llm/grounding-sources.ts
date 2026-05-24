import type { GroundingMetadata } from "@google/generative-ai"
import type { FactClaim, FactSource } from "@/lib/types"

export function isShallowSourceUrl(url: string): boolean {
  try {
    const { pathname } = new URL(url)
    return pathname === "/" || pathname === ""
  } catch {
    return true
  }
}

function dedupeSources(sources: FactSource[]): FactSource[] {
  const seen = new Set<string>()
  const out: FactSource[] = []
  for (const s of sources) {
    const key = s.url.replace(/\/$/, "")
    if (seen.has(key)) continue
    seen.add(key)
    out.push(s)
  }
  return out
}

export function extractGroundingSources(metadata?: GroundingMetadata): FactSource[] {
  if (!metadata?.groundingChunks?.length) return []

  const out: FactSource[] = []
  for (const chunk of metadata.groundingChunks) {
    const url = chunk.web?.uri
    if (!url || isShallowSourceUrl(url)) continue
    out.push({ url, ...(chunk.web?.title ? { title: chunk.web.title } : {}) })
  }
  return dedupeSources(out)
}

function extractUrlsFromText(text: string): FactSource[] {
  const matches = text.match(/https?:\/\/[^\s)\]"'<>]+/g) ?? []
  return dedupeSources(
    matches
      .map(url => url.replace(/[.,;]+$/, ""))
      .filter(url => !isShallowSourceUrl(url))
      .map(url => ({ url })),
  )
}

function supportSegmentText(support: { segment?: unknown }): string {
  const seg = support.segment
  if (!seg) return ""
  if (typeof seg === "string") return seg
  if (typeof seg === "object" && seg !== null && "text" in seg) {
    return String((seg as { text?: string }).text ?? "")
  }
  return ""
}

/** Attach Google Search grounding URLs when the model omits `source` in JSON. */
export function attachGroundingToClaims(
  claims: FactClaim[],
  metadata?: GroundingMetadata,
): FactClaim[] {
  const chunks = extractGroundingSources(metadata)
  const perClaim: FactSource[][] = claims.map(() => [])

  for (const support of metadata?.groundingSupports ?? []) {
    const indices =
      support.groundingChunckIndices ??
      (support as { groundingChunkIndices?: number[] }).groundingChunkIndices ??
      []

    const refs = indices
      .map(i => chunks[i])
      .filter((r): r is FactSource => !!r?.url)

    if (refs.length === 0) continue

    const text = supportSegmentText(support)
    const idx = claims.findIndex(c => {
      const needle = c.claim.slice(0, 48).toLowerCase()
      return needle.length > 12 && text.toLowerCase().includes(needle)
    })

    const target = idx >= 0 ? idx : perClaim.findIndex(arr => arr.length === 0)
    const slot = target >= 0 ? target : 0
    perClaim[slot].push(...refs)
  }

  return claims.map((claim, i) => {
    const fromJson: FactSource[] = []
    if (claim.source && !isShallowSourceUrl(claim.source)) {
      fromJson.push({ url: claim.source, title: claim.source_title })
    }
    if (claim.sources?.length) {
      fromJson.push(...claim.sources.filter(s => s.url && !isShallowSourceUrl(s.url)))
    }

    const fromGrounding = perClaim[i] ?? []
    const fallbackChunk = chunks[i] ?? chunks[0]
    const fromText = extractUrlsFromText(claim.explanation)

    const all = dedupeSources([
      ...fromJson,
      ...fromGrounding,
      ...(fromGrounding.length === 0 && fromJson.length === 0 && fallbackChunk ? [fallbackChunk] : []),
      ...fromText,
    ])

    if (all.length === 0) return claim

    return {
      ...claim,
      source: all[0].url,
      source_title: all[0].title,
      sources: all,
    }
  })
}
