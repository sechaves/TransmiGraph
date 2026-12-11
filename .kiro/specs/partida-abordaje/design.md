# Partida Abordaje Bugfix Design

## Overview

El bug: en el Modo_Partida los Pasajeros nunca abordan aunque un Bus cruce su Estación. El motor `src/core/sim/step.ts` ya tiene toda la maquinaria de abordaje (`processArrivals` → `boardAtStation`/`board`, con entregas y descensos), de modo que el fallo no es "falta lógica", sino que el abordaje no se dispara o su condición no se cumple en la práctica.

El arreglo es **dirigido por la exploración**: primero una prueba property-based (fast-check, ≥100 casos) debe EXHIBIR el caso en que un Pasajero 'waiting', cuya Ruta óptima en H sigue por una Línea, sigue 'waiting' tras el paso de un Bus de esa Línea por su Estación. La misma exploración debe aislar la causa raíz dando "tiempo suficiente" (muchos subpasos): si con holgura el abordaje SÍ ocurre, la causa es de temporización/velocidad (H1); si no ocurre ni con holgura, la causa es lógica (H2/H3). El alcance concreto del arreglo se precisa según lo que revele la exploración, pero el bugfix SIEMPRE deja una prueba que verifica el abordaje con independencia de la velocidad del Bus.

Estrategia general: construir un escenario determinista mínimo con el GRAFO COMPLETO (un mapa válido, una línea-camino que conecte el origen de un Pasajero con una Estación de su Tipo destino, y un Bus de esa Línea que pasa por la Estación del Pasajero), avanzar `step` lo suficiente para que el Bus cruce la Estación, y asertar el abordaje. Sin límite de capacidad.

## Glossary

- **Bug_Condition (C)**: la condición que dispara el bug — un Pasajero 'waiting' en una Estación `s`, cuya Ruta óptima en H usa la Línea `L` con primer hop de viaje coherente con el sentido del Bus, y un Bus activo de `L` que CRUZA `s`, pero el Pasajero NO termina 'onboard' ni 'delivered' tras el cruce.
- **Property (P)**: el comportamiento deseado — tras cruzar el Bus por `s`, el Pasajero elegible pasa a 'onboard' (o 'delivered' si su destino está en el trayecto), sin límite de capacidad.
- **Preservation**: todo comportamiento para entradas que NO cumplen C debe quedar idéntico (entregas, descensos, Transbordos, retirada de Buses, recálculo de Rutas, ω, desenlace con `evaluate`; V_k, Dijkstra, |V₁| = 3, determinismo).
- **step / subStep**: funciones de `src/core/sim/step.ts` que avanzan la partida en subpasos de `MAX_SUBSTEP = 0.1 s`, en el orden fijo: ediciones → reconciliación de Buses → Etapas → apariciones → movimiento → llegadas (entregas/descensos/abordajes) → recálculo de Rutas → ω → desenlace.
- **moveBuses / arrivals**: `moveBuses` avanza cada Bus `subdt * BUS_SPEED` y devuelve, por Bus, las Estaciones a las que LLEGÓ en ese subpaso (`arrivals`). Solo se registra una llegada cuando el Bus CRUZA una Estación (progreso ≥ peso de la Avenida).
- **processArrivals**: procesa cada llegada en orden fijo: (a) entregas, (b) descensos por Transbordo/falta de Ruta, (c) abordajes (solo Buses activos), (d) eliminación de un Bus_en_Retirada en su Estación_de_Descenso.
- **boardAtStation**: sube a los 'waiting' en la Estación cuya Ruta usa la Línea del Bus; en CAMINO exige que `route.hint.nextStation === bus.to` (Siguiente_Parada, sentido correcto), en CICLO basta que la Ruta use la Línea.
- **routeFrom / RouteHint**: Ruta óptima en H (grafo expandido) hacia el Tipo destino; `RouteHint = { nextStation, line }` es el primer hop de viaje.
- **refreshWaitingRoutes**: recalcula la Ruta de todo 'waiting' sobre el H vigente al final del subpaso.
- **BUS_SPEED**: `1` Cuadrito/s (constante del motor). Clave para la hipótesis H1.

## Bug Details

### Bug Condition

El bug se manifiesta cuando un Pasajero que espera en una Estación, con una Ruta óptima que debería llevarlo por una Línea, no es recogido por un Bus de esa Línea que cruza su Estación. Las causas posibles son: (H1) los Buses cruzan tan rara vez una Estación que `processArrivals` casi nunca corre; (H2) un desajuste de dirección entre `route.hint.nextStation` y la Siguiente_Parada del Bus (`bus.to`) que impide cumplir la condición de abordaje en líneas-camino; (H3) la Ruta del Pasajero no está calculada a tiempo (aparece antes de que exista la Línea y su `route` queda `null`).

