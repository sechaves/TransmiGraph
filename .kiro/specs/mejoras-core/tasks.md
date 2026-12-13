# Implementation Plan: mejoras-core

## Overview

Implementación de los diez cambios de la feature `mejoras-core` sobre la rama `feat/mejoras-core`. Cada tarea de nivel superior cierra con un checkpoint de `npm test + lint + build`. Los cambios tocan exclusivamente archivos de Core, datos y los dos componentes de partida indicados; no tocan `app.css` ni componentes puramente visuales.

## Tasks

- [x] 1. K1 — Añadir validación BACKTRACK en `lines.ts`
  - Añadir `'BACKTRACK'` al tipo unión `NoticeCode` en `src/core/lines.ts`
  - Añadir la entrada `BACKTRACK: 'Una troncal no puede volver directamente a la estación anterior.'` en el objeto `NOTICE_MESSAGES`
  - Modificar `applyExtend`: antes de construir la línea nueva, comprobar si la estación candidata es igual al penúltimo elemento de la secuencia por el extremo elegido (cola: `seq[seq.length - 2]`; cabeza: `seq[1]`); si coincide, devolver `unchanged(state, 'BACKTRACK')`
  - Modificar `applyCreate`: tras validar las avenidas, recorrer `stations` y rechazar con `'BACKTRACK'` si existe algún índice `i` tal que `stations[i] === stations[i + 2]`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

  - [x]* 1.1 Escribir property test: Backtrack en extend siempre rechazado
    - Generar con fast-check una línea aleatoria de longitud ≥ 2 y llamar `applyExtend` con la estación penúltima del extremo
    - Verificar `notice.code === 'BACKTRACK'` y estado sin cambios
    - **Property 1: Backtrack en extend siempre rechazado**
    - **Validates: Requirements 1.1, 1.3**

  - [x]* 1.2 Escribir property test: Backtrack en create siempre rechazado
    - Generar con fast-check un array de estaciones con al menos un patrón A-B-A incrustado
    - Verificar `notice.code === 'BACKTRACK'` y ninguna línea añadida
    - **Property 2: Backtrack en create siempre rechazado**
    - **Validates: Requirements 1.2**

  - [x]* 1.3 Escribir property test: Extensiones sin retroceso son aceptadas
    - Generar con fast-check una extensión válida (estación distinta del penúltimo, con avenida a la punta)
    - Verificar que `notice` es `undefined`
    - **Property 3: Extensiones sin retroceso son aceptadas**
    - **Validates: Requirements 1.4**

  - [x]* 1.4 Escribir unit tests de ejemplo para BACKTRACK
    - Cubrir: línea `[A, B]` extendida con `A`; línea `[A, B, C]` extendida con `B`; create `[A, B, A, C]`; bucle largo `[A, B, C]` extendido con `A` (permitido)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [x] 2. Checkpoint K1 — Verificar suite verde
  - Ejecutar `npm test`, `npm run lint`, `npm run build`; corregir cualquier error antes de continuar.

- [ ] 3. K2 — Cambiar BUS_SPEED a 100 en `sim/step.ts`
  - Cambiar `export const BUS_SPEED = 15` a `export const BUS_SPEED = 100` en `src/core/sim/step.ts`
  - Actualizar el comentario de la misma línea para mencionar `100 Cuadritos/s`
  - En `step.examples.test.ts`, localizar cualquier comparación `expect(BUS_SPEED).toBe(15)` o similar y actualizar a `100`
  - Verificar que `step.movement.property.test.ts` y `step.retire.property.test.ts` siguen pasando sin cambios (ya usan `BUS_SPEED` importado)
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [ ]* 3.1 Escribir smoke test: BUS_SPEED === 100
    - Importar `BUS_SPEED` y verificar `expect(BUS_SPEED).toBe(100)`
    - _Requirements: 2.1_

- [ ] 4. K3 — Cambiar SPAWN_MEAN_S a 40 en `passengers.ts`
  - Cambiar `export const SPAWN_MEAN_S = 20` a `export const SPAWN_MEAN_S = 40` en `src/core/passengers.ts`
  - Actualizar el comentario de cabecera de `passengers.ts` que menciona "1 Pasajero cada 20 s"
  - En `passengers.temporal.property.test.ts`, verificar que `EXPECTED_PER_SEED` usa la constante importada (ya lo hace: `(N_STATIONS * D_HORIZON) / SPAWN_MEAN_S`); actualizar el comentario que dice "= 2500" al nuevo valor `= 1250`
  - _Requirements: 3.1, 3.2, 3.3_

  - [ ]* 4.1 Escribir smoke test: SPAWN_MEAN_S === 40
    - Importar `SPAWN_MEAN_S` y verificar `expect(SPAWN_MEAN_S).toBe(40)`
    - _Requirements: 3.1_

