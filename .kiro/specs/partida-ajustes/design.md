# Design Document

## Overview

Esta feature aplica cuatro ajustes acotados al Modo_Partida de TransmiGraph sin tocar el Modelo_Matemático (grafo completo, `V_k`, `evaluate`, Dijkstra, `|V₁| = 3`). Dos ajustes son cambios de una sola constante del Core con impacto en pruebas (`BUS_SPEED`, `MAX_LINES`); los otros dos son exclusivamente de UI (interpolación del `viewBox` y recalendarización del revelado estación por estación).

El principio rector es la **mínima invasión**:

- En el Core se cambia **una sola constante por ajuste** (`BUS_SPEED = 1 → 15`, `MAX_LINES = 12 → 10`) y se corrigen textos/comentarios/pruebas dependientes de forma documentada, sin relajar la intención de ninguna prueba.
- En la UI se añade un hook nuevo (`useAnimatedViewBox`) y una prop **aditiva opcional** en `Board` (`viewBoxOverride?`), y se extiende `revealSchedule.ts` cambiando la fórmula del calendario, manteniendo las firmas públicas.

Ningún cambio introduce dependencias del Core hacia la UI (Req 5.2), ni altera `V_k`/`evaluate`/Dijkstra (Req 5.1), ni la identidad visual propia de TransMilenio/Bogotá (Req 5.4). Todos los textos van en español (Req 5.3).

## Decisiones clave

- **D1 — Factor_Velocidad_Bus = 15.** Se fija `BUS_SPEED = 15` (dentro del rango acordado 10–20, valor por defecto 15, Req 1.1). Es la ÚNICA constante del motor que cambia; la Temporizacion_Base (`STAGE_INTERVAL`, `WAIT_LIMIT`, `GAME_DURATION`, reloj, apariciones) queda intacta (Req 1.3).
- **D2 — El movimiento sigue siendo correcto a 15×.** `advanceBus` ya consume el excedente de un subpaso cruzando varias Avenidas en un bucle con `guard`. A 15× un subpaso (`MAX_SUBSTEP = 0.1 s`) avanza `0.1 · 15 = 1.5` Cuadritos, de modo que puede cruzar ≥1 Avenida de Peso 1; esto NO rompe nada porque el bucle ya estaba diseñado para ese caso. Se refuerza la cota `guard` para que siga siendo segura a mayor velocidad (ver Componentes).
- **D3 — Las pruebas derivan sus plazos de `BUS_SPEED`.** Las pruebas que importan `BUS_SPEED` o expresan tiempos como `W/BUS_SPEED` ya son robustas; las pruebas de `step.examples.test.ts` que usan instantes de observación codificados a mano (`run(state, 2.3)`) se reescriben para derivar el instante del valor vigente de `BUS_SPEED`, sin cambiar lo que verifican (Req 1.5, 1.6).
- **D4 — La interpolación del `viewBox` vive en un hook de UI.** Un hook `useAnimatedViewBox(targetViewBox)` mantiene el `viewBox` mostrado y lo acerca por frame (lerp de los 4 números) hacia el objetivo que calcula `computeViewBox` sobre `V_k` completo. `Board` recibe el resultado por una prop **aditiva** `viewBoxOverride?: string`; si no se pasa, `Board` se comporta exactamente como hoy (`computeViewBox(stageStations)`). El primer render arranca directo en el objetivo (Req 2.6). Es la opción menos invasiva: no cambia la firma ni el comportamiento de `Board` cuando la prop no se usa.
- **D5 — Etapa 1 completa en t=0; de ahí en adelante ~1 estación cada 7 s (decisión del usuario).** Las 3 Estaciones iniciales (Etapa 1) aparecen JUNTAS en `t = 0`. A partir de la 4.ª Estación (orden global `g ≥ 3`, ya fuera de la Etapa 1), cada una aparece escalonada a razón de ~1 cada `INTERVALO` (7 s), sin adelantar su Etapa. Fórmula: para la Estación en posición global `g` (orden por `(stage, id)`) de Etapa `k`:
  - Si `k == 1` → `revealTime = 0` (las 3 primeras juntas al arranque).
  - Si `k > 1` → `revealTime = max((k-1)·STAGE_INTERVAL, (g - 2) · INTERVALO)`. El término `(g-2)·INTERVALO` cuenta el escalonado desde la primera Estación POST-Etapa-1 (g=3 → 1·INTERVALO = 7 s, g=4 → 14 s, …); el término `(k-1)·STAGE_INTERVAL` impide adelantar una Etapa que el motor aún no hizo elegible. El máximo de dos funciones no decrecientes en `g` es no decreciente → calendario monótono y determinista (Req 3.1–3.4).
