# Design Document

## Overview

TransmiGraph se construye como una aplicación React + TypeScript + Vite sin backend. Toda la matemática (grafo, Dijkstra, generación de Pasajeros, grafo expandido H, evaluación y simulación) vive en módulos puros bajo `src/core`, que no importan React y se prueban en Node sin DOM. La UI (`src/ui`) solo dibuja estado y, en Modo_Partida, invoca `step(state, dt)` desde `requestAnimationFrame`.

Este documento se refiere a los requisitos por número (ver `requirements.md`). No repite su texto.

### Decisiones de diseño tomadas por intuición

- **Aparición de Pasajeros (Req 8):** proceso de Poisson por Estación_Visible modelado como tiempos entre llegadas exponenciales de media 20 s (Tasa_de_Aparición inicial de 1 Pasajero cada 20 s por Estación_Visible). Cada Estación tiene su propio flujo `mulberry32` con semilla derivada `hash(seed, station.id)` mediante una mezcla entera fija. Así la lista de Pasajeros es reproducible y **prefijo-consistente**: generar hasta `T_a` y hasta `T_b > T_a` coincide en todos los Pasajeros con `appearsAt < T_a` (Req 8.11), porque cada flujo por Estación es independiente del instante de corte.
- **Desempate determinista (Req 7, 9, 16.42):** en Dijkstra, ante igual distancia se elige el nodo de menor clave; la clave ordena por `station.id` y luego por índice de Línea. `distToType` elige el destino de menor distancia y, si empatan, menor `id`. La elección de Bus al abordar usa el Bus de menor `index` de creación. En el recálculo de la Ruta de un Pasajero a bordo (Req 16.34), ante igual distancia se prefiere seguir en la Línea actual del Bus, para no bajarlo por un empate. Esto fija un resultado único para rutas, abordajes y estado final.
- **Ciclos (Req 16.12-13, 16.35-36, 16.38-39):** una Línea en camino se cierra en ciclo cuando el jugador une sus dos Puntas con una Avenida existente; `closed = true` lo marca. Al cerrar en partida cada Bus conserva su Sentido_de_Marcha y deja de rebotar en las antiguas Puntas (Req 16.12-13). No hay bajada por "sentido contrario": un Pasajero a bordo sigue en el Bus mientras su Ruta vigente use la Línea de ese Bus, y solo baja en un Transbordo, en una Estación de su Tipo o cuando la Ruta deja de usar esa Línea (Req 16.35-36). Como el ciclo pasa por todas sus Estaciones, el Bus llega a la Estación donde la Ruta indica Transbordo o entrega en a lo sumo una vuelta, incluso si la Ruta recorre el ciclo "hacia atrás". Un ciclo no se reabre ni se acorta; para cambiarlo el jugador lo borra y lo vuelve a trazar.
- **`step(state, dt)` subdivide `dt`** en subpasos de a lo sumo `0.1 s` para que un `dt` grande (pestaña en segundo plano) no salte Estaciones. Orden fijo por subpaso, determinista: `1) revelado de Etapas → 2) apariciones de Pasajeros → 3) movimiento de Buses (activos y en retirada) → 4) descensos y entregas → 5) abordajes → 6) recálculo de Rutas → 7) incremento de ω → 8) chequeo de derrota/victoria`. El mismo orden garantiza Req 16.42.
- **Agrupación en `evaluate` (Req 10.12):** `d*_k` depende solo de `(origen, tipo)` y `d_H` de `(origen, tipo)`; se memoiza por esa clave. Con la Tasa_de_Aparición inicial de 1 cada 20 s, `P` ronda los 600 Pasajeros en el Mapa_Bogotá y los 400 en el v1; la memoización mantiene estable el costo aunque la prueba de estrés suba `P` a 4 000.

## Architecture

```mermaid
flowchart TB
  rAF["requestAnimationFrame (UI)"] -->|"step(state, dt)"| step
  subgraph UI["src/ui — React + SVG (sin matematica)"]
    Board
    LineEditor["Line_Editor"]
    HUD
    FinalScreens["Pantallas_Finales"]
    MapEditor["Map_Editor + editorReducer (puro)"]
  end
  subgraph Core["src/core — TypeScript puro (sin React, testeable en Node)"]
    map["map.ts"]
    dijkstra["dijkstra.ts"]
    expanded["expanded.ts"]
    passengers["passengers.ts"]
    evaluate["evaluate.ts"]
    lines["lines.ts"]
    step["sim/step.ts"]
  end
  Board --> map
  MapEditor --> map
  LineEditor --> lines
  FinalScreens --> evaluate
  HUD --> step
  expanded --> dijkstra
  evaluate --> dijkstra
  evaluate --> expanded
  evaluate --> passengers
  passengers --> map
  lines --> expanded
  step --> lines
  step --> expanded
  step --> passengers
  step --> evaluate
```

La UI depende del Core; el Core no depende de la UI (Req 4). Solo la UI toca `requestAnimationFrame`, y cada callback invoca únicamente `step` (Req 4.5).

### Estructura de carpetas

