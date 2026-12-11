# Design Document

## Overview

Esta feature (`partida-trazado`) reescribe el gesto de trazado en vivo del Modo_Partida para acercarlo a Mini Metro, SIN tocar el modelo matemático ni el Modo_Evaluación. Todo el trabajo se concentra en tres archivos de UI:

- `src/ui/useLineDraw.ts`: se amplía el hook para soportar un gesto rico (agarre por Punta/Estación interior/Tramo, encadenado de varias Estaciones en un solo arrastre, enganche tolerante, fantasma de polilínea) que emite `create`/`extend`/`insert` al Game_Loop.
- `src/ui/Board.tsx`: se añaden props ADITIVAS para dibujar el fantasma como polilínea, resaltar la Estación_Candidata y exponer la geometría de Líneas necesaria para el agarre de Tramo. No se altera ninguna capa existente.
- `src/ui/MatchView.tsx`: cablea las props nuevas del hook al Board y activa la animación de confirmación.

El trazado es una capa de interacción PURA: traduce gestos a `LineEdit` y los encola con `queueEdit`. Nunca muta Líneas, nunca valida Avenidas, cupos, Líneas_en_Retirada ni Buses: toda validación es del Core (`editLines`/`step`). El Reloj sigue corriendo durante el gesto y durante la animación de confirmación (edición diferida, no bloqueante).

El grafo del mapa es COMPLETO (ver `core/map.ts`): cualquier par de Estaciones distintas es una Avenida válida. Por eso el trazado nunca puede fallar por adyacencia; el Core solo rechaza por RETIRING, MAX_LINES o BUS_ON_SEGMENT, y la UI reacciona a ese Aviso sin cambiar su propio flujo.

## Decisiones clave

### Decisiones confirmadas por el usuario (fijas en este diseño)

- **D1 — Inserción en Tramo interior estilo Mini Metro.** Al agarrar un **Tramo** entre dos Estaciones consecutivas A—B de una Línea y soltar sobre una Estación nueva X, X se inserta ENTRE A y B: la Línea pasa a A—X—B. Se emite `insert { line, index, station: X }` con `index` = posición de B en `line.stations` (el extremo derecho del Tramo agarrado), de modo que `slice(0, index)` deja A a la izquierda y X queda justo antes de B. Este `index` cumple el contrato del Core (0 < index < n, estrictamente interior) porque el Tramo agarrado es interior.
- **D2 — Agarre por Punta → `extend`.** Si el gesto empieza sobre una Estación que es Punta (head o tail) de una Línea y termina sobre una Estación nueva, se emite `extend { line, station }`.
- **D3 — Agarre sobre Estación suelta → `create`.** Si el gesto empieza sobre una Estación que NO pertenece a ninguna Línea y termina sobre otra Estación, se emite `create { stations: [...] }`.
- **D4 — Encadenado en un solo gesto.** Un arrastre continuo que pasa por Estación tras Estación acumula una secuencia ordenada; al soltar se emite UN solo `LineEdit` que recorre todas las Estaciones enganchadas (ver D7).
- **D5 — Orden de ejecución global.** Esta spec va DESPUÉS de `partida-ajustes` (que baja `MAX_LINES` a 10). Por tanto este diseño **no cambia `MAX_LINES`**: el trazado solo emite `LineEdit` y delega el cupo íntegramente al Core.

### Decisiones de diseño derivadas

- **D6 — Agarre de Tramo con hitboxes aditivas, no por estación.** El Board hoy solo reporta `stationId` en `pointerdown`. Para distinguir el agarre de un Tramo del agarre de una Estación sin romper nada, el Board añade una capa `data-layer="line-hit"` de segmentos transparentes y anchos (hitboxes) por cada Tramo de cada Línea, que emiten un nuevo callback `onLineSegmentPointerDown(grab, e)` con `{ lineId, index, a, b }`. El agarre de Estación sigue por `onStationPointerDown`. Un `pointerdown` sobre una Estación tiene prioridad sobre el de Tramo (la capa de Estaciones va por encima y usa `stopPropagation`), así que agarrar cerca de un vértice agarra el vértice, no el Tramo. Esta capa es puramente aditiva: si no se pasa el callback, no se dibuja.
- **D7 — El encadenado emite UN edit por el origen del gesto.** Es la opción más simple y determinista:
  - Si el origen es una Estación suelta → un único `create { stations: [origen, ...enganchadas] }`. El Core ya acepta `create` con n ≥ 2.
  - Si el origen es una Punta → un único `extend`... pero `extend` añade una sola Estación. Para encadenar desde una Punta se emite una **secuencia de `extend`** (uno por Estación enganchada, en orden). Es determinista: `extend` añade por la Punta adyacente, y como el grafo es completo siempre hay adyacencia; al encadenar, cada `extend` opera sobre la Línea ya extendida por el anterior. MatchView los encola en orden con `queueEdit`.
  - Si el origen es un Tramo/Estación interior → el gesto encadenado se reduce a UN `insert` con la PRIMERA Estación_Candidata enganchada tras el agarre (insertar en medio es una operación de un solo punto; encadenar inserciones múltiples en un solo índice es ambiguo y se deja fuera de alcance). Las Estaciones extra del gesto se ignoran para `insert`.
