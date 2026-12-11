# Implementation Plan

- [x] 1. Escribir prueba de exploración de la bug condition (property-based, fast-check)
  - **Property 1: Bug Condition** - Buses para Líneas vivas tras edición
  - **CRÍTICO**: Esta prueba DEBE FALLAR sobre el código sin arreglar — la falla confirma que el bug existe
  - **NO intentes arreglar la prueba ni el código cuando falle**
  - **NOTA**: Esta prueba codifica el comportamiento esperado; validará el arreglo cuando pase tras la implementación
  - **GOAL**: Exhibir contraejemplos que demuestran que las Líneas dibujadas en vivo quedan sin Buses
  - **Enfoque PBT con escenarios deterministas**: generar mapas válidos (usar `arbitraryValidMap` de `src/core/testing/arbitraries.ts`) y, sobre `createGame(seed, map, [])`, encolar `{ type:'create', stations:[a,b] }` con `a`-`b` una Avenida válida del grafo completo; avanzar con `step` lo suficiente y afirmar que la Línea creada tiene `busesFor(2) = 1` Bus (≥100 casos)
  - Incluir también el caso `extend` que cruza múltiplo de 5 (4 → 5 Estaciones ⇒ `busesFor(5)=2`) desde la Bug Condition del diseño
  - Las aserciones deben coincidir con las Correctness Properties del diseño (Property 1)
  - Ubicar en `src/core/sim/step.livebuses.property.test.ts`
  - Ejecutar sobre el código SIN arreglar: `npx vitest --run src/core/sim/step.livebuses.property.test.ts`
  - **EXPECTED OUTCOME**: La prueba FALLA (correcto: prueba que el bug existe; `countBuses = 0` donde se espera ≥1)
  - Documentar el contraejemplo de fast-check (seed/mapa) para entender la causa raíz
  - Marcar la tarea completa cuando la prueba esté escrita, ejecutada y la falla documentada
  - _Requirements: 1.1, 1.2, 2.1, 2.2_

- [x] 2. Escribir pruebas de preservación (property-based, fast-check) ANTES de implementar el arreglo
  - **Property 2: Preservation** - Estado no afectado por el arreglo
  - **IMPORTANTE**: Seguir la metodología de observación primero
  - Observar sobre el código SIN arreglar: para Líneas pasadas a `createGame(seed, map, lines)`, `countBuses(line) = busesFor(n)` con ids `busId(line.id, ordinal)` y geometría CAMINO/CICLO actuales
  - Observar que tras `delete` la Línea en retirada no gana Buses y su cupo se gestiona igual (alinear con Property 22 de `step.retire.property.test.ts`)
  - Observar que `evaluate(P, map, k, lines)` final no cambia (alinear con `step.score.property.test.ts`)
  - Escribir pruebas por propiedad (≥100 casos) que capturen esos patrones a partir de las Preservation Requirements del diseño
  - Ejecutar sobre el código SIN arreglar: `npx vitest --run` sobre los archivos de preservación
  - **EXPECTED OUTCOME**: Las pruebas PASAN (confirma el comportamiento base a preservar)
  - Marcar la tarea completa cuando las pruebas estén escritas, ejecutadas y pasando sobre el código sin arreglar
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [x] 3. Arreglo: crear Buses para las Líneas dibujadas en vivo

  - [x] 3.1 Implementar la reconciliación de Buses en el Core
    - Refactor aditivo en `src/core/sim/step.ts`: extraer de `createBusesForLine` un helper `makeBusForLine(line, map, ordinal, globalIndex)` (o parametrizar por rango de ordinales) que construya UN Bus con la geometría CAMINO/CICLO y la alternancia de Puntas actuales; `createBusesForLine` pasa a invocarlo en bucle sin cambiar su salida
    - Implementar `reconcileBuses(state): GameState` (pura): por cada Línea viva (en `state.lines`, excluyendo ids de `state.retiring`), recorrida en orden ascendente de id, si `countBuses(line) < busesFor(line.stations.length)`, crear SOLO los Buses faltantes (ordinales en `[countActual, busesFor(n))`) con `busId(line.id, ordinal)` para no colisionar; asignar `index` global creciente a partir de `max(index existente) + 1`
    - NO tocar Buses existentes, NO crear Buses para Líneas en `retiring`; devolver `state` sin cambios si nada falta
    - En `subStep`, tras `const edited = applyPendingEdits(state)`, aplicar `const reconciled = reconcileBuses(edited)` y usar `reconciled` como base del resto del subpaso
    - Mantener el determinismo (orden por id de Línea y por ordinal; `index` creciente estable); no cambiar firmas públicas salvo de forma aditiva; UTF-8 sin BOM; comentarios en español
    - Ajustar las pruebas del Core que asumieran que una edición en vivo NO crea Buses, documentando en el test el nuevo contrato correcto
    - _Bug_Condition: isBugCondition({ state, edit }) del diseño (Línea viva con countBuses < busesFor(n))_
    - _Expected_Behavior: countBuses(line) = busesFor(line.stations.length) para toda Línea viva (Property 1)_
    - _Preservation: Preservation Requirements del diseño (Buses iniciales, retirada, evaluate)_
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4_

  - [x] 3.2 Verificar que la prueba de exploración ahora pasa
    - **Property 1: Expected Behavior** - Buses para Líneas vivas tras edición
    - **IMPORTANTE**: Re-ejecutar la MISMA prueba de la tarea 1 — NO escribir una prueba nueva
    - Ejecutar `npx vitest --run src/core/sim/step.livebuses.property.test.ts`
    - **EXPECTED OUTCOME**: La prueba PASA (confirma que el bug está arreglado: toda Línea viva tiene `busesFor(n)` Buses)
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 3.3 Verificar que las pruebas de preservación siguen pasando
    - **Property 2: Preservation** - Estado no afectado por el arreglo
    - **IMPORTANTE**: Re-ejecutar las MISMAS pruebas de la tarea 2 — NO escribir pruebas nuevas
    - Ejecutar las pruebas de preservación (Buses iniciales, retirada, `evaluate`)
    - **EXPECTED OUTCOME**: Las pruebas PASAN (confirma que no hay regresiones)
    - Confirmar que todas las pruebas siguen verdes tras el arreglo

- [x] 4. Checkpoint — asegurar que todas las pruebas pasan
  - Ejecutar la suite completa (`npx vitest --run`); las ~293 pruebas deben quedar verdes
  - Si alguna prueba del Core dependía del comportamiento antiguo (edición en vivo sin Buses), confirmar que se ajustó al nuevo contrato con su justificación documentada
  - Ante cualquier duda, preguntar al usuario antes de continuar