```
src/
  core/
    map.ts            # MapData, GameMap, loadMap, serializeMap
    dijkstra.ts       # Graph<N>, dijkstra, distToType, pathTo
    expanded.ts       # Line, buildExpanded, playerDistToType
    passengers.ts     # mulberry32, buildSchedule, generatePassengers
    evaluate.ts       # evaluate, Thresholds
    lines.ts          # Line_Edit_Module: editLines, LineEdit, Notice
    sim/
      step.ts         # GameState, step, busesFor, BUS_SPEED
  ui/
    App.tsx           # React Router: "/" juego, "/editor" Map_Editor
    Board.tsx
    LineEditor.tsx
    HUD.tsx
    FinalScreens.tsx
    editor/
      MapEditor.tsx
      editorReducer.ts
  data/
    test-map.json     # Mapa_Prueba (~10 Estaciones, 3 en Etapa 1)
    bogota.json       # Mapa_Bogotá (v1 y luego completo)
docs/
  reparto.md  uso-ia.md  evidencias/
.github/ISSUE_TEMPLATE/historia-usuario.md
```

## Components and Interfaces

Firmas abreviadas; español en mensajes, inglés en identificadores.

### `core/map.ts` (Req 5, 6)

```typescript
export type ShapeType = 'circle' | 'square' | 'triangle' | 'star' | 'diamond';

export interface StationData { id: number; x: number; y: number; type: ShapeType; stage: number; }
export interface EdgeData { u: number; v: number; }
export interface MapData { stations: StationData[]; edges: EdgeData[]; }

export interface Avenue { u: number; v: number; w: number; }  // w entero >= 1 (Cuadritos)

export interface GameMap {
  stations: ReadonlyMap<number, StationData>;
  avenues: readonly Avenue[];
  adjacency: ReadonlyMap<number, ReadonlyArray<{ to: number; w: number }>>;
  stageCount: number;                       // m
  visibleAt(k: number): StationData[];      // V_k = { stage <= k }
}

export type MapErrorCode =
  | 'DUPLICATE_ID' | 'MISSING_STATION' | 'WEIGHT_TOO_SMALL'
  | 'DISCONNECTED_STAGE' | 'STAGE1_TYPES' | 'STAGE1_COUNT' | 'BAD_STRUCTURE';
export interface MapError { code: MapErrorCode; message: string; }  // message en español

export type LoadResult = { ok: true; map: GameMap } | { ok: false; error: MapError };

export function loadMap(json: unknown): LoadResult;   // calcula Pesos, valida (Req 5.2-5.9, 6.2)
export function serializeMap(data: MapData): string;  // JSON sin Pesos (Req 6.1)
```

`loadMap` acepta `x`, `y` no enteros (Req 5.9) aunque el Map_Editor los fije enteros. El Peso es `round(dist euclídea)` (Req 5.2).

### `core/dijkstra.ts` (Req 7)

```typescript
export interface Graph<N> {
  neighbors(node: N): ReadonlyArray<{ to: N; w: number }>;  // w entero >= 0
  key(node: N): string;                                     // identidad + desempate estable
}
export interface DijkstraResult<N> { dist: Map<string, number>; prev: Map<string, N | null>; }

export function dijkstra<N>(graph: Graph<N>, source: N): DijkstraResult<N>;
export function distToType<N>(graph: Graph<N>, source: N, targets: readonly N[]): number; // Infinity si ninguno alcanzable
export function pathTo<N>(result: DijkstraResult<N>, target: N): N[] | null;              // null si inalcanzable
```

Minimiza suma de Pesos, no saltos (Req 7.5). Cola de prioridad con desempate por `key` menor.

### `core/expanded.ts` (Req 9)

```typescript
export interface Line {
  id: number;            // j
  color: string;
  stations: number[];    // ids en orden a lo largo del camino/ciclo
  closed: boolean;       // ciclo
}
export interface ExpandedNode { station: number; line: number; }  // (v, j)

export function buildExpanded(lines: readonly Line[], map: GameMap): Graph<ExpandedNode>;
export function playerDistToType(lines: readonly Line[], map: GameMap, source: number, type: ShapeType): number; // d_H
```

Aristas de viaje `(u,j)-(v,j)` de Peso `w(uv)` por pares consecutivos; en ciclo se añade la arista última-primera (Req 9.4). Aristas de transbordo `(v,j)-(v,l)` de Peso 0 (Req 9.3). `d_H = ∞` si el origen no está en ninguna Línea (Req 9.6).

### `core/passengers.ts` (Req 8)

```typescript
export const SPAWN_MEAN_S = 20;  // media de tiempos entre llegadas (Tasa_de_Aparición inicial, Req 8.4)
export function mulberry32(seed: number): () => number;   // PRNG determinista en [0,1)

export interface Schedule {
  revealTimes: number[];  // revealTimes[j-1] = (j-1)*7
  evalStage: number;      // k
  duration: number;       // T_m = 390
  horizon: number;        // T_k: k<m -> k*7 (semiabierto); k=m -> 390 (cerrado)
}
export interface Passenger { id: number; origin: number; type: ShapeType; appearsAt: number; }

export function buildSchedule(map: GameMap, evalStage: number): Schedule;
export function generatePassengers(seed: number, map: GameMap, schedule: Schedule): Passenger[];
```

Un flujo `mulberry32` por Estación con semilla `hash(seed, id)`; tiempos entre llegadas exponenciales de media `SPAWN_MEAN_S = 20` s desde que la Estación entra en V_k (Req 8.4). Origen y Tipo se eligen entre las Estaciones_Visibles en `appearsAt` (Req 8.5, 8.6) con `θ ≠ τ(s)` (Req 8.7). Independiente de las Líneas (Req 8.3) y prefijo-consistente (Req 8.11).

### `core/evaluate.ts` (Req 10)