- [ ] 5. K10 — Actualizar `docs/balance.md`
  - Sustituir `_(pendiente)_` de la fila "Velocidad_Bus" por `100 Cuadritos/s (BUS_SPEED = 100)`
  - Sustituir `_(pendiente)_` de la fila "Tasa_de_Aparición" por `1 cada 40 s (SPAWN_MEAN_S = 40)`
  - Actualizar el comentario de la tabla que cita `BUS_SPEED = 1` al valor `100`
  - _Requirements: 10.1, 10.2, 10.3_

- [ ] 6. Checkpoint K2/K3/K10 — Verificar suite verde
  - Ejecutar `npm test`, `npm run lint`, `npm run build`; corregir cualquier error antes de continuar.

- [ ] 7. K5 — Cambiar etapas iniciales en `src/data/bogota.json`
  - Cambiar `stage` de `id:11` (triangle) de `3` a `1`
  - Cambiar `stage` de `id:13` (square) de `4` a `1`
  - Cambiar `stage` de `id:14` (diamond) de `7` a `1`
  - Cambiar `stage` de `id:0` (star) de `1` a `2`
  - Cambiar `stage` de `id:1` (circle) de `1` a `2`
  - Cambiar `stage` de `id:2` (circle) de `1` a `2`
  - Verificar que no quedan dos grupos de estaciones con la misma etapa asignada que provoquen inconsistencias de progresión (las estaciones que eran stage:2 no colisionan; ver diseño)
  - _Requirements: 5.1, 5.2, 5.3, 5.4_

  - [ ] 7.1 Actualizar snapshot de `bogota.test.ts`
    - Ejecutar `npx vitest run src/core/bogota.test.ts --update` para regenerar el snapshot
    - Verificar que el snapshot nuevo refleja las tres estaciones en stage:1 con los tipos correctos
    - _Requirements: 5.5_

- [ ] 8. Checkpoint K5 — Verificar suite verde
  - Ejecutar `npm test`, `npm run lint`, `npm run build`; corregir cualquier error antes de continuar.

- [ ] 9. K4 — Semilla aleatoria en `MatchView.tsx`
  - Eliminar la constante exportada `export const MATCH_SEED = 12345`
  - Añadir estado de semilla: `const [seed, setSeed] = useState(() => Math.floor(Math.random() * 2 ** 32))`
  - Cambiar el `useMemo` de `initial` para usar `seed` en lugar de `MATCH_SEED`; añadir `seed` a las dependencias del `useMemo`
  - Cambiar el callback `onReset` del `MatchHUD` para generar una nueva semilla aleatoria, actualizar `setSeed` y llamar `reset(createGame(newSeed, map, []))`
  - _Requirements: 4.1, 4.2, 4.3_

- [ ] 10. K6 — Crear `src/ui/screens/MatchEndScreen.tsx`
  - Crear el componente con props `{ outcome, result, time, onRestart, onMenu }`
  - Importar `formatClock` de `../matchFormat` y `EvalResult` de `../../core/evaluate`
  - En derrota (`outcome === 'lose'`): título "Partida terminada", subtítulo "Un pasajero esperó demasiado (ω > 60 s)", estrellas 0, tiempo formateado, botones "Reiniciar" y "Menú"
  - En victoria (`outcome === 'win'`): título "¡Partida completa!", estrellas derivadas de `result?.stars ?? 0`, tiempo formateado, botones "Reiniciar" y "Menú"
  - Integrar en `MatchView.tsx`: importar el componente y renderizarlo condicionalmente cuando `state.outcome !== 'playing'`; pasarle la lógica de `onRestart` que genera semilla nueva (igual que K4)
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_

  - [ ]* 10.1 Escribir unit tests de ejemplo para MatchEndScreen
    - Renderizar con `outcome = 'lose'` y verificar título, subtítulo, estrellas 0 y botones
    - Renderizar con `outcome = 'win'` y `result.stars = 3` y verificar título y estrellas
    - _Requirements: 6.1, 6.2, 6.4_

