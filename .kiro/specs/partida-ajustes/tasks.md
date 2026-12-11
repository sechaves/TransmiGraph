# Implementation Plan: partida-ajustes

## Overview

Este plan implementa los cuatro ajustes acotados del Modo_Partida descritos en
el diseño aprobado, con el principio rector de **mínima invasión**: una sola
constante por ajuste en el Core (`BUS_SPEED`, `MAX_LINES`) y adiciones aditivas
en la UI (hook `useAnimatedViewBox`, prop `viewBoxOverride?` en `Board`, nueva
fórmula en `revealSchedule.ts`). Cada tarea de nivel superior deja algo
verificable y cierra con un checkpoint que mantiene la suite verde.

**Restricciones que rigen TODAS las tareas:**

- **Modelo_Matemático intocable** (`map.ts`, `dijkstra.ts`, `expanded.ts`,
  `evaluate.ts`, `V_k`, `|V₁| = 3`). No se introducen dependencias del Core hacia
  la UI (Req 5.1, 5.2).
- Los cambios del Core se limitan a **una constante por ajuste** más textos,
  comentarios y refuerzo del `guard`; no se relaja la intención de ninguna prueba.
- Las adiciones de UI son aditivas: sin `viewBoxOverride`, `Board` se comporta
  como hoy; `buildRevealTimes`/`revealedStationIds` conservan su firma pública.
- Todos los textos de UI y mensajes van en español (Req 5.3); la identidad visual
  propia de TransMilenio/Bogotá no cambia (Req 5.4).
- **Testing:** property-based (fast-check, ≥100 casos) **solo** para las dos
  invariantes reales del diseño (monotonía del `viewBox` interpolado; monotonía y
  orden del calendario de revelado). El ajuste documentado de pruebas existentes
  que fijan `BUS_SPEED`/`12`/calendario **NO es opcional** (es parte del contrato).

## Tasks

- [x] 1. Acelerar el movimiento de los Buses (`BUS_SPEED = 15`)
  - [x] 1.1 Fijar `BUS_SPEED = 15` y reforzar la cota `guard` en `advanceBus`
    - Cambiar `export const BUS_SPEED = 1` a `15` en `src/core/sim/step.ts` y
      actualizar el comentario a "15 Cuadritos/s (Factor_Velocidad_Bus = 15
      respecto del histórico 1)".
    - Generalizar la cota del bucle de `advanceBus` a
      `guard = line.stations.length * 2 + Math.ceil(MAX_SUBSTEP * BUS_SPEED) + 2`,
      conservando la salvaguarda determinista (dejar el Bus en `from` al agotarse).
    - NO tocar `MAX_SUBSTEP`, `WAIT_LIMIT`, `GAME_DURATION`, `STAGE_INTERVAL` ni el
      orden fijo de `subStep`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  - [x] 1.2 Ajustar de forma documentada `step.examples.test.ts`
    - Importar `BUS_SPEED` y `MAX_SUBSTEP` en el archivo de pruebas.
    - Sustituir cada instante de observación codificado a mano (`run(state, 2.3)`,
      `3.3`, `4.3`, …) por un instante derivado del valor vigente:
      `run(state, t / BUS_SPEED + MAX_SUBSTEP)` o el punto medio del intervalo
      `(a/BUS_SPEED, b/BUS_SPEED)`.
    - Actualizar los comentarios "un Bus recorre la Avenida en 1 s (BUS_SPEED = 1)"
      a "en `1/BUS_SPEED` s"; conservar la intención de cada prueba (rebote en Punta,
      cierre de ciclo, conservación de `direction`, entrega y transbordo).
    - Revisar las holguras generosas (`run(state, 10)`) y ajustarlas solo si el
      margen dejó de ser válido.
    - _Requirements: 1.5, 1.6_
  - [x] 1.3 Verificar las pruebas de movimiento/retiro ya robustas
    - Confirmar que `step.movement.property.test.ts` (usa `lap / BUS_SPEED`) y
      `step.retire.property.test.ts` (usa `deleteTime + W / BUS_SPEED`) siguen
      verdes sin cambios, porque derivan sus plazos de `BUS_SPEED`.
    - _Requirements: 1.5, 1.6_
  - [x]* 1.4 Prueba nueva de rango de `BUS_SPEED`
    - Añadir un ejemplo que verifique `BUS_SPEED >= 10 && BUS_SPEED <= 20 &&
      BUS_SPEED === 15` para fijar el contrato de Req 1.1.
    - _Requirements: 1.1_
  - [x] 1.5 Checkpoint
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar que la
      suite sigue verde; detenerse y esperar el visto bueno de Sergio.