```typescript
export interface Thresholds { three: number; two: number; one: number; }  // 1.10, 1.25, 1.50
export const DEFAULT_THRESHOLDS: Thresholds;

export interface OptimalPath { passengerId: number; path: number[]; dist: number; }
export interface EvalResult {
  sStar: number; sH: number; r: number;
  stars: 0 | 1 | 2 | 3;
  optimalPaths: OptimalPath[];
  delivered: number;   // informativo
}

export function evaluate(
  P: readonly Passenger[], map: GameMap, k: number,
  lines: readonly Line[], thresholds?: Thresholds,
): EvalResult;
```

`d*_k` por Dijkstra en `G[V_k]`, `d_H` por `playerDistToType`. Memoiza por `(origin, type)` (Req 10.12). `P = ∅ ⇒ S*=0, S_H=0, r=1, 3★` sin dividir (Req 10.9). Algún `d_H=∞ ⇒ 0★` (Req 10.8). Umbral cumplido con igualdad asigna sus Estrellas (Req 10.7).

### `core/lines.ts` — Line_Edit_Module (Req 15, 16.17-16.22)

Función pura única que aplica toda edición de Líneas y la comparten el Line_Editor (Task 10, Modo_Evaluación) y la partida (Task 11, Modo_Partida). No muta el estado recibido y devuelve el estado nuevo con un Aviso opcional (Req 15.15).

```typescript
export type LineEdit =
  | { type: 'create'; stations: number[] }           // trazar (primer tramo)
  | { type: 'extend'; line: number; station: number } // extender por una Punta
  | { type: 'shorten'; line: number; end: 'head' | 'tail' } // acortar desde una Punta
  | { type: 'close'; line: number }                   // cerrar en ciclo
  | { type: 'delete'; line: number };                 // borrar

export type NoticeCode =
  | 'NO_AVENUE'          // 15.2  unir Estaciones sin Avenida
  | 'NOT_FROM_END'       // 15.5  acortar fuera de una Punta
  | 'SHORTEN_MIN'        // 15.6  acortar camino con n = 2
  | 'CYCLE_NO_SHORTEN'   // acortar un ciclo
  | 'MAX_LINES'          // 15.7  crear la 13.ª Línea
  | 'MAX_LINES_RETIRING' // 16.22 13.ª contando Líneas_en_Retirada
  | 'BUS_ON_SEGMENT'     // 16.20 acortar con un Bus en el tramo o sus extremos
  | 'RETIRING'           // 16.21 editar una Línea_en_Retirada (máxima prioridad)
  | 'DELETE_DEFERRED';   // 16.19 borrar con Buses en tránsito
export interface Notice { code: NoticeCode; message: string; }  // message en español

// state es GameState en Modo_Partida (con Buses) o un estado sin Buses en Modo_Evaluación.
export function editLines<S extends { lines: Line[] }>(
  state: S, edit: LineEdit,
): { state: S; notice?: Notice };
```

Reglas, en orden de prioridad:

1. **Línea_en_Retirada (Req 16.21):** si el objetivo de `extend`/`shorten`/`close` es una Línea_en_Retirada, rechaza con `RETIRING` ("Esta línea se está retirando") **antes** de cualquier otra comprobación.
2. **Cupo de 12 (Req 15.7, 16.22):** `create` cuando ya hay 12 Líneas —contando las Líneas_en_Retirada— se rechaza; si alguna de las 12 está en retirada el Aviso es `MAX_LINES_RETIRING` (indica que el cupo se libera cuando sus Buses lleguen a la siguiente Estación), si no `MAX_LINES`.
3. **Avenida inexistente (Req 15.2):** `create`/`extend` por un par sin Avenida → `NO_AVENUE`.
4. **Acortar (Req 15.4-15.6, 16.20):** `shorten` fuera de una Punta → `NOT_FROM_END`; sobre un camino con `n = 2` → `SHORTEN_MIN`; sobre un ciclo → `CYCLE_NO_SHORTEN`. En Modo_Partida, si algún Bus de esa Línea (activo o en retirada) circula por la Avenida que se quitaría o está en una de sus dos Estaciones extremas → `BUS_ON_SEGMENT` ("No se puede acortar ahora: hay un bus en ese tramo. Inténtalo en unos segundos"). Un `shorten` válido quita la Avenida de la Punta y su Estación: el Tramo_Eliminado es esa Avenida y `n_j` baja en 1 (Req 15.4).
5. **Borrar (Req 15.3, 16.17-16.19):** en Modo_Evaluación (sin Buses) elimina la Línea de inmediato, sin Aviso. En Modo_Partida la Línea sale de H de inmediato y pasa a Línea_en_Retirada con sus Buses como Bus_en_Retirada; si algún Bus circula por una Avenida, devuelve `DELETE_DEFERRED` ("La línea se eliminará cuando sus buses lleguen a la siguiente estación"). La eliminación efectiva de Buses y Línea la completa `step` (Req 16.23-16.29).

Los textos de cada Aviso viven en `lines.ts` (español) y los consumen el Line_Editor (Req 15.16) y el HUD (Req 18.9).

### `core/sim/step.ts` (Req 16, 17)

