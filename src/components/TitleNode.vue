<script setup lang="ts">
import { computed } from 'vue'
import { Handle, Position } from '@vue-flow/core'
import { KIND_LABEL, titleById, universeById } from '../lib/graph'
import { highlight, selectedId, statusOf, toggleSeen } from '../lib/store'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ id: string }>()

const t = computed(() => titleById.get(props.id)!)
const u = computed(() => universeById.get(t.value.universe)!)
const status = computed(() => statusOf(props.id))
const isSeen = computed(() => status.value === 'seen')

const hl = computed(() => {
  const h = highlight.value
  if (!h) return ''
  if (h.id === props.id) return 'hl-selected'
  if (h.ancestors.has(props.id)) return 'hl-anc'
  if (h.dependents.has(props.id)) return 'hl-dep'
  return 'hl-dim'
})

const size = computed(() => {
  const n = t.value.title.length
  return n > 52 ? 'is-xs' : n > 34 ? 'is-sm' : ''
})

function select() {
  selectedId.value = props.id
}

const STATUS_TEXT = { seen: 'Vista', upcoming: 'Próximamente', ready: 'Lista para ver', blocked: 'Bloqueada' } as const
</script>

<template>
  <div
    class="tnode"
    :class="[`is-${status}`, hl, size]"
    :style="{ '--u': u.color, '--u-text': u.text }"
  >
    <Handle type="target" :position="Position.Left" :connectable="false" class="tnode__handle" />
    <button
      type="button"
      class="tnode__body"
      :aria-label="`${t.title} (${t.year}). ${STATUS_TEXT[status]}. Ver detalles`"
      @click.stop="select"
    >
      <span class="tnode__meta">
        <span class="tnode__tag">{{ u.short }}</span>
        <span class="tnode__year">{{ t.year }}</span>
        <span class="tnode__kind">{{ KIND_LABEL[t.kind] }}</span>
      </span>
      <span class="tnode__title">{{ t.title }}</span>
    </button>
    <button
      type="button"
      class="check nopan"
      :class="{ 'is-on': isSeen }"
      :aria-pressed="isSeen"
      :aria-label="isSeen ? `Desmarcar ${t.title}` : `Marcar ${t.title} como vista`"
      :title="isSeen ? 'Desmarcar' : 'Marcar como vista'"
      @click.stop="toggleSeen(id)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    </button>
    <span v-if="status === 'upcoming'" class="tnode__soon">Próximamente</span>
    <Handle type="source" :position="Position.Right" :connectable="false" class="tnode__handle" />
  </div>
</template>

<style scoped>
.tnode {
  position: relative;
  width: 236px;
  height: 104px;
  display: flex;
  align-items: stretch;
  background: var(--node-bg);
  color: var(--ink);
  border: 2.5px solid var(--line);
  border-left: 12px solid var(--u);
  border-radius: 3px;
  box-shadow: 5px 5px 0 var(--shadow);
  transition: opacity 0.2s, box-shadow 0.2s, transform 0.2s;
}

.tnode__handle {
  opacity: 0;
  width: 1px;
  height: 1px;
  min-width: 0;
  min-height: 0;
  border: 0;
  pointer-events: none;
}

.tnode__body {
  all: unset;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 4px 10px 11px;
  cursor: pointer;
}
.tnode__body:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: 2px;
}

.tnode__meta {
  display: flex;
  align-items: center;
  gap: 7px;
  font: 600 12px/1 var(--font-text);
  color: var(--muted);
  white-space: nowrap;
}
.tnode__tag {
  background: var(--u);
  color: var(--u-text);
  padding: 3px 6px 2px;
  border-radius: 2px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.tnode__year {
  color: var(--ink);
  font-weight: 700;
}

.tnode__title {
  font: 400 18px/1.08 var(--font-display);
  letter-spacing: 0.01em;
  text-transform: uppercase;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.is-sm .tnode__title {
  font-size: 15.5px;
}
.is-xs .tnode__title {
  font-size: 13px;
}

.check {
  all: unset;
  box-sizing: border-box;
  align-self: center;
  flex: none;
  width: 46px;
  height: 46px;
  margin-right: 9px;
  border: 2.5px solid var(--line);
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--node-bg);
  cursor: pointer;
  transition: transform 0.12s, background 0.12s;
}
.check svg {
  width: 26px;
  height: 26px;
  fill: none;
  stroke: var(--line);
  stroke-width: 3.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.18;
}
.check:hover svg {
  opacity: 0.55;
}
.check:active {
  transform: scale(0.92);
}
.check:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: 2px;
}
.check.is-on {
  background: var(--red);
  border-color: #fff;
}
.check.is-on svg {
  stroke: #fff;
  opacity: 1;
}

/* ------------------------------------------------------------ estados */
.is-seen {
  background: var(--seen-bg);
  color: var(--seen-ink);
  border-color: var(--seen-bg);
  border-left-color: var(--u);
}
.is-seen .tnode__meta,
.is-seen .tnode__year {
  color: var(--seen-muted);
}

.is-ready {
  outline: 5px solid var(--yellow);
  outline-offset: 0;
}

.is-upcoming {
  border-style: dashed;
  border-left-style: solid;
  background-image: repeating-linear-gradient(-45deg, transparent 0 9px, var(--hatch) 9px 11px);
}
.tnode__soon {
  position: absolute;
  top: -13px;
  right: 10px;
  background: var(--yellow);
  color: #000;
  border: 2px solid #000;
  font: 400 12px/1 var(--font-display);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 4px 7px 3px;
  transform: rotate(3deg);
}

/* ---------------------------------------------------------- resaltado */
/* El anillo de color va por fuera del borde amarillo de "lista para ver". */
.tnode {
  --ring: 0px;
}
.tnode.is-ready {
  --ring: 5px;
}
.hl-dim {
  opacity: 0.16;
}
.hl-selected {
  box-shadow: 0 0 0 calc(var(--ring) + 6px) var(--red), 10px 10px 0 calc(var(--ring) + 6px) var(--shadow);
  transform: translate(-2px, -2px);
  z-index: 2;
}
.hl-anc {
  box-shadow: 0 0 0 calc(var(--ring) + 4px) var(--red), 5px 5px 0 calc(var(--ring) + 4px) var(--shadow);
}
.hl-dep {
  box-shadow: 0 0 0 calc(var(--ring) + 4px) var(--blue), 5px 5px 0 calc(var(--ring) + 4px) var(--shadow);
}
</style>
