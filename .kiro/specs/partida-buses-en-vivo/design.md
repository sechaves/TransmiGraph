# Buses para Líneas dibujadas en vivo — Bugfix Design

## Overview

En el Modo_Partida, las Líneas que el jugador dibuja o extiende mientras el Reloj
corre no reciben Buses, de modo que ningún Pasajero puede abordar y todos esperan
hasta que su ω llega al rojo. El origen es que la única ruta de creación de Buses
es `createGame(seed, map, lines)`, que solo contempla las Líneas presentes al
iniciar la partida; las ediciones en vivo (`create`, `extend`) pasan por
`queueEdit` → `step` → `applyPendingEdits` → `editLines`, y `editLines` nunca crea
Buses.

La estrategia del arreglo es puramente del Core y mínima: añadir, DESPUÉS de
`applyPendingEdits` dentro de `subStep`, un paso determinista de RECONCILIACIÓN
que, para cada Línea viva (no en retirada), garantice que tenga exactamente
`busesFor(n)` Buses, creando los que falten con la lógica existente
(`createBusesForLine`/`spawnBus`/`busId`) y sin tocar los Buses ya presentes ni
las Líneas en retirada. El modelo matemático (V_k, `evaluate`, |V₁| = 3) y las
Etapas quedan intactos: este arreglo solo crea Buses.

## Glossary

- **Bug_Condition (C)**: Una Línea viva (no en retirada) termina, tras aplicar una edición en vivo y avanzar `step`, con menos Buses que `busesFor(n)` (típicamente 0 en una Línea recién creada en una partida arrancada sin Líneas).
- **Property (P)**: Toda Línea viva de n Estaciones tiene exactamente `busesFor(n) = 1 + ⌊n/5⌋` Buses tras la reconciliación.
- **Preservation**: El estado de las Líneas iniciales de `createGame`, la gestión de las Líneas_en_Retirada, y el resultado de `evaluate` permanecen idénticos.
- **busesFor(n)**: Función en `src/core/sim/step.ts` que da la cantidad de Buses activos de una Línea de n Estaciones: `1 + ⌊n/5⌋`.
- **createBusesForLine(line, map, startIndex)**: Función (hoy privada) en `src/core/sim/step.ts` que construye los `busesFor(n)` Buses de una Línea con `index` global creciente.
- **busId(lineId, ordinal)**: Id determinista de un Bus = `lineId * BUS_ID_STRIDE + ordinal`, con `BUS_ID_STRIDE = 1000`.
- **applyPendingEdits(state)**: Paso 0 de `subStep` que consume `pendingEdits` delegando en `editLines`; tras él las Líneas vivas ya reflejan las ediciones.
- **Línea viva**: Línea presente en `state.lines` cuyo id NO está en `state.retiring`.

## Bug Details

### Bug Condition

El bug se manifiesta cuando el jugador crea o extiende una Línea durante la
partida (mediante `queueEdit` + `step`). Tras `applyPendingEdits`, la Línea viva
afectada queda con menos Buses de los que `busesFor(n)` exige, porque `editLines`
modifica `state.lines` pero nunca toca `state.buses`.

**Formal Specification:**
```
FUNCTION isBugCondition(input)
  INPUT: input = { state, edit } donde
         state : GameState (p. ej. createGame(seed, map, []))
         edit  : LineEdit que crea o extiende una Linea viva
  OUTPUT: boolean

  after := step(applyEdit(state, edit), dtSuficiente)
  line  := lineaVivaAfectada(after, edit)
  RETURN line <> null
         AND line.id NOT IN after.retiring
         AND countBuses(after, line.id) < busesFor(line.stations.length)
END FUNCTION
```

### Examples

