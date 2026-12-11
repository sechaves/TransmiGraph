# Implementation Plan: TransmiGraph UX

## Overview

Plan de implementación en TypeScript para mejorar la experiencia de usuario de TransmiGraph sin alterar el modelo matemático. Las tareas están ordenadas por **valor de demo** para el MVP del 7 de diciembre: primero el mapa real de Bogotá (desbloquea todo lo demás), luego pulido visual e interacción, y por último las mejoras de comodidad. Toda adición al `core` es estrictamente aditiva (`playerPathToType` en `expanded.ts`; ramas `insert`/`removeAt`/`move` en `editLines` de `lines.ts`), de modo que las 178 pruebas existentes siguen verdes. Las pruebas de lógica pura usan fast-check (≥100 casos); la UI se prueba con React Testing Library por ejemplos.

## Tasks

- [x] 1. Integrar el mapa real de Bogotá con etapas por cercanía
  - [x] 1.1 Crear la utilidad determinista de asignación de etapas
    - Crear `src/core/stageAssign.ts` con `assignStagesByProximity(data, options?)` (adición aditiva al core, no modifica nada existente)
    - Etapa 1 con exactamente 3 estaciones y ≥2 tipos distintos; resto por crecimiento de frontera (distancia euclídea mínima, desempate por id ascendente)
    - Preservar ids, `x`, `y` y `type`; solo reasignar `stage`; `targetStages` por defecto 12
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.6, 1.7, 1.10_
  - [x]* 1.2 Prueba de propiedad: preservación de ids, coordenadas y tipos
    - **Property 1: La asignación de etapas preserva ids, coordenadas y tipos**
    - **Validates: Requirements 1.1, 1.10**
    - fast-check con ≥100 casos, reusando arbitraries de `src/core/testing/arbitraries.ts`
  - [x]* 1.3 Prueba de propiedad: exactamente 3 estaciones y ≥2 tipos en etapa 1
    - **Property 2: Exactamente 3 estaciones en la etapa 1**
    - **Property 3: La etapa 1 contiene al menos 2 tipos distintos**
    - **Validates: Requirements 1.2, 1.3**
    - fast-check con ≥100 casos
  - [x]* 1.4 Prueba de propiedad: rango de etapas contiguo y determinismo
    - **Property 4: Las etapas usadas forman un rango contiguo 1..m sin huecos**
    - **Property 6: La asignación de etapas es determinista**
    - **Validates: Requirements 1.4, 1.6, 1.7**
    - fast-check con ≥100 casos
  - [x]* 1.5 Prueba de propiedad: el mapa generado es válido para el juego
    - **Property 5: El mapa generado es válido para el juego**
    - **Validates: Requirements 1.8**
    - fast-check con ≥100 casos; `loadMap(assignStagesByProximity(data))` devuelve `ok === true`
  - [x] 1.6 Crear el script de datos y generar `bogota.json`
    - Crear `scripts/asignar-etapas.mjs` (Node ESM): lee `docs/mapa.json`, llama a `assignStagesByProximity`, valida con `loadMap`, escribe `src/data/bogota.json` con `serializeMap`; si `loadMap` falla, sale con código ≠0 y mensaje en español sin escribir el archivo
    - Añadir script npm `"map:stages": "node scripts/asignar-etapas.mjs"` en `package.json`
    - Ejecutar el script para regenerar `src/data/bogota.json` conservando `x`/`y`/`type`
    - _Requirements: 1.5, 1.8, 1.10_
  - [x] 1.7 Fijar `bogota.json` como mapa por defecto del juego
    - Asegurar que `GamePage` carga `src/data/bogota.json` por defecto al iniciar
    - _Requirements: 1.9_
  - [x]* 1.8 Prueba de ejemplo: mapa por defecto y reparto de etapas
    - RTL: `GamePage` arranca con el Mapa_Bogotá (Req 1.9); ejemplo sobre `bogota.json` real con exactamente 3 en etapa 1 y ~12 etapas (~5 por etapa) (Req 1.5)
    - _Requirements: 1.5, 1.9_
  - [x] 1.9 Checkpoint
    - Correr `npm test`, lint y build; confirmar que las 178 pruebas existentes siguen verdes; detenerse y esperar el visto bueno de Sergio.