- **D6 — Tope de 10 Líneas, paleta de 12 colores intacta.** `MAX_LINES = 10`. Se mantiene `LINE_COLORS` con 12 colores: `colorForId(id) = LINE_COLORS[id % 12]` sigue dando un color distinguible a cada una de las 10 Líneas posibles (ids 0–9 usan 10 colores distintos de la paleta), y no hay motivo para recortar la paleta ni reescribir su prueba (Req 4.6). Se actualizan los textos y comentarios que mencionan "12"/"13.ª".

## Architecture

(Arquitectura.) Archivos afectados y naturaleza del cambio:

| Archivo | Capa | Cambio | Req |
| --- | --- | --- | --- |
| `src/core/sim/step.ts` | Core | `BUS_SPEED = 1 → 15`; refuerzo de la cota `guard` de `advanceBus`; comentarios | 1.1–1.4 |
| `src/core/lines.ts` | Core | `MAX_LINES = 12 → 10`; textos `NOTICE_MESSAGES.MAX_LINES`/`MAX_LINES_RETIRING`; comentarios "13.ª"→"11.ª" y "máximo de 12"→"10" | 4.1–4.5 |
| `src/ui/useAnimatedViewBox.ts` | UI (nuevo) | Hook de interpolación del `viewBox` | 2.1–2.3, 2.6 |
| `src/ui/Board.tsx` | UI | Prop aditiva `viewBoxOverride?: string`; usarla en el atributo `viewBox` si viene | 2.1, 2.4, 2.5 |
| `src/ui/MatchView.tsx` | UI | Calcular el `viewBox` objetivo (`computeViewBox` de `V_k`), animarlo con el hook y pasar `viewBoxOverride` al Board | 2.1, 2.4 |
| `src/ui/revealSchedule.ts` | UI | Nueva fórmula global en `buildRevealTimes`; `Intervalo_de_Revelado` configurable aditivo | 3.1–3.4 |
| Pruebas del Core/UI | Pruebas | Ajuste documentado de las que fijan 12/BUS_SPEED/calendario | 1.5, 1.6, 4.7 |

Flujo de datos del encuadre gradual (solo UI):

```mermaid
flowchart LR
  A["state.stage (Core)"] --> B["computeViewBox(V_k completo)"]
  B -->|"viewBox OBJETIVO"| C["useAnimatedViewBox(target)"]
  C -->|"viewBox interpolado por frame"| D["Board viewBoxOverride"]
  D --> E["atributo SVG viewBox"]
```

El Core sigue produciendo `state.stage`; la UI deriva el encuadre objetivo y lo anima. No hay dependencia inversa.

## Components and Interfaces

(Componentes e interfaces.)

### 1. Core — `BUS_SPEED` (`src/core/sim/step.ts`)

- Cambio: `export const BUS_SPEED = 15;` (antes `1`). Comentario actualizado: 15 Cuadritos/s (Factor_Velocidad_Bus = 15 respecto del histórico 1).
- `moveBuses`/`advanceBus` NO cambian su lógica: siguen calculando `progress += subdt * BUS_SPEED` y consumiendo el excedente. A 15× un subpaso avanza 1.5 Cuadritos; con Pesos de Avenida ≥ 1, el bucle `for(;;)` de `advanceBus` cruza a lo sumo 1–2 Avenidas por subpaso en la práctica.
- **Refuerzo del `guard`**: hoy `guard = line.stations.length * 2 + 2`, pensado para "a lo sumo una vuelta por subpaso". Esa cota se derivó asumiendo que un subpaso no cubre más de una vuelta de la Línea a `BUS_SPEED = 1`. A 15× sigue siendo válida porque la distancia por subpaso (1.5 Cuadritos) es mucho menor que el perímetro de cualquier Línea real (Pesos ≥ 1 y varias Estaciones); aun así, para blindar el caso de Líneas degeneradas con Pesos pequeños se generaliza la cota a cubrir la distancia máxima de un subpaso: `guard = line.stations.length * 2 + Math.ceil(MAX_SUBSTEP * BUS_SPEED) + 2`. Es un cambio conservador que solo aumenta el techo del bucle; no altera el resultado en los casos normales. La salvaguarda determinista existente (dejar el Bus en `from` al agotar `guard`) se conserva.
- `MAX_SUBSTEP`, `WAIT_LIMIT`, `GAME_DURATION`, `STAGE_INTERVAL` y el orden fijo de `subStep` NO se tocan (Req 1.3, 1.4).