- [x] 2. Tope de 10 Líneas troncales (`MAX_LINES = 10`)
  - [x] 2.1 Fijar `MAX_LINES = 10` y actualizar textos y comentarios
    - Cambiar `export const MAX_LINES = 12` a `10` en `src/core/lines.ts`.
    - `NOTICE_MESSAGES.MAX_LINES = 'Máximo de 10 líneas.'`.
    - `NOTICE_MESSAGES.MAX_LINES_RETIRING = 'Máximo de 10 líneas; el cupo se libera
      cuando los buses de la línea en retirada lleguen a la siguiente estación.'`.
    - Actualizar comentarios: "crear la 13.ª Línea" → "crear la 11.ª Línea";
      "máximo de 12 Líneas" → "10 Líneas".
    - NO tocar `LINE_COLORS` (12 colores) ni `colorForId`; documentar en comentario
      que la paleta tiene más colores que cupos a propósito (ids 0–9 → 10 colores
      distinguibles).
    - NO cambiar la lógica de cupo `occupied = lines.length + retiring.length`.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_
  - [x] 2.2 Ajustar de forma documentada las pruebas que asumen 12
    - `lines.property.test.ts` (Property 27 "Nunca más de N Líneas") ya importa
      `MAX_LINES`: confirmar que se adapta solo y actualizar los comentarios "12"
      del archivo a "10"/"MAX_LINES".
    - Actualizar las aserciones de texto "Máximo de 12 líneas" a "10" en
      `HUD.test.tsx` y cualquier otra prueba de texto del HUD; replantear el caso
      límite "no quedan líneas" con 10 ocupadas en lugar de 12.
    - _Requirements: 4.7_
  - [x] 2.3 Ejemplo de tope de 10 Líneas
    - Añadir un test que cree 10 Líneas y verifique que la 11.ª se rechaza con
      código `MAX_LINES` y mensaje "10 líneas", sin modificar el estado; y que,
      contando una Línea_en_Retirada dentro del cupo, el código es
      `MAX_LINES_RETIRING`.
    - _Requirements: 4.2, 4.3, 4.4, 4.5_
  - [x]* 2.4 Ejemplo de colores distinguibles
    - Verificar que las 10 Líneas posibles (ids 0–9) reciben 10 colores distintos
      vía `colorForId`.
    - _Requirements: 4.6_
  - [x] 2.5 Checkpoint
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar que la
      suite sigue verde; detenerse y esperar el visto bueno de Sergio.

- [ ] 3. Encuadre con alejamiento gradual del zoom (solo UI)
  - [ ] 3.1 Extraer `computeViewBox` a `src/ui/viewBox.ts` (refactor puro)
    - Mover `computeViewBox` desde `Board.tsx` a `src/ui/viewBox.ts` sin cambiar su
      comportamiento (incluido el fallback `'0 0 100 100'` sin Estaciones visibles).
    - Actualizar el import en `Board.tsx` para que use el helper compartido.
    - _Requirements: 2.4_
  - [ ] 3.2 Crear el hook `useAnimatedViewBox` en `src/ui/useAnimatedViewBox.ts`
    - Firma `export function useAnimatedViewBox(target: string): string`.
    - Mantener en estado los 4 componentes mostrados `[minX, minY, w, h]`.
    - Primer render: inicializar directamente con `target`, sin interpolar (Req 2.6).
    - Al cambiar `target`: agendar frames con `requestAnimationFrame` e interpolar
      cada componente con **duración fija 500 ms** derivando el progreso del tiempo
      `v = origen + (target − origen) * clamp(elapsed / 500, 0, 1)`; al alcanzar la
      tolerancia fijar exactamente el objetivo y detener el rAF.
    - Degradar sin `requestAnimationFrame` (jsdom): fijar el objetivo de inmediato.
    - Limpiar el rAF en el `cleanup` del `useEffect`. Es SOLO visual: no toca
      `GameState` ni el conjunto revelado (Req 2.5).
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6_
  - [ ]* 3.3 Property test de monotonía del viewBox interpolado
    - **Property 1: Monotonía del viewBox interpolado** — *Para cualquier* par
      origen→objetivo y cualquier progreso `α ∈ (0,1]`, cada componente del viewBox
      interpolado es monótono (no sobrepasa el objetivo ni oscila) y permanece
      acotado entre origen y objetivo.
    - **Validates: Requirements 2.2**
    - fast-check ≥100 casos; etiqueta `Feature: partida-ajustes, Property 1`;
      archivo `useAnimatedViewBox.monotono.property.test.ts`.
  - [ ]* 3.4 Pruebas RTL/humo de `useAnimatedViewBox`
    - Primer render devuelve exactamente el objetivo; tras cambiar el objetivo (rAF
      simulado) los valores intermedios están entre origen y objetivo y convergen al
      objetivo exacto; sin rAF fija el objetivo de inmediato.
    - _Requirements: 2.1, 2.3, 2.6_
  - [ ] 3.5 Añadir la prop aditiva `viewBoxOverride?` a `Board.tsx`
    - Añadir `viewBoxOverride?: string` a `BoardProps` con comentario de que es
      aditiva y solo visual.
    - Usar `viewBox={viewBoxOverride ?? computeViewBox(stageStations)}`; sin la prop,
      comportamiento idéntico al actual. No cambia qué Estaciones se dibujan.
    - _Requirements: 2.1, 2.4, 2.5_
  - [ ]* 3.6 Pruebas RTL de `Board` con y sin override
    - Con `viewBoxOverride` presente, el SVG usa esa cadena como atributo `viewBox`;
      sin la prop, usa `computeViewBox(stageStations)` (no regresión de la API).
    - _Requirements: 2.1, 2.4_
  - [ ] 3.7 Cablear el encuadre animado en `MatchView.tsx`
    - Derivar el objetivo con
      `useMemo(() => computeViewBox(map.visibleAt(state.stage)), [map, state.stage])`.
    - Animar con `const viewBox = useAnimatedViewBox(targetViewBox)` y pasar
      `viewBoxOverride={viewBox}` al `Board`; el resto de MatchView no cambia.
    - _Requirements: 2.1, 2.4_
  - [ ] 3.8 Checkpoint
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar que la
      suite sigue verde; detenerse y esperar el visto bueno de Sergio.