- [x] 2. Pulir los estilos del juego
  - [x] 2.1 Reforzar el trazo y las formas de las líneas en el Board
    - En `src/ui/Board.tsx` subir `LINE_WIDTH` a 6, aplicar `strokeLinejoin="round"` y mantener `strokeLinecap="round"`; dibujar cada Línea como un único `<polyline>`/`<path>` para redondear esquinas
    - Mantener `StationShape` por tipo con relleno claro y borde oscuro en `src/ui/shapes.tsx`
    - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - [x] 2.2 Afinar la identidad visual y el layout app en CSS
    - En `src/ui/app.css` reforzar tokens de paleta propia (`--tg-bg`, acentos naranja/rojo troncales) y la disposición app (barra + mapa + tira de líneas) sin estética de documento; conservar los 12 colores de línea de `lines.ts`
    - _Requirements: 3.5_
  - [x]* 2.3 Prueba de ejemplo: estilos del Board
    - RTL/snapshot: grosor ≥6, `strokeLinejoin`/`strokeLinecap` round, formas por tipo y layout app
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
  - [x] 2.4 Checkpoint
    - Correr `npm test`, lint y build; confirmar que las 178 pruebas existentes siguen verdes; detenerse y esperar el visto bueno de Sergio.

- [x] 3. Trazar líneas arrastrando con el mouse
  - [x] 3.1 Añadir soporte de arrastre al Board
    - En `src/ui/Board.tsx` añadir props opcionales `onStationPointerDown`, `onBoardPointerMove`, `onBoardPointerUp`, `ghostSegment`; convertir `clientX/clientY` a coords del mapa reusando el patrón `clientToSvg` del `MapEditor` (con fallback por `getBoundingClientRect` para jsdom); dibujar el trazo fantasma en una capa `data-layer="ghost"`
    - Si no se pasan handlers, el comportamiento actual no cambia
    - _Requirements: 2.2, 2.7_
  - [x] 3.2 Implementar el modo arrastre en el LineEditor
    - En `src/ui/LineEditor.tsx` añadir `DragState` y la lógica de `pointerdown`/`pointermove`/`pointerup`: crear o extender con `editLines`, cancelar si se suelta fuera de una estación, filtrar `pointerType === 'mouse'`, conservar el Modo_Clic actual como alternativa conmutable; mostrar el Aviso devuelto conservando el estado previo
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 2.7_
  - [x]* 3.3 Prueba de ejemplo: arrastre para trazar
    - RTL con eventos de puntero y espía de `editLines`: crear, extender, cancelar fuera de estación, conmutar clic/arrastre, Aviso con estado conservado
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6_
  - [x] 3.4 Checkpoint
    - Correr `npm test`, lint y build; confirmar que las 178 pruebas existentes siguen verdes; detenerse y esperar el visto bueno de Sergio.

- [x] 4. Añadir la leyenda de tipos de estación
  - [x] 4.1 Crear el componente Legend y montarlo
    - Crear `src/ui/Legend.tsx` que liste las 5 formas (circle, square, triangle, star, diamond) con nombre en español reusando `StationShape`, el texto explicativo del destino por tipo distinto, `role="list"` y `aria-label`; montarlo en `GamePage`/`LineEditor`
    - _Requirements: 4.1, 4.2, 4.3, 4.4_
  - [x]* 4.2 Prueba de ejemplo: leyenda
    - RTL: presencia de las 5 formas con sus nombres, texto explicativo y atributos de accesibilidad
    - _Requirements: 4.1, 4.2, 4.3, 4.4_
  - [x] 4.3 Checkpoint
    - Correr `npm test`, lint y build; confirmar que las 178 pruebas existentes siguen verdes; detenerse y esperar el visto bueno de Sergio.

