<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { AppwriteException } from 'appwrite'
import { login, logout, register, syncState, user } from '../lib/session'
import type { SyncState } from '../lib/session'
import { progress, showToast } from '../lib/store'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)
const emailInput = ref<HTMLInputElement | null>(null)
const closeBtn = ref<HTMLButtonElement | null>(null)
const mode = ref<'login' | 'register'>('login')
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const busy = ref(false)
const error = ref('')

const SYNC_TEXT: Record<SyncState, string> = {
  loading: 'Cargando tu progreso…',
  saving: 'Guardando…',
  saved: 'Todo guardado en tu cuenta',
  offline: 'Sin conexión: se guardará cuando vuelva la red',
  error: 'No se pudo guardar; se reintentará en unos segundos',
}

const titulos = (n: number) => `${n} ${n === 1 ? 'título' : 'títulos'}`

watch(
  () => props.open,
  async (open) => {
    const d = dialog.value
    if (!d) return
    if (open && !d.open) {
      error.value = ''
      password.value = ''
      showPassword.value = false
      d.showModal()
      await nextTick()
      if (user.value) closeBtn.value?.focus()
      else emailInput.value?.focus()
    } else if (!open && d.open) d.close()
  },
)

function setMode(m: 'login' | 'register') {
  mode.value = m
  error.value = ''
}

function messageFor(e: unknown): string {
  if (!(e instanceof AppwriteException) || e.code === 0)
    return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.'
  switch (e.type) {
    case 'user_invalid_credentials':
      return 'El email o la contraseña no son correctos.'
    case 'user_already_exists':
    case 'user_email_already_exists':
      return 'Ya hay una cuenta con ese email. Entra con tu contraseña.'
    case 'user_blocked':
      return 'Esta cuenta está bloqueada.'
    case 'general_rate_limit_exceeded':
      return 'Demasiados intentos seguidos. Espera un momento y vuelve a probar.'
    case 'password_personal_data':
      return 'La contraseña no puede contener tu email ni otros datos de tu cuenta.'
    case 'password_recently_used':
      return 'Usaste esa contraseña hace poco. Elige otra.'
  }
  if (e.code === 400 && /password/i.test(e.message)) return 'La contraseña debe tener entre 8 y 256 caracteres.'
  if (e.code === 400 && /email/i.test(e.message)) return 'Ese email no es válido.'
  return e.message
}

async function submit() {
  if (busy.value) return
  error.value = ''
  busy.value = true
  const creating = mode.value === 'register'
  try {
    const mail = email.value.trim()
    const added = creating ? await register(mail, password.value) : await login(mail, password.value)
    password.value = ''
    emit('close')
    const head = creating ? 'Creaste tu cuenta.' : `Entraste como ${user.value?.email ?? mail}.`
    showToast(added ? `${head} Sumamos ${titulos(added)} de este navegador a tu cuenta.` : head)
  } catch (e) {
    error.value = messageFor(e)
  } finally {
    busy.value = false
  }
}

async function doLogout() {
  if (busy.value) return
  error.value = ''
  busy.value = true
  try {
    if (await logout()) {
      emit('close')
      showToast('Cerraste sesión. Tu progreso sigue guardado en tu cuenta.')
    } else error.value = 'No se pudo guardar tu progreso en la nube antes de salir. Revisa tu conexión e inténtalo de nuevo.'
  } finally {
    busy.value = false
  }
}

function onBackdrop(e: MouseEvent) {
  if (e.target === dialog.value && !busy.value) emit('close')
}
</script>