### 2. Core — `MAX_LINES` y textos (`src/core/lines.ts`)

- `export const MAX_LINES = 10;` (antes `12`).
- `NOTICE_MESSAGES.MAX_LINES = 'Máximo de 10 líneas.'` (Req 4.3).
- `NOTICE_MESSAGES.MAX_LINES_RETIRING = 'Máximo de 10 líneas; el cupo se libera cuando los buses de la línea en retirada lleguen a la siguiente estación.'` (Req 4.4).
- Comentarios: `'crear la 13.ª Línea'` → `'crear la 11.ª Línea'`; `'contando las Líneas_en_Retirada'` y el cabecero "máximo de 12 Líneas" → "10 Líneas".
- `LINE_COLORS` se mantiene con 12 colores y `colorForId(id) = LINE_COLORS[id % LINE_COLORS.length]` no cambia: las 10 Líneas posibles (ids 0–9) reciben 10 colores distinguibles de la paleta (Req 4.6). Se documenta en el comentario que la paleta tiene más colores que cupos a propósito, para no reescribir la prueba de colores ni perder distinguibilidad.
- La lógica de cupo (`occupied = lines.length + retiring.length; if (occupied >= MAX_LINES)`) ya cuenta las Líneas_en_Retirada dentro del tope (Req 4.5, 4.2); no cambia, solo el valor de la constante.

### 3. UI — hook `useAnimatedViewBox` (`src/ui/useAnimatedViewBox.ts`, nuevo)

Hook puro de presentación que interpola el `viewBox` hacia un objetivo.

```ts
/** Interpola el viewBox mostrado hacia `target` (los 4 números "minX minY w h"). */
export function useAnimatedViewBox(target: string): string
```

Comportamiento:

- Mantiene en estado los 4 componentes mostrados `[minX, minY, w, h]`.
- En el **primer render** inicializa el estado directamente con `target` (sin interpolar, Req 2.6).
- Cuando `target` cambia, agenda frames con `requestAnimationFrame` e interpola cada componente derivando el progreso del TIEMPO con **duración fija de 500 ms** (decisión del usuario), independiente del frame-rate: `v(t) = origen + (target − origen) · clamp(elapsed / 500, 0, 1)`, con `elapsed` desde que cambió el objetivo. La interpolación es **monótona** en cada componente (Req 2.2): el progreso `clamp(elapsed/500,0,1)` crece de 0 a 1 sin sobrepasar ni oscilar hacia un objetivo fijo. Se guarda el `origen` (viewBox mostrado al momento del cambio) y el instante de inicio para calcular el progreso.
- Al llegar a una tolerancia (p. ej. `|target − v| < 0.5` en todos los componentes) **fija exactamente el objetivo** y detiene el rAF (Req 2.3).
- Limpia el rAF en `cleanup` del `useEffect` para no dejar bucles colgando. Es SOLO visual: no toca `GameState` ni el conjunto revelado (Req 2.5).

### 4. UI — `Board.tsx` (prop aditiva)

- Nueva prop opcional en `BoardProps`:

```ts
/**
 * Encuadre ya interpolado por la UI (Modo_Partida). ADITIVA y SOLO VISUAL: si
 * se pasa, Board usa esta cadena como atributo `viewBox` del SVG en lugar de
 * `computeViewBox(stageStations)`; si no, calcula el encuadre de V_k completo
 * como hoy (API y comportamiento previos intactos). No cambia qué Estaciones se
 * dibujan (eso sigue dependiendo de `stage`/`revealedStationIds`).
 */
viewBoxOverride?: string
```

- Uso: `viewBox={viewBoxOverride ?? computeViewBox(stageStations)}`.
- `computeViewBox` se conserva tal cual (se sigue usando como fallback y lo reusa MatchView para calcular el objetivo). El encuadre se calcula sobre `V_k` completo (Req 2.4).

### 5. UI — `MatchView.tsx` (cableado)

