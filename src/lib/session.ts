import { ref, watch } from 'vue'
import { AppwriteException, ID, Permission, Role } from 'appwrite'
import type { Models } from 'appwrite'
import { DATABASE_ID, PROGRESS_TABLE_ID, account, tablesDB } from './appwrite'
import { byRelease, titleById } from './graph'
import { replaceSeen, seen, showToast } from './store'

/*
 * Sesión de Appwrite y sincronización del progreso.
 *
 * - La sesión la guarda el SDK de Appwrite: una cookie y, si el navegador bloquea cookies de terceros,
 *   una copia en localStorage (`cookieFallback`). Dura lo que diga el proyecto (1 año por defecto), así que
 *   sobrevive a cerrar el navegador. Al cargar la página basta con `account.get()` para recuperarla.
 * - `seen` (store.ts) sigue siendo lo que pinta la interfaz y su caché en localStorage. Con sesión, cada
 *   cambio se sube a la fila del usuario en la tabla `progress` tras un pequeño retardo.
 * - META_KEY recuerda de qué cuenta es la copia local y si tiene cambios sin subir (por ejemplo, si se cerró
 *   la pestaña o no había red), para no pisarlos con lo que hay en la nube al volver.
 */

const META_KEY = 'ruta-marvel:cuenta:v1'
const SAVE_DELAY = 800
const RETRY_DELAY = 15_000
const REFRESH_EVERY = 30_000

interface Meta {
  userId: string
  email: string
  pending: boolean
}

type ProgressRow = Models.Row & { seen?: string[] }

export interface SessionUser {
  id: string
  email: string
}

export type SyncState = 'loading' | 'saving' | 'saved' | 'offline' | 'error'

/** Usuario con sesión, o null. */
export const user = ref<SessionUser | null>(null)
/** false mientras se comprueba si hay una sesión guardada. */
export const authReady = ref(false)
export const syncState = ref<SyncState>('saved')

/** Último progreso confirmado en la nube; null mientras no se ha podido leer. */
let cloud: Set<string> | null = null
let saveTimer: number | undefined
let retryTimer: number | undefined
let lastPull = 0

// ------------------------------------------------------------------ utilidades
const sameSet = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x))
/** El SDK lanza AppwriteException si el servidor respondió; cualquier otra cosa es un fallo de red. */
const isNetworkError = (e: unknown) => !(e instanceof AppwriteException) || e.code === 0
const isUnauthorized = (e: unknown) => e instanceof AppwriteException && e.code === 401
const toUser = (u: Models.User<Models.Preferences>): SessionUser => ({ id: u.$id, email: u.email })

function readMeta(): Meta | null {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) ?? 'null')
    return m && typeof m.userId === 'string' ? { userId: m.userId, email: String(m.email ?? ''), pending: !!m.pending } : null
  } catch {
    return null
  }
}

function writeMeta(m: Meta | null) {
  try {
    if (m) localStorage.setItem(META_KEY, JSON.stringify(m))
    else localStorage.removeItem(META_KEY)
  } catch {
    /* almacenamiento bloqueado: se pierde solo la marca de cambios pendientes */
  }
}

function setPending(pending: boolean) {
  const u = user.value
  if (u) writeMeta({ userId: u.id, email: u.email, pending })
}

// ---------------------------------------------------------------------- nube
async function fetchCloud(userId: string): Promise<Set<string>> {
  try {
    const row = await tablesDB.getRow<ProgressRow>({ databaseId: DATABASE_ID, tableId: PROGRESS_TABLE_ID, rowId: userId })
    const ids = Array.isArray(row.seen) ? row.seen : []
    return new Set(ids.filter((id): id is string => typeof id === 'string' && titleById.has(id)))
  } catch (e) {
    if (e instanceof AppwriteException && e.code === 404) return new Set() // aún no tiene fila
    throw e
  }
}

async function pushCloud(userId: string, ids: Set<string>) {
  const me = Role.user(userId)
  await tablesDB.upsertRow<ProgressRow>({
    databaseId: DATABASE_ID,
    tableId: PROGRESS_TABLE_ID,
    rowId: userId,
    data: { seen: [...ids].sort(byRelease) },
    permissions: [Permission.read(me), Permission.update(me), Permission.delete(me)],
  })
}

/** Registra el fallo y programa un reintento. Si la sesión ya no vale, la cierra. */
function failed(e: unknown): false {
  if (isUnauthorized(e)) {
    sessionLost()
    return false
  }
  console.warn('[ruta-marvel] No se pudo sincronizar el progreso con Appwrite', e)
  syncState.value = isNetworkError(e) ? 'offline' : 'error'
  window.clearTimeout(retryTimer)
  retryTimer = window.setTimeout(() => void resync(), RETRY_DELAY)
  return false
}

// ----------------------------------------------------------------- guardado
let chain: Promise<boolean> = Promise.resolve(true)

/** Sube ya el progreso local si difiere de la nube. Devuelve false si no se pudo. Las subidas van en fila. */
export function flush(): Promise<boolean> {
  window.clearTimeout(saveTimer)
  chain = chain.then(saveNow, saveNow)
  return chain
}

function scheduleSave() {
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => void flush(), SAVE_DELAY)
}

