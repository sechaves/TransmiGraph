# Design Document

## Overview

Esta spec mejora la **experiencia de usuario** de TransmiGraph sin tocar el modelo matemático. El trabajo vive en la capa de interfaz (`src/ui/**`) y en una única adición acotada al `core` (`src/ui`/`src/core/lines.ts` y una función de solo lectura en `src/core/expanded.ts`). El `core` matemático ya probado —`map.ts`, `dijkstra.ts`, `expanded.ts`, `passengers.ts`, `evaluate.ts`— se mantiene **intocable** salvo adiciones estrictamente aditivas que no rompen las 178 pruebas existentes.

El diseño cubre los 11 requisitos. Hilo conductor: el `Board` SVG sigue siendo **presentacional** (dibuja lo que recibe por props), el `LineEditor` concentra la **interacción y el estado de UI**, `GamePage` orquesta pantallas (inicio → juego → resultado → comparación), y toda mutación de Líneas sigue pasando por `editLines` (puro) del `core`.

### Decisiones tomadas por intuición (sin preguntar al usuario)

1. **Script de etapas**: un script Node ESM ejecutable (`scripts/asignar-etapas.mjs`) que lee `docs/mapa.json`, asigna etapas por cercanía y escribe `src/data/bogota.json`. Es un artefacto de build/datos, no se ejecuta en runtime. La misma lógica vive en una función pura `assignStagesByProximity` en `src/core/stageAssign.ts` (adición al core, no modifica nada existente) para poder probarla con Vitest/fast-check; el script es un envoltorio fino de I/O sobre ella.
2. **Semilla inicial de etapa 1**: las 3 estaciones iniciales se eligen de forma **determinista** (no aleatoria): las 3 con menor `id` que, en conjunto, aporten ≥2 tipos distintos. Si las 3 de menor id no cumplen ≥2 tipos, se sustituye la última por la siguiente estación (por id) que introduzca un segundo tipo. Determinismo total, reproducible.
3. **Ruta del jugador en H (Req 5.5)**: el core expone la *distancia* `d_H` pero no el *camino* del jugador. Se añade una función **aditiva de solo lectura** `playerPathToType` en `expanded.ts` que reconstruye el camino en H con el `dijkstra`/`pathTo` ya existentes. No cambia ninguna función actual ni sus firmas, así que no rompe pruebas.
4. **Edición interior de líneas (Req 11)**: se añaden variantes **aditivas** a `editLines` (`insert`, `removeAt`, `move`) como nuevos `type` del union `LineEdit`. El `switch` existente no cambia de semántica para los tipos actuales; solo se añaden ramas nuevas. Es el requisito de menor prioridad y puede quedar parcial.
5. **Arrastre (Req 2)**: solo **mouse** para el MVP (pointer events restringidos a ratón). Táctil queda fuera. El `Board` gana handlers opcionales de puntero; si no se pasan, su comportamiento actual no cambia.
6. **Identidad visual propia**: paleta y formas **originales** inspiradas en TransMilenio/Bogotá (fondo oscuro, acentos naranja/rojo troncales ya presentes en `app.css`). No se imita ningún producto comercial; las formas por tipo ya son propias (`shapes.tsx`).
7. **Comparación (Req 9)**: conmutable dentro de `GamePage`/`ResultScreen` mediante dos `Board` lado a lado (red del jugador vs. caminos óptimos), apto para laptop 1280–1920.

## Architecture

La capa UI se apoya en el core sin modificarlo. Flechas = dependencia de lectura/llamada.

```mermaid
flowchart TD
  subgraph UI["Capa UI (src/ui)"]
    GP[GamePage]
    LE[LineEditor]
    BD[Board SVG]
    RS[ResultScreen]
    CMP[ComparisonView]
    LG[Legend]
    SH[shapes.tsx]
    HIST[useLineHistory\nundo/redo]
    OFF[lineOffsets\ncálculo de offset]
    PSYM[passengerSymbols\nsímbolos de pasajero]
  end

  subgraph CORE["Core (intocable salvo adiciones aditivas)"]
    MAP[map.ts\nloadMap]
    LINES[lines.ts\neditLines + insert/removeAt/move]
    EVAL[evaluate.ts]
    EXP[expanded.ts\nplayerDistToType + playerPathToType]
    PASS[passengers.ts\ngeneratePassengers]
    DIJ[dijkstra.ts]
  end

  subgraph DATA["Datos / build"]
    SCRIPT[scripts/asignar-etapas.mjs]
    SA[core/stageAssign.ts\nassignStagesByProximity]
    MAPA[docs/mapa.json]
    BOG[src/data/bogota.json]
  end

  GP --> LE
  GP --> RS
  GP --> CMP
  GP --> LG
  GP --> MAP
  LE --> BD
  LE --> HIST
  LE --> LINES
  LE --> EVAL
  LE --> PASS
  LE --> EXP
  RS --> BD
  CMP --> BD
  BD --> SH
  BD --> OFF
  BD --> PSYM
  SCRIPT --> SA
  MAPA --> SCRIPT
  SCRIPT --> BOG
  BOG --> GP
```