- [ ] 4. Revelado pausado de Estaciones (~1 cada 7 s, solo UI)
  - [ ] 4.1 Nueva fórmula global en `buildRevealTimes` (`src/ui/revealSchedule.ts`)
    - Añadir `export const INTERVALO_REVELADO = 7` y el parámetro aditivo opcional
      `intervalo: number = INTERVALO_REVELADO` a `buildRevealTimes`, conservando la
      firma pública y la de `revealedStationIds`.
    - Ordenar TODAS las Estaciones de `map.visibleAt(map.stageCount)` por
      `(stage ascendente, id ascendente)` → orden global `g = 0, 1, 2, …`.
    - Para la Estación en posición global `g` de Etapa `k`: si `k == 1` →
      `revealTime = 0` (las 3 primeras juntas en t=0); si `k > 1` →
      `revealTime = max((k - 1) * STAGE_INTERVAL, (g - 2) * intervalo)`.
    - Actualizar el comentario de cabecera del archivo a la nueva regla (Etapa 1
      junta en t=0; de ahí 1 cada ~7 s). `revealedStationIds` no cambia su contrato.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
  - [ ] 4.2 Ajustar `revealSchedule.test.ts` al nuevo contrato
    - Reescribir las aserciones de la fórmula vieja `(i+1)/(c+1)`: las 3 Estaciones
      de la Etapa 1 aparecen todas en `t = 0`; g=3 → 7 s, g=4 → 14 s por orden
      global `(stage, id)`; ninguna Estación de Etapa k aparece antes de
      `(k-1) * STAGE_INTERVAL`.
    - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - [ ]* 4.3 Property test de monotonía y orden del calendario de revelado
    - **Property 2: Monotonía y orden del calendario de revelado** — *Para
      cualquier* mapa generado, `revealedStationIds(buildRevealTimes(map), t)` es
      monótono no decreciente en `t`, y los instantes respetan el orden
      `(stage, id)` y la cota de elegibilidad de Etapa `(k-1) * STAGE_INTERVAL`.
    - **Validates: Requirements 3.2, 3.3, 3.4**
    - fast-check ≥100 casos; etiqueta `Feature: partida-ajustes, Property 2`;
      archivo `revealSchedule.monotono.property.test.ts`.
  - [ ] 4.4 Checkpoint
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar que la
      suite sigue verde; detenerse y esperar el visto bueno de Sergio.

## Notes

- Las subtareas marcadas con `*` son opcionales (pruebas property-based nuevas,
  ejemplos de rango y colores, RTL/humo) y pueden omitirse para un MVP más rápido.
- Las subtareas de **ajuste de pruebas existentes** (1.2, 1.3, 2.2, 4.2) NO son
  opcionales: forman parte del contrato de mantener la suite verde sin relajar la
  intención de ninguna prueba (Req 1.5, 1.6, 4.7).
- Cada tarea referencia cláusulas de requisitos concretas para trazabilidad.
- Las dos invariantes del diseño se enlazan 1-a-1 con un property test: Property 1
  (monotonía del viewBox interpolado, Req 2.2) ↔ tarea 3.3; Property 2 (monotonía y
  orden del calendario, Req 3.2–3.4) ↔ tarea 4.3.
- Property tests con fast-check (ya presente), mínimo 100 iteraciones, etiquetados
  `Feature: partida-ajustes, Property N: {texto}`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4"] },
    { "id": 2, "tasks": ["1.5"] },
    { "id": 3, "tasks": ["2.1"] },
    { "id": 4, "tasks": ["2.2", "2.3", "2.4"] },
    { "id": 5, "tasks": ["2.5"] },
    { "id": 6, "tasks": ["3.1"] },
    { "id": 7, "tasks": ["3.2", "3.5"] },
    { "id": 8, "tasks": ["3.3", "3.4", "3.6"] },
    { "id": 9, "tasks": ["3.7"] },
    { "id": 10, "tasks": ["3.8"] },
    { "id": 11, "tasks": ["4.1"] },
    { "id": 12, "tasks": ["4.2", "4.3"] },
    { "id": 13, "tasks": ["4.4"] }
  ]
}
```
