# Bugfix Requirements Document

## Introduction

En el Modo_Partida (botón «Iniciar partida»), el jugador dibuja Líneas en vivo
mientras el Reloj corre. Sin embargo, las Líneas dibujadas durante la partida no
tienen Buses: no aparece ningún Bus sobre ellas y, como ningún Pasajero puede
abordar, todos los Pasajeros se quedan esperando indefinidamente y su ω crece
hasta el rojo (y, eventualmente, la derrota).

La causa está en el Core. Los Buses SOLO se crean en `createGame(seed, map, lines)`
(`src/core/sim/step.ts`) a partir de las Líneas presentes al iniciar la partida,
usando `createBusesForLine` y `busesFor(n) = 1 + ⌊n/5⌋`. El Modo_Partida
(`src/ui/MatchView.tsx`) arranca con `createGame(MATCH_SEED, map, [])`, SIN Líneas.
Cuando el jugador dibuja o edita una Línea en vivo, la edición se encola con
`queueEdit` y `step` la aplica en `applyPendingEdits` → `editLines`
(`src/core/lines.ts`). Pero `editLines` solo LEE los Buses (para bloquear
`shorten`/`insert` con `BUS_ON_SEGMENT`) y NUNCA CREA Buses para las Líneas
nuevas o extendidas. Por eso ninguna Línea dibujada en vivo tiene Buses, ningún
Pasajero aborda y nadie viaja.

El arreglo es exclusivamente del Core: tras aplicar las ediciones encoladas,
reconciliar el número de Buses de cada Línea viva con `busesFor(n)`, creando los
Buses que falten con la lógica determinista existente. No cambia el modelo
matemático (V_k, `evaluate`, |V₁| = 3) ni las Etapas: solo crea Buses para las
Líneas vivas.

## Bug Analysis

### Current Behavior (Defect)

Comportamiento actual cuando el jugador dibuja o extiende Líneas durante la partida.

1.1 WHEN la partida arranca con `createGame(seed, map, [])` (sin Líneas) y el jugador encola una edición `{ type: 'create', stations: [a, b] }` (con `a`-`b` una Avenida válida) y avanza el Tiempo_de_Juego con `step`, THEN el sistema deja la Línea recién creada con 0 Buses (debería tener `busesFor(2) = 1`)
1.2 WHEN una Línea viva existe y se la extiende con `extend` hasta tener n Estaciones que cruza un múltiplo de 5, THEN el sistema NO crea el Bus adicional que `busesFor(n)` exige (el conteo de Buses no converge a `busesFor(n)`)
1.3 WHEN ninguna Línea viva tiene Buses, THEN ningún Pasajero aborda, todos permanecen esperando y su ω crece sin límite hasta provocar la derrota

### Expected Behavior (Correct)

Comportamiento correcto tras el arreglo.

2.1 WHEN la partida arranca con `createGame(seed, map, [])` (sin Líneas) y el jugador encola una edición `{ type: 'create', stations: [a, b] }` (con `a`-`b` una Avenida válida) y avanza el Tiempo_de_Juego con `step`, THEN el sistema SHALL dejar la Línea recién creada con al menos `busesFor(2) = 1` Bus
2.2 WHEN una Línea viva se extiende con `extend` hasta tener n Estaciones, THEN el sistema SHALL hacer converger el número de Buses de esa Línea a `busesFor(n)`, creando los Buses que falten sin duplicar los existentes
2.3 WHEN una Línea viva tiene al menos un Bus, THEN el sistema SHALL permitir que los Pasajeros cuya Ruta usa esa Línea aborden y viajen, de modo que ω deja de crecer indefinidamente para esos Pasajeros

### Unchanged Behavior (Regression Prevention)

Comportamiento existente que debe preservarse.

3.1 WHEN una partida arranca con Líneas ya presentes en `createGame(seed, map, lines)`, THEN el sistema SHALL CONTINUAR creando exactamente `busesFor(n)` Buses por Línea con la geometría y los ids deterministas actuales
3.2 WHEN una Línea está en retirada (`retiring`) o se la borra con `delete`, THEN el sistema SHALL CONTINUAR gestionando su retirada y su cupo sin crear Buses nuevos para ella
3.3 WHEN se aplican ediciones que NO aumentan el número de Buses que corresponde a una Línea (p. ej. `move`, `shorten` sin cruzar múltiplo de 5, o `extend` dentro del mismo tramo de `busesFor`), THEN el sistema SHALL CONTINUAR sin crear ni duplicar Buses y sin alterar los Buses existentes
3.4 WHEN se evalúa el estado final con `evaluate(P, map, k, lines)`, THEN el sistema SHALL CONTINUAR produciendo el mismo resultado (V_k, |V₁| = 3, Estrellas) que antes del arreglo, porque éste no toca Etapas ni evaluación

#### Bug Condition (C) y Propiedad (P)

```pascal
FUNCTION isBugCondition(state, edit)
  INPUT:  state de tipo GameState resultante de createGame(seed, map, [])
          edit de tipo LineEdit que crea o extiende una Linea viva
  OUTPUT: boolean

  // La Linea viva afectada por `edit` termina con menos Buses de los que
  // le corresponden segun busesFor(n).
  afterEdit := aplicar edit y avanzar step hasta estabilizar
  line := Linea viva afectada por edit en afterEdit
  RETURN line <> null
         AND NOT line.enRetirada
         AND contarBusesDeLinea(afterEdit, line.id) < busesFor(line.stations.length)
END FUNCTION
```

```pascal
// Propiedad: Fix Checking — Buses para Lineas vivas
FOR ALL (state, edit) WHERE isBugCondition_original(state, edit) DO
  afterEdit := step'(aplicar edit a state)   // codigo arreglado F'
  line := Linea viva afectada por edit en afterEdit
  ASSERT contarBusesDeLinea(afterEdit, line.id) = busesFor(line.stations.length)
END FOR
```

```pascal
// Propiedad: Preservation Checking — no cambiar lo que no es el bug
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT F(input) = F'(input)   // mismo estado que el codigo original
END FOR
```

Donde F es `step`/`createGame` antes del arreglo y F' tras el arreglo.