- Deriva el `viewBox` objetivo de la Etapa vigente: `const targetViewBox = useMemo(() => computeViewBox(map.visibleAt(state.stage)), [map, state.stage])`. Para evitar exportar `computeViewBox` o duplicarlo, se expone esa función desde `Board.tsx` (export aditivo) o se replica el cálculo trivial en un helper compartido `src/ui/viewBox.ts`; **decisión: extraer `computeViewBox` a `src/ui/viewBox.ts`** y que tanto `Board` como `MatchView` lo importen, sin cambiar su comportamiento (refactor puro, sin efecto observable).
- Anima: `const viewBox = useAnimatedViewBox(targetViewBox)` y pasa `viewBoxOverride={viewBox}` al `Board`.
- El resto de MatchView (revelado, buses, HUD) no cambia.

### 6. UI — `revealSchedule.ts` (nueva fórmula global)

Firma pública conservada; se añade un parámetro **aditivo opcional** para el intervalo:

```ts
export const INTERVALO_REVELADO = 7 // s de Tiempo_de_Juego entre estaciones consecutivas

export function buildRevealTimes(
  map: GameMap,
  intervalo: number = INTERVALO_REVELADO,
): Map<number, number>

export function revealedStationIds(
  revealTimes: ReadonlyMap<number, number>,
  time: number,
): Set<number>   // sin cambios de firma ni de contrato
```

Nueva lógica de `buildRevealTimes` (decisión del usuario: Etapa 1 junta en t=0, luego ~1 cada 7 s):

1. Tomar `V_m = map.visibleAt(map.stageCount)` y ordenar TODAS las Estaciones por `(stage ascendente, id ascendente)` → orden global `g = 0, 1, 2, …` (Req 3.4).
2. Para cada Estación en posición global `g`, de Etapa `k`:
   - Si `k == 1` → `revealTime = 0` (las 3 Estaciones iniciales aparecen JUNTAS al arranque).
   - Si `k > 1` → `tiempoDeEtapa = (k - 1) * STAGE_INTERVAL`; `revealTime = max(tiempoDeEtapa, (g - 2) * intervalo)`.
3. Como la Etapa 1 tiene exactamente 3 Estaciones (`|V₁| = 3`, invariante del modelo), sus posiciones globales son `g = 0, 1, 2`, todas con `revealTime = 0`. La 4.ª Estación global (`g = 3`, ya Etapa ≥ 2) aparece en `max(tiempoDeEtapa, 1·intervalo) = 7 s`, la 5.ª (`g = 4`) en `14 s`, etc. Esto cumple "3 primeras juntas en t=0 y luego una cada ~7 s" (Req 3.1).

Justificación de `max(...)`: el término `(g-2)·intervalo` impone el ritmo global de ~1 cada 7 s para las Estaciones post-Etapa-1 (Req 3.1) y es no decreciente en `g`, por lo que el calendario es **monótono** y **determinista** (Req 3.2, 3.3). El término `tiempoDeEtapa` impide que una Estación de la Etapa k aparezca antes de que el motor haya hecho elegible esa Etapa, de modo que nunca se adelantan estaciones de etapas futuras (coherencia con `V_k` del Core, Req 3.5). Como el máximo de dos funciones no decrecientes en `g` es no decreciente, `revealedStationIds` sigue produciendo un conjunto monótono no decreciente en `time` (Req 3.3) sin cambiar su implementación.

`revealedStationIds` no cambia: sigue devolviendo `{ id : time >= revealTime(id) }`. El `Board` dibuja solo esas Estaciones y las Avenidas/Símbolos cuyos extremos ya aparecieron (comportamiento actual, Req 3.6), y el encuadre lo da el Requirement 2.

## Data Models

(Modelos de datos.) No se introducen ni modifican modelos de datos del Core. Los tipos `GameState`, `SimBus`, `Line`, `Notice`, `StationData` quedan idénticos. Los únicos "datos nuevos" son de UI y efímeros:

- El estado interno del hook `useAnimatedViewBox`: 4 números `[minX, minY, w, h]` del `viewBox` mostrado (no persiste, no sale de la UI).
- El mapa `revealTimes: Map<number, number>` ya existía; solo cambia cómo se calculan sus valores.

## Error Handling

(Manejo de errores.)

