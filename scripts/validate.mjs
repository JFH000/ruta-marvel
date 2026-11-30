#!/usr/bin/env node
// Valida src/data/titles.json y src/data/universes.json.
// Errores (salida con código 1): esquema, prereqs inexistentes, ciclos,
// aristas redundantes (falta de reducción transitiva) y universos sin color.
// Al final imprime cuántos títulos y aristas hay por universo.

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const readJson = (rel) => JSON.parse(readFileSync(resolve(root, rel), 'utf8'))

const titles = readJson('src/data/titles.json')
const universes = readJson('src/data/universes.json')

const FINALE_ID = 'avengers-doomsday'
const KINDS = new Set(['movie', 'series', 'special', 'short'])
const ALLOWED_KEYS = new Set(['id', 'title', 'year', 'kind', 'universe', 'prereqs', 'note', 'upcoming'])
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const COLOR_RE = /^#[0-9a-f]{6}$/i

const errors = []
const warnings = []
const err = (msg) => errors.push(msg)
const warn = (msg) => warnings.push(msg)

// ---------------------------------------------------------------- universos
const universeIds = new Set()
for (const u of universes) {
  if (!u.id) { err(`Universo sin id: ${JSON.stringify(u)}`); continue }
  if (universeIds.has(u.id)) err(`Universo duplicado: ${u.id}`)
  universeIds.add(u.id)
  if (!u.name) err(`El universo "${u.id}" no tiene nombre`)
  if (!COLOR_RE.test(u.color ?? '')) err(`El universo "${u.id}" no tiene un color válido (#rrggbb): ${u.color}`)
  if (u.text !== undefined && !COLOR_RE.test(u.text)) err(`El universo "${u.id}" tiene un color de texto inválido: ${u.text}`)
}
const colorsSeen = new Map()
for (const u of universes) {
  const c = (u.color ?? '').toLowerCase()
  if (colorsSeen.has(c)) err(`Los universos "${colorsSeen.get(c)}" y "${u.id}" comparten color ${c}`)
  colorsSeen.set(c, u.id)
}

// ------------------------------------------------------------------ títulos
const byId = new Map()
for (const [i, t] of titles.entries()) {
  const where = t?.id ? `"${t.id}"` : `#${i}`
  if (typeof t !== 'object' || t === null) { err(`Entrada ${where} no es un objeto`); continue }
  for (const k of Object.keys(t)) if (!ALLOWED_KEYS.has(k)) err(`${where}: campo desconocido "${k}"`)
  if (typeof t.id !== 'string' || !ID_RE.test(t.id)) err(`${where}: id inválido (usa kebab-case)`)
  if (byId.has(t.id)) err(`${where}: id duplicado`)
  byId.set(t.id, t)
  if (typeof t.title !== 'string' || !t.title.trim()) err(`${where}: falta el título`)
  if (!Number.isInteger(t.year) || t.year < 1900 || t.year > 2100) err(`${where}: año inválido ${t.year}`)
  if (!KINDS.has(t.kind)) err(`${where}: kind inválido "${t.kind}"`)
  if (!universeIds.has(t.universe)) err(`${where}: universo "${t.universe}" no existe en universes.json`)
  if (!Array.isArray(t.prereqs)) err(`${where}: prereqs debe ser un arreglo`)
  if (t.note !== undefined && (typeof t.note !== 'string' || !t.note.trim())) err(`${where}: note debe ser texto no vacío`)
  if (t.upcoming !== undefined && typeof t.upcoming !== 'boolean') err(`${where}: upcoming debe ser booleano`)
}

const titleList = titles.filter((t) => t && typeof t.id === 'string')

// ------------------------------------------------------------------ prereqs
for (const t of titleList) {
  if (!Array.isArray(t.prereqs)) continue
  const seen = new Set()
  for (const p of t.prereqs) {
    if (p === t.id) err(`"${t.id}" se tiene a sí mismo como requisito`)
    if (seen.has(p)) err(`"${t.id}" repite el requisito "${p}"`)
    seen.add(p)
    if (!byId.has(p)) { err(`"${t.id}" tiene un requisito que no existe: "${p}"`); continue }
    const pre = byId.get(p)
    if (pre.year > t.year) warn(`"${t.id}" (${t.year}) depende de "${p}", que es posterior (${pre.year})`)
  }
}

const prereqsOf = (id) => (byId.get(id)?.prereqs ?? []).filter((p) => byId.has(p))

// ------------------------------------------------------------------- ciclos
const state = new Map() // 0 = sin visitar, 1 = en pila, 2 = terminado
let hasCycle = false
function dfs(id, stack) {
  state.set(id, 1)
  stack.push(id)
  for (const p of prereqsOf(id)) {
    const s = state.get(p) ?? 0
    if (s === 1) {
      const cycle = [...stack.slice(stack.indexOf(p)), p]
      err(`Ciclo: ${cycle.join(' ← ')}`)
      hasCycle = true
    } else if (s === 0) dfs(p, stack)
  }
  stack.pop()
  state.set(id, 2)
}
for (const t of titleList) if (!state.get(t.id)) dfs(t.id, [])