- [ ] 11. K7 — Toast de avisos en `MatchView.tsx`
  - Importar `NOTICE_MESSAGES` de `../core/lines` (ya importa de `../core/lines`)
  - Añadir estado `toast` y refs `toastTimer` y `prevNoticesLen`
  - Añadir `useEffect` que observa `state.lastNotices`: cuando la longitud crece, poner el texto del último aviso en `toast` y armar un `setTimeout` de 3 000 ms que lo pone a `null`; cancelar cualquier timer previo antes de armar el nuevo
  - Añadir limpieza del timer en el `useEffect` de desmontaje ya existente (junto a `confirmTimer`)
  - Añadir en el JSX retornado: `{toast !== null && <div className="tg-toast">{toast}</div>}`
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [ ]* 11.1 Escribir unit tests de ejemplo para el toast
    - Con fake timers de vitest: disparar un aviso, verificar que `tg-toast` aparece; avanzar 3 000 ms y verificar que desaparece
    - _Requirements: 7.1, 7.2_

- [ ] 12. Checkpoint K4/K6/K7 — Verificar suite verde
  - Ejecutar `npm test`, `npm run lint`, `npm run build`; corregir cualquier error antes de continuar.

- [ ] 13. K8 — Solo puntas en `useLineDraw.ts`
  - En `resolveEdits`, reemplazar el bloque que maneja `interior-station` y `segment` para que ambos emitan `create { stations: [stationId, ...chain] }` en lugar de `insert`
  - Para `interior-station`: `stationId = grab.station`
  - Para `segment`: `stationId = grab.b`
  - Eliminar cualquier referencia restante a la emisión de `insert` en la función `resolveEdits`
  - _Requirements: 8.1, 8.2, 8.3, 8.4_

  - [ ]* 13.1 Escribir property test: interior-station y segment solo producen create
    - Generar con fast-check una línea y un chain de longitud ≥ 1; para cada tipo de agarre interior, verificar que `resolveEdits` devuelve solo edits de tipo `'create'`
    - **Property 4: interior-station y segment en resolveEdits solo producen create**
    - **Validates: Requirements 8.1, 8.2, 8.3**

- [ ] 14. K9 — Pop al retroceder en `useLineDraw.ts`
  - Añadir `const cancelOnUpRef = useRef(false)` en el cuerpo del hook
  - Modificar el callback interno de `setDrag` en `onBoardPointerMove`: si `candidate` es igual al elemento en posición `chain.length - 2` (penúltimo), hacer `chain = chain.slice(0, -1)` en lugar de añadir; si `chain` tiene 0 elementos y `candidate === origin`, poner `cancelOnUpRef.current = true`
  - Modificar `onBoardPointerUp`: al inicio, si `cancelOnUpRef.current`, limpiar el ref, llamar `setDrag(null)` y retornar sin emitir edits; también limpiar el ref al final de la función normal
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [ ]* 14.1 Escribir property test: Pop al retroceder en chain
    - Generar con fast-check un chain de longitud ≥ 2 y un penúltimo elemento; simular la lógica de update y verificar que el chain resultante tiene longitud `n - 1`
    - **Property 5: Pop al retroceder en onBoardPointerMove**
    - **Validates: Requirements 9.1**

  - [ ]* 14.2 Escribir unit test de ejemplo: cancelOnUp
    - Verificar que soltar el gesto con `cancelOnUp` no emite ningún edit
    - _Requirements: 9.2, 9.3_

- [ ] 15. Checkpoint K8/K9 — Verificar suite verde
  - Ejecutar `npm test`, `npm run lint`, `npm run build`; corregir cualquier error antes de continuar.

## Notes

- Las tareas marcadas con `*` son opcionales y se pueden omitir para un MVP más rápido.
- Cada tarea de nivel superior referencia los requisitos que implementa.
- Los checkpoints aseguran que la suite permanece verde entre grupos de cambios.
- Los property tests usan fast-check con `numRuns: 100` como mínimo.
- El campo `state.lastNotices` de `GameState` puede leerse como `state.lastNotices ?? []` si no está presente en la firma actual.
- El snapshot de `bogota.test.ts` se debe regenerar con `--update` después del cambio en `bogota.json`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3.1", "4.1", "5"] },
    { "id": 3, "tasks": ["6"] },
    { "id": 4, "tasks": ["7.1"] },
    { "id": 5, "tasks": ["8"] },
    { "id": 6, "tasks": ["9", "10.1", "11.1"] },
    { "id": 7, "tasks": ["12"] },
    { "id": 8, "tasks": ["13.1", "14.1", "14.2"] },
    { "id": 9, "tasks": ["15"] }
  ]
}
```
