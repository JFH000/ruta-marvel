# Ruta Marvel

Todas las películas, series, especiales y cortos de superhéroes de Marvel como un grafo dirigido de dependencias, para ir marcando lo que ya viste.

Una flecha **A → B** significa "A es necesaria para entender B". Las columnas van por profundidad: cada título queda en la columna siguiente a la de su requisito más profundo, y *Avengers: Doomsday* (18 de diciembre de 2026) va siempre al final, a la derecha. Los títulos sin requisitos ni dependientes se agrupan aparte, en **Independientes**.

## Requisitos

- Node.js 20.19 o superior (probado con Node 24).

## Correrlo en local

```bash
npm install
npm run dev
```

Abre la URL que muestra Vite (por defecto http://localhost:5173).

## Construirlo como sitio estático

```bash
npm run build
```

El resultado queda en `dist/`. Es un sitio estático (las cuentas las resuelve Appwrite desde el navegador): puedes subir esa carpeta a Vercel, GitHub Pages, Netlify, Cloudflare Pages o cualquier servidor de archivos. Si lo publicas en un dominio nuevo, regístralo antes en Appwrite (ver más abajo). Como `vite.config.ts` usa `base: './'`, funciona también desde una subcarpeta. Para probar el build en local:

```bash
npm run preview
```

## Validar el catálogo

```bash
npm run validate
```

Comprueba que:

- todos los `prereqs` existen,
- no hay ciclos,
- no hay aristas redundantes (el grafo está en reducción transitiva: si A → B → C, no puede existir A → C),
- cada universo tiene su color (y ningún color se repite).

También revisa el esquema de cada título, avisa cuando un título depende de otro estrenado después y muestra cuántos títulos y aristas hay por universo. Si algo falla, termina con código 1.

## Cómo se usa

- **Check grande** de cada nodo: marca o desmarca el título como visto.
- **Clic en un nodo**: resalta en rojo toda su ruta de requisitos (con el trazo animado) y en azul lo que desbloquea, atenúa el resto y abre el panel con la nota, los requisitos directos, la ruta completa con cuántos títulos te faltan y lo que desbloquea. En móvil el panel es un *bottom sheet*.
- **Siguiente para ver**: salta al primer título que aún no viste y cuyos requisitos ya viste, en orden de estreno (respeta los filtros de universo, tipo y el modo Doomsday).
- **Ruta a Doomsday**: muestra solo los ancestros de *Avengers: Doomsday* y recalcula el layout.
- **Filtros**: universos (con su progreso), tipo y "Ocultar lo ya visto". En móvil están en el botón *Filtros*.
- **Buscador**: autocompleta (sin importar tildes ni mayúsculas) y centra el grafo en el título elegido; si estaba oculto por un filtro, ajusta los filtros para mostrarlo.
- **Entrar / Crear cuenta** (opcional): con email y contraseña. Con sesión, el progreso se guarda en la nube y lo ves en cualquier dispositivo. Sin sesión, se guarda solo en `localStorage` del navegador.
- **Exportar / Importar JSON**: copia de seguridad del progreso, o para pasarlo entre dispositivos sin cuenta.
- **Borrar progreso**: pide confirmación dentro de la página.

Estados de un nodo: **visto** (relleno oscuro con check rojo), **listo para ver** (borde amarillo: ya viste todos sus requisitos; los títulos sin requisitos siempre están listos), **bloqueado** (normal) y **próximamente** (borde punteado con trama).

## Cuentas y progreso en la nube (Appwrite)

El login y el progreso usan [Appwrite Cloud](https://appwrite.io), proyecto `ruta-marvel-back` (región Nueva York). La configuración del cliente está en `.env`: son valores públicos (el navegador los necesita), no secretos. Para apuntar a otro proyecto, sobrescríbelos en `.env.local`.

```
VITE_APPWRITE_ENDPOINT=https://nyc.cloud.appwrite.io/v1
VITE_APPWRITE_PROJECT_ID=6b14e0a2002ba0875a77
```

Lo que hay en el proyecto de Appwrite:

- **Auth**: método email + contraseña (mínimo 8 caracteres). No hay verificación de email ni recuperación de contraseña.
- **Plataformas web**: `localhost` y `ruta-marvel.vercel.app`. Appwrite rechaza las peticiones de cualquier otro dominio, así que si publicas en otro sitio, agrégalo en *Overview → Platforms*.
- **Base de datos** `ruta-marvel` (TablesDB), tabla `progress`: una fila por usuario, con ID de fila = ID del usuario y una columna `seen` (lista de IDs de títulos, texto de hasta 64 caracteres). La tabla tiene seguridad por fila: cualquier usuario con sesión puede crear su fila, y solo él puede leerla, cambiarla o borrarla.

Cómo funciona (`src/lib/session.ts`):

- **La sesión persiste al cerrar el navegador.** La guarda el SDK de Appwrite (una cookie y, si el navegador bloquea cookies de terceros, una copia en `localStorage`) y dura 1 año por defecto. Al abrir la página se recupera con `account.get()`. En la consola verás el aviso *"Appwrite is using localStorage for session management"*: es normal mientras el endpoint sea `cloud.appwrite.io` y la app esté en otro dominio. Para quitarlo, configura un dominio propio para la API (por ejemplo `api.tudominio.com`).
- **Sincronización.** El progreso sigue en `localStorage` como caché. Con sesión, cada cambio se sube a Appwrite casi al instante (en ~1 s). Si no hay red, queda marcado como pendiente y se sube cuando vuelve la conexión o al volver a abrir la página. Al volver a la pestaña, se trae lo que marcaste en otro dispositivo.
- **Al entrar**, lo que habías marcado sin cuenta en ese navegador se suma a lo que ya tenía la cuenta.
- **Al salir**, se sube lo pendiente y se borra la copia local: el progreso queda en la cuenta.
- *Borrar progreso* e *Importar JSON* también cambian el progreso de la cuenta si hay sesión.

## Datos

- `src/data/titles.json`: el catálogo, en orden de estreno. Cada entrada sigue este esquema:

  ```ts
  { id, title, year, kind: "movie" | "series" | "special" | "short", universe, prereqs: string[], note?, upcoming? }
  ```

- `src/data/universes.json`: los universos con su color (`color`) y el color de texto que va encima (`text`).

Criterios del catálogo:

- Solo se ponen los requisitos **directos** más importantes. Lo que es contexto opcional va en `note`, no como arista.
- Los requisitos de *Avengers: Doomsday* salen del reparto anunciado y de los avances, y están marcados en su nota como provisionales.
- *Avengers: Secret Wars* (2027) no está en el grafo para que *Doomsday* sea el nodo final.
- No se incluyen documentales (*Assembled*, *Marvel's 616*…) ni los *motion comics*.

Si añades o cambias títulos, corre `npm run validate` antes de construir.

## Estructura

```
src/
  data/            catálogo y universos
  lib/graph.ts     índices, ancestros, profundidad de columnas y búsqueda
  lib/layout.ts    layout con elkjs (layered, de izquierda a derecha) y zona de independientes
  lib/store.ts     progreso (localStorage), filtros, selección y estados
  lib/appwrite.ts  cliente de Appwrite e IDs de la base y la tabla
  lib/session.ts   sesión (login, registro, logout) y sincronización del progreso con Appwrite
  components/      nodo, zona, panel de detalle, filtros, buscador, diálogos de confirmación y de cuenta
scripts/
  validate.mjs     validación del catálogo
```

Stack: Vue 3, Vite, TypeScript, Vue Flow (`@vue-flow/core`, `minimap`, `controls`, `background`), elkjs y el SDK web de Appwrite (`appwrite`). Tipografías Anton y Barlow servidas localmente con Fontsource.