// ---------------------------------------------------- reducción transitiva
// Una arista p → t es redundante si t sigue siendo alcanzable desde p sin usarla.
if (!hasCycle) {
  const ancestorMemo = new Map()
  const ancestors = (id) => {
    if (ancestorMemo.has(id)) return ancestorMemo.get(id)
    const set = new Set()
    for (const p of prereqsOf(id)) {
      set.add(p)
      for (const a of ancestors(p)) set.add(a)
    }
    ancestorMemo.set(id, set)
    return set
  }
  for (const t of titleList) {
    const direct = prereqsOf(t.id)
    for (const p of direct) {
      const via = direct.find((q) => q !== p && ancestors(q).has(p))
      if (via) err(`Arista redundante: "${p}" → "${t.id}" (ya llega por "${via}")`)
    }
  }
}

// --------------------------------------------------------------- extras
if (!byId.has(FINALE_ID)) err(`Falta el nodo final "${FINALE_ID}"`)
else {
  const dependents = titleList.filter((t) => prereqsOf(t.id).length && t.prereqs.includes(FINALE_ID))
  if (dependents.length) err(`"${FINALE_ID}" debe ser el nodo final, pero ${dependents.map((d) => d.id).join(', ')} dependen de él`)
}

// Profundidad natural (camino más largo desde una fuente). La app fija Doomsday
// en la última columna; aquí solo se informa si eso hizo falta.
if (!hasCycle && byId.has(FINALE_ID)) {
  const depth = new Map()
  const d = (id) => {
    if (depth.has(id)) return depth.get(id)
    const ps = prereqsOf(id)
    const v = ps.length ? Math.max(...ps.map(d)) + 1 : 0
    depth.set(id, v)
    return v
  }
  titleList.forEach((t) => d(t.id))
  const finaleDepth = depth.get(FINALE_ID)
  const deeper = titleList.filter((t) => t.id !== FINALE_ID && depth.get(t.id) >= finaleDepth)
  if (deeper.length)
    warn(`Doomsday tiene profundidad natural ${finaleDepth}; ${deeper.map((t) => `${t.id} (${depth.get(t.id)})`).join(', ')} ${deeper.length === 1 ? 'llega' : 'llegan'} igual o más lejos. La app lo fija en la última columna.`)
}

// ---------------------------------------------------------------- informe
const pad = (s, n) => String(s).padEnd(n)
const lpad = (s, n) => String(s).padStart(n)
const edges = titleList.flatMap((t) => prereqsOf(t.id).map((p) => [p, t.id]))
const hasDependents = new Set(edges.map(([p]) => p))
const rows = universes.map((u) => {
  const ts = titleList.filter((t) => t.universe === u.id)
  const inEdges = edges.filter(([, t]) => byId.get(t).universe === u.id)
  const cross = inEdges.filter(([p]) => byId.get(p).universe !== u.id).length
  const isolated = ts.filter((t) => !prereqsOf(t.id).length && !hasDependents.has(t.id)).length
  return { u, titles: ts.length, edges: inEdges.length, cross, isolated }
})

console.log('\nRuta Marvel: validación del catálogo\n')
console.log(`${pad('Universo', 42)}${lpad('Títulos', 8)}${lpad('Aristas', 9)}${lpad('Entre univ.', 13)}${lpad('Independ.', 11)}`)
console.log('-'.repeat(83))
for (const r of rows)
  console.log(`${pad(`${r.u.name} [${r.u.color}]`, 42)}${lpad(r.titles, 8)}${lpad(r.edges, 9)}${lpad(r.cross, 13)}${lpad(r.isolated, 11)}`)
console.log('-'.repeat(83))
const totalCross = rows.reduce((a, r) => a + r.cross, 0)
const totalIso = rows.reduce((a, r) => a + r.isolated, 0)
console.log(`${pad('Total', 42)}${lpad(titleList.length, 8)}${lpad(edges.length, 9)}${lpad(totalCross, 13)}${lpad(totalIso, 11)}`)
console.log('\nLas aristas se cuentan en el universo del título que depende de ellas (A → B cuenta para B).')
const upcoming = titleList.filter((t) => t.upcoming).map((t) => `${t.title} (${t.year})`)
if (upcoming.length) console.log(`Próximamente: ${upcoming.join(', ')}`)

if (warnings.length) {
  console.log(`\nAvisos (${warnings.length}):`)
  for (const w of warnings) console.log(`  · ${w}`)
}
if (errors.length) {
  console.error(`\n✗ ${errors.length} error(es):`)
  for (const e of errors) console.error(`  ✗ ${e}`)
  process.exit(1)
}
console.log('\n✓ Todos los requisitos existen, no hay ciclos, no hay aristas redundantes y cada universo tiene su color.\n')