- `createGame(seed, map, [])` + `queueEdit({ type:'create', stations:[a,b] })` + `step`: la Línea 0 queda con 0 Buses; esperado `busesFor(2) = 1`.
- Línea viva de 4 Estaciones (1 Bus) extendida con `extend` a 5 Estaciones: queda con 1 Bus; esperado `busesFor(5) = 2`.
- Línea viva de 9 Estaciones (2 Buses) extendida a 10: queda con 2 Buses; esperado `busesFor(10) = 3`.
- Edge case: Línea viva de 2 Estaciones movida con `move` (sigue con 2 Estaciones): ya tiene 1 Bus; esperado `busesFor(2) = 1`, sin cambios (NO es bug).

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Las Líneas presentes al iniciar la partida con `createGame(seed, map, lines)` siguen creándose con exactamente `busesFor(n)` Buses, con la geometría (CAMINO/CICLO, Puntas alternadas) e ids deterministas actuales.
- La retirada de Líneas (`delete` → `retiring`, `status:'retiring'`, Descenso_Forzado, liberación de cupo/color) no cambia y NO crea Buses para Líneas en retirada.
- El resultado de `evaluate(P, map, k, lines)` (S*, S_H, r, Estrellas, |V₁| = 3) es idéntico: el arreglo no toca Etapas ni evaluación.
- Las ediciones que no aumentan el cupo de Buses (`move`, `shorten` sin cruzar múltiplo de 5, `extend` dentro del mismo tramo) no crean ni duplican Buses.

**Scope:**
Todo input que NO satisface la Bug_Condition debe quedar completamente inalterado
por el arreglo. Esto incluye:
- Partidas con Líneas iniciales (ya tienen sus Buses desde `createGame`).
- Estados con Líneas en retirada o `delete`.
- Ediciones que no cruzan un múltiplo de 5 en el número de Estaciones.
- La evaluación final y el resto de pasos de `subStep` (movimiento, abordajes, ω, outcome).

**Note:** El comportamiento correcto concreto está en la sección Correctness Properties (Property 1). Esta sección enumera lo que NO debe cambiar.

## Hypothesized Root Cause

Según el análisis del Core, la causa es única y bien localizada:

1. **Los Buses solo se crean en `createGame`**: El bucle que llama a `createBusesForLine` está exclusivamente en `createGame`, sobre las `lines` iniciales. No hay ningún otro punto que cree Buses.

2. **`editLines` no crea Buses**: En `src/core/lines.ts`, `editLines` (y sus ramas `applyCreate`/`applyExtend`/…) reescribe `state.lines` pero solo LEE `state.buses` para `BUS_ON_SEGMENT`. Nunca añade Buses.

3. **Falta un paso de reconciliación en `subStep`**: Tras `applyPendingEdits`, ningún paso ajusta `state.buses` al nuevo conjunto de Líneas vivas. Las Líneas nuevas/extendidas quedan sin los Buses que `busesFor(n)` exige.

4. **El arranque sin Líneas agrava el síntoma**: `MatchView` usa `createGame(MATCH_SEED, map, [])`, así que al principio NO hay ningún Bus; cualquier Línea dibujada en vivo nace con 0 Buses.

## Correctness Properties

Property 1: Bug Condition - Buses para Líneas vivas tras edición

_For any_ `GameState` y edición en vivo que crea o extiende una Línea viva (bug
condition verdadera), la función arreglada (`step` tras `applyPendingEdits` con el
nuevo paso de reconciliación) SHALL dejar esa Línea viva con exactamente
`busesFor(n)` Buses, donde n es su número de Estaciones, sin duplicar los Buses
existentes y manteniendo ids/geometría deterministas.

**Validates: Requirements 2.1, 2.2, 2.3**

Property 2: Preservation - Estado no afectado por el arreglo

_For any_ input donde la bug condition NO se cumple (Líneas iniciales de
`createGame`, Líneas en retirada/`delete`, ediciones que no aumentan el cupo de
Buses, evaluación final), la función arreglada SHALL producir exactamente el mismo
resultado que la función original, preservando el conteo y la geometría de Buses
iniciales, la gestión de retirada y el resultado de `evaluate`.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4**

## Fix Implementation

### Changes Required

Asumiendo correcto el análisis de causa raíz:

**File**: `src/core/sim/step.ts`

**Función**: nueva `reconcileBuses(state)` + llamada dentro de `subStep` tras `applyPendingEdits`.

**Specific Changes**:

1. **Nuevo paso de reconciliación en `subStep`**: Inmediatamente después de
   `const edited = applyPendingEdits(state);`, aplicar
   `const reconciled = reconcileBuses(edited);` y usar `reconciled` como base del
   resto del subpaso (en lugar de `edited`). Así las Líneas creadas/extendidas en
   este subpaso ya tienen sus Buses antes del movimiento y los abordajes.

