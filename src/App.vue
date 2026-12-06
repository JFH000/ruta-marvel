<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { MarkerType, VueFlow, useVueFlow } from '@vue-flow/core'
import type { Edge, GraphNode, Node } from '@vue-flow/core'
import { MiniMap } from '@vue-flow/minimap'
import { Controls } from '@vue-flow/controls'
import { Background } from '@vue-flow/background'
import TitleNode from './components/TitleNode.vue'
import ZoneNode from './components/ZoneNode.vue'
import SearchBox from './components/SearchBox.vue'
import DetailPanel from './components/DetailPanel.vue'
import FilterPanel from './components/FilterPanel.vue'
import ConfirmDialog from './components/ConfirmDialog.vue'
import AuthDialog from './components/AuthDialog.vue'
import { FINALE_ID, allEdges, ancestorsOf, byRelease, isolatedIds, titleById, universeById } from './lib/graph'
import { NODE_H, NODE_W, computeLayout } from './lib/layout'
import type { XY } from './lib/layout'
import type { Zone } from './types'
import {
  filters,
  highlight,
  isDark,
  nextToWatch,
  progress,
  replaceSeen,
  revealTitle,
  seen,
  selectedId,
  showToast,
  toast,
  visibleIds,
} from './lib/store'
import { authReady, syncState, user } from './lib/session'

const FLOW_ID = 'ruta-marvel'
const PANEL_W = 420
const { setCenter, fitBounds, getViewport } = useVueFlow(FLOW_ID)

const mobileQuery = window.matchMedia('(max-width: 820px)')
const isMobile = ref(mobileQuery.matches)
const onMq = (e: MediaQueryListEvent) => (isMobile.value = e.matches)
const menuOpen = ref(false)

// ------------------------------------------------------------------ layout
const positions = shallowRef(new Map<string, XY>())
const zone = shallowRef<Zone | null>(null)
const layoutEdges = shallowRef<Array<[string, string]>>([])
const laying = ref(true)
let token = 0
let pendingFocus: string | null = null
/** Si el usuario centró un nodo mientras se calculaba el layout, no se reencuadra todo. */
let focusedMeanwhile = false

async function relayout(fit: boolean) {
  const my = ++token
  laying.value = true
  focusedMeanwhile = false
  const vis = visibleIds.value
  const connected = [...vis].filter((id) => !isolatedIds.has(id))
  const isolated = [...vis].filter((id) => isolatedIds.has(id))
  const edges = allEdges.filter(([s, t]) => vis.has(s) && vis.has(t))
  const res = await computeLayout(connected, edges, isolated)
  if (my !== token) return
  positions.value = res.positions
  zone.value = res.zone
  layoutEdges.value = edges
  laying.value = false
  await nextTick()
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  if (pendingFocus && positions.value.has(pendingFocus)) {
    const id = pendingFocus
    pendingFocus = null
    focusNode(id)
  } else if (fit && !focusedMeanwhile) {
    fitTo(connected.length ? connected : isolated)
  }
}

/** Encaja la vista en los nodos dados usando las posiciones calculadas (no las medidas del DOM). */
function fitTo(ids: string[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const id of ids) {
    const p = positions.value.get(id)
    if (!p) continue
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x + NODE_W)
    y1 = Math.max(y1, p.y + NODE_H)
  }
  if (x0 === Infinity) return
  fitBounds({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, { padding: 0.06, duration: 450 })
}

const visibleKey = computed(() => [...visibleIds.value].join('|'))
const filterSig = computed(() =>
  JSON.stringify([[...filters.universes].sort(), [...filters.kinds].sort(), filters.hideSeen, filters.doomsday]),
)
let lastSig = ''
watch(
  visibleKey,
  () => {
    const fit = filterSig.value !== lastSig
    lastSig = filterSig.value
    relayout(fit)
  },
  { immediate: true },
)

const nodes = computed<Node[]>(() => {
  const out: Node[] = []
  const z = zone.value
  if (z)
    out.push({
      id: '__zone',
      type: 'zone',
      position: { x: z.x, y: z.y },
      data: z,
      draggable: false,
      selectable: false,
      connectable: false,
      focusable: false,
      class: 'zone-node',
      zIndex: -1,
    })
  for (const [id, p] of positions.value)
    out.push({ id, type: 'title', position: { x: p.x, y: p.y }, data: {}, draggable: false, connectable: false })
  return out
})