- **Avisos de tope de Líneas (Req 4.2–4.4).** Al intentar crear la 11.ª Línea (contando retiradas), `editLines` devuelve `{ state, notice }` SIN modificar el estado, con código `MAX_LINES` (ninguna en retirada) o `MAX_LINES_RETIRING` (alguna en retirada) y el mensaje en español actualizado a "10 líneas". El HUD y el LineEditor ya consumen `NOTICE_MESSAGES`, por lo que el texto nuevo se propaga sin cambios de UI. El HUD muestra "disponibles de 10" automáticamente al leer `MAX_LINES`.
- **`viewBox` degenerado.** `computeViewBox` ya devuelve `'0 0 100 100'` si no hay Estaciones visibles; el hook inicializa con ese valor sin interpolar. Un `target` no parseable no puede ocurrir porque siempre proviene de `computeViewBox`.
- **rAF no disponible (jsdom en pruebas).** El hook debe degradar con elegancia: si `requestAnimationFrame` no existe, fija el `viewBox` directamente en el objetivo (equivalente a "ya terminó la interpolación"), de modo que las pruebas de render vean el encuadre final y no un bucle colgado.
- **Revelado:** las funciones son puras y totales; un `map` sin Estaciones produce un calendario vacío y `revealedStationIds` devuelve un conjunto vacío.

## Testing Strategy

(Estrategia de pruebas.) Estos cambios son de constantes, UI y animación; no hay un comportamiento algebraico nuevo que justifique property-based testing extensivo. Se usa **property-based solo donde hay una invariante clara** (monotonía) y, por lo demás, ejemplos/RTL/humo y el ajuste documentado de las pruebas existentes.

### Requirement 1 — `BUS_SPEED = 15`

- **Pruebas que YA son robustas (no cambian su intención, pueden quedar como están).**
  - `step.movement.property.test.ts`: importa `BUS_SPEED` y calcula `lapSeconds = lap / BUS_SPEED`; al subir la constante, el plazo se recalcula solo. Verificar que sigue verde.
  - `step.retire.property.test.ts`: usa `deadline = deleteTime + W / BUS_SPEED`; se recalcula solo (Req 1.6).
- **Pruebas que SE AJUSTAN de forma documentada** (`step.examples.test.ts`): varias observan posiciones de Buses en instantes codificados a mano que asumen que una Avenida de Peso 1 tarda 1 s (`run(state, 2.3)`, `3.3`, `4.3`, etc.). A `BUS_SPEED = 15` esos cruces ocurren 15× antes. El ajuste correcto es **derivar el instante de observación de `BUS_SPEED`**, no reescribir el valor esperado a mano (Req 1.6):
  - Importar `BUS_SPEED` y `MAX_SUBSTEP` en el archivo de pruebas.
  - Sustituir cada instante `t` (que antes significaba "`t` segundos a 1 Cuadrito/s") por `t / BUS_SPEED` más una holgura de un subpaso (`+ MAX_SUBSTEP`) para absorber la deriva de coma flotante. Ejemplo: el cruce de Punta observado en `run(state, 2.3)` (intervalo abierto `(2, 3)` s a 1×) pasa a observarse en `run(state, 2.5 / BUS_SPEED + MAX_SUBSTEP)` o, de forma equivalente, elegir un punto medio del intervalo `(2/BUS_SPEED, 3/BUS_SPEED)`.
  - Los comentarios que dicen "un Bus recorre la Avenida en 1 s (BUS_SPEED = 1)" se actualizan a "en `1/BUS_SPEED` s" para documentar el nuevo contrato.
  - La **intención** de cada prueba se conserva: siguen verificando rebote en Punta, cruce de cierre de ciclo, conservación de `direction`, entrega y transbordo; solo cambia el reloj al que se observan.
  - Las pruebas de entrega/transbordo que ya usan holguras generosas (`run(state, 10)`) siguen siendo válidas porque 10 s a 15× cubren de sobra el recorrido; se revisan una a una y se ajustan solo si el margen dejó de ser válido (no al revés).
- **Prueba nueva de rango (ejemplo).** Añadir un test que verifique `BUS_SPEED >= 10 && BUS_SPEED <= 20 && BUS_SPEED === 15` para fijar el contrato de Req 1.1 explícitamente.

### Requirement 2 — Encuadre gradual (solo UI)