- [x] 5. Mostrar pasajeros como símbolos y rutas al evaluar
  - [x] 5.1 Agrupar pasajeros en símbolos y dibujarlos en el Board
    - Crear `src/ui/passengerSymbols.ts` con `waitingSymbols(passengers)` que agrupa `P` por `(origin, type)`; añadir prop opcional `passengers` al `Board` para dibujar un `StationShape` pequeño por tipo θ junto a cada estación origen con contador si `count>1`
    - _Requirements: 5.1, 5.2_
  - [x]* 5.2 Prueba de propiedad: agrupación de símbolos de pasajero
    - **Property 15: Agrupar símbolos de pasajero no pierde ni duplica grupos**
    - **Validates: Requirements 5.1**
    - fast-check con ≥100 casos
  - [x] 5.3 Añadir la ruta del jugador en H al core (aditivo)
    - En `src/core/expanded.ts` añadir `playerPathToType(lines, map, source, type)` de solo lectura: replica el super-source de `playerDistToType`, corre `dijkstra`/`pathTo`, proyecta a ids de estación (colapsando transbordos de coste 0), devuelve `null` si `d_H = ∞`; no altera funciones existentes
    - _Requirements: 5.5, 5.7_
  - [x]* 5.4 Prueba de propiedad: ruta del jugador consistente con su distancia
    - **Property 7: La ruta del jugador es consistente con su distancia**
    - **Validates: Requirements 5.5, 5.7**
    - fast-check con ≥100 casos, reusando arbitraries de líneas/mapa
  - [x] 5.5 Selección de grupo y dibujo de rutas óptima vs. jugador
    - En `src/ui/LineEditor.tsx` añadir `SelectedGroup` y, tras evaluar, resaltar la Ruta_Óptima (de `result.optimalPaths`) y la Ruta_Jugador (`playerPathToType`) de forma distinguible; indicar ausencia de Ruta_Jugador si es `null`; añadir prop `playerPath` al `Board` (capa `data-layer="player-route"`). El panel de S*, S_H, r y estrellas se mantiene
    - _Requirements: 5.3, 5.4, 5.5, 5.6, 5.7_
  - [x]* 5.6 Prueba de ejemplo: selección de grupo y rutas
    - RTL: dibujo de ruta óptima y de jugador distinguibles, ausencia de ruta cuando `playerPathToType` es `null`, panel de puntuación intacto
    - _Requirements: 5.3, 5.4, 5.6, 5.7_
  - [x] 5.7 Checkpoint
    - Correr `npm test`, lint y build; confirmar que las 178 pruebas existentes siguen verdes; detenerse y esperar el visto bueno de Sergio.

- [x] 6. Resaltar estaciones mal conectadas
  - [x] 6.1 Calcular orígenes inalcanzables y resaltarlos
    - En `src/ui/LineEditor.tsx` calcular `unreachableOrigins` con `playerDistToType(...) === Infinity`; añadir prop opcional `unreachableStationIds` al `Board` con resaltado visualmente distinto del de la Ruta_Óptima (halo/aspa); no dibujar nada si no hay ninguna; mostrar el recuento de pasajeros inalcanzables en `ResultScreen`
    - _Requirements: 6.1, 6.2, 6.3, 6.4_
  - [x]* 6.2 Prueba de propiedad: detección exacta de inalcanzables
    - **Property 8: Las estaciones inalcanzables son exactamente las de tipo destino no alcanzable**
    - **Property 9: El recuento de pasajeros inalcanzables es exacto**
    - **Validates: Requirements 6.1, 6.2, 6.4**
    - fast-check con ≥100 casos
  - [x]* 6.3 Prueba de ejemplo: resaltado y recuento
    - RTL: resaltado distinto del óptimo y recuento de inalcanzables en `ResultScreen`
    - _Requirements: 6.2, 6.3_
  - [x] 6.4 Checkpoint
    - Correr `npm test`, lint y build; confirmar que las 178 pruebas existentes siguen verdes; detenerse y esperar el visto bueno de Sergio.

- [x] 7. Separar líneas que comparten un tramo con offset
  - [x] 7.1 Calcular offsets perpendiculares deterministas
    - Crear `src/ui/lineOffsets.ts` con `computeLineOffsets(lines, spacing?)`: por tramo no dirigido (clave `min-max`), ordenar líneas por `lineId` y centrar `offset_i = (i - (k-1)/2) * SPACING`; offset 0 si una sola línea recorre el tramo
    - _Requirements: 7.1, 7.2, 7.3_
  - [x] 7.2 Aplicar los offsets en el Board conservando el color por línea
    - En `src/ui/Board.tsx` desplazar cada segmento perpendicularmente al vector normalizado `(b-a)` usando el mapa de offsets, conservando el color propio de cada línea
    - _Requirements: 7.1, 7.4_
  - [x]* 7.3 Prueba de propiedad: offsets distintos, sin offset y deterministas
    - **Property 10: Las líneas que comparten un tramo reciben offsets distintos**
    - **Property 11: Un tramo recorrido por una sola línea no recibe offset**
    - **Property 12: El cálculo de offsets es determinista**
    - **Validates: Requirements 7.1, 7.2, 7.3**
    - fast-check con ≥100 casos
  - [x]* 7.4 Prueba de ejemplo: color por línea con offset
    - RTL/snapshot: cada línea desplazada conserva su color propio
    - _Requirements: 7.4_
  - [x] 7.5 Checkpoint
    - Correr `npm test`, lint y build; confirmar que las 178 pruebas existentes siguen verdes; detenerse y esperar el visto bueno de Sergio.