**Principio de no regresión**: cada adición al core (`stageAssign.ts`, `playerPathToType`, nuevos `LineEdit`) es *aditiva*. Las firmas y la semántica de lo ya probado no cambian, de modo que las 178 pruebas siguen verdes.

## Components and Interfaces

### 1. Asignación de etapas — `src/core/stageAssign.ts` (nuevo) + `scripts/asignar-etapas.mjs` (nuevo)

Función pura, determinista, cubre Req 1.

```ts
import type { MapData, StationData } from './map'

export interface StageAssignOptions {
  /** Nº objetivo de etapas (aprox). Por defecto 12 (Req 1.5). */
  targetStages?: number
}

/**
 * Devuelve una copia de `data` con el campo `stage` reasignado por cercanía
 * geográfica. NO modifica `x`, `y` ni `type` (Req 1.10). Determinista (Req 1.7).
 *  - Etapa 1: exactamente 3 estaciones con >=2 tipos (Req 1.2, 1.3).
 *  - Resto: crecimiento por frontera; cada etapa añade ~ceil((n-3)/(S-1))
 *    estaciones, eligiendo en cada paso la no asignada más cercana (distancia
 *    euclídea) a cualquier estación ya asignada; desempate por id ascendente.
 */
export function assignStagesByProximity(
  data: MapData,
  options?: StageAssignOptions,
): MapData
```

**Algoritmo (determinista):**
1. Elegir etapa 1: ordenar estaciones por `id`; tomar las 3 primeras. Si no suman ≥2 tipos, reemplazar la de mayor id del trío por la primera estación (por id) de un tipo distinto. Marcar esas 3 con `stage = 1`.
2. Calcular `perStage = ceil((n - 3) / (targetStages - 1))`.
3. Inicializar `assigned` con las 3 de etapa 1 y `stage = 2`.
4. Bucle de frontera hasta asignar todas:
   - Para cada estación no asignada, calcular su distancia euclídea mínima a cualquier asignada.
   - Elegir la de **menor distancia**; desempate por **menor id** (determinismo, Req 1.7).
   - Asignarle la `stage` actual; añadir a `assigned`.
   - Cada `perStage` asignaciones, incrementar `stage`.
5. Devolver `{ stations: [...copias con nuevo stage] }` con el mismo orden que la entrada.

El `targetStages` se acota para que cada etapa >1 reciba ≥1 estación (Req 1.6) y el reparto quede ~5 por etapa (Req 1.5). El resultado debe pasar `loadMap` con `ok: true` (Req 1.8) y exactamente 3 en etapa 1 (Req 1.2).

**`scripts/asignar-etapas.mjs`**: lee `docs/mapa.json`, llama a `assignStagesByProximity`, valida con `loadMap`, y escribe `src/data/bogota.json` con `serializeMap`. Si `loadMap` falla, sale con código ≠0 y mensaje en español. Añadir script npm `"map:stages": "node scripts/asignar-etapas.mjs"`.

### 2. Arrastre para trazar — `Board.tsx` + `LineEditor.tsx` (Req 2)

Nuevas props **opcionales** en `Board` (no rompen llamadas actuales):

```ts
export interface BoardProps {
  // ...props actuales...
  /** Arrastre (solo ratón): se invoca al iniciar sobre una estación. */
  onStationPointerDown?: (id: number, ev: React.PointerEvent) => void
  /** Movimiento del puntero en coords del mapa (para la línea fantasma). */
  onBoardPointerMove?: (p: { x: number; y: number }) => void
  /** Fin del arrastre; `id` es la estación bajo el cursor o null si fuera. */
  onBoardPointerUp?: (id: number | null, p: { x: number; y: number }) => void
  /** Trazo fantasma a dibujar durante el arrastre (origen -> cursor). */
  ghostSegment?: { from: { x: number; y: number }; to: { x: number; y: number } } | null
}
```

`Board` reutiliza el patrón de `clientToSvg` del `MapEditor` (`getScreenCTM` + `createSVGPoint`, con *fallback* por `getBoundingClientRect` para jsdom) para convertir `clientX/clientY` a coordenadas del mapa. Dibuja `ghostSegment` como una capa `data-layer="ghost"` (trazo tenue punteado).

