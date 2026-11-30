<script setup lang="ts">
import type { Zone } from '../types'

defineOptions({ inheritAttrs: false })
defineProps<{ data: Zone }>()
</script>

<template>
  <div class="zone" :style="{ width: `${data.width}px`, height: `${data.height}px` }">
    <div class="zone__head">
      <h2 class="zone__title">Independientes</h2>
      <p class="zone__sub">{{ data.count }} títulos sin requisitos ni dependientes: se ven en cualquier orden.</p>
    </div>
    <span
      v-for="l in data.labels"
      :key="l.text"
      class="zone__label"
      :style="{ left: `${l.x}px`, top: `${l.y}px`, '--u': l.color }"
    >{{ l.text }}</span>
  </div>
</template>

<style scoped>
.zone {
  position: relative;
  border: 3px dashed var(--line);
  border-radius: 6px;
  background-color: var(--zone-bg);
  background-image: radial-gradient(var(--dot-strong) 1.3px, transparent 1.6px);
  background-size: 14px 14px;
  pointer-events: none;
}
.zone__head {
  position: absolute;
  left: 36px;
  top: 24px;
  right: 36px;
}
.zone__title {
  margin: 0;
  font: 400 40px/1 var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.01em;
  color: var(--ink);
}
.zone__sub {
  margin: 6px 0 0;
  font: 500 16px/1.3 var(--font-text);
  color: var(--muted);
}
.zone__label {
  position: absolute;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font: 700 15px/1 var(--font-text);
  color: var(--ink);
  background: var(--paper);
  padding: 4px 10px 4px 6px;
  border: 2px solid var(--line);
}
.zone__label::before {
  content: '';
  width: 14px;
  height: 14px;
  background: var(--u);
  border: 2px solid var(--line);
}
</style>