**Formal Specification:**
```
FUNCTION isBugCondition(input)
  INPUT: input = { state, busId, station } tras un subpaso en que el Bus busId CRUZA station
  OUTPUT: boolean

  LET bus      := busById(state, busId)
  LET line     := lineOf(bus)
  LET p        := passengerWaitingAt(state_antes, station)   // 'waiting' en station
  LET route    := routeFrom(H(state.lines), p.origin→station, p.type)

  RETURN bus.status = 'active'
         AND route.hint ≠ null
         AND route.hint.line = line.id
         AND ( line.closed                               // ciclo: cualquier sentido
               OR route.hint.nextStation = bus.to )      // camino: sentido correcto
         AND statusDespués(p) = 'waiting'                // el bug: NO subió ni se entregó
END FUNCTION
```

### Examples

- **Camino directo (debe subir):** mapa completo con Estaciones 0 (circle), 1 (square), 2 (circle). Pasajero θ = square aparece en 0. Línea-camino [0, 1] (0 es circle, 1 es square = destino). Un Bus de la Línea sale de 0 hacia 1. Esperado: al cruzar el Bus la Estación 0 (o al nacer en 0 y arrancar), el Pasajero sube; al llegar a 1 se entrega. Hoy: el Pasajero sigue 'waiting'.
- **Entrega en el trayecto (debe entregarse):** Pasajero θ = circle en Estación 1 (square) de la Línea [1, 0, 2] con 0 y 2 circle. Al pasar el Bus por 1 sube, y al llegar a 0 (circle) se entrega. Hoy: sigue 'waiting'.
- **Temporización (H1):** con `BUS_SPEED = 1` y un peso de Avenida grande, en un `step` de pocos segundos el Bus no cruza la Estación → `arrivals` vacío → no aborda. Con holgura de tiempo (muchos subpasos) el Bus sí cruza: si entonces aborda, la causa raíz es H1.
- **Edge — sentido incorrecto (NO debe subir):** en una Línea-camino, si la Siguiente_Parada del Bus (`bus.to`) no coincide con `route.hint.nextStation`, el Pasajero NO sube hasta que el Bus rebote y pase en el sentido correcto. Esto NO es bug (es preservación 3.1).

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Las entregas (Pasajero 'onboard' cuyo θ es el Tipo de la Estación de llegada → 'delivered') deben seguir funcionando igual.
- Los descensos por Transbordo o por falta de Ruta deben seguir bajando al Pasajero a 'waiting' con ω = 0 y Ruta recalculada.
- El Descenso_Forzado de un Bus_en_Retirada y su eliminación en la Estación_de_Descenso deben quedar intactos.
- El recálculo de Rutas de los que esperan (`refreshWaitingRoutes`), el incremento de ω y el desenlace (derrota por ω > 60; victoria a los 390 s con `evaluate`) deben producir resultados idénticos.
- `evaluate`, Dijkstra, el grafo expandido H, el invariante |V₁| = 3 y el determinismo del Core no cambian.

**Scope:**
Toda entrada que NO cumpla la Bug_Condition debe quedar completamente inalterada por el arreglo. Esto incluye:
- Pasajeros sin Ruta, o cuya Ruta no usa la Línea del Bus que cruza su Estación.
- Buses_en_Retirada (que nunca suben Pasajeros nuevos).
- Subpasos en que ningún Bus cruza una Estación (ω sigue creciendo como hoy).
- Todas las pruebas property-based y de ejemplo existentes del motor (≈302 pruebas).

## Hypothesized Root Cause

La exploración (Task 1) debe CONFIRMAR o REFUTAR estas hipótesis. Las más probables, por orden:

1. **H1 — Temporización/velocidad (más probable):** con `BUS_SPEED = 1` Cuadrito/s y pesos de Avenida ≥ 1, en el Tiempo_de_Juego real de una partida los Buses rara vez CRUZAN una Estación dentro de un `step`, por lo que `moveBuses` casi nunca registra `arrivals` y `processArrivals` no corre. El abordaje está bien, pero "nunca llega el momento". Se mitiga en la spec `partida-ajustes` (sube `BUS_SPEED`), pero este bugfix debe verificar el abordaje de forma INDEPENDIENTE de la velocidad (dando tiempo suficiente o forzando el cruce).

2. **H2 — Desajuste de dirección en líneas-camino:** en `boardAtStation`, para una Línea en CAMINO se exige `route.hint.nextStation === bus.to`. Si el primer hop de la Ruta del Pasajero apunta a una Estación distinta de la Siguiente_Parada del Bus (p. ej. por cómo `routeFrom` elige el origen/target o por el sentido del Bus recién nacido), la condición nunca se cumple y el Pasajero no sube aunque el Bus pase.