- **D8 — Enganche tolerante por Radio_de_Enganche.** En cada `pointermove`, el hook calcula la Estación visible más cercana al cursor y, si la distancia ≤ `RADIO_ENGANCHE`, la marca como Estación_Candidata. El Radio se define en coordenadas del MAPA (constante del hook, por defecto 28, ~2.5× el radio visual de Estación de 10). El Board recibe el conjunto de Estaciones visibles para el cálculo vía una prop ya existente (`map` + `stage` o el conjunto revelado); el hook recibe esa lista por parámetro.
- **D9 — Animación con CSS/estado efímero.** La confirmación se anima con una transición SVG (stroke-dashoffset o opacity) de ≤ 400 ms disparada por un estado efímero en MatchView; no se bloquea el loop de rAF.
- **D10 — Solo ratón.** El gesto sigue filtrando `pointerType === 'mouse'`, igual que hoy, para no interferir con desplazar/zoom en táctil.
- **D11 — Alternativa por clic (Req 8).** Hoy NO existe una alternativa de trazado por clic en el Modo_Partida (MatchView no pasa `onStationClick`). Los criterios de Req 8 son condicionales (`WHERE ya existe`); al no existir, no hay nada que conservar y no se añade una nueva. Si en el futuro se añadiera, debería emitir los mismos tipos de `LineEdit`.

## Architecture

```mermaid
flowchart TD
  subgraph UI
    Board["Board.tsx<br/>(presentacional, SVG)"]
    Hook["useLineDraw.ts<br/>(máquina de estados del gesto)"]
    Match["MatchView.tsx<br/>(contenedor del Modo_Partida)"]
  end
  subgraph Core
    GL["useGameLoop<br/>queueEdit"]
    EL["editLines / step<br/>(validación + aplicación)"]
  end

  Board -- "onStationPointerDown / onLineSegmentPointerDown / onBoardPointerMove / onBoardPointerUp" --> Hook
  Hook -- "ghostPolyline / candidateStationId" --> Board
  Hook -- "onEdit(LineEdit)" --> Match
  Match -- "edit = queueEdit" --> GL
  GL -- "próximo step aplica" --> EL
  EL -- "state.lines nuevo" --> Match
  Match -- "lines + animación" --> Board
```

Flujo de un gesto:

1. `pointerdown` sobre una Estación o sobre una hitbox de Tramo → el hook fija el Punto_de_Agarre y arranca la máquina de estados.
2. `pointermove` → el hook actualiza el cursor, recalcula la Estación_Candidata (enganche tolerante) y, si cambia de Estación, la añade a la secuencia encadenada (sin duplicar la última).
3. `pointerup` → el hook resuelve el/los `LineEdit` según el Punto_de_Agarre y la secuencia, los emite por `onEdit`, y limpia el estado del gesto.
4. MatchView encola cada `LineEdit` con `edit`/`queueEdit`; el próximo `step` lo valida y aplica con el Reloj corriendo.
5. Al observar que `state.lines` cambió por el edit, MatchView dispara la animación de confirmación (≤ 400 ms, no bloqueante).

## Components and Interfaces

### `useLineDraw.ts` — firmas nuevas/ampliadas