2. **Implementar `reconcileBuses(state): GameState`** (pura):
   - Calcular, por id de Línea, cuántos Buses tiene hoy cada Línea VIVA
     (`state.lines`, excluyendo ids en `state.retiring`).
   - Para cada Línea viva recorrida en orden ascendente de id (determinista), si
     `countActual < busesFor(line.stations.length)`, crear SOLO los Buses que
     faltan.
   - Si `countActual === 0` (Línea recién creada): reutilizar
     `createBusesForLine(line, map, startIndex)` para obtener los `busesFor(n)`
     Buses con su geometría e ids deterministas.
   - Si `0 < countActual < busesFor(n)` (Línea extendida que cruzó múltiplo de 5):
     crear únicamente los Buses con ordinal en `[countActual, busesFor(n))`
     usando la MISMA lógica de `createBusesForLine` (extraer un helper
     `makeBusForLine(line, map, ordinal, globalIndex)` o parametrizar
     `createBusesForLine` por rango de ordinales, de forma aditiva), de modo que
     el id siga siendo `busId(line.id, ordinal)` y no colisione con los
     existentes.
   - El `index` global de los Buses nuevos continúa a partir del máximo `index`
     presente en `state.buses` (más 1), creciente, para preservar el orden
     determinista de `moveBuses`/`processArrivals`.
   - NO tocar Buses existentes, ni Líneas en retirada, ni crear Buses para ids en
     `state.retiring`.
   - Si ninguna Línea necesita Buses nuevos, devolver `state` sin cambios
     (identidad) para no perturbar la igualdad estructural en Preservation.

3. **Refactor aditivo de `createBusesForLine`**: Extraer la construcción de UN
   Bus (dado su ordinal 1-based y su `globalIndex`) a un helper reutilizable para
   que la reconciliación pueda crear solo los Buses faltantes sin duplicar lógica
   de CAMINO/CICLO ni de alternancia de Puntas. `createBusesForLine` pasa a
   invocar ese helper en bucle, conservando su comportamiento actual.

4. **Determinismo**: Mantener el orden por id de Línea para iterar Líneas y por
   ordinal dentro de cada Línea; los `index` globales se asignan de forma
   creciente y estable. Así las pruebas por propiedad del Core siguen siendo
   reproducibles.

5. **No cambiar firmas públicas salvo de forma aditiva**: `step`, `createGame`,
   `queueEdit`, `busesFor` conservan su firma. `reconcileBuses` puede exportarse
   (aditivo) para pruebas directas si conviene. UTF-8 sin BOM; comentarios en
   español.

**Nota sobre pruebas del Core existentes**: Si alguna prueba asumía que una
edición en vivo NO crea Buses (por ejemplo contaba 0 Buses tras un `create` en
vivo), debe ajustarse al nuevo contrato correcto (la Línea viva ahora tiene
`busesFor(n)` Buses), documentando en el propio test por qué. Las ~293 pruebas
deben quedar verdes.

## Testing Strategy

### Validation Approach

Dos fases: primero una prueba de exploración que reproduce el bug sobre el código
SIN arreglar (debe FALLAR), y luego la verificación de que el arreglo cumple la
propiedad de reconciliación y no rompe nada (preservación).

### Exploratory Bug Condition Checking

**Goal**: Exhibir contraejemplos que demuestran el bug ANTES de implementar el
arreglo, y confirmar la causa raíz (Líneas vivas sin Buses).

**Test Plan**: Partir de `createGame(seed, map, [])`, encolar una edición
`{ type:'create', stations:[a,b] }` (con `a`-`b` Avenida válida del grafo
completo) con `queueEdit`, avanzar con `step` lo suficiente y contar los Buses de
la Línea creada. Sobre el código SIN arreglar la cuenta es 0.