`LineEditor` añade un modo de arrastre y un reducer/estado local:

```ts
interface DragState {
  originStation: number       // estación donde empezó el arrastre
  activeLine: number | null   // línea que se extiende, o null si se crea una nueva
  cursor: { x: number; y: number }
}
```

- `pointerdown` sobre estación → si esa estación es Punta de una línea seleccionada/existente, `activeLine` = esa línea (extend); si no, `activeLine = null` (create con `[origin]`).
- `pointermove` → actualiza `cursor` (fantasma, Req 2.2).
- `pointerup` sobre otra estación → `editLines({type:'create', stations:[origin,dest]})` o `editLines({type:'extend', line, station:dest})` (Req 2.1, 2.4). El Aviso devuelto se muestra y el estado previo se conserva (Req 2.6).
- `pointerup` fuera de estación → cancelar sin cambios (Req 2.3).
- El **Modo_Clic** actual (traza con `pending`) se conserva como alternativa seleccionable (Req 2.5). Un conmutador "Arrastre / Clic" en la barra.
- Táctil: fuera del MVP; se filtra `ev.pointerType === 'mouse'` (Req 2.7).

### 3. Estilos originales — `app.css` + SVG (Req 3)

- `Board`: `LINE_WIDTH` sube a **6** (Req 3.1); añadir `strokeLinejoin="round"` y mantener `strokeLinecap="round"` (Req 3.2). Las líneas de una misma Línea se dibujan como un único `<polyline>`/`<path>` por línea para que las esquinas se redondeen (en vez de segmentos sueltos).
- Estaciones con contraste: relleno claro + borde oscuro ya presentes; se mantiene `StationShape` por tipo (Req 3.3, 3.4).
- Paleta propia de 12 colores de línea: se mantiene `LINE_COLORS` de `lines.ts` (ya son 12 colores distinguibles y propios). `app.css` ya aplica disposición app (barra + mapa + tira de líneas, Req 3.5); se refuerzan tokens (`--tg-bg`, acentos) sin estética de documento.

### 4. Leyenda de tipos — `src/ui/Legend.tsx` (nuevo) (Req 4)

```ts
export interface LegendProps { className?: string }
export function Legend(props: LegendProps): JSX.Element
```

Lista las 5 formas (`circle ●`, `square ■`, `triangle ▲`, `star ★`, `diamond ◆`) con su nombre en español, reusando `StationShape` (Req 4.1). Incluye un texto: "cada pasajero quiere llegar a una estación de un tipo distinto del de su origen" (Req 4.2). Se monta en `GamePage`/`LineEditor` (Req 4.3). Contenedor con `role="list"` y `aria-label="Leyenda de tipos de estación"` (Req 4.4).

### 5. Rutas y símbolos de pasajero al evaluar (Req 5)

**(a) Símbolos de pasajero** — nuevo `src/ui/passengerSymbols.ts` + prop en `Board`:

```ts
export interface WaitingSymbol {
  stationId: number
  type: ShapeType       // tipo destino θ pedido
  count: number         // nº de pasajeros de ese grupo en espera
}

/** Agrupa P (del core) por (origin, type) para dibujar símbolos. */
export function waitingSymbols(
  passengers: readonly Passenger[],
): WaitingSymbol[]
```

Prop nueva opcional en `Board`: `passengers?: readonly WaitingSymbol[]`. El `Board` dibuja, junto a cada estación origen, un `StationShape` pequeño (radio ~4–5) por cada tipo θ pedido, con un pequeño contador si `count>1` (Req 5.1). La fuente es `generatePassengers` del core con la semilla vigente, sin cambios al modelo (Req 5.2).

**(b) Selección de grupo y rutas** — adición aditiva al core + estado en `LineEditor`:

`src/core/expanded.ts` gana una función de **solo lectura** (no cambia las existentes):

```ts
/**
 * Camino del jugador en H desde `source` hasta la estación de tipo `type`
 * más cercana en la red trazada. Devuelve la secuencia de ids de ESTACIÓN
 * (colapsando los transbordos de coste 0) o null si es inalcanzable (d_H = ∞).
 * Reusa dijkstra + pathTo sobre el super-source ya usado por playerDistToType.
 */
export function playerPathToType(
  lines: readonly Line[],
  map: GameMap,
  source: number,
  type: ShapeType,
): number[] | null
```

Esta función replica la construcción del super-source de `playerDistToType`, corre `dijkstra`, reconstruye con `pathTo` hacia el mejor `(v, l)` de tipo θ, y proyecta los `ExpandedNode` a ids de estación (eliminando pasos de transbordo consecutivos en la misma estación). Es nueva: no altera `playerDistToType` ni otras pruebas.

