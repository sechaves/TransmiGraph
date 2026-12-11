# Implementation Plan

- [ ] 1. Escribir la prueba de exploración de la condición del bug (property-based, fast-check ≥100 casos)
  - **Property 1: Bug Condition** - Abordaje en el cruce del Bus
  - **CRITICAL**: Esta prueba DEBE FALLAR sobre el código SIN arreglar — la falla confirma que el bug existe
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: La prueba encoda el comportamiento esperado; validará el arreglo cuando pase tras la implementación
  - **GOAL**: Exhibir contraejemplos que demuestren el bug y AISLAR la causa raíz (H1 vs H2/H3)
  - Crear `src/core/sim/step.boarding.property.test.ts` (UTF-8 sin BOM; comentarios en español)
  - Construir un escenario determinista mínimo con el GRAFO COMPLETO usando `arbitraryValidMap` de `src/core/testing/arbitraries.ts`: un Pasajero θ en su origen, una línea-camino que conecte el origen con una Estación del Tipo destino (la Ruta del Pasajero DEBE ir por esa Línea), y un Bus de esa Línea que pasa por la Estación del Pasajero (ver Bug Condition y Examples del diseño)
  - Avanzar `step` lo suficiente (subpasos) para que el Bus CRUCE la Estación del Pasajero
  - Asertar: tras el cruce, el Pasajero está 'onboard' (o 'delivered' si su destino está en el trayecto); sin límite de capacidad (varios elegibles suben todos)
  - Ejecutar con `npx vitest --run src/core/sim/step.boarding.property.test.ts` sobre el código SIN arreglar
  - **EXPECTED OUTCOME**: la prueba FALLA (correcto — prueba que el bug existe)
  - **Aislamiento de causa raíz**: repetir el escenario con "tiempo suficiente" (muchos subpasos). Si con holgura el abordaje SÍ ocurre → documentar causa = temporización/velocidad (H1). Si NO ocurre ni con holgura → causa lógica (H2/H3) y el arreglo va en `boardAtStation`/ruta
  - Documentar el contraejemplo de fast-check (seed, mapa mínimo, estado esperado vs obtenido) y la causa raíz confirmada, en comentarios al pie del archivo (como en `step.livebuses.property.test.ts`)
  - _Requirements: 1.1, 1.2, 1.3_

- [ ] 2. Escribir las pruebas de preservación (property-based, ANTES de implementar el arreglo)
  - **Property 2: Preservation** - Comportamiento fuera de la condición del bug
  - **IMPORTANT**: Seguir la metodología observación-primero (observar sobre el código SIN arreglar y capturar ese comportamiento)
  - Crear `src/core/sim/step.boarding.preservation.property.test.ts` (UTF-8 sin BOM; comentarios en español)
  - Observar y asertar, sobre el código SIN arreglar, el comportamiento para entradas que NO cumplen la Bug_Condition:
    - Pasajero cuya Ruta no usa la Línea del Bus que cruza su Estación → sigue 'waiting'
    - Bus_en_Retirada que cruza una Estación → no sube Pasajeros nuevos
    - Escenarios de entregas, descensos por Transbordo/falta de Ruta y retirada de Buses → mismo estado resultante
    - Subpasos sin cruce de Estación → ω crece como hoy; desenlace (`evaluate`, derrota/victoria) idéntico; determinismo preservado (V_k, Dijkstra, |V₁| = 3)
  - Usar fast-check con ≥100 casos y `arbitraryValidMap`
  - Ejecutar con `npx vitest --run src/core/sim/step.boarding.preservation.property.test.ts`
  - **EXPECTED OUTCOME**: las pruebas PASAN (confirma la línea base a preservar)
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [ ] 3. Arreglo del abordaje de Pasajeros en el Modo_Partida

  - [ ] 3.1 Implementar el arreglo según la causa raíz confirmada en la Task 1
    - Precisar el alcance a partir del resultado de la exploración (ver "Fix Implementation" del diseño):
      - Si H1 (temporización/velocidad): asegurar que `processArrivals`/`boardAtStation` procesan correctamente TODOS los cruces de `arrivals` en un subpaso; la entrega principal es la prueba que fuerza el cruce con subpasos suficientes y verifica el abordaje con independencia de `BUS_SPEED`; coordinar con `partida-ajustes` sin modificar `BUS_SPEED` salvo que la exploración lo exija
      - Si H2 (dirección en camino): corregir en `boardAtStation` el emparejamiento de sentido (`route.hint.nextStation` ↔ `bus.to`, incluido el Bus recién nacido en la Estación de origen)
      - Si H3 (Ruta no calculada a tiempo): garantizar que la Ruta del 'waiting' esté recalculada sobre el H vigente ANTES de evaluar el abordaje en el cruce
    - Garantizar SIN límite de capacidad: `boardAtStation`/`board` suben a TODOS los elegibles de la Estación
    - Mantener la pureza y el determinismo; no alterar `evaluate`, Dijkstra, el grafo H ni |V₁| = 3
    - Archivo: `src/core/sim/step.ts`
    - _Bug_Condition: isBugCondition(input) del diseño (Pasajero 'waiting' con Ruta por la Línea del Bus que cruza su Estación, que no sube)_
    - _Expected_Behavior: Property 1 del diseño (termina 'onboard'/'delivered', sin tope)_
    - _Preservation: Preservation Requirements del diseño_
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4_

  - [ ] 3.2 Verificar que la prueba de exploración ahora pasa
    - **Property 1: Expected Behavior** - Abordaje en el cruce del Bus
    - **IMPORTANT**: Re-ejecutar la MISMA prueba de la Task 1 — NO escribir una prueba nueva
    - Ejecutar `npx vitest --run src/core/sim/step.boarding.property.test.ts`
    - **EXPECTED OUTCOME**: la prueba PASA (confirma que el abordaje se corrigió)
    - _Requirements: 2.1, 2.2, 2.3_

  - [ ] 3.3 Verificar que las pruebas de preservación siguen pasando
    - **Property 2: Preservation** - Comportamiento fuera de la condición del bug
    - **IMPORTANT**: Re-ejecutar las MISMAS pruebas de la Task 2 — NO escribir pruebas nuevas
    - Ejecutar `npx vitest --run src/core/sim/step.boarding.preservation.property.test.ts`
    - **EXPECTED OUTCOME**: las pruebas PASAN (confirma que no hay regresiones)
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [ ] 4. Checkpoint — asegurar que toda la suite pasa
  - Ejecutar la suite completa (`npx vitest --run`) y confirmar que las ≈302 pruebas quedan verdes
  - Ajustar de forma DOCUMENTADA (comentario en español explicando el cambio de contrato) cualquier prueba existente cuyo contrato cambie por el arreglo
  - Si surgen dudas sobre el alcance o un contrato a cambiar, preguntar al usuario antes de modificar