```typescript
export const BUS_SPEED = 1;                       // Cuadrito por segundo (Req 16.10)
export const MAX_SUBSTEP = 0.1;                   // s de Tiempo_de_Juego
export const WAIT_LIMIT = 60;                     // s (Req 17.4)
export function busesFor(n: number): number { return 1 + Math.floor(n / 5); }  // Req 16.7

export type BusStatus = 'active' | 'retiring';
export type PassengerStatus = 'waiting' | 'onboard' | 'delivered';

export interface SimBus {
  id: number; index: number; line: number; status: BusStatus;  // 'retiring' = Bus_en_Retirada
  from: number; to: number; progress: number;     // Avenida actual y distancia recorrida
  direction: 1 | -1;                               // sentido conservado también al cerrar ciclo (Req 16.13)
  onboard: number[];
}
export interface RouteHint { nextStation: number; line: number; }
export interface SimPassenger {
  id: number; origin: number; type: ShapeType; status: PassengerStatus;
  at: number | null; bus: number | null; omega: number; route: RouteHint | null;
}
export interface GameState {
  time: number; map: GameMap; seed: number;
  stage: number;                                   // Etapa vigente
  lines: Line[]; buses: SimBus[];
  retiring: number[];                              // ids de Líneas_en_Retirada (ocupan cupo y color, Req 16.17, 16.28)
  passengers: SimPassenger[];                      // aparecidos (waiting/onboard/delivered)
  pending: Passenger[];                            // futuros, ordenados por appearsAt
  delivered: number;
  outcome: 'playing' | 'win' | 'lose';
  pendingEdits: LineEdit[];                        // LineEdit de lines.ts, aplicadas por editLines
}
// LineEdit se importa de core/lines.ts (Line_Edit_Module).

export function createGame(seed: number, map: GameMap, lines: Line[]): GameState;
export function step(state: GameState, dt: number): GameState;  // pura (Req 16.1)
```

`step` es pura: no muta `state` ni produce efectos (Req 16.1); avanza el tiempo solo con `dt` (Req 16.2). Aplica las ediciones de `pendingEdits` con `editLines` (lines.ts), reconstruye H sin las Líneas_en_Retirada ni los Tramos_Eliminados y recalcula las Rutas de los que esperan (Req 16.15-16.16). Al borrar una Línea la pasa a `retiring` y sus Buses a `status: 'retiring'`: un Bus_en_Retirada no sube Pasajeros, termina su Avenida hasta la Estación_de_Descenso, entrega a los Pasajeros de ese Tipo e impone Descenso_Forzado al resto (quedan esperando con `ω = 0` y Ruta recalculada), y luego se elimina; cuando la Línea se queda sin Buses sale de `retiring` liberando cupo y color (Req 16.23-16.29). Un Pasajero a bordo sigue en su Bus mientras la Ruta recalculada en cada Estación siga usando esa Línea (Req 16.34-16.36).

### UI (Req 12, 13, 15, 18)

- `Board.tsx`: dibuja `G[V_k]` en SVG, formas por Tipo (●■▲★◆), Avenidas gris claro, Líneas de color; en Modo_Partida dibuja Buses con el color de su Línea (Req 12, 16.9).
- `LineEditor.tsx`: trazar/extender/acortar/cerrar/borrar Líneas delegando en `editLines` (lines.ts); en Modo_Evaluación muestra el Aviso que devuelve (Req 15.2, 15.5-15.7, 15.16).
- `editor/editorReducer.ts`: reductor **puro** `(MapData, EditorAction) => MapData` (Req 13.8).
- `editor/MapEditor.tsx`: lienzo `/editor`, snap a Cuadrícula entera, validación en vivo con `loadMap`, import/export JSON, fondo OpenStreetMap con atribución (Req 13).
- `HUD.tsx`: reloj, Líneas restantes (cuenta como usadas las Líneas_en_Retirada), contadores de espera y los Avisos que devuelve `editLines`; oculta S*, S_H, r, Estrellas (Req 18.1-18.2, 18.9).
- `FinalScreens.tsx`: victoria/derrota, Estrellas y métricas, Caminos_Óptimos, Entregados, botones de misma/otra Semilla (Req 18.4-18.8).

```typescript
export type EditorAction =
  | { type: 'ADD_STATION'; x: number; y: number }
  | { type: 'MOVE_STATION'; id: number; x: number; y: number }
  | { type: 'DELETE_STATION'; id: number }
  | { type: 'SET_TYPE'; id: number; shape: ShapeType }
  | { type: 'SET_STAGE'; id: number; stage: number }
  | { type: 'ADD_EDGE'; u: number; v: number }
  | { type: 'LOAD'; data: MapData };
export function editorReducer(state: MapData, action: EditorAction): MapData;
```

`ADD_STATION`/`MOVE_STATION` redondean a Cuadrito entero (Req 13.1-13.2); `DELETE_STATION` elimina la Estación y sus Avenidas (Req 13.3).

## Data Models

- **Grafo (Req, Glossary):** `G=(V,E,w)` no dirigido, `|V|≈50`, `w:E→Z⁺`. `V_k = { v : v.stage ≤ k }`, `V₁` exactamente 3 Estaciones con ≥2 Tipos.
- **Tipos:** `T = {circle, square, triangle, star, diamond}` (●■▲★◆).
- **Grafo H (Req 9):** nodos `(v,j)`; viaje `(u,j)-(v,j)` peso `w(uv)`; transbordo `(v,j)-(v,l)` peso 0.
- **Tiempo:** Cuadrito = unidad de distancia; `BUS_SPEED = 1` ⇒ Avenida de Peso `w` toma `w` s. Etapa `j` se revela en `(j-1)·7 s`; `Duración_de_Partida = 390 s`.

### Formato JSON del mapa

