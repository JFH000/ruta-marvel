<script setup lang="ts">
import { ref } from 'vue'
import { KINDS, KIND_LABEL, universes } from '../lib/graph'
import { filters, progress, setAllUniverses, toggleKind, toggleUniverse } from '../lib/store'
import { authReady, user } from '../lib/session'

const emit = defineEmits<{ export: []; import: [file: File]; reset: []; account: [] }>()
const fileInput = ref<HTMLInputElement | null>(null)

function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) emit('import', file)
  input.value = ''
}

const pct = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 0)
</script>

<template>
  <div class="filters">
    <section class="sec">
      <div class="sec__head">
        <h2>Universos</h2>
        <button
          type="button"
          class="link"
          @click="setAllUniverses(filters.universes.size !== universes.length)"
        >
          {{ filters.universes.size === universes.length ? 'Ninguno' : 'Todos' }}
        </button>
      </div>
      <ul class="unis">
        <li v-for="u in universes" :key="u.id">
          <button
            type="button"
            class="uni"
            :class="{ 'is-off': !filters.universes.has(u.id) }"
            :aria-pressed="filters.universes.has(u.id)"
            :style="{ '--u': u.color, '--u-text': u.text }"
            @click="toggleUniverse(u.id)"
          >
            <span class="uni__top">
              <span class="uni__swatch" aria-hidden="true" />
              <span class="uni__name">{{ u.name }}</span>
              <span class="uni__count">{{ progress.perUniverse.get(u.id)!.done }}/{{ progress.perUniverse.get(u.id)!.total }}</span>
            </span>
            <span class="uni__bar" aria-hidden="true">
              <span :style="{ width: `${pct(progress.perUniverse.get(u.id)!.done, progress.perUniverse.get(u.id)!.total)}%` }" />
            </span>
          </button>
        </li>
      </ul>
    </section>

    <section class="sec">
      <h2>Tipo</h2>
      <div class="chips">
        <button
          v-for="k in KINDS"
          :key="k"
          type="button"
          class="chip"
          :aria-pressed="filters.kinds.has(k)"
          @click="toggleKind(k)"
        >
          {{ KIND_LABEL[k] }}
        </button>
      </div>
      <label class="switch">
        <input v-model="filters.hideSeen" type="checkbox" />
        <span class="switch__track" aria-hidden="true"><span /></span>
        Ocultar lo ya visto
      </label>
    </section>

    <section class="sec">
      <h2>Cómo leer el grafo</h2>
      <ul class="legend">
        <li><span class="sw sw--seen" />Vista</li>
        <li><span class="sw sw--ready" />Lista para ver: ya viste todos sus requisitos</li>
        <li><span class="sw sw--blocked" />Bloqueada: le faltan requisitos</li>
        <li><span class="sw sw--soon" />Próximamente</li>
        <li><span class="ln ln--red" />Ruta de requisitos del título elegido</li>
        <li><span class="ln ln--blue" />Lo que desbloquea</li>
      </ul>
      <p class="hint">Una flecha A → B significa que A es necesaria para entender B.</p>
    </section>

    <section class="sec">
      <h2>Tu progreso</h2>
      <template v-if="user">
        <p class="hint">
          Se guarda en tu cuenta (<strong class="hint__email">{{ user.email }}</strong>): lo ves en cualquier
          dispositivo donde entres.
        </p>
        <button type="button" class="btn btn--ghost account-btn" @click="emit('account')">Tu cuenta</button>
      </template>
      <template v-else>
        <p class="hint">
          Se guarda solo en este navegador. Entra o crea una cuenta para guardarlo en la nube y verlo en otros
          dispositivos.
        </p>
        <button type="button" class="btn btn--ink account-btn" :disabled="!authReady" @click="emit('account')">
          Entrar o crear cuenta
        </button>
      </template>
      <div class="actions">
        <button type="button" class="btn btn--ghost" @click="emit('export')">Exportar JSON</button>
        <button type="button" class="btn btn--ghost" @click="fileInput?.click()">Importar JSON</button>
        <input ref="fileInput" type="file" accept="application/json,.json" hidden @change="onFile" />
        <button type="button" class="btn btn--danger" @click="emit('reset')">Borrar progreso</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  flex-direction: column;
  gap: 26px;
  padding: 20px 18px 28px;
}
.sec h2 {
  margin: 0 0 10px;
  font: 400 20px/1 var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.02em;
}
.sec__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.link {
  all: unset;
  cursor: pointer;
  font: 600 14px var(--font-text);
  text-decoration: underline;
  text-underline-offset: 3px;
  padding: 10px 2px;
}
.link:focus-visible {
  outline: 3px solid var(--focus);
}