- [ ] 8. Añadir deshacer / rehacer
  - [ ] 8.1 Crear el hook de historial de líneas
    - Crear `src/ui/editor/useLineHistory.ts` con `useReducer` sobre `{ past, present, future }`: `push` descarta la pila de redo, `undo`/`redo` son no-op en los límites, exponer `canUndo`/`canRedo`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_
  - [x]* 8.2 Prueba de propiedad: round-trip y descarte de redo
    - **Property 13: Rehacer tras deshacer restaura el estado deshecho**
    - **Property 14: Una edición nueva tras deshacer descarta la pila de rehacer**
    - **Validates: Requirements 8.1, 8.2, 8.5**
    - fast-check con ≥100 casos sobre el reducer puro (sin montar React)
  - [x] 8.3 Integrar el historial y los atajos en el LineEditor
    - En `src/ui/LineEditor.tsx` guardar snapshots del estado de líneas en cada edición y conectar atajos `Ctrl+Z`/`Ctrl+Y`, ignorando el foco en `input`/`textarea`
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [x] 8.4 Checkpoint
    - Correr `npm test`, lint y build; confirmar que las 178 pruebas existentes siguen verdes; detenerse y esperar el visto bueno de Sergio.

- [x] 9. Añadir el modo comparación lado a lado
  - [x] 9.1 Crear ComparisonView e integrarlo en GamePage
    - Crear `src/ui/ComparisonView.tsx` con dos `Board` lado a lado (izquierda red del jugador, derecha caminos óptimos) para laptop 1280–1920; control accesible con `aria-pressed` para activar/desactivar; al desactivar vuelve al mapa único; se activa tras evaluar desde `ResultScreen`/`GamePage`
    - _Requirements: 9.1, 9.2, 9.3, 9.4_
  - [x]* 9.2 Prueba de ejemplo: modo comparación
    - RTL: dos `Board` diferenciados, control accesible y vuelta al mapa único al desactivar
    - _Requirements: 9.1, 9.2, 9.3, 9.4_
  - [x] 9.3 Checkpoint
    - Correr `npm test`, lint y build; confirmar que las 178 pruebas existentes siguen verdes; detenerse y esperar el visto bueno de Sergio.

- [x] 10. Pulir la interfaz para escritorio/laptop
  - [x] 10.1 Ajustar el layout fluido 1280–1920
    - En `src/ui/app.css` usar CSS Grid/Flex: barra superior fija, mapa que ocupa el resto, tira de líneas inferior sin solapamientos; controles de trazar/evaluar/semilla siempre accesibles con `flex-wrap`/`min-width`; asegurar altura flexible del contenedor del mapa para que el `Board` SVG se ajuste conservando proporción; mantener los controles del `MapEditor` accesibles en el mismo rango
    - _Requirements: 10.1, 10.2, 10.3, 10.4_
  - [x]* 10.2 Prueba de ejemplo: layout responsivo
    - RTL/snapshot a anchos de laptop: sin solapamientos, controles accesibles y `Board` responsivo
    - _Requirements: 10.1, 10.2, 10.3, 10.4_
  - [x] 10.3 Checkpoint
    - Correr `npm test`, lint y build; confirmar que las 178 pruebas existentes siguen verdes; detenerse y esperar el visto bueno de Sergio.