```json
{
  "stations": [
    { "id": 0, "x": 10, "y": 20, "type": "square",   "stage": 1 },
    { "id": 1, "x": 30, "y": 20, "type": "circle",   "stage": 1 },
    { "id": 2, "x": 20, "y": 40, "type": "star",     "stage": 1 }
  ],
  "edges": [ { "u": 0, "v": 1 }, { "u": 1, "v": 2 }, { "u": 0, "v": 2 } ]
}
```

Sin Pesos (los calcula `loadMap`). El **Mapa_Prueba** `src/data/test-map.json` tiene ~10 Estaciones, exactamente 3 en la Etapa 1 (dos Tipos distintos) y `G[V_k]` conexo en toda Etapa, de modo que supera `loadMap` (Req 5.10).

## Scaffold del proyecto (Task 1, Req 1, 2)

- **Vite** plantilla `react-ts`; `npm run build` termina sin errores (Req 1.1).
- **Scripts npm:** `dev` (Vite), `build` (`tsc && vite build`), `lint` (`eslint src`), `test` (`vitest --run`, una sola ejecución que termina) (Req 1.2-1.3). Nunca modo watch en CI.
- **Vitest + fast-check:** proyecto Vitest con dos entornos — `node` para `src/core` (sin DOM, Req 4.3) y `jsdom` para `src/ui` con React Testing Library.
- **ESLint** configurado sobre `src` sin errores (Req 1.3).
- **`.gitignore`** excluye `PROPUESTA.pdf`, `Proyecto final_ la matemática como motor del juego.pdf`, `node_modules`, `dist` (Req 1.4).
- **React Router:** `/` juego, `/editor` Map_Editor (Req 1.5); prueba de humo RTL en ambas rutas (Req 1.6).
- **Plantilla HU** `.github/ISSUE_TEMPLATE/historia-usuario.md` (Req 1.7); `docs/reparto.md`, `docs/uso-ia.md`, `docs/evidencias/` (Req 1.8).
- **Acciones que requieren el login de Sergio** (el Asistente entrega la lista de clics, Req 2.7): crear el GitHub_Project con columnas Backlog/En progreso/En revisión/Hecho y las tarjetas de HU; conectar el Repositorio a Vercel para publicar la URL (Req 1.9). Ambas no las puede hacer el Asistente.

## Correctness Properties

*Una propiedad es un comportamiento que debe cumplirse en toda ejecución válida del sistema: un enunciado formal, cuantificado universalmente ("para todo"), que sirve de puente entre la especificación y una garantía verificable de forma automática. Cada propiedad se prueba con fast-check (≥ 100 casos) y se anota con los requisitos que valida.*

### Property 1: Peso euclídeo redondeado

Para todo MapData válido, el Peso de cada Avenida calculado por `loadMap` es `round(distancia euclídea entre sus Estaciones extremas)` y es un entero ≥ 1.

**Validates: Requirements 5.2**

### Property 2: Coordenadas no enteras aceptadas

Para cualquier mapa con coordenadas `x`, `y` reales (no necesariamente enteras) por lo demás válido, `loadMap` no lo rechaza por el valor de las coordenadas.

**Validates: Requirements 5.9**

### Property 3: Ida y vuelta de la serialización

Para todo MapData válido `d`, `loadMap(JSON.parse(serializeMap(d)))` tiene éxito y produce un mapa equivalente a `loadMap(d)`: mismas Estaciones (id, x, y, type, stage) y mismas Avenidas con los mismos Pesos recomputados.

**Validates: Requirements 6.3**

### Property 4: Dijkstra minimiza la suma de Pesos

Para todo grafo ponderado con Pesos enteros no negativos y todo `source`: `dist(source, source) = 0`; para toda arista `u→v` se cumple `dist(v) ≤ dist(u) + w(uv)`; si `target` es alcanzable, `pathTo` devuelve un camino cuyo peso total es exactamente `dist(target)`; si no lo es, `distToType`/`dist` da `Infinity` y `pathTo` da `null`.

**Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**

### Property 5: Conexión por etapas

Para todo mapa que supera `loadMap`, toda Etapa `k` y todo Pasajero `p=(s,θ)` generado en una Etapa ≤ k, la distancia `d*_k(s,θ)` en `G[V_k]` es finita.

**Validates: Requirements 11.1**

### Property 6: El transbordo no cuesta

Para toda red de Líneas y toda Estación `v` presente en dos Líneas `j` y `l`, la arista de transbordo `(v,j)-(v,l)` de H tiene Peso 0; en consecuencia usar un transbordo nunca aumenta `d_H`.

**Validates: Requirements 9.3**

### Property 7: Origen sin Líneas es inalcanzable

Para toda Estación `s` que no pertenece a ninguna Línea y todo Tipo `θ`, `playerDistToType` devuelve `d_H(s,θ) = ∞`.

**Validates: Requirements 9.6**

### Property 8: P es determinista e independiente de las Líneas

Para toda Semilla, todo mapa y todo `schedule`, dos llamadas a `generatePassengers` producen listas idénticas, y la lista no cambia al cambiar las Líneas del jugador ni el estado de la partida.

**Validates: Requirements 8.3**

### Property 9: P es prefijo-consistente

Para toda Semilla, todo mapa y dos horizontes `T_a < T_b`, las dos listas generadas coinciden en todos los Pasajeros con `appearsAt < T_a` (mismo origen, Tipo e instante).

**Validates: Requirements 8.11**

### Property 10: Pasajeros bien formados