`LineEditor` mantiene el `EvaluationOutcome` ya existente y añade selección de grupo:

```ts
interface SelectedGroup { origin: number; type: ShapeType }
```

Al seleccionar un `Símbolo_de_Pasajero`/grupo tras evaluar: se resalta en el `Board` la **Ruta_Óptima** del grupo (de `result.optimalPaths`, sobre `G[V_k]`, Req 5.3, 5.4) y, si existe, la **Ruta_Jugador** (`playerPathToType`) de forma distinguible (Req 5.5). Si `playerPathToType` devuelve `null` (tipo inalcanzable), se indica la ausencia de Ruta_Jugador (Req 5.7). El panel de resultado sigue mostrando S*, S_H, r, estrellas (Req 5.6, sin cambios).

Props nuevas en `Board`: `playerPath?: readonly number[]` (dibujada en capa `data-layer="player-route"`, color/estilo distinto del óptimo naranja punteado).

### 6. Estaciones mal conectadas — `Board` + `LineEditor`/`ResultScreen` (Req 6)

En `LineEditor`, tras evaluar, calcular los orígenes inalcanzables con el core de solo lectura:

```ts
function unreachableOrigins(
  passengers: readonly Passenger[],
  lines: readonly Line[],
  map: GameMap,
): { stationIds: number[]; passengerCount: number }
// usa playerDistToType(lines, map, origin, type) === Infinity
```

Prop nueva opcional en `Board`: `unreachableStationIds?: readonly number[]`, dibujadas con un resaltado **visualmente distinto** del de la Ruta_Óptima (p. ej. halo rojo/aspa), Req 6.1, 6.3. `ResultScreen` muestra el recuento de pasajeros inalcanzables (Req 6.2). Si no hay ninguno, no se dibuja resaltado (Req 6.4).

### 7. Offset de líneas que comparten tramo — `src/ui/lineOffsets.ts` (nuevo) + `Board` (Req 7)

```ts
export interface OffsetSegment {
  lineId: number
  a: number; b: number         // ids de estación (extremos del tramo)
  offset: number               // desplazamiento perpendicular en px (con signo)
}

/**
 * Para cada tramo {a,b} recorrido por k líneas, devuelve el offset perpendicular
 * de cada línea. Determinista (Req 7.2): dentro de un tramo las líneas se ordenan
 * por `lineId` ascendente y se centran: offset_i = (i - (k-1)/2) * SPACING.
 * Una sola línea en el tramo -> offset 0 (Req 7.3).
 */
export function computeLineOffsets(
  lines: readonly Line[],
  spacing?: number,
): Map<string, OffsetSegment[]>   // clave "min-max" del tramo no dirigido
```

El `Board` usa este mapa para desplazar cada segmento perpendicularmente al vector `(b-a)` normalizado y rotado 90°, conservando el color propio de cada línea (Req 7.1, 7.4). La clave del tramo normaliza el orden (`min(a,b)-max(a,b)`) para que un tramo recorrido en sentidos opuestos cuente como el mismo (determinismo).

### 8. Deshacer / Rehacer — `src/ui/editor/useLineHistory.ts` (nuevo) + `LineEditor` (Req 8)

Hook de historial de **estado de UI** (no toca el core):

```ts
export interface LineHistory<S> {
  present: S
  canUndo: boolean
  canRedo: boolean
  push(next: S): void   // aplica edición nueva; descarta la pila de redo (Req 8.5)
  undo(): void          // Req 8.1; no-op si no hay nada (Req 8.3)
  redo(): void          // Req 8.2; no-op si no hay nada (Req 8.4)
}

export function useLineHistory<S>(initial: S): LineHistory<S>
```

Implementado con `useReducer` sobre `{ past: S[]; present: S; future: S[] }`. `LineEditor` guarda *snapshots* del estado de líneas (`EditableState.lines`) en cada edición aplicada. Atajos `Ctrl+Z` (undo) y `Ctrl+Y` (redo) vía listener de teclado en el `LineEditor` (o `GamePage`), ignorando cuando el foco está en un `input`/`textarea`.

### 9. Modo comparación — `src/ui/ComparisonView.tsx` (nuevo) + `GamePage` (Req 9)

```ts
export interface ComparisonViewProps {
  outcome: EvaluationOutcome      // red del jugador + optimalPaths del core
  active: boolean
  onToggle: (active: boolean) => void
}
```

Renderiza dos `Board` en dos áreas diferenciadas (`display:flex` lado a lado en laptop): izquierda = red del jugador (`lines`), derecha = caminos óptimos (`optimalPaths`) (Req 9.1, 9.2). Un control accesible (botón con `aria-pressed`, Req 9.4) activa/desactiva; al desactivar, se vuelve al mapa único (Req 9.3). Se activa tras evaluar, desde `ResultScreen`/`GamePage`.

