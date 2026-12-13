# Design Document: optimo-referencia

## Overview

Esta feature redefine el óptimo de puntuación como una **red de referencia factible** (≤ 10 líneas) en vez del óptimo absoluto del grafo. El cambio es ADITIVO sobre `evaluate`: sin red de referencia el comportamiento es el clásico (`S* = Σ d*_k`); con red de referencia, `S* = S_ref = Σ playerDistToType(lineasReferencia, …)` y `r = S_H / S_ref`.

La idea clave que mantiene el diseño simple y correcto: la red de referencia "son unas líneas más", así que `S_ref` se calcula con la MISMA función que `S_H` (`playerDistToType` de `src/core/expanded.ts`), solo cambiando las líneas que recibe. No se inventa una métrica nueva, no se toca `starsFor`, y las pruebas existentes de `evaluate` (que llaman sin referencia) siguen verdes sin modificarse.

Flujo de extremo a extremo:

1. El usuario traza una red en el Modo_Diseño (LineEditor en `GamePage.tsx`).
2. Pulsa "Guardar como óptima" → se valida que la red conecta a todos los pasajeros evaluables y se serializa a un Archivo_Referencia.
3. El Archivo_Referencia (`src/data/referencia-bogota.json` y/o `localStorage`) persiste la red.
4. En la partida real, al desenlace, `checkOutcome` carga la red de referencia y la pasa a `evaluate`, que usa `S_ref` para las Estrellas.

### Hallazgos de la investigación del código

- `evaluate(P, map, k, lines, thresholds?, delivered?)` en `src/core/evaluate.ts` ya separa `S*` (vía `dStar`) de `S_H` (vía `dH` → `playerDistToType`). Añadir referencia es sustituir el cálculo de `sStar` cuando llegan líneas de referencia. (`src/core/evaluate.ts:126`)
- `playerDistToType(lines, map, source, type)` en `src/core/expanded.ts:163` devuelve la distancia real por una red de líneas, o `Infinity` si el origen no está en ninguna línea o no hay ruta al tipo. Sirve tal cual para `S_ref`. (`src/core/expanded.ts:163`)
- `starsFor(r, thresholds)` ya da 3★ para `r ≤ three` y 0★ para `r` no finito. Con `r < 1` cae en 3★ sin cambios. (`src/core/evaluate.ts`, función `starsFor`)
- `Line` es `{ id: number; color: string; stations: number[]; closed: boolean }`. (`src/core/expanded.ts:27`)
- `createGame(seed, map, lines)` en `src/core/sim/step.ts:142` ya inyecta datos puros al Core; `stationRevealTimes` entra como dato precomputado al construir el Schedule. Es el patrón a imitar para la red de referencia: dato inyectado, no acceso a la UI.
- `checkOutcome`/`finalize` en `src/core/sim/step.ts` llaman a `evaluate(P, map, stage, lines, DEFAULT_THRESHOLDS, delivered)` al desenlace (`src/core/sim/step.ts:1234`). Es el único punto donde hay que pasar la referencia en la partida.
- La UI carga datos JSON con `import … from '../data/*.json'` y `loadMap` (p. ej. `Board.waitIndicator.test.tsx` importa `bogota.json`). El Archivo_Referencia seguirá ese patrón de import estático + lectura opcional de `localStorage`.

## Architecture

```mermaid
flowchart TD
  subgraph UI
    LE[LineEditor / GamePage<br/>Modo Diseño]
    BTN["Botón Guardar como óptima"]
    RES[MatchEndScreen / ResultScreen]
  end
  subgraph Datos
    REF[(referencia-bogota.json<br/>/ localStorage)]
  end
  subgraph Core
    REFMOD[reference.ts<br/>serialize / parse / validate]
    EVAL["evaluate(P, map, k, lines, opts)"]
    STEP[step.ts<br/>createGame / checkOutcome]
    PDT[playerDistToType]
  end

  LE --> BTN
  BTN -->|serializa lineas trazadas| REFMOD
  REFMOD -->|valida rutas| PDT
  REFMOD -->|persiste| REF
  REF -->|carga Line[]| STEP
  STEP -->|reference = Line[]| EVAL
  EVAL -->|S_ref| PDT
  EVAL -->|S_H| PDT
  EVAL --> RES
```

Principios:

- **El Core no conoce la UI.** La red de referencia llega a `evaluate` como argumento de datos (`Line[]`), igual que `stationRevealTimes` llega a `createGame` como mapa precomputado.
- **Una sola métrica.** `S_ref` y `S_H` usan `playerDistToType`. El grafo expandido y Dijkstra no cambian.
- **Cambio mínimo en `evaluate`.** Un parámetro opcional adicional; la ruta sin referencia es el código actual intacto.

## Components and Interfaces