```ts
// Punto de agarre resuelto en el pointerdown.
type GrabPoint =
  | { kind: 'loose'; station: number }                 // Estación suelta  → create
  | { kind: 'endpoint'; line: number; station: number } // Punta           → extend
  | { kind: 'interior-station'; line: number; station: number; index: number } // Estación interior → insert
  | { kind: 'segment'; line: number; a: number; b: number; index: number }      // Tramo interior   → insert

// Agarre de un Tramo que el Board reporta (coherente con la capa line-hit).
export interface LineSegmentGrab {
  lineId: number
  index: number // posición de `b` en line.stations (extremo derecho del Tramo)
  a: number     // Estación izquierda del Tramo
  b: number     // Estación derecha del Tramo
}

export interface LineDrawHandlers {
  onStationPointerDown: (id: number, e: ReactPointerEvent) => void
  onLineSegmentPointerDown: (grab: LineSegmentGrab, e: ReactPointerEvent) => void // NUEVO, aditivo
  onBoardPointerMove: (p: { x: number; y: number }, e: ReactPointerEvent) => void
  onBoardPointerUp: (hit: { stationId: number | null }, e: ReactPointerEvent) => void
}

// Fantasma: evoluciona de segmento simple a POLILÍNEA (aditivo).
export interface GhostPolyline {
  points: { x: number; y: number }[] // >= 2 puntos: agarre → enganchadas → cursor
}

export interface UseLineDraw {
  ghostPolyline: GhostPolyline | null   // null si no hay gesto
  candidateStationId: number | null     // Estación_Candidata a resaltar, o null
  handlers: LineDrawHandlers
}

// `visibleStations` son las Estaciones enganchables (V_k reveladas). El hook
// las necesita para el enganche tolerante; se pasan por parámetro para que el
// hook siga puro y testeable.
export function useLineDraw(
  map: GameMap,
  lines: readonly Line[],
  visibleStations: readonly { id: number; x: number; y: number }[],
  onEdit: (edit: LineEdit) => void,
): UseLineDraw
```

Notas de implementación:

- **Clasificación del Punto_de_Agarre** (Req 3):
  - `onStationPointerDown(id)`: el hook busca `id` en `lines`. Si no está en ninguna Línea → `loose` (create). Si es head o tail de alguna Línea → `endpoint` (extend). Si es interior de alguna Línea → `interior-station` con `index` = posición de esa Estación; el `insert` usará `index` (insertar justo antes de la Estación agarrada, A—X—agarrada), que es interior estricto porque la Estación agarrada no es Punta. Si una Estación pertenece a varias Líneas, se elige de forma determinista la de menor `line.id`.
  - `onLineSegmentPointerDown(grab)`: produce `segment` directamente con `grab.lineId`, `grab.a`, `grab.b`, `grab.index`.
- **Enganche tolerante** (Req 6): `nearestVisibleStation(cursor, visibleStations)` devuelve la Estación más cercana si su distancia ≤ `RADIO_ENGANCHE`, o null. `candidateStationId` se recalcula en cada move y es lo que el Board resalta; al soltar, el destino se ancla a `candidateStationId` aunque el cursor no esté sobre el centro.
- **Cancelación** (Req 1.3, 2.5, 4.6): si al soltar no hay Estación_Candidata válida, o la secuencia resultante no cumple el mínimo (create/extend: ninguna Estación nueva; insert: ninguna candidata), el gesto se cancela sin emitir nada.

### `Board.tsx` — props ADITIVAS

```ts
interface BoardProps {
  // ...props existentes sin cambios...

  /** Fantasma como polilínea (Req 5.2). Sustituye al ghostSegment en Partida;
   *  se dibuja en data-layer="ghost". Aditivo: si no se pasa, la capa va vacía.
   *  El `ghostSegment` simple del Modo_Evaluación permanece intacto y coexiste. */
  ghostPolyline?: { points: { x: number; y: number }[] } | null

  /** Estación_Candidata a resaltar durante el gesto (Req 6.2). Aditivo: si es
   *  null/ausente, no se resalta nada. Se dibuja un halo propio, distinto del
   *  de highlightStationIds, en data-layer="candidate". */
  candidateStationId?: number | null

  /** Agarre de un Tramo (Req 2). Si se pasa, el Board dibuja hitboxes
   *  transparentes por cada Tramo en data-layer="line-hit" y las conecta a este
   *  callback. Aditivo: si no se pasa, no se dibuja la capa ni cambia nada. */
  onLineSegmentPointerDown?: (grab: LineSegmentGrab, e: ReactPointerEvent) => void

  /** Id de Línea en animación de confirmación (Req 7.1). Aditivo: si se pasa,
   *  el grupo data-line-id correspondiente recibe la clase/atributo que dispara
   *  la transición CSS de aparición (≤400ms). No bloquea el render. */
  confirmingLineId?: number | null
}
```