### 10. Interfaz escritorio/laptop — `app.css` + `Board` (Req 10)

- Layout con CSS Grid/Flex fluido para 1280–1920: barra superior fija, mapa que ocupa el espacio restante, tira de líneas inferior; sin solapamientos (Req 10.1) y controles de trazar/evaluar/semilla siempre accesibles sin recorte horizontal (Req 10.2) usando `flex-wrap` y `min-width` en la barra.
- `Board` ya es SVG con `viewBox` + `preserveAspectRatio="xMidYMid meet"` y `width/height 100%`: se ajusta al contenedor conservando proporción (Req 10.3). Se asegura que el contenedor del mapa tenga altura flexible.
- `MapEditor` mantiene su panel con controles de colocar/tipo/etapa/import-export accesibles en el mismo rango (Req 10.4).

### 11. Editar dentro de una línea — `src/core/lines.ts` (adición aditiva) + `LineEditor` (Req 11, menor prioridad)

Se **amplía** el union `LineEdit` sin cambiar los casos existentes:

```ts
export type LineEdit =
  | { type: 'create'; stations: number[] }
  | { type: 'extend'; line: number; station: number }
  | { type: 'shorten'; line: number; end: 'head' | 'tail' }
  | { type: 'close'; line: number }
  | { type: 'delete'; line: number }
  // --- adiciones Req 11 (no alteran las ramas anteriores) ---
  | { type: 'insert'; line: number; index: number; station: number } // insertar en posición interior
  | { type: 'removeAt'; line: number; index: number }                // quitar estación interior
  | { type: 'move'; line: number; from: number; to: number }         // reordenar dentro de la línea
```

Nuevas ramas en el `switch` de `editLines` con la misma convención `{ state, notice? }`:
- `insert`: valida que `index` sea interior válido; rechaza con `NOTICE` adecuado si no. Como el grafo es completo, cualquier par consecutivo resultante es Avenida válida (no hay NO_AVENUE por construcción), coherente con el modelo actual.
- `removeAt`: no puede dejar la línea con <2 estaciones (reusa `SHORTEN_MIN`); respeta `RETIRING` y `BUS_ON_SEGMENT` con la misma prioridad que `shorten`.
- `move`: reordena una estación; valida índices.

Las ramas existentes (`create/extend/shorten/close/delete`) **no cambian**, así que sus pruebas siguen verdes (Req 11.5). El `LineEditor` ofrece insertar/quitar/reordenar sobre la línea seleccionada; si el core devuelve Aviso, lo muestra y conserva el estado previo (Req 11.4). Alternativa de bajo coste si no da tiempo: recomponer con `create`/`delete` desde la UI (documentado como fallback). Mantiene extender/acortar/cerrar/borrar (Req 11.3).

## Data Models

Tipos de UI nuevos (no son del dominio matemático):

```ts
// Grupo de pasajeros seleccionado para ver rutas (Req 5).
interface SelectedGroup { origin: number; type: ShapeType }

// Símbolo de pasajero en espera a dibujar junto a una estación (Req 5).
interface WaitingSymbol { stationId: number; type: ShapeType; count: number }

// Estado de arrastre con ratón (Req 2).
interface DragState {
  originStation: number
  activeLine: number | null
  cursor: { x: number; y: number }
}

// Historial de líneas para undo/redo (Req 8).
interface HistoryState<S> { past: S[]; present: S; future: S[] }

// Offset de un tramo compartido (Req 7).
interface OffsetSegment { lineId: number; a: number; b: number; offset: number }
```

El modelo del dominio (`StationData`, `GameMap`, `Line`, `Passenger`, `EvalResult`, `EditableState`, `LineEdit`) **no se redefine**; solo se amplía `LineEdit` de forma aditiva (Req 11).

## Correctness Properties

*Una propiedad es una característica o comportamiento que debe cumplirse en todas las ejecuciones válidas del sistema: una afirmación formal de lo que el sistema debe hacer. Las propiedades son el puente entre la especificación legible por humanos y las garantías de corrección verificables por máquina.*

Estas propiedades cubren la **lógica pura** aportada por esta spec: el algoritmo de asignación de etapas (`assignStagesByProximity`), la ruta del jugador en H (`playerPathToType`), la detección de inalcanzables, el cálculo de offsets (`computeLineOffsets`), el historial undo/redo (`useLineHistory`) y las nuevas ediciones interiores de `editLines`. La interacción de UI (arrastre, leyenda, comparación, layout) se cubre con pruebas de ejemplo (RTL), no con PBT (ver Testing Strategy).

