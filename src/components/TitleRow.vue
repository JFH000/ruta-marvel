<script setup lang="ts">
import { computed } from 'vue'
import { titleById, universeById } from '../lib/graph'
import { statusOf, toggleSeen } from '../lib/store'

const props = defineProps<{ id: string }>()
const emit = defineEmits<{ navigate: [id: string] }>()

const t = computed(() => titleById.get(props.id)!)
const u = computed(() => universeById.get(t.value.universe)!)
const status = computed(() => statusOf(props.id))
</script>

<template>
  <li class="row" :class="`is-${status}`">
    <button
      type="button"
      class="row__check"
      :aria-pressed="status === 'seen'"
      :aria-label="status === 'seen' ? `Desmarcar ${t.title}` : `Marcar ${t.title} como vista`"
      @click="toggleSeen(id)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    </button>
    <button type="button" class="row__go" @click="emit('navigate', id)">
      <span class="row__dot" :style="{ background: u.color }" :title="u.name" />
      <span class="row__name">{{ t.title }}</span>
      <span class="row__year">{{ t.year }}</span>
    </button>
  </li>
</template>

<style scoped>
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
}
.row__check {
  all: unset;
  box-sizing: border-box;
  flex: none;
  width: 36px;
  height: 36px;
  margin: 4px;
  border: 2.5px solid var(--line);
  border-radius: 50%;
  display: grid;
  place-items: center;
  cursor: pointer;
  background: var(--paper);
}
.row__check svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: var(--line);
  stroke-width: 3.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.18;
}
.is-seen .row__check {
  background: var(--red);
  border-color: var(--red);
}
.is-seen .row__check svg {
  stroke: #fff;
  opacity: 1;
}
.is-ready .row__check {
  box-shadow: 0 0 0 3px var(--yellow);
}
.row__check:focus-visible,
.row__go:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: 2px;
}
.row__go {
  all: unset;
  flex: 1;
  min-width: 0;
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: 9px;
  cursor: pointer;
  font: 500 15px/1.25 var(--font-text);
  color: var(--ink);
}
.row__go:hover .row__name {
  text-decoration: underline;
  text-decoration-thickness: 2px;
  text-underline-offset: 3px;
}
.is-seen .row__name {
  color: var(--muted);
}
.row__dot {
  flex: none;
  width: 10px;
  height: 10px;
  border: 2px solid var(--line);
}
.row__name {
  flex: 1;
  min-width: 0;
}
.row__year {
  flex: none;
  font-weight: 700;
  font-size: 14px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
</style>
