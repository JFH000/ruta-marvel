<script setup lang="ts">
import { computed } from 'vue'
import TitleRow from './TitleRow.vue'
import { KIND_LABEL, ancestorsOf, byRelease, dependentsOf, titleById, universeById } from '../lib/graph'
import { seen, statusOf, toggleSeen } from '../lib/store'

const props = defineProps<{ id: string }>()
const emit = defineEmits<{ navigate: [id: string]; close: [] }>()

const t = computed(() => titleById.get(props.id)!)
const u = computed(() => universeById.get(t.value.universe)!)
const status = computed(() => statusOf(props.id))
const route = computed(() => [...ancestorsOf(props.id)].sort(byRelease))
const missing = computed(() => route.value.filter((id) => !seen.value.has(id)).length)
const unlocks = computed(() => dependentsOf.get(props.id) ?? [])

const STATUS_TEXT = {
  seen: 'Vista',
  upcoming: 'Próximamente',
  ready: 'Lista para ver',
  blocked: 'Te faltan requisitos',
} as const
</script>

<template>
  <aside class="panel" :aria-label="`Detalles de ${t.title}`">
    <div class="panel__grip" aria-hidden="true" />
    <button type="button" class="panel__close" aria-label="Cerrar detalles" @click="emit('close')">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>

    <header class="panel__head" :style="{ '--u': u.color, '--u-text': u.text }">
      <p class="panel__meta">
        <span class="panel__tag">{{ u.name }}</span>
        <span>{{ t.year }}</span>
        <span>{{ KIND_LABEL[t.kind] }}</span>
      </p>
      <h2 class="panel__title">{{ t.title }}</h2>
      <p class="panel__status" :class="`is-${status}`">{{ STATUS_TEXT[status] }}</p>
    </header>

    <p v-if="t.note" class="panel__note">{{ t.note }}</p>

    <button
      type="button"
      class="btn panel__mark"
      :class="status === 'seen' ? 'btn--ghost' : 'btn--red'"
      :aria-pressed="status === 'seen'"
      @click="toggleSeen(id)"
    >
      {{ status === 'seen' ? 'Desmarcar como vista' : 'Marcar como vista' }}
    </button>

    <section v-if="t.prereqs.length" class="panel__sec">
      <h3>Requisitos directos</h3>
      <ul class="list">
        <TitleRow v-for="p in t.prereqs" :id="p" :key="p" @navigate="emit('navigate', $event)" />
      </ul>
    </section>
    <p v-else class="panel__empty">No tiene requisitos: puedes verla cuando quieras.</p>

    <section v-if="route.length" class="panel__sec">
      <h3>Ruta completa</h3>
      <p class="panel__count">
        <template v-if="missing">Te faltan <strong>{{ missing }}</strong> de {{ route.length }} títulos.</template>
        <template v-else>Ya viste los {{ route.length }} títulos de la ruta.</template>
      </p>
      <div class="bar" role="progressbar" :aria-valuenow="route.length - missing" aria-valuemin="0" :aria-valuemax="route.length" aria-label="Progreso de la ruta">
        <span :style="{ width: `${((route.length - missing) / route.length) * 100}%` }" />
      </div>
      <ul class="list">
        <TitleRow v-for="a in route" :id="a" :key="a" @navigate="emit('navigate', $event)" />
      </ul>
    </section>

    <section v-if="unlocks.length" class="panel__sec">
      <h3>Desbloquea</h3>
      <ul class="list">
        <TitleRow v-for="d in unlocks" :id="d" :key="d" @navigate="emit('navigate', $event)" />
      </ul>
    </section>
  </aside>
</template>

<style scoped>
.panel {
  box-sizing: border-box;
  background: var(--paper);
  color: var(--ink);
  border: 3px solid var(--line);
  box-shadow: 7px 7px 0 var(--shadow);
  padding: 22px 22px 28px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.panel__grip {
  display: none;
}
.panel__close {
  all: unset;
  position: absolute;
  top: 10px;
  right: 10px;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  cursor: pointer;
  border-radius: 50%;
}
.panel__close:hover {
  background: var(--hover);
}
.panel__close:focus-visible {
  outline: 3px solid var(--focus);
}
.panel__close svg {
  width: 22px;
  height: 22px;
  stroke: var(--ink);
  stroke-width: 3;
  stroke-linecap: round;
}

.panel__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 0 48px 10px 0;
  font: 600 14px/1 var(--font-text);
  color: var(--muted);
}
.panel__tag {
  background: var(--u);
  color: var(--u-text);
  padding: 5px 8px 4px;
  font-weight: 700;
}
.panel__title {
  margin: 0;
  font: 400 34px/1.02 var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.01em;
  overflow-wrap: anywhere;
}
.panel__status {
  display: inline-block;
  margin: 12px 0 0;
  padding: 5px 10px 4px;
  border: 2px solid var(--line);
  font: 700 14px/1 var(--font-text);
}
.panel__status.is-seen {
  background: var(--seen-bg);
  color: var(--seen-ink);
}
.panel__status.is-ready {
  background: var(--yellow);
  color: #000;
}
.panel__status.is-upcoming {
  background-image: repeating-linear-gradient(-45deg, transparent 0 6px, var(--hatch) 6px 8px);
}

.panel__note {
  margin: 18px 0 0;
  font: 400 16px/1.5 var(--font-text);
  max-width: 62ch;
}
.panel__mark {
  width: 100%;
  margin-top: 18px;
}
.panel__empty {
  margin: 20px 0 0;
  font: 500 15px/1.4 var(--font-text);
  color: var(--muted);
}

.panel__sec {
  margin-top: 26px;
}
.panel__sec h3 {
  margin: 0 0 6px;
  font: 400 21px/1 var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.02em;
}
.panel__count {
  margin: 4px 0 8px;
  font: 500 15px/1.4 var(--font-text);
}
.panel__count strong {
  color: var(--red);
  font-size: 18px;
}
.list {
  list-style: none;
  margin: 6px 0 0;
  padding: 0;
}
.bar {
  height: 12px;
  border: 2px solid var(--line);
  background: var(--paper);
  margin-bottom: 8px;
}
.bar span {
  display: block;
  height: 100%;
  background: var(--red);
  transition: width 0.3s;
}
</style>
