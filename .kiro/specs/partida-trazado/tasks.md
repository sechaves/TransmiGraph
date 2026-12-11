# Implementation Plan: partida-trazado

## Overview

Este plan implementa el gesto de trazado rico del Modo_Partida (estilo Mini Metro)
en tres archivos de UI, de forma **incremental y verificable**: cada tarea de nivel
superior deja algo probable por sí mismo y cierra con un checkpoint.

Se respeta estrictamente el diseño aprobado:

- **Tarea 1** — Lógica pura del gesto en `src/ui/useLineDraw.ts`: tipos nuevos y la
  resolución determinista "agarre + chain → LineEdit(s)" como funciones puras, más el
  enganche tolerante (`nearestVisibleStation`). Se amplía la firma a
  `useLineDraw(map, lines, visibleStations, onEdit)`.
- **Tarea 2** — Props ADITIVAS en `src/ui/Board.tsx`: `ghostPolyline`,
  `candidateStationId`, `onLineSegmentPointerDown` (capa `data-layer="line-hit"`) y
  `confirmingLineId`. Ninguna capa existente se altera.
- **Tarea 3** — Cableado en `src/ui/MatchView.tsx`: conecta el hook y las props del
  Board, encola en orden el encadenado y dispara la animación de confirmación.

**Restricciones que rigen TODAS las tareas:**

- **NO se toca `src/ui/LineEditor.tsx`** ni la lógica del Modo_Evaluación (Req 11.2).
- **NO se toca el Core ni el modelo matemático** (`step`, `map`, `dijkstra`,
  `expanded`, `passengers`, `evaluate`, `lines`). El trazado solo emite `LineEdit` y
  delega toda validación al Core (Req 9, 10, 11.1).
- Las props del Board son **aditivas**: el Board sin las props nuevas debe renderizar
  idéntico (API sin cambios). Esta prueba de no-regresión NO es opcional (Req 11).
- Comentarios y textos de UI en **español** (Req 11.4).
- La suite completa del proyecto debe quedar **en verde** (Req 11.5).
- **PBT NO aplica** (interacción de UI): se usan pruebas example-based y RTL con
  eventos de puntero y timers controlados. No se introduce `fast-check` para esta
  feature.

## Tasks

- [ ] 1. Lógica pura del gesto en `useLineDraw.ts`
  - [ ] 1.1 Definir tipos y la resolución pura "agarre + chain → LineEdit(s)"
    - Declarar `GrabPoint` (`loose` | `endpoint` | `interior-station` | `segment`),
      `LineSegmentGrab`, `GhostPolyline`, `LineDrawHandlers` y `UseLineDraw` en
      `src/ui/useLineDraw.ts`, con comentarios en español.
    - Implementar como función pura la clasificación del Punto_de_Agarre a partir de
      una Estación: `loose` si no pertenece a ninguna Línea (→ `create`); `endpoint`
      si es head o tail (→ `extend`); `interior-station` con su `index` si es interior
      (→ `insert`); ante varias Líneas elegir la de menor `line.id` de forma
      determinista.
    - Implementar como función pura la resolución al soltar:
      `loose` → `create { stations: [agarre, ...chain] }` si hay ≥ 2 estaciones;
      `endpoint` → una secuencia ordenada de `extend { line, station }` (uno por
      estación del chain); `segment`/`interior-station` → UN `insert { line, index,
      station: chain[0] }` con el `index` del extremo derecho del Tramo (A—X—B).
    - Implementar la regla "no duplicar la última" al acumular el chain (Req 4.4) y
      las cancelaciones: chain vacío, destino ya perteneciente a la Línea, o mínimo no
      alcanzado → no emitir nada.
    - _Requirements: 1.1, 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4, 9.1_
  - [ ] 1.2 Implementar el enganche tolerante y ampliar la firma del hook
    - Implementar `nearestVisibleStation(cursor, visibleStations, radio)` que devuelve
      la Estación visible más cercana si la distancia ≤ `RADIO_ENGANCHE` (constante del
      hook, por defecto 28 en coords del MAPA) o `null`, con desempate determinista.
    - Ampliar la firma a `useLineDraw(map, lines, visibleStations, onEdit)`, cableando
      `onStationPointerDown`, `onLineSegmentPointerDown`, `onBoardPointerMove` y
      `onBoardPointerUp` sobre el `DragState` (`grab`, `cursor`, `chain`) y exponiendo
      `ghostPolyline`, `candidateStationId` y `handlers`.
    - Construir `ghostPolyline.points` como `[puntoAgarre, ...centros(chain), cursor]`
      y anclar el destino a `candidateStationId` al soltar. Ignorar `pointerType`
      distinto de `'mouse'`.
    - _Requirements: 5.1, 5.2, 6.1, 6.4, 6.5, 9.1_
  - [ ]* 1.3 Pruebas example-based de la resolución pura y del enganche
    - Resolución: `loose`+`[B]`→`create[A,B]`; `loose`+`[B,C,D]`→un `create[A,B,C,D]`;
      `endpoint`+`[B,C]`→`extend B` luego `extend C`; `segment{a,b,index:i}`+`[X]`→
      `insert{index:i,station:X}` con `0<i<n`; `interior-station`+`[X]`→`insert`;
      chain repetida no duplica; chain vacío → sin edit; destino ya en la Línea → sin
      edit.
    - Enganche: dentro del Radio engancha la más cercana; fuera → `null`; desempate
      determinista; solo Estaciones visibles de la Etapa.
    - _Requirements: 1.3, 2.5, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4, 4.6, 6.1, 6.4, 6.5_
  - [ ] 1.4 Checkpoint
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar la suite
      en verde; detenerse y esperar el visto bueno de Sergio.