**Test Cases**:
1. **Create en vivo sin Líneas**: `create [a,b]` sobre partida arrancada con `[]` → esperar `busesFor(2)=1`, obtener 0 (falla en código sin arreglar).
2. **Extend cruzando múltiplo de 5**: Línea viva de 4 Estaciones extendida a 5 → esperar `busesFor(5)=2`, obtener 1 (falla).
3. **Síntoma funcional**: con una Línea viva creada en vivo que une el origen de un Pasajero con una Estación de su Tipo, tras avanzar `step` el Pasajero debería abordar (pasar a `onboard`/`delivered`); en código sin arreglar sigue `waiting` con ω creciente (falla).
4. **Edge — múltiplo exacto**: Línea viva de 5 Estaciones creada en vivo → esperar `busesFor(5)=2` (falla con 0).

**Expected Counterexamples**:
- Línea viva con `countBuses = 0` donde `busesFor(n) ≥ 1`.
- Posibles causas: los Buses solo nacen en `createGame`; `editLines` no crea Buses; falta reconciliación en `subStep`.

### Fix Checking

**Goal**: Para todo input donde la bug condition se cumple, la función arreglada
produce el comportamiento esperado.

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  after := stepFixed(applyEdit(input.state, input.edit))
  line  := lineaVivaAfectada(after, input.edit)
  ASSERT countBuses(after, line.id) = busesFor(line.stations.length)
END FOR
```

### Preservation Checking

**Goal**: Para todo input donde la bug condition NO se cumple, la función
arreglada produce el mismo resultado que la original.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT stepOriginal(input) = stepFixed(input)
END FOR
```

**Testing Approach**: Se recomienda property-based testing (fast-check, ≥100
casos) para la preservación porque:
- Genera muchos casos automáticamente sobre el dominio de mapas/Líneas/dt.
- Cubre bordes que las pruebas de ejemplo pasarían por alto.
- Da garantías fuertes de que el comportamiento no cambia para inputs no afectados.

**Test Plan**: Observar el comportamiento del código SIN arreglar para los casos
no-bug (partidas con Líneas iniciales, retiradas, ediciones que no aumentan cupo,
`evaluate` final) y escribir pruebas por propiedad que capturen esos patrones;
verificar que PASAN sobre el código sin arreglar.

**Test Cases**:
1. **Buses iniciales inalterados**: para Líneas pasadas a `createGame`, `countBuses(line) = busesFor(n)` con los mismos ids/geometría que hoy.
2. **Retirada sin Buses nuevos**: tras `delete`, la Línea en retirada no recibe Buses nuevos y su cupo se gestiona igual (Property 22 sigue verde).
3. **Evaluación final idéntica**: `evaluate(P, map, k, lines)` da el mismo `EvalResult` que antes (reusar/mantener las pruebas de `step.score.property.test.ts`).
4. **Ediciones sin aumento de cupo**: `move` o `extend` dentro del mismo tramo de `busesFor` no cambian el número ni los ids de Buses.

### Unit Tests

- `reconcileBuses` sobre un estado con una Línea viva de 0 Buses crea `busesFor(n)` Buses con ids `busId(line.id, 0..count-1)`.
- `reconcileBuses` sobre una Línea extendida (1 → 2 Buses esperados) crea solo el Bus faltante, sin duplicar el existente.
- `reconcileBuses` sobre Líneas en retirada no crea Buses.
- `createBusesForLine` conserva su salida actual (geometría CAMINO/CICLO, Puntas alternadas) tras el refactor aditivo.

### Property-Based Tests

- **Invariante de reconciliación**: para mapas y secuencias de ediciones/`dt`
  generados, en todo estado tras `step`, toda Línea viva cumple
  `countBuses(line) = busesFor(line.stations.length)` (≥100 casos).
- **Preservación de Buses iniciales y determinismo**: dos corridas con la misma
  Semilla y entradas producen exactamente los mismos ids/index de Buses.
- **Preservación de `evaluate`**: el `EvalResult` final no cambia respecto al
  esperado por las pruebas existentes.

### Integration Tests

- Flujo completo del Modo_Partida: arrancar sin Líneas, dibujar una Línea que
  conecta un Pasajero con una Estación de su Tipo, avanzar `step` y comprobar que
  el Pasajero aborda y se entrega (ω deja de crecer).
- Dibujar varias Líneas y extenderlas cruzando múltiplos de 5; verificar que cada
  Línea converge a `busesFor(n)` Buses.
- Verificar que la retirada de una Línea dibujada en vivo sigue funcionando (sus
  Buses se retiran, no se recrean).