- [x] 11. Editar estaciones dentro de una línea (menor prioridad, puede quedar parcial)
  - [x]* 11.1 Ampliar `editLines` con ramas interiores (aditivo)
    - En `src/core/lines.ts` ampliar el union `LineEdit` con `insert`/`removeAt`/`move` y añadir sus ramas al `switch` sin cambiar las existentes: `insert` valida índice interior; `removeAt` reusa `SHORTEN_MIN` y respeta prioridad `RETIRING`/`BUS_ON_SEGMENT` como `shorten`; `move` valida índices; misma convención `{ state, notice? }`
    - _Requirements: 11.1, 11.2, 11.5_
  - [x]* 11.2 Prueba de propiedad: insertar estación interior
    - **Property 16: Insertar una estación interior la coloca en su posición y alarga la línea en uno**
    - **Validates: Requirements 11.1**
    - fast-check con ≥100 casos
  - [x]* 11.3 Prueba de propiedad: quitar estación interior
    - **Property 17: Quitar una estación interior la elimina y acorta la línea en uno**
    - **Validates: Requirements 11.2**
    - fast-check con ≥100 casos
  - [x]* 11.4 Exponer insertar/quitar/reordenar en el LineEditor
    - En `src/ui/LineEditor.tsx` ofrecer insertar/quitar/reordenar sobre la línea seleccionada mostrando el Aviso del core y conservando el estado previo; mantener extender/acortar/cerrar/borrar. Fallback documentado: recomponer con `create`/`delete` si no da tiempo
    - _Requirements: 11.3, 11.4_
  - [x] 11.5 Checkpoint
    - Correr `npm test`, lint y build; confirmar que las 178 pruebas existentes siguen verdes; detenerse y esperar el visto bueno de Sergio.

## Notes

- Las subtareas marcadas con `*` son opcionales (pruebas y, en la Task 11, también la implementación de edición interior que puede quedar parcial para la demo); pueden omitirse para un MVP más rápido.
- Cada subtarea referencia requisitos específicos para trazabilidad; las de propiedad citan su "Property N" del diseño.
- Las pruebas de propiedad usan fast-check con ≥100 casos y solo cubren lógica pura (asignación de etapas, `playerPathToType`, inalcanzables, offsets, historial, símbolos, `insert`/`removeAt`). La UI se prueba con React Testing Library por ejemplos.
- Toda adición al `core` es aditiva: `playerPathToType` en `expanded.ts` y las ramas `insert`/`removeAt`/`move` en `editLines`. Las 178 pruebas existentes deben seguir verdes, condición de cada checkpoint.
- Cada tarea de nivel superior cierra con un checkpoint: correr `npm test`, lint y build, y esperar el visto bueno de Sergio.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "1.5", "1.6"] },
    { "id": 2, "tasks": ["1.7"] },
    { "id": 3, "tasks": ["1.8"] },
    { "id": 4, "tasks": ["1.9"] },
    { "id": 5, "tasks": ["2.1", "2.2"] },
    { "id": 6, "tasks": ["2.3"] },
    { "id": 7, "tasks": ["2.4"] },
    { "id": 8, "tasks": ["3.1"] },
    { "id": 9, "tasks": ["3.2"] },
    { "id": 10, "tasks": ["3.3"] },
    { "id": 11, "tasks": ["3.4"] },
    { "id": 12, "tasks": ["4.1"] },
    { "id": 13, "tasks": ["4.2"] },
    { "id": 14, "tasks": ["4.3"] },
    { "id": 15, "tasks": ["5.1", "5.3"] },
    { "id": 16, "tasks": ["5.2", "5.4"] },
    { "id": 17, "tasks": ["5.5"] },
    { "id": 18, "tasks": ["5.6"] },
    { "id": 19, "tasks": ["5.7"] },
    { "id": 20, "tasks": ["6.1"] },
    { "id": 21, "tasks": ["6.2", "6.3"] },
    { "id": 22, "tasks": ["6.4"] },
    { "id": 23, "tasks": ["7.1"] },
    { "id": 24, "tasks": ["7.2"] },
    { "id": 25, "tasks": ["7.3", "7.4"] },
    { "id": 26, "tasks": ["7.5"] },
    { "id": 27, "tasks": ["8.1"] },
    { "id": 28, "tasks": ["8.2", "8.3"] },
    { "id": 29, "tasks": ["8.4"] },
    { "id": 30, "tasks": ["9.1"] },
    { "id": 31, "tasks": ["9.2"] },
    { "id": 32, "tasks": ["9.3"] },
    { "id": 33, "tasks": ["10.1"] },
    { "id": 34, "tasks": ["10.2"] },
    { "id": 35, "tasks": ["10.3"] },
    { "id": 36, "tasks": ["11.1"] },
    { "id": 37, "tasks": ["11.2", "11.3", "11.4"] },
    { "id": 38, "tasks": ["11.5"] }
  ]
}
```