- [ ] 2. Props aditivas en `Board.tsx`
  - [ ] 2.1 Dibujar el Fantasma como polilínea y resaltar la Estación_Candidata
    - Añadir las props opcionales `ghostPolyline?` y `candidateStationId?`.
    - En `data-layer="ghost"` dibujar un `<polyline>` (fill none, trazo discontinuo)
      cuando llega `ghostPolyline`; mantener intacto el `ghostSegment` simple del
      Modo_Evaluación de modo que ambas rutas coexistan sin interferir.
    - En `data-layer="candidate"` dibujar un halo sobre `candidateStationId`,
      visualmente distinto del halo de `highlightStationIds`; si es `null`/ausente, no
      resaltar nada.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 6.2, 6.3_
  - [ ] 2.2 Añadir la capa de hitboxes de Tramo y la clase de confirmación
    - Añadir las props opcionales `onLineSegmentPointerDown?` y `confirmingLineId?`.
    - Cuando llega `onLineSegmentPointerDown`, dibujar `data-layer="line-hit"`:
      `<line>` transparentes y anchas por cada Tramo cuyos dos extremos sean Estaciones
      visibles, con `data-line-id`/`data-seg-index`, situada DEBAJO de
      `data-layer="stations"` y por encima de `data-layer="lines"`, con
      `stopPropagation` para que el vértice tenga prioridad. Si no se pasa el callback,
      no se dibuja la capa.
    - Cuando llega `confirmingLineId`, aplicar al grupo `data-line-id` correspondiente
      la clase/atributo que dispara la transición CSS de confirmación.
    - _Requirements: 2.1, 7.1_
  - [ ]* 2.3 Pruebas RTL de las capas nuevas
    - `data-layer="ghost"` contiene `<polyline>` solo cuando llega `ghostPolyline`;
      `data-layer="candidate"` resalta solo con `candidateStationId`;
      `data-layer="line-hit"` existe solo con `onLineSegmentPointerDown` y dispara el
      callback con `{lineId,index,a,b}`; `confirmingLineId` marca el grupo correcto.
    - _Requirements: 2.1, 5.2, 5.4, 6.2, 6.3, 7.1_
  - [ ] 2.4 Prueba de no-regresión del Board (API sin cambios)
    - Verificar que el Board renderizado solo con las props existentes (sin ninguna de
      las nuevas) produce una salida idéntica: capas `ghost`/`candidate`/`line-hit`
      vacías o ausentes y ninguna clase de confirmación. Confirmar que el
      Modo_Evaluación y sus pruebas existentes siguen en verde.
    - _Requirements: 11.2, 11.5_
  - [ ] 2.5 Checkpoint
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar la suite
      en verde; detenerse y esperar el visto bueno de Sergio.

