import { computed, reactive, ref, watch } from 'vue'
import type { Kind, Status } from '../types'
import {
  FINALE_ID,
  KINDS,
  ancestorsOf,
  dependentsOf,
  titleById,
  titles,
  titlesByRelease,
  universes,
} from './graph'

const STORAGE_KEY = 'ruta-marvel:vistos:v1'

function loadSeen(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const ids: unknown = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string' && titleById.has(id)) : [])
  } catch {
    return new Set()
  }
}

/** Títulos marcados como vistos. Se reemplaza el Set entero en cada cambio. */
export const seen = ref<Set<string>>(loadSeen())

watch(seen, (s) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...s]))
  } catch {
    /* almacenamiento lleno o bloqueado: el progreso sigue en memoria */
  }
})

export function setSeen(id: string, value: boolean) {
  if (seen.value.has(id) === value) return
  const next = new Set(seen.value)
  if (value) next.add(id)
  else next.delete(id)
  seen.value = next
}
export const toggleSeen = (id: string) => setSeen(id, !seen.value.has(id))
export function replaceSeen(ids: Iterable<string>) {
  seen.value = new Set([...ids].filter((id) => titleById.has(id)))
}

export function statusOf(id: string): Status {
  if (seen.value.has(id)) return 'seen'
  const t = titleById.get(id)!
  if (t.upcoming) return 'upcoming'
  return t.prereqs.every((p) => seen.value.has(p)) ? 'ready' : 'blocked'
}

// ------------------------------------------------------------------ filtros
export const filters = reactive({
  universes: new Set(universes.map((u) => u.id)),
  kinds: new Set<Kind>(KINDS),
  hideSeen: false,
  doomsday: false,
})

export function toggleUniverse(id: string) {
  const next = new Set(filters.universes)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  filters.universes = next
}
export function setAllUniverses(on: boolean) {
  filters.universes = new Set(on ? universes.map((u) => u.id) : [])
}
export function toggleKind(kind: Kind) {
  const next = new Set(filters.kinds)
  if (next.has(kind)) next.delete(kind)
  else next.add(kind)
  filters.kinds = next
}

const doomsdaySet = new Set([FINALE_ID, ...ancestorsOf(FINALE_ID)])

/** Pasa los filtros de universo, tipo y modo Doomsday (no el de vistos). */
export function passesBaseFilters(id: string): boolean {
  const t = titleById.get(id)!
  return filters.universes.has(t.universe) && filters.kinds.has(t.kind) && (!filters.doomsday || doomsdaySet.has(id))
}

export const visibleIds = computed(() => {
  const out = new Set<string>()
  for (const t of titles) {
    if (!passesBaseFilters(t.id)) continue
    if (filters.hideSeen && seen.value.has(t.id)) continue
    out.add(t.id)
  }
  return out
})

/** Ajusta los filtros para que `id` quede visible. */
export function revealTitle(id: string) {
  const t = titleById.get(id)
  if (!t) return
  if (!filters.universes.has(t.universe)) toggleUniverse(t.universe)
  if (!filters.kinds.has(t.kind)) toggleKind(t.kind)
  if (filters.hideSeen && seen.value.has(id)) filters.hideSeen = false
  if (filters.doomsday && !doomsdaySet.has(id)) filters.doomsday = false
}

/** Primer título no visto con todos sus requisitos vistos, en orden de estreno. */
export function nextToWatch(): string | null {
  for (const t of titlesByRelease) {
    if (t.upcoming || seen.value.has(t.id) || !passesBaseFilters(t.id)) continue
    if (t.prereqs.every((p) => seen.value.has(p))) return t.id
  }
  return null
}

// --------------------------------------------------------------- selección
export const selectedId = ref<string | null>(null)

export const highlight = computed(() => {
  const id = selectedId.value
  if (!id) return null
  return { id, ancestors: ancestorsOf(id), dependents: new Set(dependentsOf.get(id) ?? []) }
})

// ---------------------------------------------------------------- progreso
export const progress = computed(() => {
  const total = titles.length
  const done = seen.value.size
  const perUniverse = new Map(
    universes.map((u) => {
      const ids = titles.filter((t) => t.universe === u.id)
      return [u.id, { total: ids.length, done: ids.filter((t) => seen.value.has(t.id)).length }]
    }),
  )
  return { total, done, perUniverse }
})

// ------------------------------------------------------------------- tema
const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null
export const isDark = ref(media?.matches ?? false)
media?.addEventListener('change', (e) => (isDark.value = e.matches))

// ----------------------------------------------------------------- avisos
export const toast = ref<{ text: string; key: number } | null>(null)
let toastTimer: number | undefined
export function showToast(text: string) {
  toast.value = { text, key: Date.now() }
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (toast.value = null), 3600)
}