### Property 1: La asignación de etapas preserva ids, coordenadas y tipos

*Para todo* `MapData` de entrada, `assignStagesByProximity(data)` devuelve estaciones con **el mismo conjunto de ids** y, para cada id, **las mismas `x`, `y` y `type`** que la entrada; solo puede cambiar `stage`.

**Validates: Requirements 1.1, 1.10**

### Property 2: Exactamente 3 estaciones en la etapa 1

*Para todo* `MapData` con al menos 3 estaciones, la salida de `assignStagesByProximity` tiene **exactamente 3** estaciones con `stage === 1`.

**Validates: Requirements 1.2**

### Property 3: La etapa 1 contiene al menos 2 tipos distintos

*Para todo* `MapData` cuyas estaciones presenten al menos 2 tipos distintos, las 3 estaciones de `stage === 1` en la salida tienen **al menos 2 tipos distintos**.

**Validates: Requirements 1.3**

### Property 4: Las etapas usadas forman un rango contiguo 1..m sin huecos

*Para todo* `MapData`, el conjunto de valores de `stage` en la salida es exactamente `{1, 2, …, m}` (sin huecos), y cada estación tiene exactamente un `stage` entero `≥ 1`; en consecuencia toda estación no inicial tiene `stage ≥ 2`.

**Validates: Requirements 1.4, 1.6**

### Property 5: El mapa generado es válido para el juego

*Para todo* `MapData` geométricamente válido (≥ 3 estaciones, ≥ 2 tipos, sin estaciones coincidentes), `loadMap(assignStagesByProximity(data))` devuelve `ok === true`.

**Validates: Requirements 1.8**

### Property 6: La asignación de etapas es determinista

*Para todo* `MapData`, dos ejecuciones de `assignStagesByProximity` sobre la misma entrada producen un resultado **idéntico** (igualdad profunda).

**Validates: Requirements 1.7**

### Property 7: La ruta del jugador es consistente con su distancia

*Para todo* conjunto de Líneas, mapa, estación `source` y tipo `θ`: si `playerDistToType(lines, map, source, θ)` es finita, entonces `playerPathToType(lines, map, source, θ)` devuelve un camino **no nulo** que **empieza en `source`**, **termina en una estación de tipo `θ`** y cuyo peso total en H es igual a `d_H`; si `d_H` es `∞`, `playerPathToType` devuelve `null`.

**Validates: Requirements 5.5, 5.7**

### Property 8: Las estaciones inalcanzables son exactamente las de tipo destino no alcanzable

*Para todo* conjunto de Pasajeros `P`, Líneas y mapa, el conjunto de Estaciones_Inalcanzables resaltadas es **exactamente** el conjunto de orígenes `s` para los que existe un Pasajero `(s, θ)` con `playerDistToType(lines, map, s, θ) === ∞`.

**Validates: Requirements 6.1, 6.4**

### Property 9: El recuento de pasajeros inalcanzables es exacto

*Para todo* conjunto de Pasajeros `P`, Líneas y mapa, el recuento mostrado es igual al **número de Pasajeros** `(s, θ)` de `P` con `playerDistToType(lines, map, s, θ) === ∞`.

**Validates: Requirements 6.2**

### Property 10: Las líneas que comparten un tramo reciben offsets distintos

*Para todo* conjunto de Líneas y para cada Tramo_Compartido recorrido por `k ≥ 2` Líneas, los `offset` que `computeLineOffsets` asigna a esas Líneas en ese tramo son **distintos dos a dos**.

**Validates: Requirements 7.1**

### Property 11: Un tramo recorrido por una sola línea no recibe offset

*Para todo* conjunto de Líneas, todo tramo recorrido por **exactamente una** Línea recibe `offset === 0`.

**Validates: Requirements 7.3**

### Property 12: El cálculo de offsets es determinista

*Para todo* conjunto de Líneas, dos llamadas a `computeLineOffsets` con la misma entrada producen el **mismo** resultado; las mismas Líneas sobre el mismo tramo producen siempre el mismo desplazamiento.

**Validates: Requirements 7.2**

### Property 13: Rehacer tras deshacer restaura el estado deshecho

*Para todo* estado `s` y secuencia de operaciones, aplicar `push(s)`, luego `undo()`, luego `redo()` deja `present === s` (round-trip de deshacer/rehacer).

**Validates: Requirements 8.1, 8.2**

### Property 14: Una edición nueva tras deshacer descarta la pila de rehacer

*Para toda* secuencia de operaciones, tras un `undo()` seguido de un `push(x)`, `canRedo` es `false` (no queda nada que rehacer).