const RED = '#e62429'
const BLUE = '#1769e0'
const edges = computed<Edge[]>(() => {
  const h = highlight.value
  const base = isDark.value ? '#8f8f8f' : '#6b6b6b'
  return layoutEdges.value.map(([s, t]) => {
    let cls = 'e'
    let color = base
    let animated = false
    if (h) {
      if (h.ancestors.has(s) && (t === h.id || h.ancestors.has(t))) {
        cls = 'e e--anc'
        color = RED
        animated = true
      } else if (s === h.id && h.dependents.has(t)) {
        cls = 'e e--dep'
        color = BLUE
        animated = true
      } else cls = 'e e--dim'
    }
    return {
      id: `${s}>${t}`,
      source: s,
      target: t,
      type: 'default',
      class: cls,
      animated,
      zIndex: animated ? 3 : 0,
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
    }
  })
})

const minimapColor = (n: GraphNode) => {
  if (n.type === 'zone') return 'transparent'
  const t = titleById.get(n.id)
  return t ? universeById.get(t.universe)!.color : '#999'
}

// --------------------------------------------------------------- navegación
function focusNode(id: string) {
  const p = positions.value.get(id)
  if (!p) return
  focusedMeanwhile = true
  const zoom = Math.max(getViewport().zoom, isMobile.value ? 0.8 : 1)
  let cx = p.x + NODE_W / 2
  let cy = p.y + NODE_H / 2
  if (isMobile.value) cy += (window.innerHeight * 0.28) / zoom
  else cx += PANEL_W / 2 / zoom
  setCenter(cx, cy, { zoom, duration: 550 })
}

function goTo(id: string) {
  selectedId.value = id
  menuOpen.value = false
  if (visibleIds.value.has(id) && positions.value.has(id)) focusNode(id)
  else {
    pendingFocus = id
    revealTitle(id)
  }
}

function goNext() {
  const id = nextToWatch()
  if (id) goTo(id)
  else showToast('No queda nada listo para ver con los filtros actuales.')
}

const doomsdayInfo = computed(() => {
  const ids = [FINALE_ID, ...ancestorsOf(FINALE_ID)]
  return { total: ids.length, missing: ids.filter((id) => !seen.value.has(id)).length }
})

// --------------------------------------------------------- exportar / importar
const titulos = (n: number) => `${n} ${n === 1 ? 'título' : 'títulos'}`

type DialogState = { kind: 'reset' } | { kind: 'import'; ids: string[]; ignored: number } | null
const dialog = ref<DialogState>(null)
const authOpen = ref(false)

function openAccount() {
  menuOpen.value = false
  authOpen.value = true
}

