import type { ELK as ElkInstance, ElkNode } from 'elkjs/lib/elk-api'
import { byRelease, computeDepths, titleById, universes } from './graph'
import type { Zone, ZoneLabel } from '../types'

export const NODE_W = 236
export const NODE_H = 104
const COL_GAP = 130
const ROW_GAP = 26
const COL_STEP = NODE_W + COL_GAP

// elkjs pesa ~1,4 MB: se carga aparte para no bloquear el primer pintado.
let elkPromise: Promise<ElkInstance> | null = null
const getElk = () =>
  (elkPromise ??= import('elkjs/lib/elk.bundled.js').then(({ default: ELK }) => new ELK()))

export interface XY {
  x: number
  y: number
}

export interface LayoutResult {
  positions: Map<string, XY>
  zone: Zone | null
}

/**
 * Coloca los nodos conectados en columnas por profundidad (ELK "layered" de
 * izquierda a derecha, una partición por columna) y los independientes en una
 * zona aparte debajo.
 */
export async function computeLayout(
  connected: string[],
  edges: Array<[string, string]>,
  isolated: string[],
): Promise<LayoutResult> {
  const positions = new Map<string, XY>()
  let bottom = 0
  let columns = 0

  if (connected.length) {
    const depth = computeDepths(new Set(connected))
    const ordered = [...connected].sort((a, b) => depth.get(a)! - depth.get(b)! || byRelease(a, b))

    const graph: ElkNode = {
      id: 'root',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'RIGHT',
        'elk.partitioning.activate': 'true',
        'elk.edgeRouting': 'SPLINES',
        'elk.spacing.nodeNode': String(ROW_GAP),
        'elk.layered.spacing.nodeNodeBetweenLayers': String(COL_GAP),
        'elk.layered.spacing.edgeNodeBetweenLayers': '24',
        'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
        'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
        'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
        'elk.separateConnectedComponents': 'false',
      },
      children: ordered.map((id) => ({
        id,
        width: NODE_W,
        height: NODE_H,
        layoutOptions: { 'elk.partitioning.partition': String(depth.get(id)) },
      })),
      edges: edges.map(([s, t]) => ({ id: `${s}>${t}`, sources: [s], targets: [t] })),
    }

    const out = await (await getElk()).layout(graph)

    // ELK decide el orden vertical; la columna la fija la profundidad exacta.
    const byColumn = new Map<number, Array<{ id: string; y: number }>>()
    for (const child of out.children ?? []) {
      const d = depth.get(child.id)!
      if (!byColumn.has(d)) byColumn.set(d, [])
      byColumn.get(d)!.push({ id: child.id, y: child.y ?? 0 })
    }
    let minY = Infinity
    for (const [d, list] of byColumn) {
      list.sort((a, b) => a.y - b.y)
      let prev = -Infinity
      for (const item of list) {
        const y = Math.max(item.y, prev + NODE_H + ROW_GAP)
        positions.set(item.id, { x: d * COL_STEP, y })
        prev = y
        minY = Math.min(minY, y)
      }
    }
    for (const p of positions.values()) {
      p.y -= minY
      bottom = Math.max(bottom, p.y + NODE_H)
    }
    columns = Math.max(...byColumn.keys()) + 1
  }

  return { positions, zone: placeIsolated(isolated, positions, connected.length ? bottom + 180 : 0, columns) }
}

function placeIsolated(ids: string[], positions: Map<string, XY>, top: number, mainColumns: number): Zone | null {
  if (!ids.length) return null
  const PAD = 36
  const HEADER = 104
  const LABEL = 40
  const CELL_W = NODE_W + 26
  const CELL_H = NODE_H + 26
  const cols = Math.max(4, Math.min(8, mainColumns || 6))

  const groups = universes
    .map((u) => ({ u, items: ids.filter((id) => titleById.get(id)!.universe === u.id).sort(byRelease) }))
    .filter((g) => g.items.length)

  const labels: ZoneLabel[] = []
  let y = HEADER
  for (const g of groups) {
    labels.push({ text: `${g.u.name} (${g.items.length})`, color: g.u.color, x: PAD, y })
    y += LABEL
    g.items.forEach((id, i) => {
      positions.set(id, { x: PAD + (i % cols) * CELL_W, y: top + y + Math.floor(i / cols) * CELL_H })
    })
    y += Math.ceil(g.items.length / cols) * CELL_H + 12
  }

  return {
    x: 0,
    y: top,
    width: PAD * 2 + cols * CELL_W - 26,
    height: y + PAD - 12,
    count: ids.length,
    labels,
  }
}