3. **H3 — Ruta no calculada a tiempo:** un Pasajero que aparece antes de existir la Línea queda con `route = null`. Si el refresco (`refreshWaitingRoutes`) o el recálculo dentro de `boardAtStation` no fija la Ruta antes de evaluar el abordaje en ese cruce, el Pasajero no sube en el primer cruce válido.

4. **H4 — Combinación:** la causa real puede ser H1 enmascarando H2/H3; por eso la exploración separa "con holgura de tiempo" (aísla H1) de "ni con holgura sube" (aísla H2/H3).

## Correctness Properties

Property 1: Bug Condition - Abordaje en el cruce del Bus

_For any_ escenario determinista con grafo completo donde un Pasajero 'waiting' en una Estación `s` tiene una Ruta óptima en H que usa la Línea `L` (con primer hop coherente con el sentido del Bus en camino, o cualquiera en ciclo) y un Bus activo de `L` CRUZA `s` (dando tiempo suficiente de subpasos), la función `step` arreglada SHALL dejar al Pasajero en 'onboard' (o 'delivered' si su destino está en el trayecto), subiendo a TODOS los Pasajeros elegibles de `s` sin límite de capacidad.

**Validates: Requirements 2.1, 2.2, 2.3**

Property 2: Preservation - Comportamiento fuera de la condición del bug

_For any_ escenario donde la Bug_Condition NO se cumple (Pasajero sin Ruta por la Línea del Bus, Bus_en_Retirada, o subpaso sin cruce de Estación), la función `step` arreglada SHALL producir el mismo resultado que la función original, preservando entregas, descensos por Transbordo/falta de Ruta, retirada de Buses, recálculo de Rutas, incremento de ω, desenlace con `evaluate`, y el determinismo del Core (V_k, Dijkstra, |V₁| = 3).

**Validates: Requirements 3.1, 3.2, 3.3, 3.4**

## Fix Implementation

### Changes Required

El alcance CONCRETO se precisa tras la exploración. Según la causa raíz confirmada:

**Archivo:** `src/core/sim/step.ts`

**Si la causa es H1 (temporización/velocidad):**
1. **Abordaje independiente de la velocidad**: verificar que `processArrivals`/`boardAtStation` manejan correctamente TODOS los cruces registrados en `arrivals` dentro de un subpaso (incluido el caso de varios cruces por subpaso). El arreglo de código puede ser mínimo o nulo en la lógica de abordaje; la entrega principal es la PRUEBA que fuerza el cruce (avanzando subpasos suficientes) y verifica el abordaje con independencia de `BUS_SPEED`.
2. **Coordinación con `partida-ajustes`**: documentar que la jugabilidad real depende de subir `BUS_SPEED` en esa spec; este bugfix no modifica `BUS_SPEED` salvo que la exploración lo exija.

**Si la causa es H2 (dirección en camino):**
3. **Condición de abordaje en camino**: corregir en `boardAtStation` la comparación de sentido para líneas-camino, de modo que un Pasajero cuya Ruta sigue por la Línea suba cuando el Bus avanza hacia su siguiente Estación de Ruta (revisar el emparejamiento `route.hint.nextStation` ↔ `bus.to` y el caso del Bus recién nacido en la Estación de origen).

**Si la causa es H3 (Ruta no calculada a tiempo):**
4. **Refresco previo al abordaje**: garantizar que la Ruta del Pasajero 'waiting' esté recalculada sobre el H vigente ANTES de evaluar el abordaje en el cruce (reforzar el recálculo que ya hace `boardAtStation` o asegurar el orden con `refreshWaitingRoutes`).

**En todos los casos:**
5. **Sin límite de capacidad**: `boardAtStation`/`board` suben a TODOS los Pasajeros elegibles de la Estación (confirmar que no se introduce ningún tope).
6. **Pureza y determinismo**: el arreglo debe ser puro (no muta `state`) y determinista; no cambia `evaluate`, Dijkstra, H ni |V₁| = 3.

## Testing Strategy

### Validation Approach

Dos fases: primero surgir contraejemplos que demuestren el bug sobre el código SIN arreglar; luego verificar que el arreglo corrige el abordaje y no rompe el comportamiento existente. Toda prueba nueva usa fast-check con ≥100 casos y mapas del grafo completo (`arbitraryValidMap`). UTF-8 sin BOM; comentarios en español.

### Exploratory Bug Condition Checking

**Goal**: Exhibir contraejemplos que demuestren el bug ANTES de implementar el arreglo, y AISLAR la causa raíz (H1 vs H2/H3).

