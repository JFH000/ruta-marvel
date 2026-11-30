<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{ open: boolean; title: string; confirmLabel: string }>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()
const dialog = ref<HTMLDialogElement | null>(null)
const cancelBtn = ref<HTMLButtonElement | null>(null)

watch(
  () => props.open,
  (open) => {
    const d = dialog.value
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      cancelBtn.value?.focus()
    } else if (!open && d.open) d.close()
  },
)

function onBackdrop(e: MouseEvent) {
  if (e.target === dialog.value) emit('cancel')
}
</script>

<template>
  <dialog
    ref="dialog"
    class="confirm"
    aria-labelledby="confirm-title"
    @cancel.prevent="emit('cancel')"
    @click="onBackdrop"
  >
    <h2 id="confirm-title">{{ title }}</h2>
    <div class="confirm__body"><slot /></div>
    <div class="confirm__actions">
      <button ref="cancelBtn" type="button" class="btn btn--ghost" @click="emit('cancel')">Cancelar</button>
      <button type="button" class="btn btn--danger" @click="emit('confirm')">{{ confirmLabel }}</button>
    </div>
  </dialog>
</template>

<style scoped>
.confirm {
  width: min(440px, calc(100vw - 32px));
  box-sizing: border-box;
  padding: 26px 24px 22px;
  border: 3px solid var(--line);
  background: var(--paper);
  color: var(--ink);
  box-shadow: 9px 9px 0 var(--red);
}
.confirm::backdrop {
  background: rgba(0, 0, 0, 0.55);
}
.confirm h2 {
  margin: 0;
  font: 400 30px/1.05 var(--font-display);
  text-transform: uppercase;
}
.confirm__body {
  margin-top: 12px;
  font: 400 16px/1.5 var(--font-text);
}
.confirm__actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 22px;
}
</style>