async function saveNow(): Promise<boolean> {
  const u = user.value
  if (!u) return true
  if (!cloud) return false // todavía no se pudo leer la nube (cargando o sin red)
  const snapshot = new Set(seen.value)
  if (sameSet(snapshot, cloud)) {
    setPending(false)
    syncState.value = 'saved'
    return true
  }
  syncState.value = 'saving'
  try {
    await pushCloud(u.id, snapshot)
  } catch (e) {
    return failed(e)
  }
  if (user.value?.id !== u.id) return true
  cloud = snapshot
  lastPull = Date.now()
  if (sameSet(seen.value, snapshot)) {
    setPending(false)
    syncState.value = 'saved'
  } else scheduleSave()
  return true
}

watch(seen, (s) => {
  if (!user.value) return
  if (cloud && sameSet(s, cloud)) {
    setPending(false)
    return
  }
  setPending(true)
  if (cloud) scheduleSave()
})

// ------------------------------------------------------------------- sesión
/**
 * Junta el progreso local con el de la cuenta recién recuperada o iniciada.
 * - Copia local de esta misma cuenta: manda la nube, salvo que haya cambios locales sin subir.
 * - Progreso sin cuenta (marcado antes de entrar): se suma al de la cuenta.
 * - Copia de otra cuenta: se descarta.
 * Devuelve cuántos títulos de este navegador se sumaron a la cuenta.
 */
async function adopt(u: SessionUser, metaBefore: Meta | null, localBefore: Set<string>): Promise<number> {
  syncState.value = 'loading'
  let remote: Set<string>
  try {
    remote = await fetchCloud(u.id)
  } catch (e) {
    failed(e)
    return 0
  }
  if (user.value?.id !== u.id) return 0
  const local = new Set(seen.value)
  const editedMeanwhile = !sameSet(localBefore, local)
  let next: Set<string>
  if (metaBefore?.userId === u.id) next = metaBefore.pending || editedMeanwhile ? local : remote
  else if (metaBefore) next = remote
  else next = new Set([...remote, ...local])

  cloud = remote
  lastPull = Date.now()
  syncState.value = 'saved'
  replaceSeen(next)
  if (sameSet(next, remote)) setPending(false)
  else {
    setPending(true)
    await flush()
  }
  return metaBefore ? 0 : next.size - remote.size
}

/** Cierra la sesión en este navegador. Sin `keepLocal`, borra la copia local del progreso. */
function endLocalSession(keepLocal: boolean) {
  window.clearTimeout(saveTimer)
  window.clearTimeout(retryTimer)
  user.value = null
  cloud = null
  writeMeta(null)
  syncState.value = 'saved'
  if (!keepLocal) replaceSeen([])
}

/** La sesión caducó o se cerró desde otro sitio. Si había cambios sin subir, se quedan en el navegador. */
function sessionLost() {
  endLocalSession(readMeta()?.pending ?? false)
  showToast('Tu sesión se cerró. Entra de nuevo para seguir guardando tu progreso en la nube.')
}

/** Recupera la sesión guardada, si la hay, y carga el progreso de la cuenta. */
async function restore() {
  const meta = readMeta()
  const localBefore = new Set(seen.value)
  try {
    const u = toUser(await account.get())
    user.value = u
    authReady.value = true
    await adopt(u, meta, localBefore)
  } catch (e) {
    authReady.value = true
    if (!meta) return
    if (isNetworkError(e)) {
      // Sin red: se sigue como la última cuenta, lo que se marque queda pendiente y se reintenta luego.
      user.value = { id: meta.userId, email: meta.email }
      failed(e)
    } else sessionLost()
  }
}

/** Reintento tras un fallo: si no se llegó a leer la nube se recupera la sesión; si no, se sube lo pendiente. */
async function resync() {
  if (!user.value) return
  if (!cloud) await restore()
  else await flush()
}

/** Al volver a la pestaña, trae lo que se haya marcado en otro dispositivo (si aquí no hay cambios sin subir). */
async function refresh() {
  const u = user.value
  if (!u || !cloud || readMeta()?.pending || Date.now() - lastPull < REFRESH_EVERY) return
  lastPull = Date.now()
  let remote: Set<string>
  try {
    remote = await fetchCloud(u.id)
  } catch (e) {
    failed(e)
    return
  }
  if (user.value?.id !== u.id || !cloud || !sameSet(seen.value, cloud)) return
  cloud = remote
  syncState.value = 'saved'
  if (!sameSet(remote, seen.value)) replaceSeen(remote)
}

let started = false
export async function initSession() {
  if (started) return
  started = true
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (readMeta()?.pending) void flush()
    } else void refresh()
  })
  window.addEventListener('online', () => void resync())
  await restore()
}

// ------------------------------------------------------------------ acciones
export async function login(email: string, password: string): Promise<number> {
  const meta = readMeta()
  const localBefore = new Set(seen.value)
  try {
    await account.createEmailPasswordSession({ email, password })
  } catch (e) {
    // Ya había una sesión que no se pudo recuperar al cargar (p. ej. sin red): se usa esa.
    if (e instanceof AppwriteException && e.type === 'user_session_already_exists') {
      await restore()
      return 0
    }
    throw e
  }
  const u = toUser(await account.get())
  user.value = u
  return adopt(u, meta, localBefore)
}

export async function register(email: string, password: string): Promise<number> {
  await account.create({ userId: ID.unique(), email, password })
  return login(email, password)
}

/** Sube lo pendiente y cierra la sesión. Devuelve false si no se pudo guardar antes de salir. */
export async function logout(): Promise<boolean> {
  if (!user.value) return true
  if (!(await flush()) && user.value) return false
  if (user.value) {
    try {
      await account.deleteSession({ sessionId: 'current' })
    } catch (e) {
      if (!isUnauthorized(e)) return false // sin red: la sesión sigue abierta
    }
  }
  endLocalSession(false)
  return true
}