**Test Plan**: Construir un escenario determinista mínimo con el GRAFO COMPLETO: mapa válido, una línea-camino que conecte el origen de un Pasajero con una Estación de su Tipo destino (de modo que la Ruta del Pasajero DEBE ir por esa Línea), y un Bus de esa Línea que pasa por la Estación del Pasajero. Avanzar `step` lo suficiente para que el Bus CRUCE la Estación del Pasajero. Correr sobre el código SIN arreglar para observar el fallo. La prueba debe, además, repetir el escenario con "tiempo suficiente" (muchos subpasos) para distinguir H1 de H2/H3 y DOCUMENTARLO en el contraejemplo.

**Test Cases**:
1. **Abordaje en camino directo**: Pasajero θ en origen, línea-camino origen→Estación-de-su-Tipo, Bus de la Línea; tras cruzar el Bus, el Pasajero debe estar 'onboard'/'delivered' (fallará sobre el código sin arreglar).
2. **Entrega en el trayecto**: el destino del Pasajero está en una Estación intermedia del trayecto del Bus; debe terminar 'delivered' (fallará sobre el código sin arreglar).
3. **Aislamiento de H1**: mismo escenario con tiempo suficiente (muchos subpasos) — si el abordaje SÍ ocurre, documentar causa = temporización/velocidad; si NO, causa lógica (H2/H3).
4. **Sin tope de capacidad**: varios Pasajeros elegibles en la misma Estación; TODOS deben subir al pasar el Bus.

**Expected Counterexamples**:
- Tras cruzar el Bus la Estación del Pasajero, `status` sigue en 'waiting' (esperado: 'onboard'/'delivered').
- Posibles causas a confirmar: cruce de Estación casi nunca ocurre dentro de `step` con `BUS_SPEED = 1` (H1); desajuste `route.hint.nextStation` ≠ `bus.to` en camino (H2); `route = null` no refrescada a tiempo (H3).

### Fix Checking

**Goal**: Verificar que, para toda entrada que cumple la Bug_Condition, la función arreglada produce el comportamiento esperado.

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  result := step_fixed(input.state, suficiente_dt)
  ASSERT passenger(result).status IN { 'onboard', 'delivered' }
END FOR
```

### Preservation Checking

**Goal**: Verificar que, para toda entrada que NO cumple la Bug_Condition, la función arreglada produce el mismo resultado que la original.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT step_original(input) = step_fixed(input)
END FOR
```

**Testing Approach**: Se recomienda property-based testing para la preservación porque: genera muchos casos automáticamente sobre el dominio de entrada; captura casos límite que las pruebas manuales podrían perder; y da garantías fuertes de que el comportamiento no cambia para entradas no afectadas.

**Test Plan**: Observar el comportamiento sobre el código SIN arreglar para entradas que no activan el bug (sin Ruta por la Línea, Buses_en_Retirada, subpasos sin cruce, entregas/descensos/Transbordos/retirada ya existentes) y escribir pruebas property-based que capturen ese comportamiento; verificar que PASAN sobre el código sin arreglar.

**Test Cases**:
1. **Sin Ruta por la Línea**: un Pasajero cuya Ruta no usa la Línea del Bus que cruza su Estación sigue 'waiting' (observar en sin-arreglar, verificar que se mantiene).
2. **Bus_en_Retirada**: un 'retiring' que cruza una Estación no sube Pasajeros nuevos.
3. **Entregas/descensos/Transbordos existentes**: los escenarios de las pruebas actuales de `processArrivals` producen el mismo estado.
4. **Determinismo y desenlace**: `evaluate`, ω y el outcome final no cambian para partidas que no activan el bug.

### Unit Tests

- Abordaje en camino (sentido correcto) y no-abordaje en sentido incorrecto hasta el rebote.
- Abordaje en ciclo en cualquier sentido.
- Entrega al llegar a Estación del Tipo destino; Transbordo intermedio con descenso y recálculo de Ruta.
- Caso límite: varios Pasajeros elegibles suben todos (sin tope).

### Property-Based Tests

- Genera mapas y líneas-camino aleatorias (grafo completo) y verifica que un Pasajero cuya Ruta óptima pasa por la Línea termina 'onboard'/'delivered' tras el cruce del Bus (Property 1, ≥100 casos).
- Genera configuraciones donde la Bug_Condition NO se cumple y verifica preservación del comportamiento (Property 2, ≥100 casos).
- Verifica independencia de la velocidad: forzar el cruce con subpasos suficientes y comprobar que el abordaje ocurre sin importar `BUS_SPEED`.

### Integration Tests

- Flujo de partida: aparición de Pasajero → dibujo de línea-camino → Bus cruza → abordaje → entrega, con el `step` completo.
- Transbordo entre dos Líneas: el Pasajero sube, baja en el Transbordo y vuelve a subir al Bus correcto.
- Las ≈302 pruebas existentes siguen verdes; cualquier cambio de contrato se ajusta de forma documentada.