**Validates: Requirements 8.5**

### Property 15: Agrupar símbolos de pasajero no pierde ni duplica grupos

*Para todo* conjunto de Pasajeros `P`, `waitingSymbols(P)` produce **exactamente un** símbolo por cada par distinto `(origin, type)` presente en `P`, con `count` igual al número de Pasajeros de ese par, y con `type` igual al tipo destino `θ` del grupo.

**Validates: Requirements 5.1**

### Property 16: Insertar una estación interior la coloca en su posición y alarga la línea en uno

*Para toda* Línea e índice interior válido, aplicar `editLines({type:'insert', …})` deja la estación insertada en ese índice y la secuencia de estaciones con longitud `+1`.

**Validates: Requirements 11.1**

### Property 17: Quitar una estación interior la elimina y acorta la línea en uno

*Para toda* Línea con más de 2 estaciones e índice interior válido, aplicar `editLines({type:'removeAt', …})` deja la secuencia con longitud `−1` y sin la estación de ese índice (respetando la prioridad de Avisos `RETIRING`/`BUS_ON_SEGMENT` como en `shorten`).

**Validates: Requirements 11.2**

## Error Handling

- **Mapa no válido tras asignar etapas**: `scripts/asignar-etapas.mjs` corre `loadMap` sobre el resultado; si `ok === false`, imprime el mensaje de error en español y sale con código distinto de 0, sin escribir `bogota.json`. No deja datos corruptos.
- **Avisos del core en ediciones de Líneas** (arrastre, edición interior): `editLines` devuelve `{ state, notice? }`; la UI muestra el `Notice` (banner `data-notice`) y **conserva el estado previo** si la edición se rechaza (Req 2.6, 11.4). No se lanza ninguna excepción por una edición rechazada.
- **Arrastre cancelado**: soltar fuera de una estación no llama a `editLines`; el `DragState` se descarta (Req 2.3).
- **Tipo inalcanzable al ver rutas**: `playerPathToType` devuelve `null`; la UI indica la ausencia de Ruta_Jugador en lugar de fallar (Req 5.7).
- **Undo/redo en los límites**: `useLineHistory` trata `undo` sin pasado y `redo` sin futuro como *no-op* (Req 8.3, 8.4); nunca lanza.
- **Mapa de juego ausente/corrupto**: `GamePage` ya cae al Mapa_Bogotá por defecto y, si este no cargara, muestra el mensaje existente de "no hay mapa válido".
- **Coordenadas del puntero sin `getScreenCTM`** (jsdom en pruebas): `clientToSvg` usa el *fallback* por `getBoundingClientRect`, como en `MapEditor`, de modo que las pruebas RTL no fallan por ausencia de la API SVG.

## Testing Strategy

**Enfoque dual.** Las pruebas de ejemplo (Vitest + React Testing Library) cubren la **interacción y el render**; las pruebas de propiedad (fast-check, la librería ya usada en el proyecto) cubren la **lógica pura**. Las 178 pruebas existentes deben **seguir verdes**: ninguna adición cambia firmas ni semántica de lo ya probado.

**Property-based testing (fast-check, ≥ 100 iteraciones por propiedad).** Se aplica solo donde hay una función pura con propiedades universales:
- `assignStagesByProximity` → Propiedades 1–6.
- `playerPathToType` → Propiedad 7 (reutiliza arbitraries de líneas/mapa ya existentes en `src/core/testing/arbitraries.ts`).
- Detección de inalcanzables → Propiedades 8, 9.
- `computeLineOffsets` → Propiedades 10, 11, 12.
- `useLineHistory` (reducer puro probado sin montar React) → Propiedades 13, 14.
- `waitingSymbols` → Propiedad 15.
- `editLines` `insert`/`removeAt` → Propiedades 16, 17.

Cada prueba de propiedad se etiqueta con un comentario:
`// Feature: transmigraph-ux, Property {número}: {texto de la propiedad}`
y se configura con `{ numRuns: 100 }` (o superior).

**Pruebas de ejemplo / RTL** (no PBT): arrastre con eventos de puntero y espía de `editLines` (Req 2.1–2.6); estilos SVG (grosor ≥ 6, `strokeLinejoin`/`linecap` round) (Req 3); leyenda (Req 4); selección de grupo y dibujo de rutas óptima vs. jugador (Req 5.3, 5.4, 5.6, 5.7); resaltado de inalcanzables distinto del óptimo y recuento en `ResultScreen` (Req 6.2, 6.3); Modo_Comparación con dos `Board` y control accesible (Req 9); layout a anchos de laptop y `Board` responsivo (Req 10); Mapa_Bogotá por defecto en `GamePage` (Req 1.9); reparto aproximado de etapas sobre `bogota.json` real (Req 1.5); conservación del color por línea con offset (Req 7.4).

