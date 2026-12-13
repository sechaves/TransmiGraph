# Implementation Plan: optimo-referencia

## Overview

Implementación incremental en TypeScript, trabajando en la rama `feat/optimo-referencia`. El orden empieza por el módulo de datos puro (`reference.ts`), sigue con la extensión aditiva de `evaluate`, luego la inyección en la partida (`step.ts`) y por último la captura y carga en la UI. Cada paso se integra con el anterior y se cierra con checkpoints. Todo el código, comentarios y commits en español; archivos UTF-8 sin BOM. Las pruebas existentes de `evaluate` deben seguir verdes sin modificarse.

## Tasks

- [x] 1. Crear el módulo de referencia puro `src/core/reference.ts`
  - [x] 1.0 Implementar el módulo de referencia
    - Definir `ReferenceFile` (`{ version: 1; lines: Line[] }`), `ParseResult` y `EvaluateOptions` relacionadas con la referencia
    - Implementar `serializeReference(lines)` a JSON UTF-8 sin BOM
    - Implementar `parseReference(input)` que devuelve `{ ok, lines }` o `{ ok: false, error }` sin lanzar
    - Implementar `unreachablePassengers(reference, map, passengers)` usando `playerDistToType`
    - _Requirements: 6.1, 6.2, 6.4, 4.1_

  - [x]* 1.1 Property test: round-trip de serialización
    - **Property 6: Round-trip de serialización de la referencia**
    - **Validates: Requirements 6.1, 6.2, 6.3**

  - [x]* 1.2 Property test: detección exacta de referencia incompleta
    - **Property 7: Referencia incompleta se detecta**
    - **Validates: Requirements 4.1, 4.2**

  - [x]* 1.3 Unit tests: parseo de entradas inválidas y ausencia de BOM
    - JSON mal formado, campos faltantes, tipos erróneos ⇒ `{ ok: false }` sin excepción
    - _Requirements: 6.4, 6.1_

- [x] 2. Extender `evaluate` de forma aditiva en `src/core/evaluate.ts`
  - [x] 2.1 Añadir `EvaluateOptions` (con `reference?`), el 7.º parámetro `options`, y el campo `usedReference` en `EvalResult`
    - Rama sin referencia: comportamiento clásico intacto (`sStar` vía `dStar`)
    - Rama con referencia: `sStar = Σ playerDistToType(reference, map, origin, type)`, `optimalPaths = []`, `usedReference = true`
    - Propagar `Infinity` en `sStar` cuando algún `d_ref = Infinity` (⇒ `r = 0`)
    - Exponer los Umbrales por defecto del modo referencia (candidato `{ three: 1.1, two: 1.4, one: 1.8 }`, confirmar con el usuario)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 3.1, 3.2, 4.3_

  - [x]* 2.2 Property test: equivalencia clásica sin referencia
    - **Property 1: Equivalencia clásica sin referencia**
    - **Validates: Requirements 1.1, 1.4**

  - [x]* 2.3 Property test: S_ref como suma de playerDistToType y r = sH/sStar
    - **Property 2: S_ref es la suma de playerDistToType sobre la referencia**
    - **Validates: Requirements 1.2, 1.3**

  - [x]* 2.4 Property test: jugador igual a la referencia da r = 1
    - **Property 3: Red del jugador igual a la referencia da r = 1**
    - **Validates: Requirements 2.1, 2.4**

  - [x]* 2.5 Property test: monotonía de r respecto al costo del jugador
    - **Property 4: Monotonía del cociente respecto al costo del jugador**
    - **Validates: Requirements 2.1, 2.2, 2.3**

  - [x]* 2.6 Property test: r ≤ three implica 3★
    - **Property 5: r ≤ 1 implica 3★**
    - **Validates: Requirements 2.4, 2.5**

  - [x]* 2.7 Property test: propagación de d_ref infinito
    - **Property 8: Propagación de d_ref infinito**
    - **Validates: Requirements 4.3**

  - [x]* 2.8 Unit tests: evaluate con referencia en mapa pequeño (incluye r < 1 y P vacío)
    - Valores exactos de S_ref, S_H, r y estrellas; P vacío en ambos modos
    - _Requirements: 1.2, 1.5, 2.2_