Para toda Semilla y todo Pasajero `p=(s,θ)` generado: `s` es una Estación_Visible en `p.appearsAt`, `θ` es un Tipo presente en alguna Estación_Visible en `p.appearsAt` y `θ ≠ τ(s)`.

**Validates: Requirements 8.5, 8.6, 8.7**

### Property 11: Rango temporal de P según la Etapa

Para toda Semilla, si `schedule.evalStage = k < m` todo `appearsAt ∈ [0, k·7)`; si `k = m` todo `appearsAt ∈ [0, 390]`.

**Validates: Requirements 8.9, 8.10**

### Property 12: Tasa de aparición

Para al menos 100 Semillas y un `schedule` sintético lo bastante largo para que las `n` Estaciones del mapa sean visibles durante un intervalo de duración `D` con cantidad esperada `n·D/20 ≥ 2 000` Pasajeros, la cantidad generada en ese intervalo difiere de `n·D/20` en no más del 10 %.

**Validates: Requirements 8.13**

### Property 13: Cota inferior y razón ≥ 1

Para Semillas, Etapas y conjuntos de Líneas válidos, cada Pasajero cumple `d*_k(p) ≤ d_H(p)`; por tanto `S* ≤ S_H` y, cuando `S* > 0`, `r = S_H/S* ≥ 1`.

*Demostración (proyección):* sea `π(v,j) = v`. Cada arista de viaje `(u,j)-(v,j)` de H se proyecta en la Avenida `uv` de `G[V_k]` con el mismo Peso `w(uv)`, y cada arista de transbordo `(v,j)-(v,l)` se proyecta en el vértice `v` con peso 0. Luego todo camino de H de `(s,·)` a un nodo de Tipo `θ` se proyecta en un paseo de `G[V_k]` de `s` a `V_θ` del mismo peso. Como `d*_k` es el mínimo sobre los paseos de `G[V_k]`, `d*_k(p) ≤ d_H(p)`. Sumando sobre `P`: `S* ≤ S_H`.

**Validates: Requirements 11.2**

### Property 14: Monotonía de las Estrellas

Para cualesquiera `r₁ ≤ r₂`, las Estrellas asignadas a `r₁` son ≥ que las asignadas a `r₂`.

*Demostración:* `stars(r)` es escalonada no creciente (`3` si `r ≤ 1.10`, `2` si `r ≤ 1.25`, `1` si `r ≤ 1.50`, `0` si `r > 1.50`); cada escalón solo baja al crecer `r`, de donde `r₁ ≤ r₂ ⇒ stars(r₁) ≥ stars(r₂)`.

**Validates: Requirements 11.3**

### Property 15: P vacío

Para toda entrada, `S* = 0` si y solo si `P = ∅` (cada Pasajero aporta `d*_k ≥ 1` por `θ ≠ τ(s)` y Pesos ≥ 1); y cuando `P = ∅`, `evaluate` devuelve `S_H = 0`, `r = 1` y `3★` sin dividir.

**Validates: Requirements 10.9, 10.13**

### Property 16: Puntuación idéntica con y sin simulación

Para los mismos `P`, `map`, `k` y `lines`, `evaluate` devuelve el mismo `S*`, `S_H`, `r` y Estrellas, se haya simulado antes o no.

**Validates: Requirements 17.7, 18.3**

### Property 17: Estaciones del editor en Cuadritos enteros

Para toda posición real donde el usuario coloca (`ADD_STATION`) o suelta (`MOVE_STATION`) una Estación, las coordenadas resultantes `x`, `y` son enteros.

**Validates: Requirements 13.1, 13.2**

### Property 18: Borrar una Estación elimina sus Avenidas

Para todo MapData y toda Estación `id`, tras `DELETE_STATION` no queda ninguna arista con `u = id` ni `v = id`, y la Estación desaparece.

**Validates: Requirements 13.3**

### Property 19: Acortar un camino desde una Punta

Para toda Línea en camino con `n ≥ 3`, acortarla desde una de sus Puntas produce una Línea de `n − 1` Estaciones cuyo Tramo_Eliminado es exactamente la Avenida de esa Punta.

**Validates: Requirements 15.4**

### Property 20: Número de Buses

Para todo `n ≥ 2`, una Línea de `n` Estaciones tiene `1 + ⌊n/5⌋` Buses activos.

**Validates: Requirements 16.7**

### Property 21: Estación de salida de los Buses

Para todo índice `i`: en una Línea en camino el i-ésimo Bus sale de la primera Estación si `i` es impar y de la última si `i` es par; en una Línea en ciclo todos los Buses salen de la primera Estación.

**Validates: Requirements 16.5, 16.6**

### Property 22: Ningún Pasajero a bordo de un Bus inexistente, y plazo de retirada

Para toda secuencia aleatoria de ediciones de Líneas y de valores de `dt`, todo Pasajero `onboard` referencia un Bus que existe en el estado; y si una Línea se borra en el instante `t`, ninguno de sus Buses sigue existiendo en un estado con Tiempo_de_Juego ≥ `t + W / BUS_SPEED`, donde `W` es el mayor Peso de sus Avenidas.

**Validates: Requirements 16.29, 16.30, 16.49**

### Property 23: Simulación determinista

Para la misma Semilla, las mismas Líneas, la misma secuencia de `dt` y la misma secuencia de ediciones en los mismos instantes, `step` produce el mismo estado final.

**Validates: Requirements 16.42**

### Property 24: Reinicio del contador de espera

Para todo Pasajero que pasa de `onboard` a `waiting` (por Transbordo, por falta de Ruta o por Descenso_Forzado), su `ω` queda en 0 inmediatamente después de bajar.

