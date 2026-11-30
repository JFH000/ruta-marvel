import titlesData from '../data/titles.json'
import universesData from '../data/universes.json'
import type { Kind, Title, Universe } from '../types'

/** Nodo que siempre va en la última columna. */
export const FINALE_ID = 'avengers-doomsday'

export const titles = titlesData as Title[]
export const universes = universesData as Universe[]

export const titleById = new Map(titles.map((t) => [t.id, t]))
export const universeById = new Map(universes.map((u) => [u.id, u]))

export const KIND_LABEL: Record<Kind, string> = {
  movie: 'Película',
  series: 'Serie',
  special: 'Especial',
  short: 'Corto',
}
export const KINDS = Object.keys(KIND_LABEL) as Kind[]

// Orden de estreno: año y, dentro del año, el orden del JSON (que va por fecha).
const rank = new Map(
  titles
    .map((t, i) => ({ t, i }))
    .sort((a, b) => a.t.year - b.t.year || a.i - b.i)
    .map((x, r) => [x.t.id, r] as const),
)
export const byRelease = (a: string, b: string) => rank.get(a)! - rank.get(b)!
export const titlesByRelease = [...titles].sort((a, b) => byRelease(a.id, b.id))

export const dependentsOf = new Map<string, string[]>(titles.map((t) => [t.id, []]))
for (const t of titles) for (const p of t.prereqs) dependentsOf.get(p)?.push(t.id)
for (const list of dependentsOf.values()) list.sort(byRelease)

/** Aristas [requisito, dependiente]. */
export const allEdges: Array<[string, string]> = titles.flatMap((t) =>
  t.prereqs.filter((p) => titleById.has(p)).map((p) => [p, t.id] as [string, string]),
)

/** Títulos sin requisitos ni dependientes en el grafo completo. */
export const isolatedIds = new Set(
  titles.filter((t) => t.prereqs.length === 0 && dependentsOf.get(t.id)!.length === 0).map((t) => t.id),
)

const ancestorMemo = new Map<string, Set<string>>()
/** Todos los ancestros transitivos (sin incluir el propio id). */
export function ancestorsOf(id: string): Set<string> {
  const cached = ancestorMemo.get(id)
  if (cached) return cached
  const out = new Set<string>()
  for (const p of titleById.get(id)?.prereqs ?? []) {
    if (!titleById.has(p)) continue
    out.add(p)
    for (const a of ancestorsOf(p)) out.add(a)
  }
  ancestorMemo.set(id, out)
  return out
}

/**
 * Columna de cada nodo: camino más largo desde una fuente dentro del subgrafo
 * visible. El final (Doomsday) se fija a la derecha de todo lo demás.
 */
export function computeDepths(ids: Set<string>): Map<string, number> {
  const depth = new Map<string, number>()
  const visit = (id: string): number => {
    const known = depth.get(id)
    if (known !== undefined) return known
    let d = 0
    for (const p of titleById.get(id)!.prereqs) if (ids.has(p)) d = Math.max(d, visit(p) + 1)
    depth.set(id, d)
    return d
  }
  for (const id of ids) visit(id)
  if (ids.has(FINALE_ID)) {
    let max = -1
    for (const [id, d] of depth) if (id !== FINALE_ID) max = Math.max(max, d)
    if (depth.get(FINALE_ID)! <= max) depth.set(FINALE_ID, max + 1)
  }
  return depth
}

const strip = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const searchIndex = titles.map((t) => ({ id: t.id, key: strip(`${t.title} ${t.year}`) }))

/** Búsqueda insensible a acentos y signos; prioriza coincidencias al inicio. */
export function searchTitles(query: string, limit = 8): Title[] {
  const q = strip(query)
  if (!q) return []
  const words = q.split(' ')
  const scored: Array<{ id: string; score: number }> = []
  for (const { id, key } of searchIndex) {
    if (!words.every((w) => key.includes(w))) continue
    const score = key.startsWith(q) ? 0 : key.includes(` ${words[0]}`) ? 1 : 2
    scored.push({ id, score })
  }
  scored.sort((a, b) => a.score - b.score || byRelease(a.id, b.id))
  return scored.slice(0, limit).map((s) => titleById.get(s.id)!)
}