- [ ] 3. Cableado en `MatchView.tsx`
  - [ ] 3.1 Conectar el hook y las props del Board
    - Derivar `visibleStations` de `state.stage` y las Estaciones reveladas, proyectadas
      a `{id,x,y}` con `map.stations`, y llamar a
      `useLineDraw(map, state.lines, visibleStations, edit)`.
    - Pasar al Board `ghostPolyline`, `candidateStationId`, `onLineSegmentPointerDown`
      (de `handlers`) y `confirmingLineId`, sin tocar las props ya existentes.
    - _Requirements: 6.5, 9.1, 9.3_
  - [ ] 3.2 Encolar el encadenado y disparar la animación de confirmación
    - Reenviar cada `LineEdit` del hook a `queueEdit`; cuando el origen es una Punta,
      encolar los `extend` del encadenado EN ORDEN.
    - Observar cambios en `state.lines` tras un edit propio y marcar `confirmingLineId`
      durante ≤ 400 ms con un temporizador que se limpia en el desmontaje, sin pausar
      el loop de rAF.
    - _Requirements: 1.2, 2.4, 4.3, 4.5, 7.1, 7.2, 7.3, 9.3, 9.4, 10.1, 10.2_
  - [ ]* 3.3 Pruebas RTL de integración
    - `pointerdown` sobre Estación suelta → move → `pointerup`: `queueEdit` recibe
      `create`; hitbox de Tramo → `pointerup` sobre X: `insert` con el índice del Tramo;
      `data-layer="ghost"` tiene `<polyline>` durante el gesto y queda vacía al soltar;
      la candidata se resalta; `pointerType` táctil no arranca gesto; el reloj del HUD
      sigue avanzando durante y después del gesto.
    - _Requirements: 1.2, 2.1, 5.1, 5.2, 5.3, 5.4, 6.2, 6.3, 7.3, 9.3_
  - [ ]* 3.4 Pruebas de la animación de confirmación (timers controlados)
    - Con timers simulados, tras aplicar un edit MatchView marca `confirmingLineId` y lo
      limpia a ≤ 400 ms; el grupo `data-line-id` recibe el atributo/clase de animación;
      `state.time` avanza mientras la animación está activa.
    - _Requirements: 7.1, 7.2, 7.3_
  - [ ] 3.5 Checkpoint final
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar que la
      suite completa del proyecto queda en verde (incluidas las pruebas del
      Modo_Evaluación y la no-regresión del Board); detenerse y esperar el visto bueno
      de Sergio.

## Notes

- Las tareas marcadas con `*` son pruebas opcionales (resolución pura, capas RTL,
  integración, animación). Las pruebas de **no-regresión del Board** (3 / 2.4) y del
  **Modo_Evaluación** NO son opcionales: son condición de cada checkpoint.
- Cada tarea referencia criterios de aceptación concretos para trazabilidad.
- El trazado nunca muta Líneas ni valida cupos/Avenidas/Buses: solo emite `LineEdit` y
  delega en el Core (Req 9, 10).
- `LineEditor.tsx` (Modo_Evaluación) no se modifica en ninguna tarea (Req 11.2).
- PBT no aplica a esta feature de interacción de UI; se usan ejemplos deterministas y
  RTL con eventos de puntero y timers controlados.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["1.4"] },
    { "id": 4, "tasks": ["2.1", "2.2"] },
    { "id": 5, "tasks": ["2.3", "2.4"] },
    { "id": 6, "tasks": ["2.5"] },
    { "id": 7, "tasks": ["3.1"] },
    { "id": 8, "tasks": ["3.2"] },
    { "id": 9, "tasks": ["3.3", "3.4"] },
    { "id": 10, "tasks": ["3.5"] }
  ]
}
```