- La capa `data-layer="ghost"` dibuja un `<polyline>` por `ghostPolyline.points` (fill none, trazo discontinuo gris, igual estética que el ghost actual) cuando `ghostPolyline` viene; si en cambio viene `ghostSegment`, dibuja la línea simple como hoy. Ambas rutas son mutuamente excluyentes y no interfieren.
- `data-layer="candidate"` dibuja un halo (p. ej. círculo con stroke destacado) sobre la Estación_Candidata; visualmente distinto del halo ámbar de `highlightStationIds` para no confundir con el trazo pendiente del Modo_Evaluación.
- `data-layer="line-hit"` se dibuja DEBAJO de `data-layer="stations"` y por encima de `data-layer="lines"`; cada `<line>` es transparente (`stroke="transparent"`, `strokeWidth` ~16) con `data-line-id`/`data-seg-index`, y en `onPointerDown` llama a `onLineSegmentPointerDown` con `stopPropagation`. Solo se generan Tramos cuyos dos extremos sean Estaciones visibles.

### `MatchView.tsx` — cableado

- Llama a `useLineDraw(map, state.lines, visibleStations, edit)`, donde `visibleStations` se deriva de `state.stage` y `revealed` (las ya reveladas), proyectadas a `{id,x,y}` con `map.stations`.
- Pasa al Board: `ghostPolyline`, `candidateStationId`, `onLineSegmentPointerDown` de `handlers`, y `confirmingLineId`.
- **Encolado del encadenado** (D7): cuando el hook emite varios `extend` (origen = Punta), MatchView los encola en orden con `edit`. El `onEdit` del hook puede invocarse una vez por edit en secuencia; MatchView solo reenvía a `queueEdit`.
- **Animación**: MatchView observa cambios en `state.lines` (por id) tras un edit propio; marca el `confirmingLineId` durante ≤ 400 ms con un temporizador que se limpia en el desmontaje. El loop de rAF nunca se pausa.

## Data Models

### Estado del gesto (interno del hook)

```ts
interface DragState {
  grab: GrabPoint                 // Punto_de_Agarre resuelto en el pointerdown
  cursor: { x: number; y: number } // posición actual del cursor (coords del MAPA)
  chain: number[]                  // secuencia ordenada de Estaciones_Candidatas
                                   // enganchadas tras el agarre (sin duplicar la última)
}
```

- `chain` arranca vacío. En cada move, si hay Estación_Candidata `c` y `c` ≠ último de `chain` y (según el origen) `c` no es la Estación de agarre ni pertenece ya a la Línea de destino cuando eso invalidaría el edit, se hace `chain.push(c)`. La regla "no duplicar la última" (Req 4.4) evita repetir cuando el cursor permanece sobre la misma Estación.
- Resolución al soltar:
  - `loose`: `stations = [grab.station, ...chain]`; emitir `create` si `stations.length ≥ 2`.
  - `endpoint`: por cada `s` en `chain` (en orden) emitir `extend { line, station: s }`.
  - `interior-station` / `segment`: tomar `x = chain[0]`; si existe, emitir `insert { line, index, station: x }`.
  - Si no hay nada que emitir → cancelar.

### Polilínea del Fantasma (coords del MAPA)

`ghostPolyline.points` se construye como: `[puntoAgarre, ...centros(chain), cursor]`.
- `puntoAgarre` = centro de la Estación de agarre (loose/endpoint/interior-station) o punto medio del Tramo (segment).
- Para `segment`, los extremos A y B de la Línea permanecen dibujados por la capa `lines`; el fantasma solo muestra el "doblez" hacia la nueva Estación.

## Error Handling

- **Soltar fuera de Estación / sin candidata** (Req 1.3, 2.5, 4.6): el gesto se cancela, no se emite `LineEdit`, se limpia `DragState`, el fantasma y el resalte desaparecen.
- **Soltar sobre Estación que ya pertenece a la Línea** (Req 2.5): para `insert`/`extend`, si la candidata ya está en la Línea de destino, el hook cancela (no tiene sentido insertar/extender con una Estación ya presente).
- **Rechazo del Core** (Req 1.4, 9.4, 10): el hook SIEMPRE emite el `LineEdit` que corresponde al gesto; el Core decide. Si el Core devuelve un `Notice` (RETIRING, MAX_LINES/MAX_LINES_RETIRING, BUS_ON_SEGMENT), las Líneas quedan sin cambios y la partida continúa con el Reloj corriendo. La UI muestra el aviso por el mismo canal de Avisos ya existente (HUD); el trazado no duplica la comprobación de cupo ni de Buses.
- **Cupo máximo** (Req 10): el trazado no conoce `MAX_LINES`; `create` que excede el cupo lo rechaza el Core (tras `partida-ajustes`, 10 líneas). La UI no cambia su flujo.
- **Solo ratón** (D10): `pointerdown` con `pointerType ≠ 'mouse'` se ignora, no arranca gesto.