### 1. `evaluate` (modificado, aditivo) — `src/core/evaluate.ts`

Firma elegida (opciones agrupadas en un objeto opcional al final, para no desplazar parámetros posicionales existentes y mantener verdes las llamadas actuales):

```ts
export interface EvaluateOptions {
  /** Red de referencia factible. Si se pasa, S* = S_ref = Σ playerDistToType(reference, …). */
  reference?: readonly Line[];
}

export function evaluate(
  P: readonly Passenger[],
  map: GameMap,
  k: number,
  lines: readonly Line[],
  thresholds: Thresholds = DEFAULT_THRESHOLDS,
  delivered = 0,
  options: EvaluateOptions = {},
): EvalResult;
```

Decisión de firma: un 7.º parámetro opcional `options` con `reference?`. Todas las llamadas existentes (`evaluate(P, map, k, lines)`, `evaluate(P, map, k, lines, DEFAULT_THRESHOLDS)`, `evaluate(…, DEFAULT_THRESHOLDS, delivered)`) siguen compilando y produciendo el mismo resultado, porque `options` por defecto es `{}` y `reference` queda `undefined`. Alternativa descartada: añadir `reference` como parámetro posicional entre `lines` y `thresholds` rompería la posición de `thresholds`/`delivered` y las pruebas. Alternativa descartada: una función nueva `evaluateWithReference` duplicaría la lógica de `S_H` y Estrellas.

Comportamiento:

- `options.reference === undefined` → rama clásica: `sStar` se calcula con `dStar` (Dijkstra sobre `G[V_k]`). `optimalPaths` se rellena como hoy.
- `options.reference` definido → `sStar = Σ playerDistToType(reference, map, p.origin, p.type)` sobre P. En este caso `optimalPaths` se deja vacío o se reconstruye desde la referencia (decisión de diseño: dejar `optimalPaths = []` cuando hay referencia, porque el Camino_Óptimo del grafo ya no es el óptimo mostrado; la UI de comparación usará las líneas de referencia directamente). Documentar en el código.
- `r = sH / sStar`; con referencia, `sStar = S_ref`. El resto (`starsFor`, P vacío, propagación de `Infinity`) sin cambios.

`EvalResult` gana un campo informativo opcional para que la UI sepa qué óptimo se usó:

```ts
export interface EvalResult {
  sStar: number;        // S* clásico o S_ref según el modo
  sH: number;
  r: number;
  stars: 0 | 1 | 2 | 3;
  optimalPaths: OptimalPath[]; // vacío cuando se usa reference
  delivered: number;
  usedReference: boolean;      // NUEVO: true si sStar = S_ref
}
```

### 2. Módulo de referencia — `src/core/reference.ts` (nuevo, puro)

```ts
export interface ReferenceFile {
  version: 1;
  lines: Line[];
}

/** Serializa líneas de referencia a texto JSON (UTF-8, sin BOM). */
export function serializeReference(lines: readonly Line[]): string;

/** Lee un texto/objeto y devuelve Line[] o un error controlado. */
export type ParseResult =
  | { ok: true; lines: Line[] }
  | { ok: false; error: { code: string; message: string } };
export function parseReference(input: unknown): ParseResult;

/**
 * Valida que la red de referencia conecta a todos los Pasajeros evaluables:
 * ningún playerDistToType(reference, map, origin, type) es Infinity.
 * Devuelve la lista de Pasajeros sin ruta (vacía si la referencia es completa).
 */
export function unreachablePassengers(
  reference: readonly Line[],
  map: GameMap,
  passengers: readonly Passenger[],
): Passenger[];
```

Este módulo es puro y vive en el Core; la UI lo usa para serializar/validar, y `step.ts`/la carga de datos lo usa para parsear. Comentarios y mensajes en español.

### 3. Captura en el Modo diseño — `src/ui/LineEditor.tsx` + `src/ui/pages/GamePage.tsx`

- Botón nuevo "Guardar como óptima" en la zona de controles del LineEditor (o de GamePage, donde viven las líneas trazadas y el mapa).
- Al pulsar:
  1. Toma las líneas trazadas y el mapa actual.
  2. Llama a `unreachablePassengers(lines, map, passengersEvaluables)`. Si hay pasajeros sin ruta → muestra un Aviso en español (Req 4.2) y NO guarda.
  3. Si la red es completa, llama a `serializeReference(lines)`.
  4. **Mecanismo de persistencia (decisión):** doble vía, por practicidad en navegador:
     - **localStorage** con la clave `transmigraph:referencia-bogota` (fuente de verdad en runtime, lectura inmediata sin recargar).
     - **Descarga de JSON** del contenido serializado, con una instrucción en español que indica guardar el archivo en `src/data/referencia-bogota.json` para que quede versionado en el repo.
  - Rationale: el navegador no escribe archivos del repo. `localStorage` da efecto inmediato en la sesión; la descarga permite versionar la referencia en Git. El Archivo_Referencia versionado es el valor por defecto cargado por import estático; `localStorage` lo sobreescribe si existe.