**No-regresión del core.** Tras cada adición (`stageAssign.ts`, `playerPathToType`, nuevos `LineEdit`) se ejecuta la suite completa. Las ramas existentes de `editLines` no se modifican; las nuevas ramas solo añaden casos.

**Por qué PBT no aplica a la UI.** El arrastre, la leyenda, el modo comparación y el layout no tienen "para todo input, P(input)" significativo barato de verificar: su comportamiento no varía de forma reveladora con 100 entradas generadas y depende del render del DOM. Se cubren con 1–3 ejemplos RTL representativos.

## Trazabilidad: requisito → componente/archivo

| Requisito | Archivos que toca | Pruebas |
|-----------|-------------------|---------|
| 1. Mapa de Bogotá por defecto | `core/stageAssign.ts` (nuevo), `scripts/asignar-etapas.mjs` (nuevo), `data/bogota.json` (generado), `pages/GamePage.tsx` | PBT Props 1–6; RTL 1.9; ejemplo 1.5 |
| 2. Trazar arrastrando (ratón) | `ui/Board.tsx`, `ui/LineEditor.tsx` (usa `core/lines.ts`) | RTL ejemplos 2.1–2.6 |
| 3. Pulir estilos | `ui/Board.tsx`, `ui/shapes.tsx`, `ui/app.css` | RTL/snapshot 3.1–3.5 |
| 4. Leyenda de tipos | `ui/Legend.tsx` (nuevo), `ui/shapes.tsx`, `pages/GamePage.tsx` | RTL 4.1–4.4 |
| 5. Rutas y símbolos al evaluar | `ui/Board.tsx`, `ui/passengerSymbols.ts` (nuevo), `ui/LineEditor.tsx`, `screens/ResultScreen.tsx`, `core/expanded.ts` (`playerPathToType`, aditivo) | PBT Props 7, 15; RTL 5.3, 5.4, 5.6, 5.7 |
| 6. Estaciones mal conectadas | `ui/Board.tsx`, `ui/LineEditor.tsx`, `screens/ResultScreen.tsx` (usa `playerDistToType`) | PBT Props 8, 9; RTL 6.3 |
| 7. Separar líneas que comparten tramo | `ui/lineOffsets.ts` (nuevo), `ui/Board.tsx` | PBT Props 10–12; RTL 7.4 |
| 8. Deshacer / rehacer | `ui/editor/useLineHistory.ts` (nuevo), `ui/LineEditor.tsx` | PBT Props 13, 14 |
| 9. Modo comparación | `ui/ComparisonView.tsx` (nuevo), `ui/Board.tsx`, `pages/GamePage.tsx` | RTL 9.1–9.4 |
| 10. Interfaz escritorio/laptop | `ui/app.css`, `ui/Board.tsx`, `pages/GamePage.tsx`, `editor/MapEditor.tsx` | RTL/snapshot 10.1–10.4 |
| 11. Editar dentro de una línea | `core/lines.ts` (`insert`/`removeAt`/`move`, aditivo), `ui/LineEditor.tsx` | PBT Props 16, 17; RTL 11.4 |

## Orden de implementación sugerido para el MVP del 7 de diciembre

Priorizado por lo **más mostrable** y por desbloquear al resto:

1. **Req 1 — Mapa de Bogotá real** (`stageAssign.ts` + script + `bogota.json`). Es la base visible de la demo y lo consume todo lo demás.
2. **Req 3 — Pulir estilos** (grosor, esquinas redondeadas, app layout). Alto impacto visual, bajo riesgo.
3. **Req 2 — Arrastre para trazar**. La interacción más llamativa de la demo.
4. **Req 4 — Leyenda**. Rápida y aclara el juego al espectador.
5. **Req 5 — Símbolos de pasajero + rutas al evaluar** (incluye `playerPathToType`). Explica visualmente la puntuación.
6. **Req 6 — Resaltar mal conectadas**. Se apoya en lo del punto 5.
7. **Req 7 — Offset de tramos compartidos**. Mejora legibilidad cuando hay varias líneas.
8. **Req 9 — Modo comparación**. Buen cierre de demo si hay tiempo.
9. **Req 8 — Deshacer/rehacer**. Comodidad, no imprescindible para mostrar.
10. **Req 10 — Pulido de layout 1280–1920**. Transversal; se ajusta al final.
11. **Req 11 — Editar dentro de una línea** (menor prioridad; puede quedar parcial). Si falta tiempo, se recompone con `create`/`delete` desde la UI.