- [x] 3. Checkpoint — Núcleo de evaluación y referencia
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Inyectar la red de referencia en la partida `src/core/sim/step.ts`
  - [x] 4.1 Añadir `reference?: Line[]` a `GameState` y aceptar `options?.reference` en `createGame`
    - `createGame(seed, map, lines, options?)` guarda `reference` en el estado, igual que el patrón de `stationRevealTimes`
    - _Requirements: 7.1, 7.4_

  - [x] 4.2 Pasar `state.reference` a `evaluate` en `checkOutcome`/`finalize`
    - Con referencia: `evaluate(P, map, k, lines, thresholds, delivered, { reference: state.reference })`
    - Sin referencia: llamada clásica preservada
    - _Requirements: 7.2, 7.3_

  - [x]* 4.3 Example tests: checkOutcome usa S_ref con referencia y clásico sin ella
    - Partida determinista con y sin `reference`
    - _Requirements: 7.2, 7.3_

- [x] 5. Captura en el Modo diseño (`src/ui/LineEditor.tsx` / `src/ui/pages/GamePage.tsx`)
  - [x] 5.1 Añadir el botón "Guardar como óptima" y el flujo de guardado
    - Validar con `unreachablePassengers`; si incompleta, mostrar aviso en español y no persistir
    - Si completa, `serializeReference(lines)` y persistir en `localStorage` (`transmigraph:referencia-bogota`) + descarga del JSON con instrucción de ruta `src/data/referencia-bogota.json`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 4.2_

  - [x]* 5.2 Component tests: visibilidad del botón, guardado con red completa e incompleta
    - Red completa ⇒ invoca serialización y persistencia (mock de localStorage/descarga); incompleta ⇒ aviso, no persiste
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 4.2_

- [x] 6. Cargar la referencia al iniciar la partida y crear datos por defecto
  - [x] 6.1 Cargar referencia en GamePage y pasarla a `createGame`
    - Leer `localStorage`; si no hay, import estático de `src/data/referencia-bogota.json`; parsear con `parseReference`; fallback a modo clásico si no valida
    - Crear un `src/data/referencia-bogota.json` inicial (placeholder versionado, `version: 1`)
    - _Requirements: 7.1, 7.4, 6.2, 6.4_

  - [x]* 6.2 Example tests: carga desde localStorage presente/ausente/corrupto
    - Fallback correcto a import estático y a modo clásico
    - _Requirements: 6.2, 6.4, 7.3_

- [x] 7. Documentar el cambio de modelo para la reescritura matemática
  - Añadir en `docs/matematica.md` la nota de cambio de modelo: Red_Referencia como entrada, `r = S_H / S_ref`, retiro del teorema `S_H ≥ S*` en el modo referencia, y el caso borde `d_ref = Infinity` prevenido por validación al guardar
  - _Requirements: 3.3_

- [x] 8. Checkpoint final — Integración completa
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Las sub-tareas marcadas con `*` son opcionales (pruebas) y pueden omitirse para un MVP más rápido.
- Cada tarea referencia requisitos concretos para trazabilidad.
- Los checkpoints aseguran validación incremental.
- Las property tests validan las propiedades universales del diseño; los unit/example/component tests cubren ejemplos, casos borde y la interacción de UI.
- Las pruebas existentes de `evaluate` (`evaluate.test.ts`, `evaluate.property.test.ts`, `evaluate.theorem.property.test.ts`) NO se modifican y deben seguir verdes (Req 1.4).
- El trabajo de implementación se realiza en la rama `feat/optimo-referencia`.
- Los Umbrales del modo referencia (`{ 1.1, 1.4, 1.8 }` propuestos) quedan a confirmar por el usuario antes de fijarlos.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.0"] },
    { "id": 1, "tasks": ["1.1", "1.2", "1.3", "2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "2.7", "2.8"] },
    { "id": 3, "tasks": ["3"] },
    { "id": 4, "tasks": ["4.1"] },
    { "id": 5, "tasks": ["4.2"] },
    { "id": 6, "tasks": ["4.3", "5.1", "7"] },
    { "id": 7, "tasks": ["5.2", "6.1"] },
    { "id": 8, "tasks": ["6.2"] },
    { "id": 9, "tasks": ["8"] }
  ]
}
```