### 4. Consumo en la partida — `src/core/sim/step.ts`

- La red de referencia llega al Core como dato: se añade un parámetro de datos a la creación del juego o se pasa a `evaluate` dentro de `checkOutcome`. Decisión: guardar la referencia en `GameState` como `reference?: Line[]`, poblada por `createGame(seed, map, lines, options?)` donde `options?.reference` es el `Line[]` ya parseado por la capa de datos (mismo patrón que `stationRevealTimes`, que se precomputa fuera y entra como dato).
- `checkOutcome`/`finalize` pasa `state.reference` a `evaluate` como `{ reference: state.reference }`. Si `state.reference` es `undefined`, la llamada es la clásica (Req 7.3).
- La capa de UI (GamePage al iniciar la partida) carga la referencia: lee `localStorage` y, si no hay, el import estático de `src/data/referencia-bogota.json`; la parsea con `parseReference` y la pasa a `createGame`.

## Data Models

### `Line` (existente, sin cambios)

```ts
interface Line {
  id: number;
  color: string;
  stations: number[]; // ids de estación en orden
  closed: boolean;    // ciclo
}
```

### `ReferenceFile` (nuevo) — formato de `src/data/referencia-bogota.json`

```jsonc
{
  "version": 1,
  "lines": [
    { "id": 0, "color": "#e6194b", "stations": [3, 7, 12, 20], "closed": false }
  ]
}
```

- UTF-8 sin BOM. Claves estables (`version`, `lines`).
- `version` permite evolucionar el formato sin romper la carga.

### `EvaluateOptions` y extensión de `EvalResult`

Definidas arriba. `usedReference: boolean` es informativo; no afecta a `r` ni a las Estrellas.

### `GameState.reference?` (extensión en `step.ts`)

Campo opcional `reference?: Line[]`; `undefined` preserva el comportamiento clásico de la partida.

## Correctness Properties

*Una propiedad es una característica o comportamiento que debe cumplirse en todas las ejecuciones válidas del sistema; es un enunciado formal de lo que el sistema debe hacer. Las propiedades conectan la especificación legible por humanos con garantías de corrección verificables por máquina.*

### Property 1: Equivalencia clásica sin referencia

*Para todo* mapa, toda Etapa `k`, todo conjunto de Pasajeros P y todo conjunto de Líneas del jugador, `evaluate(P, map, k, lines)` y `evaluate(P, map, k, lines, DEFAULT_THRESHOLDS, 0, {})` SHALL producir el mismo `sStar`, `sH`, `r` y `stars` que la versión clásica (sin `reference`).

**Validates: Requirements 1.1, 1.4**

### Property 2: S_ref es la suma de playerDistToType sobre la referencia

*Para toda* red de referencia dada, todo mapa y todo conjunto de Pasajeros P, al evaluar con esa referencia, `sStar` reportado SHALL ser igual a `Σ playerDistToType(reference, map, p.origin, p.type)` para `p ∈ P`, y `r` SHALL ser `sH / sStar`.

**Validates: Requirements 1.2, 1.3**

### Property 3: Red del jugador igual a la referencia da r = 1

*Para toda* red de referencia que conecte a todos los Pasajeros de P, evaluar con la Red_Jugador IGUAL a la referencia SHALL producir `r = 1` y 3★.

**Validates: Requirements 2.1, 2.4**

### Property 4: Monotonía del cociente respecto al costo del jugador

*Para toda* red de referencia completa sobre P: si la Red_Jugador tiene costo total `S_H` menor que `S_ref` entonces `r < 1`; si es igual entonces `r = 1`; si es mayor (y finito) entonces `r > 1`.

**Validates: Requirements 2.1, 2.2, 2.3**

### Property 5: r ≤ 1 implica 3★

*Para todo* resultado de evaluación con referencia donde `r` es finito y `r ≤ three`, `starsFor(r, thresholds)` SHALL devolver 3★; en particular todo `r ≤ 1` obtiene 3★.

**Validates: Requirements 2.4, 2.5**

### Property 6: Round-trip de serialización de la referencia

*Para todo* conjunto de Líneas válido, `parseReference(serializeReference(lines))` SHALL devolver `{ ok: true, lines }` con un conjunto de Líneas equivalente al original.

**Validates: Requirements 6.1, 6.2, 6.3**

### Property 7: Referencia incompleta se detecta