## Testing Strategy

PBT NO aplica de forma general: esta feature es interacción de UI (gestos de puntero, dibujo SVG, animación), no una función pura con un espacio de entradas amplio. Las pruebas son principalmente **example-based con React Testing Library** (RTL) y simulación de eventos de puntero, más algunas pruebas de **función pura** del hook donde hay una transformación determinista clara.

### Pruebas de la lógica pura del gesto (unitarias / example-based)

La resolución "secuencia de agarre + chain → LineEdit(s)" es determinista y se extrae a funciones puras testeables sin DOM:

- `loose` + chain `[B]` → `create { stations:[A,B] }`. (Req 3.3, 1/4.2)
- `loose` + chain `[B,C,D]` → un único `create { stations:[A,B,C,D] }`. (Req 4.1, 4.2)
- `endpoint` + chain `[B,C]` → `extend {line,B}` seguido de `extend {line,C}` en orden. (Req 1.1, 4.3)
- `segment {a:A,b:B,index:i}` + chain `[X]` → `insert { line, index:i, station:X }`, con `0 < i < n`. (Req 2.1, 2.3, D1)
- `interior-station {station:S,index:i}` + chain `[X]` → `insert { line, index:i, station:X }`. (Req 2.2, 2.3)
- chain con Estación repetida consecutiva no duplica. (Req 4.4)
- chain vacío (ninguna candidata) → ningún edit (cancelación). (Req 1.3, 2.5, 4.6)
- destino ya en la Línea → ningún edit. (Req 2.5)

### Pruebas de enganche tolerante (example-based)

- `nearestVisibleStation`: cursor dentro del Radio engancha la más cercana; fuera del Radio → null; a igual distancia, criterio determinista. (Req 6.1, 6.4)
- Solo se consideran Estaciones visibles de la Etapa. (Req 6.5)

### Pruebas de integración RTL (Board + hook + MatchView)

- `pointerdown` sobre Estación suelta → move → `pointerup` sobre otra: se invoca `onEdit`/`queueEdit` con `create`. (Req 1.2, 9.3)
- `pointerdown` sobre hitbox de Tramo (`data-layer="line-hit"`) → `pointerup` sobre X: `insert` con el índice del Tramo. (Req 2.1)
- Durante el gesto, `data-layer="ghost"` contiene un `<polyline>` con los puntos esperados; al soltar la capa queda vacía. (Req 5.1, 5.2, 5.3, 5.4)
- Durante el gesto con candidata, `data-layer="candidate"` resalta la Estación; al salir del Radio desaparece. (Req 6.2, 6.3)
- `pointerType` táctil no arranca gesto. (D10)
- El Reloj (tiempo del HUD) sigue avanzando durante y después del gesto (rAF no se pausa). (Req 1.2, 7.3, 9.3)

### Pruebas de la animación de confirmación (rAF/timers controlados)

- Con timers simulados, tras aplicar un edit MatchView marca `confirmingLineId` y lo limpia a ≤ 400 ms; el elemento `data-line-id` recibe el atributo/clase de animación. (Req 7.1, 7.2)
- El loop no se bloquea: `state.time` avanza mientras `confirmingLineId` está activo. (Req 7.3)

### Preservación (Req 11)

- El Modo_Evaluación (`LineEditor.tsx`) no se modifica; sus pruebas existentes siguen en verde.
- El Board con solo props existentes (sin las nuevas) renderiza idéntico (las capas nuevas quedan vacías). Prueba de que la API no cambió.
- La suite completa del proyecto permanece en verde. (Req 11.5)

### Librería y configuración

- RTL + el runner de pruebas ya usado en el proyecto (Vitest). No se introduce PBT nueva para esta feature; las utilidades puras se cubren con ejemplos. Donde el proyecto ya tiene `fast-check`, NO se fuerza su uso aquí por no haber una propiedad universal natural del gesto que aporte más que los ejemplos deterministas.