**Validates: Requirements 17.3**

### Property 25: Acortar se rechaza exactamente cuando hay un Bus en el tramo

Para todo estado de Modo_Partida y toda edición `shorten` válida en lo estructural (desde una Punta de un camino con `n ≥ 3`), `editLines` la rechaza con el Aviso `BUS_ON_SEGMENT` y deja las Líneas sin cambios si y solo si algún Bus de esa Línea (activo o en retirada) circula por la Avenida que se quitaría o se encuentra en una de sus dos Estaciones extremas.

**Validates: Requirements 16.20**

### Property 26: Una Línea_en_Retirada no se puede editar

Para toda Línea_en_Retirada y toda edición `extend`, `shorten` o `close` dirigida a ella, `editLines` devuelve el Aviso `RETIRING` con prioridad sobre cualquier otro Aviso y deja el estado sin cambios.

**Validates: Requirements 16.21**

### Property 27: Nunca más de 12 Líneas

Para todo estado y toda secuencia de ediciones `create`, el número de Líneas contando las Líneas_en_Retirada nunca supera 12; un `create` que lo excedería se rechaza con `MAX_LINES` o `MAX_LINES_RETIRING`.

**Validates: Requirements 15.7, 16.22**

### Property 28: Progreso en los ciclos

Para toda Línea en ciclo y todo Pasajero a bordo de un Bus de ese ciclo cuya Ruta vigente siga usando esa Línea, el Pasajero llega a la Estación en la que baja (Transbordo o entrega) en a lo sumo una vuelta del ciclo, aunque la Ruta recorra el ciclo en el sentido contrario al del Bus.

**Validates: Requirements 16.36, 16.39**

### Limitaciones del modelo

- Los Buses no tienen capacidad máxima (Req 20.5).
- `S*` supone Líneas ilimitadas, por lo que puede no alcanzarse con el máximo de 12 Líneas; `r ≥ 1` y las Estrellas miden la cercanía a ese óptimo ideal.
- Hallar la mejor distribución de Líneas es NP-difícil; por eso la pantalla de derrota muestra los Caminos_Óptimos por Pasajero y no una red óptima (Req 20.6).

## Error Handling

### Validación de `loadMap` (Req 5, 6.2)

`loadMap` nunca lanza: devuelve `{ ok: false, error: { code, message } }` con `message` en español. Casos:

| code | Causa | Mensaje (forma) |
| --- | --- | --- |
| `DUPLICATE_ID` | Dos Estaciones con el mismo `id` | indica el `id` repetido |
| `MISSING_STATION` | Avenida con `id` inexistente | indica la Avenida y el `id` |
| `WEIGHT_TOO_SMALL` | Peso calculado < 1 | indica la Avenida afectada |
| `DISCONNECTED_STAGE` | `G[V_k]` no conexo | indica la Etapa `k` |
| `STAGE1_TYPES` | `V₁` con < 2 Tipos | indica el incumplimiento |
| `STAGE1_COUNT` | Etapa 1 ≠ 3 Estaciones | indica cuántas hay y que se exigen 3 |
| `BAD_STRUCTURE` | JSON sin forma de MapData | indica el campo faltante o inválido |

### Avisos del `Line_Edit_Module` (Req 15, 16.19-16.22)

`editLines` nunca lanza: devuelve `{ state, notice? }` con `message` en español. El Line_Editor muestra el Aviso en Modo_Evaluación (15.16) y el HUD en Modo_Partida (18.9). `RETIRING` tiene prioridad sobre cualquier otro Aviso de la misma edición.

| code | Causa | Mensaje (forma) |
| --- | --- | --- |
| `NO_AVENUE` | Unir Estaciones sin Avenida (15.2) | las Líneas solo recorren Avenidas |
| `NOT_FROM_END` | Acortar fuera de una Punta (15.5) | solo se acortan desde una Punta, no se parten por el medio |
| `SHORTEN_MIN` | Acortar un camino con `n = 2` (15.6) | debe borrar la Línea completa |
| `CYCLE_NO_SHORTEN` | Acortar un ciclo | debe borrar la Línea completa |
| `MAX_LINES` | Crear la 13.ª Línea (15.7) | máximo de 12 Líneas |
| `MAX_LINES_RETIRING` | 13.ª contando Líneas_en_Retirada (16.22) | máximo de 12 Líneas; el cupo se libera cuando los buses de la línea en retirada lleguen a la siguiente estación |
| `BUS_ON_SEGMENT` | Acortar con un Bus en el tramo o sus extremos (16.20) | No se puede acortar ahora: hay un bus en ese tramo. Inténtalo en unos segundos |
| `RETIRING` | Editar una Línea_en_Retirada (16.21) | Esta línea se está retirando |
| `DELETE_DEFERRED` | Borrar con Buses en tránsito (16.19) | La línea se eliminará cuando sus buses lleguen a la siguiente estación |

### Simulación (Req 16)

El Descenso_Forzado es la salvaguarda al borrar una Línea: todo Bus_en_Retirada termina su Avenida hasta la Estación_de_Descenso y baja ahí a los Pasajeros que no entrega, que quedan esperando con `ω = 0` y Ruta recalculada. No existe fallback por Estación_Más_Cercana ni por Posición_del_Bus: sería código muerto, porque `V_k` solo crece y `E` es fijo, así que un Bus_en_Retirada siempre alcanza la Estación donde termina su Avenida actual. `step` nunca deja un Pasajero `onboard` apuntando a un Bus eliminado (Property 22).

