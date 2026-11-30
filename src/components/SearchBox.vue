<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { KIND_LABEL, searchTitles, universeById } from '../lib/graph'
import { seen } from '../lib/store'

const emit = defineEmits<{ pick: [id: string] }>()

const query = ref('')
const open = ref(false)
const active = ref(0)
const input = ref<HTMLInputElement | null>(null)

const results = computed(() => searchTitles(query.value, 8))
watch(results, () => (active.value = 0))

function pick(id: string) {
  emit('pick', id)
  query.value = ''
  open.value = false
  input.value?.blur()
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    open.value = true
    active.value = Math.min(active.value + 1, results.value.length - 1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    active.value = Math.max(active.value - 1, 0)
  } else if (e.key === 'Enter') {
    const r = results.value[active.value]
    if (r) pick(r.id)
  } else if (e.key === 'Escape') {
    open.value = false
  }
}

function onBlur() {
  // Deja terminar el clic en una opción antes de cerrar.
  window.setTimeout(() => (open.value = false), 120)
}

defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div class="search">
    <svg class="search__icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" />
    </svg>
    <input
      ref="input"
      v-model="query"
      class="search__input"
      type="search"
      placeholder="Busca un título…"
      role="combobox"
      aria-label="Buscar título"
      aria-autocomplete="list"
      aria-controls="search-results"
      :aria-expanded="open && results.length > 0"
      :aria-activedescendant="open && results.length ? `sr-${active}` : undefined"
      autocomplete="off"
      spellcheck="false"
      @focus="open = true"
      @input="open = true"
      @keydown="onKey"
      @blur="onBlur"
    />
    <ul v-if="open && query.trim()" id="search-results" class="search__list" role="listbox">
      <li
        v-for="(r, i) in results"
        :id="`sr-${i}`"
        :key="r.id"
        role="option"
        class="search__opt"
        :class="{ 'is-active': i === active }"
        :aria-selected="i === active"
        @mousedown.prevent="pick(r.id)"
        @mousemove="active = i"
      >
        <span class="search__dot" :style="{ background: universeById.get(r.universe)!.color }" />
        <span class="search__name">{{ r.title }}</span>
        <span class="search__meta">{{ r.year }} {{ KIND_LABEL[r.kind] }}</span>
        <span v-if="seen.has(r.id)" class="search__seen" aria-label="vista">✓</span>
      </li>
      <li v-if="!results.length" class="search__empty">Sin resultados para “{{ query.trim() }}”.</li>
    </ul>
  </div>
</template>

<style scoped>
.search {
  position: relative;
  flex: 1;
  min-width: 0;
  max-width: 420px;
}
.search__icon {
  position: absolute;
  left: 12px;
  top: 50%;
  width: 20px;
  height: 20px;
  transform: translateY(-50%);
  fill: none;
  stroke: var(--ink);
  stroke-width: 2.4;
  stroke-linecap: round;
  pointer-events: none;
}
.search__input {
  width: 100%;
  height: 44px;
  box-sizing: border-box;
  padding: 0 12px 0 40px;
  border: 2.5px solid var(--line);
  border-radius: 3px;
  background: var(--paper);
  color: var(--ink);
  font: 500 16px var(--font-text);
  box-shadow: 3px 3px 0 var(--shadow);
}
.search__input:focus {
  outline: 3px solid var(--focus);
  outline-offset: 1px;
}
.search__list {
  position: absolute;
  z-index: 50;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  margin: 0;
  padding: 4px;
  list-style: none;
  background: var(--paper);
  border: 2.5px solid var(--line);
  box-shadow: 5px 5px 0 var(--shadow);
  max-height: min(60vh, 420px);
  overflow: auto;
}
.search__opt {
  display: grid;
  grid-template-columns: 12px 1fr auto auto;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 6px 10px;
  cursor: pointer;
  font: 500 15px/1.2 var(--font-text);
}
.search__opt.is-active {
  background: var(--yellow);
  color: #000;
}
.search__dot {
  width: 12px;
  height: 12px;
  border: 2px solid var(--line);
  box-sizing: border-box;
}
.search__meta {
  font-size: 13px;
  color: var(--muted);
  white-space: nowrap;
}
.is-active .search__meta {
  color: #333;
}
.search__seen {
  font-weight: 700;
  color: var(--red);
}
.search__empty {
  padding: 12px;
  color: var(--muted);
  font: 500 15px var(--font-text);
}
</style>
