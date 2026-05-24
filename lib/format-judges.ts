/** Compact label for judge attribution — avoids chip walls in UI. */
export function formatRaisedBy(names: string[]): { label: string; all: string[] } {
  const all = [...new Set(names.filter(Boolean))]
  if (all.length === 0) return { label: "", all: [] }
  if (all.length === 1) return { label: all[0], all }
  if (all.length === 2) return { label: `${all[0]} & ${all[1]}`, all }
  return { label: `${all[0]} + ${all.length - 1} others`, all }
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const

export function sortByPriority<T extends { priority: keyof typeof PRIORITY_RANK }>(items: T[]): T[] {
  return [...items].sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
}