*Para toda* red de referencia y todo conjunto de Pasajeros P, `unreachablePassengers(reference, map, P)` SHALL devolver exactamente el conjunto de Pasajeros `p` para los que `playerDistToType(reference, map, p.origin, p.type)` es `Infinity`.

**Validates: Requirements 4.1, 4.2**

### Property 8: Propagación de d_ref infinito

*Para toda* red de referencia y P tal que algún Pasajero no tiene ruta en la referencia, evaluar con esa referencia SHALL producir `sStar = Infinity`, `r = 0` y las Estrellas correspondientes a `r = 0` (3★ por la regla `r ≤ three`), caso que la validación de guardado debe prevenir.

**Validates: Requirements 4.3**

## Error Handling

- **Parseo inválido del Archivo_Referencia:** `parseReference` devuelve `{ ok: false, error }` con mensaje en español; nunca lanza. La partida sigue con el modo clásico (sin referencia) y la UI muestra un aviso.
- **Referencia incompleta al guardar:** `unreachablePassengers` devuelve la lista de pasajeros sin ruta; el botón "Guardar como óptima" rechaza el guardado y muestra el aviso (Req 4.2). No se persiste nada.
- **`d_ref = Infinity` en evaluación (caso borde):** si pese a la validación llega una referencia incompleta, `evaluate` propaga `sStar = Infinity` y `r = 0` de forma determinista (Req 4.3). No es un crash.
- **localStorage no disponible o corrupto:** la carga cae al import estático de `referencia-bogota.json`; si este tampoco existe/valida, la partida usa el modo clásico.

## Testing Strategy

Esta feature contiene lógica pura (cálculo de `S_ref`, serialización, validación de alcanzabilidad) con comportamiento que varía con la entrada: es adecuada para property-based testing con `fast-check`, la librería ya usada en el repo (ver `src/core/*.property.test.ts`). La captura en el Modo_Diseño (botón, descarga) y la carga desde `localStorage`/import son interacción/IO: se cubren con pruebas de ejemplo y de componentes, no con PBT.

### Property-based tests (fast-check, ≥ 100 iteraciones)

- Cada property test referencia su propiedad de diseño con el tag `Feature: optimo-referencia, Property {n}: {texto}`.
- Se reutilizan los arbitraries existentes (`src/core/testing/arbitraries.ts`) para mapas y líneas válidas.
- Cobertura:
  - Property 1 — equivalencia clásica (sin referencia == llamada con `{}`).
  - Property 2 — `sStar == Σ playerDistToType(reference, …)` y `r == sH/sStar`.
  - Property 3 — jugador == referencia ⇒ `r = 1`, 3★.
  - Property 4 — monotonía `r` según costo del jugador (construir jugador mejor/igual/peor que la referencia de forma controlada).
  - Property 5 — `r ≤ three` ⇒ 3★ (reusa/compone `starsFor`).
  - Property 6 — round-trip `parseReference(serializeReference(x))`.
  - Property 7 — `unreachablePassengers` = conjunto exacto de pasajeros con `d_ref = Infinity`.
  - Property 8 — referencia incompleta ⇒ `sStar = Infinity`, `r = 0`.

### Unit / example tests

- `evaluate` con referencia en un mapa pequeño construido a mano: valores exactos de `S_ref`, `S_H`, `r` y estrellas (incluye `r < 1`).
- `parseReference` con entradas inválidas (JSON mal formado, campos faltantes, tipos erróneos) ⇒ `{ ok: false }` sin excepción.
- Carga desde `localStorage` presente/ausente/corrupto ⇒ fallback correcto.
- Las pruebas existentes de `evaluate` (`evaluate.test.ts`, `evaluate.property.test.ts`, `evaluate.theorem.property.test.ts`) SE EJECUTAN SIN CAMBIOS y deben seguir verdes (Req 1.4). El teorema `S_H ≥ S*` solo se prueba en la rama clásica (sin referencia); se documenta que deja de aplicar con referencia.

### Component / UI tests

- Botón "Guardar como óptima" visible en el Modo_Diseño (Req 5.1).
- Pulsarlo con red completa ⇒ invoca serialización y persistencia (mock de descarga/localStorage); con red incompleta ⇒ muestra aviso y no persiste (Req 4.2, 5.2, 5.3).
- `checkOutcome` usa la referencia cuando `state.reference` está definida y el modo clásico cuando no (Req 7.2, 7.3), con una prueba de ejemplo.

### Nota de calibración de Umbrales (decisión pendiente)

Con `S_ref` factible, los Umbrales clásicos `{ 1.1, 1.25, 1.5 }` pueden ser demasiado estrictos. Candidato propuesto para el modo referencia: `{ three: 1.1, two: 1.4, one: 1.8 }`. Se deja como decisión a confirmar por el usuario antes de fijar los Umbrales por defecto del modo referencia (Req 3.3).