<template>
  <dialog ref="dialog" class="auth" aria-labelledby="auth-title" @cancel.prevent="!busy && emit('close')" @click="onBackdrop">
    <div class="auth__in">
      <template v-if="user">
        <h2 id="auth-title">Tu cuenta</h2>
        <p class="auth__who">
          Sesión iniciada como <strong>{{ user.email }}</strong>
        </p>
        <p class="auth__sync" :class="`is-${syncState}`" role="status">
          <span class="auth__dot" aria-hidden="true" />{{ SYNC_TEXT[syncState] }}
        </p>
        <p class="auth__hint">
          Tu progreso ({{ progress.done }} de {{ progress.total }} vistos) se guarda en la nube, así que puedes
          seguir desde cualquier dispositivo. La sesión sigue abierta aunque cierres el navegador. Al cerrarla, este navegador deja de
          mostrar tu progreso.
        </p>
        <p v-if="error" class="auth__error" role="alert">{{ error }}</p>
        <div class="auth__actions">
          <button ref="closeBtn" type="button" class="btn btn--ghost" @click="emit('close')">Listo</button>
          <button type="button" class="btn btn--danger" :disabled="busy" @click="doLogout">
            {{ busy ? 'Cerrando…' : 'Cerrar sesión' }}
          </button>
        </div>
      </template>

      <form v-else class="auth__form" @submit.prevent="submit">
        <h2 id="auth-title">{{ mode === 'login' ? 'Entrar' : 'Crear cuenta' }}</h2>
        <div class="auth__tabs">
          <button type="button" :aria-pressed="mode === 'login'" @click="setMode('login')">Ya tengo cuenta</button>
          <button type="button" :aria-pressed="mode === 'register'" @click="setMode('register')">Soy nuevo</button>
        </div>
        <p class="auth__hint">
          Guarda tu progreso en la nube y síguelo desde cualquier dispositivo.
          <template v-if="progress.done">
            Lo que ya marcaste en este navegador ({{ titulos(progress.done) }}) se suma a tu cuenta.
          </template>
        </p>

        <label class="field">
          <span class="field__label">Email</span>
          <input
            ref="emailInput"
            v-model="email"
            type="email"
            name="email"
            autocomplete="email"
            inputmode="email"
            required
            maxlength="320"
          />
        </label>
        <label class="field">
          <span class="field__label">Contraseña</span>
          <span class="field__pw">
            <input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              name="password"
              :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
              required
              minlength="8"
              maxlength="256"
              aria-describedby="pw-note"
            />
            <button
              type="button"
              class="field__toggle"
              :aria-pressed="showPassword"
              @click="showPassword = !showPassword"
            >
              {{ showPassword ? 'Ocultar' : 'Mostrar' }}
            </button>
          </span>
          <span id="pw-note" class="field__note">Mínimo 8 caracteres.</span>
        </label>

        <p v-if="error" class="auth__error" role="alert">{{ error }}</p>
        <div class="auth__actions">
          <button type="button" class="btn btn--ghost" :disabled="busy" @click="emit('close')">Cancelar</button>
          <button type="submit" class="btn btn--red" :disabled="busy">
            {{ busy ? 'Un momento…' : mode === 'login' ? 'Entrar' : 'Crear cuenta' }}
          </button>
        </div>
      </form>
    </div>
  </dialog>
</template>

<style scoped>
.auth {
  width: min(440px, calc(100vw - 32px));
  max-height: calc(100dvh - 32px);
  box-sizing: border-box;
  padding: 0;
  border: 3px solid var(--line);
  background: var(--paper);
  color: var(--ink);
  box-shadow: 9px 9px 0 var(--red);
}
.auth::backdrop {
  background: rgba(0, 0, 0, 0.55);
}
.auth__in {
  padding: 26px 24px 22px;
}
.auth h2 {
  margin: 0;
  font: 400 30px/1.05 var(--font-display);
  text-transform: uppercase;
}
.auth__form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.auth__tabs {
  display: flex;
  border: 2.5px solid var(--line);
  box-shadow: 3px 3px 0 var(--shadow);
}
.auth__tabs button {
  all: unset;
  flex: 1;
  min-height: 40px;
  text-align: center;
  font: 700 15px/40px var(--font-text);
  cursor: pointer;
  background: var(--paper);
  color: var(--ink);
}
.auth__tabs button + button {
  border-left: 2.5px solid var(--line);
}
.auth__tabs button[aria-pressed='true'] {
  background: var(--ink);
  color: var(--paper);
}
.auth__tabs button:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: -5px;
}
.auth__hint,
.auth__who {
  margin: 0;
  font: 400 15.5px/1.45 var(--font-text);
}
.auth__who {
  margin-top: 12px;
  overflow-wrap: anywhere;
}
.auth__hint {
  color: var(--muted);
}
.auth__who + .auth__sync + .auth__hint {
  margin-top: 12px;
}
.auth__sync {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 10px 0 0;
  font: 600 14.5px var(--font-text);
}
.auth__dot {
  flex: none;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 2px solid var(--line);
  background: #1db954;
}
.is-loading .auth__dot,
.is-saving .auth__dot {
  background: var(--yellow);
}
.is-offline .auth__dot,
.is-error .auth__dot {
  background: var(--red);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field__label {
  font: 700 14px var(--font-text);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.field input {
  all: unset;
  box-sizing: border-box;
  width: 100%;
  min-height: 46px;
  padding: 0 12px;
  border: 2.5px solid var(--line);
  background: var(--node-bg);
  color: var(--ink);
  font: 500 16px var(--font-text);
}
.field input:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: 1px;
}
.field__pw {
  position: relative;
  display: block;
}
.field__pw input {
  padding-right: 84px;
}
.field__toggle {
  all: unset;
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  padding: 0 12px;
  font: 600 14px var(--font-text);
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.field__toggle:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: -4px;
}
.field__note {
  font: 500 13px var(--font-text);
  color: var(--muted);
}
.auth__error {
  margin: 0;
  padding: 10px 12px;
  border: 2.5px solid var(--red);
  color: var(--red);
  font: 600 14.5px/1.4 var(--font-text);
}
.auth__in > .auth__error {
  margin-top: 14px;
}
.auth__actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 8px;
}
.auth__in > .auth__actions {
  margin-top: 22px;
}
</style>