function exportProgress() {
  const data = {
    app: 'ruta-marvel',
    version: 1,
    exportedAt: new Date().toISOString(),
    seen: [...seen.value].sort(byRelease),
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `ruta-marvel-progreso-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
  showToast(`Exportaste ${titulos(data.seen.length)} como vistos.`)
}

async function readImport(file: File) {
  try {
    const parsed: unknown = JSON.parse(await file.text())
    const raw = Array.isArray(parsed) ? parsed : (parsed as { seen?: unknown })?.seen
    if (!Array.isArray(raw)) throw new Error('formato')
    const ids = raw.filter((x): x is string => typeof x === 'string' && titleById.has(x))
    const ignored = raw.length - ids.length
    if (seen.value.size) dialog.value = { kind: 'import', ids, ignored }
    else applyImport(ids, ignored)
  } catch {
    showToast('No se pudo leer el archivo. Usa un JSON exportado desde Ruta Marvel.')
  }
}

function applyImport(ids: string[], ignored: number) {
  replaceSeen(ids)
  showToast(`Importaste ${titulos(ids.length)} como vistos${ignored ? ` (ignoré ${ignored} que no ${ignored === 1 ? 'está' : 'están'} en el catálogo)` : ''}.`)
}

function confirmDialog() {
  const d = dialog.value
  if (d?.kind === 'reset') {
    const n = seen.value.size
    replaceSeen([])
    showToast(`Borraste tu progreso (${titulos(n)}).`)
  } else if (d?.kind === 'import') applyImport(d.ids, d.ignored)
  dialog.value = null
}

// ------------------------------------------------------------------ teclado
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !dialog.value && !authOpen.value) {
    if (menuOpen.value) menuOpen.value = false
    else selectedId.value = null
  }
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  mobileQuery.addEventListener('change', onMq)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  mobileQuery.removeEventListener('change', onMq)
})

const pct = computed(() => (progress.value.total ? (progress.value.done / progress.value.total) * 100 : 0))
</script>

<template>
  <div class="app">
    <header class="top">
      <div class="brand">
        <span class="brand__mark">Ruta Marvel</span>
        <span class="brand__sub">Qué ver antes de qué</span>
      </div>
      <SearchBox class="top__search" @pick="goTo" />
      <div class="top__actions">
        <button type="button" class="btn btn--red" @click="goNext">Siguiente para ver</button>
        <button
          type="button"
          class="btn"
          :class="filters.doomsday ? 'btn--ink' : 'btn--ghost'"
          :aria-pressed="filters.doomsday"
          @click="filters.doomsday = !filters.doomsday"
        >
          Ruta a Doomsday
        </button>
      </div>
      <div class="top__progress" :title="`${progress.done} de ${progress.total} vistos`">
        <span class="top__count"><strong>{{ progress.done }}</strong> de {{ progress.total }} vistos</span>
        <span class="bar" role="progressbar" :aria-valuenow="progress.done" aria-valuemin="0" :aria-valuemax="progress.total" aria-label="Progreso global">
          <span :style="{ width: `${pct}%` }" />
        </span>
      </div>
      <button
        type="button"
        class="btn top__account"
        :class="[user ? 'btn--ghost' : 'btn--ink', `is-${syncState}`]"
        :disabled="!authReady"
        :aria-label="user ? `Tu cuenta: ${user.email}` : 'Entrar o crear cuenta'"
        :title="user ? user.email : 'Guarda tu progreso en la nube'"
        @click="openAccount"
      >
        <template v-if="user">
          <span class="top__avatar" aria-hidden="true">{{ user.email.charAt(0).toUpperCase() }}</span>
          <span class="top__email">{{ user.email }}</span>
        </template>
        <template v-else>{{ authReady ? 'Entrar' : 'Cuenta' }}</template>
      </button>
      <button
        type="button"
        class="btn btn--ghost top__menu"
        :aria-expanded="menuOpen"
        aria-controls="side"
        @click="menuOpen = !menuOpen"
      >
        Filtros
      </button>
    </header>

    <div class="main">
      <aside id="side" class="side" :class="{ 'is-open': menuOpen }">
        <FilterPanel @export="exportProgress" @import="readImport" @reset="dialog = { kind: 'reset' }" @account="openAccount" />
      </aside>

      <main class="canvas" :class="{ 'has-detail': selectedId }">
        <VueFlow
          :id="FLOW_ID"
          :nodes="nodes"
          :edges="edges"
          :min-zoom="0.04"
          :max-zoom="2"
          :nodes-draggable="false"
          :nodes-connectable="false"
          :elements-selectable="false"
          :zoom-on-double-click="false"
          @pane-click="selectedId = null"
        >
          <template #node-title="p"><TitleNode :id="p.id" /></template>
          <template #node-zone="p"><ZoneNode :data="p.data" /></template>
          <Background variant="dots" :gap="22" :size="1.6" :pattern-color="isDark ? '#3a3a3a' : '#c9c9c9'" />
          <MiniMap
            pannable
            zoomable
            :node-color="minimapColor"
            :node-border-radius="2"
            :mask-color="isDark ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.65)'"
            aria-label="Minimapa"
          />
          <Controls :show-interactive="false" />
        </VueFlow>

        <div v-if="filters.doomsday" class="banner">
          <span class="banner__title">Ruta a Avengers: Doomsday</span>
          <span>{{ doomsdayInfo.total }} títulos, te faltan <strong>{{ doomsdayInfo.missing }}</strong></span>
          <button type="button" class="btn btn--ghost btn--sm" @click="filters.doomsday = false">Ver todo</button>
        </div>
        <p v-if="!laying && !visibleIds.size" class="empty">
          Ningún título coincide con los filtros. Activa algún universo o tipo en Filtros.
        </p>
      </main>

      <DetailPanel
        v-if="selectedId"
        :id="selectedId"
        :key="selectedId"
        class="detail"
        @navigate="goTo"
        @close="selectedId = null"
      />
    </div>

    <ConfirmDialog
      :open="dialog?.kind === 'reset'"
      title="¿Borrar tu progreso?"
      confirm-label="Borrar progreso"
      @confirm="confirmDialog"
      @cancel="dialog = null"
    >
      Se desmarcará todo lo que marcaste como visto ({{ titulos(progress.done) }}){{ user ? ', también en tu cuenta' : '' }}.
      No se puede deshacer; exporta antes si quieres una copia.
    </ConfirmDialog>
    <ConfirmDialog
      :open="dialog?.kind === 'import'"
      title="¿Reemplazar tu progreso?"
      confirm-label="Reemplazar"
      @confirm="confirmDialog"
      @cancel="dialog = null"
    >
      {{ user ? 'En tu cuenta' : 'En este navegador' }} tienes {{ titulos(progress.done) }} como vistos. El archivo trae
      {{ titulos(dialog?.kind === 'import' ? dialog.ids.length : 0) }} y sustituirá lo que hay ahora.
    </ConfirmDialog>

    <AuthDialog :open="authOpen" @close="authOpen = false" />

    <div class="toast-region" aria-live="polite">
      <p v-if="toast" :key="toast.key" class="toast">{{ toast.text }}</p>
    </div>
  </div>
</template>