## Testing Strategy

Enfoque dual (Req 4.3): pruebas de ejemplo para casos concretos, fronteras y errores; pruebas de propiedad (fast-check) para los invariantes universales. El Core se prueba en Node sin DOM; la UI con React Testing Library en jsdom.

**Configuración de las pruebas de propiedad:**
- Biblioteca: **fast-check** (no se implementa PBT a mano).
- Mínimo **100 iteraciones** por propiedad.
- Generadores reutilizables: `arbMapData` (mapas válidos: ids únicos, Etapa 1 con 3 Estaciones y ≥ 2 Tipos, `G[V_k]` conexo), `arbLines` (Líneas que solo recorren Avenidas, con ciclos), `arbGraph` (grafos ponderados no negativos), `arbSeed`, `arbDtSeq`, `arbLineEdits`.
- Cada prueba de propiedad se etiqueta con un comentario: **Feature: transmigraph, Property {N}: {texto de la propiedad}** y se implementa con un único test.

### Propiedad → archivo de prueba

| Propiedad | Archivo |
| --- | --- |
| 1, 2, 3 | `src/core/map.test.ts` |
| 4 | `src/core/dijkstra.test.ts` |
| 6, 7 | `src/core/expanded.test.ts` |
| 8, 9, 10, 11, 12 | `src/core/passengers.test.ts` |
| 5, 13, 14, 15, 16 | `src/core/evaluate.test.ts` |
| 19, 25, 26, 27 | `src/core/lines.test.ts` |
| 20, 21, 22, 23, 24, 28 | `src/core/sim/step.test.ts` |
| 17, 18 | `src/ui/editor/editorReducer.test.ts` |

### Pruebas de ejemplo y de integración

- `map.test.ts`: un ejemplo por error de validación (Req 5.3–5.8, 6.2) verificando `code` y mensaje.
- `dijkstra.test.ts`: resultados a mano, nodo inalcanzable y Tipo más cercano en distancia ≠ en saltos (Req 7.6).
- `lines.test.ts`: acortar una Línea de 5 Estaciones deja 4 con la Avenida de la Punta como Tramo_Eliminado; acortar fuera de una Punta, con `n = 2` o sobre un ciclo se rechaza con Aviso; en Modo_Evaluación borrar elimina de inmediato y `editLines` no muta el estado recibido; en Modo_Partida, Avisos `BUS_ON_SEGMENT`, `RETIRING`, `DELETE_DEFERRED` y creación de la 13.ª Línea contando las retiradas (Req 15.17, 16.46).
- `sim/step.test.ts`: escenarios con `dt` fijos para revelado, entrega, Transbordo, Descenso_Forzado, rebote en Punta, conservación del sentido al cerrar un ciclo, Buses 4/5/12 → 1/2/3, borrado de una Línea con Buses en tránsito (Aviso diferido y plazo `t + W/BUS_SPEED` de Req 16.29), ciclo de 4 Estaciones con 1 Bus y Pasajero con Ruta hacia atrás que llega a su Tipo (Req 16.48), derrota a 61 s y no a 60 s (Req 16.43–16.48, 17.8).
- `Board.test.tsx` (RTL): por cada Etapa del Mapa_Prueba, el Board muestra exactamente `V_k` (Req 12.6).
- Humo de rutas `/` y `/editor` (Req 1.6); snapshot de `bogota.json` (Req 14.5, 19.3).

## Trazabilidad requisito → archivo

| Requisito | Archivo principal |
| --- | --- |
| 1, 2, 3 | configuración del repo, `docs/`, `.github/` |
| 4 | separación `src/core` ↔ `src/ui` |
| 5, 6 | `src/core/map.ts` |
| 7 | `src/core/dijkstra.ts` |
| 8 | `src/core/passengers.ts` |
| 9 | `src/core/expanded.ts` |
| 10, 11 | `src/core/evaluate.ts` |
| 12 | `src/ui/Board.tsx` |
| 13 | `src/ui/editor/MapEditor.tsx`, `editorReducer.ts` |
| 14, 19 | `src/data/bogota.json` |
| 15 | `src/core/lines.ts`, `src/ui/LineEditor.tsx` |
| 16, 17 | `src/core/lines.ts`, `src/core/sim/step.ts` |
| 18 | `src/ui/HUD.tsx`, `src/ui/FinalScreens.tsx` |
| 20, 21 | `docs/` (Documento_Matematico, Video, cierre) |
| 22 | `src/data/transmilenio.json` (Task 17, opcional) |

## Orden de implementación (Tasks 1–17)

AVANCE (antes del 7 dic): **1** scaffold → **2** `map.ts` → **3** `dijkstra.ts` → **4** `passengers.ts` → **5** `expanded.ts` → **6** `evaluate.ts` + propiedades → **7** `Board` → **8** `Map_Editor` → **9** `bogota.json` v1 → **10** `lines.ts` (Line_Edit_Module) + `Line_Editor` + Evaluar.

ENTREGA FINAL (antes del 14 dic): **11** `sim/step.ts` → **12** espera/derrota/victoria → **13** HUD y Pantallas_Finales → **14** Mapa_Bogotá completo y balance → **15** Documento_Matematico → **16** Video y cierre. **17** red real de TransMilenio (opcional, sin retrasar 11–16).

Cada Task termina con el visto bueno de Sergio antes de la siguiente (Req 2.8).
