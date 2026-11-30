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

El resultado queda en `dist/`. Es un sitio estático sin backend: puedes subir esa carpeta a GitHub Pages, Netlify, Cloudflare Pages o cualquier servidor de archivos. Como `vite.config.ts` usa `base: './'`, funciona también desde una subcarpeta. Para probar el build en local:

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
- **Exportar / Importar JSON**: para pasar tu progreso entre dispositivos. El progreso se guarda en `localStorage` del navegador.
- **Borrar progreso**: pide confirmación dentro de la página.

Estados de un nodo: **visto** (relleno oscuro con check rojo), **listo para ver** (borde amarillo: ya viste todos sus requisitos; los títulos sin requisitos siempre están listos), **bloqueado** (normal) y **próximamente** (borde punteado con trama).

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
  components/      nodo, zona, panel de detalle, filtros, buscador y diálogo
scripts/
  validate.mjs     validación del catálogo
```

Stack: Vue 3, Vite, TypeScript, Vue Flow (`@vue-flow/core`, `minimap`, `controls`, `background`) y elkjs. Tipografías Anton y Barlow servidas localmente con Fontsource.
