import { Account, Client, TablesDB } from 'appwrite'

export const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID)

export const account = new Account(client)
export const tablesDB = new TablesDB(client)

/**
 * Base y tabla del proyecto en Appwrite. La tabla `progress` tiene una fila por usuario (ID de fila = ID del
 * usuario) con la columna `seen` (lista de IDs de títulos). Tiene seguridad por fila: cualquier usuario con
 * sesión puede crear su fila y solo él puede leerla, cambiarla o borrarla.
 */
export const DATABASE_ID = 'ruta-marvel'
export const PROGRESS_TABLE_ID = 'progress'