- **RTL/humo (`useAnimatedViewBox.test.tsx`, nuevo).**
  - Primer render devuelve exactamente el objetivo, sin interpolar (Req 2.6).
  - Tras cambiar el objetivo, con rAF simulado, los valores intermedios están entre origen y objetivo y convergen al objetivo exacto (Req 2.1, 2.3).
  - Degradación sin rAF: fija el objetivo de inmediato.
- **Property-based (`useAnimatedViewBox.monotono.property.test`, invariante clara).** Para cualquier par origen→objetivo y cualquier `α ∈ (0,1]`, la secuencia de valores de cada componente es **monótona** (no sobrepasa el objetivo ni oscila) y acotada entre origen y objetivo (Req 2.2). Mínimo 100 iteraciones con una librería de PBT (fast-check, ya en uso).
- **RTL en `Board.test.tsx`.** Con `viewBoxOverride` presente, el SVG usa esa cadena como atributo `viewBox`; sin la prop, usa `computeViewBox(stageStations)` como antes (no regresión de la API).

### Requirement 3 — Revelado ~1 cada 7 s (solo UI)

- **Ejemplos (`revealSchedule.test.ts`, ajustados a la nueva fórmula).** El test actual asume la fórmula vieja ((i+1)/(c+1) dentro de la ventana) y debe reescribirse al nuevo contrato (Req 3.1–3.4):
  - Las 3 Estaciones de la Etapa 1 aparecen TODAS en `t = 0` (decisión del usuario): se conserva/ajusta la aserción "la Etapa 1 se revela entera en t = 0".
  - De la 4.ª Estación global en adelante (post-Etapa-1), la aparición está escalonada ~`INTERVALO` (7 s): g=3 → 7 s, g=4 → 14 s, … por orden global `(stage, id)`.
  - Ninguna Estación de Etapa k aparece antes de `(k-1)·STAGE_INTERVAL`.
- **Property-based (`revealSchedule.monotono.property.test`, invariante clara).** Para cualquier mapa generado, `revealedStationIds(buildRevealTimes(map), t)` es **monótono no decreciente** en `t` y los instantes respetan el orden `(stage, id)` y la cota de elegibilidad de etapa (Req 3.2, 3.3, 3.4). Mínimo 100 iteraciones con fast-check.

### Requirement 4 — Tope de 10 Líneas

- **Pruebas que SE AJUSTAN de forma documentada** (Req 4.7): `lines.property.test.ts` (Property 27 "Nunca más de N Líneas") ya importa `MAX_LINES` y lo usa en generadores y aserciones, por lo que **se adapta solo** al nuevo valor; se actualizan los comentarios "12" del archivo a "10"/"MAX_LINES" para que el texto no mienta.
- **Textos (`HUD.test.tsx` y cualquier prueba que afirme "Máximo de 12 líneas").** Se actualizan las aserciones de texto a "10"; el caso límite "no quedan líneas" se replantea con 10 ocupadas en lugar de 12.
- **Colores.** No se toca `LINE_COLORS` ni `colorForId`; la prueba de colores (si fija 12 colores) sigue verde. Se añade/ajusta un ejemplo que verifique que las 10 Líneas posibles (ids 0–9) reciben 10 colores distintos (Req 4.6).
- **Ejemplo de tope.** Un test que cree 10 Líneas y verifique que la 11.ª se rechaza con `MAX_LINES` y mensaje "10 líneas", y que contando una en retirada el código es `MAX_LINES_RETIRING` (Req 4.2–4.5).

### Requirement 5 — Preservación del modelo e identidad

- No se añaden pruebas nuevas de Core: la suite existente de `evaluate`, Dijkstra, `V_k` y `|V₁|=3` (`bogota.test.ts`, `evaluate.*`, `map.*`) debe permanecer **verde sin modificaciones**, lo que evidencia que el Modelo_Matemático no cambió (Req 5.1). Se verifica ejecutando la suite completa tras los cambios.
- La ausencia de imports del Core hacia la UI (Req 5.2) se mantiene por construcción: los cambios de UI solo importan `type` del Core y funciones de UI.

### Configuración de las pruebas de propiedades

- Librería: `fast-check` (ya presente en el proyecto).
- Mínimo 100 iteraciones por property test.
- Cada property test se etiqueta con un comentario de la forma **Feature: partida-ajustes, Property N: {texto}** para trazabilidad, acotado a las dos invariantes reales de esta feature (monotonía del `viewBox` interpolado y monotonía/orden del calendario de revelado).