.unis {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.uni {
  all: unset;
  box-sizing: border-box;
  width: 100%;
  min-height: 48px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border: 2.5px solid var(--line);
  background: var(--paper);
  box-shadow: 3px 3px 0 var(--shadow);
  cursor: pointer;
  transition: opacity 0.15s, transform 0.1s;
}
.uni:active {
  transform: translate(2px, 2px);
  box-shadow: 1px 1px 0 var(--shadow);
}
.uni:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: 2px;
}
.uni.is-off {
  opacity: 0.45;
  box-shadow: none;
  border-style: dashed;
}
.uni__top {
  display: flex;
  align-items: center;
  gap: 9px;
}
.uni__swatch {
  flex: none;
  width: 16px;
  height: 16px;
  background: var(--u);
  border: 2px solid var(--line);
}
.uni.is-off .uni__swatch {
  background: transparent;
}
.uni__name {
  flex: 1;
  font: 600 14.5px/1.2 var(--font-text);
}
.uni__count {
  font: 700 13px var(--font-text);
  font-variant-numeric: tabular-nums;
  color: var(--muted);
}
.uni__bar {
  height: 6px;
  background: var(--track);
}
.uni__bar span {
  display: block;
  height: 100%;
  background: var(--u);
  transition: width 0.3s;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  all: unset;
  box-sizing: border-box;
  min-height: 44px;
  padding: 0 14px;
  display: inline-flex;
  align-items: center;
  border: 2.5px solid var(--line);
  font: 600 15px var(--font-text);
  cursor: pointer;
  background: var(--paper);
}
.chip[aria-pressed='true'] {
  background: var(--ink);
  color: var(--paper);
}
.chip:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: 2px;
}

.switch {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  margin-top: 12px;
  font: 600 15px var(--font-text);
  cursor: pointer;
}
.switch input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
.switch__track {
  position: relative;
  width: 48px;
  height: 26px;
  border: 2.5px solid var(--line);
  border-radius: 20px;
  background: var(--paper);
  transition: background 0.15s;
}
.switch__track span {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: var(--ink);
  transition: transform 0.15s;
}
.switch input:checked + .switch__track {
  background: var(--red);
}
.switch input:checked + .switch__track span {
  transform: translateX(22px);
  background: #fff;
}
.switch input:focus-visible + .switch__track {
  outline: 3px solid var(--focus);
  outline-offset: 2px;
}

.legend {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 9px;
  font: 500 14.5px/1.3 var(--font-text);
}
.legend li {
  display: flex;
  align-items: center;
  gap: 10px;
}
.sw {
  flex: none;
  width: 26px;
  height: 18px;
  border: 2.5px solid var(--line);
  background: var(--node-bg);
  box-sizing: border-box;
}
.sw--seen {
  background: var(--seen-bg);
  border-color: var(--seen-bg);
}
.sw--ready {
  outline: 3px solid var(--yellow);
}
.sw--soon {
  border-style: dashed;
  background-image: repeating-linear-gradient(-45deg, transparent 0 4px, var(--hatch) 4px 6px);
}
.ln {
  flex: none;
  width: 26px;
  height: 0;
  border-top: 4px dashed;
}
.ln--red {
  color: var(--red);
}
.ln--blue {
  color: var(--blue);
}
.hint {
  margin: 10px 0 0;
  font: 400 14px/1.45 var(--font-text);
  color: var(--muted);
}
.hint__email {
  color: var(--ink);
  font-weight: 600;
  overflow-wrap: anywhere;
}
.account-btn {
  width: 100%;
  margin-top: 12px;
}
.actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}
</style>
