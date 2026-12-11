# Implementation Plan: Modo_Partida — Fase 1

## Overview

Este plan cablea a la interfaz el motor de simulación ya existente y probado
(`step`, `createGame`, `useGameLoop`), construyendo la pantalla de partida en vivo
de forma **incremental y depurable paso a paso**: cada tarea de nivel superior
deja algo visible y verificable por sí mismo, y cierra con un checkpoint.

**Restricciones que rigen TODAS las tareas:**

- **Core/modelo intocable** (`step.ts`, `map.ts`, `dijkstra.ts`, `expanded.ts`,
  `passengers.ts`, `evaluate.ts`, `lines.ts`). La **única** excepción aprobada en
  diseño es el parámetro **aditivo** `speed` en `useGameLoop` (Tarea 1). Todo lo
  demás es UI o helpers nuevos en `src/ui`.
- Las **~242 pruebas existentes deben seguir verdes**; es condición de cada
  checkpoint.
- Las adiciones no cambian firmas públicas ni comportamiento de `Board`,
  `LineEditor`, el Core ni `useGameLoop` (el prop `speed` es por defecto 1).
- **FASE 2, FUERA DE ALCANCE AQUÍ — NO se implementa:** condición de **derrota**
  (ω > 60 s), condición de **victoria** (390 s), **pantallas finales** de
  victoria/derrota, y presentación de **puntuación/estrellas**. En Fase 1 el Reloj
  continúa más allá de 60 s de espera sin declarar derrota.
- **Testing:** property-based (fast-check, ≥100 casos) **solo** para las funciones
  puras nuevas de `matchFormat.ts`; la UI (MatchView, HUD, trazado en vivo,
  interpolación visual) se prueba con RTL/ejemplo e integración con rAF controlado.
  El motor `step` ya está probado; no se le añaden property tests.

## Tasks

- [x] 1. Velocidad escalable en el Game_Loop (base del Modo_Partida)
  - [x] 1.1 Añadir el parámetro aditivo `speed` a `useGameLoop`
    - Añadir el tercer parámetro opcional `speed = 1` a la firma de `useGameLoop`
      (no cambia la firma para los llamadores actuales).
    - Sincronizar `speed` con un `speedRef` (mismo patrón que `stateRef`) para que
      cambiar la velocidad no re-suscriba el efecto de `requestAnimationFrame`.
    - Dentro del `tick` existente, escalar el `dt` ya acotado:
      `const dt = Math.min((now - last) / 1000, MAX_FRAME_DT) * speedRef.current`.
      `step` NO conoce la velocidad; el frame sigue solo midiendo `dt` y llamando a `step`.
    - _Requirements: 8.2, 8.3, 9.2_
  - [x]* 1.2 Smoke test de velocidad con rAF controlado
    - Con rAF controlado, para el mismo `dt` simulado, `speed=2` avanza `state.time`
      aproximadamente el doble que `speed=1`.
    - Verificar que las pruebas existentes de `useGameLoop` siguen verdes.
    - _Requirements: 8.2, 8.3_
  - [x] 1.3 Checkpoint
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar que
      las ~242 pruebas existentes siguen verdes; detenerse y esperar el visto bueno
      de Sergio.

- [x] 2. Helpers puros de partida + propiedades (fast-check)
  - [x] 2.1 Crear `src/ui/matchFormat.ts` con las funciones puras
    - `formatClock(timeSeconds): string` → `mm:ss`, `00:00` en t=0, redondeo al segundo.
    - `busScreenPosition(bus, map): { x, y } | null` → punto de `centro(from)→centro(to)`
      a la fracción `progress/peso`, con la fracción **saturada** a `[0,1]`; omite el
      Bus (devuelve `null`) si una Estación no está en el mapa.
    - `lerpPoint(prev, next, t): Point` → combinación convexa, `t` en `[0,1]`.
    - `waitLevel(omega): 'calm' | 'warn' | 'alert'` por umbrales (verde→ámbar→rojo).
    - `waitRadius(omega): number` → radio monótono acotado entre mínimo y máximo.
    - _Requirements: 2.1, 2.2, 2.3, 5.3, 5.4, 7.1, 7.2_
  - [x]* 2.2 Property test de `formatClock` (Property 1)
    - **Property 1: El Reloj reconstruye el tiempo redondeado en formato mm:ss**
    - **Validates: Requirements 2.1, 2.2**
    - fast-check ≥100 casos; archivo `matchFormat.formatClock.property.test.ts`.
  - [x]* 2.3 Property test de `busScreenPosition` (Property 2)
    - **Property 2: La posición de pantalla de un Bus cae en su Avenida a la fracción recorrida**
    - **Validates: Requirements 5.3**
    - fast-check ≥100 casos; archivo `matchFormat.busScreenPosition.property.test.ts`.
  - [x]* 2.4 Property test de `lerpPoint` (Property 3)
    - **Property 3: La interpolación de Buses es una combinación convexa que respeta los extremos**
    - **Validates: Requirements 5.4**
    - fast-check ≥100 casos; archivo `matchFormat.lerpPoint.property.test.ts`.
  - [x]* 2.5 Property test de `waitLevel`/`waitRadius` (Property 4)
    - **Property 4: El adorno de espera crece de forma monótona con ω**
    - **Validates: Requirements 7.1, 7.2**
    - fast-check ≥100 casos; archivo `matchFormat.waitLevel.property.test.ts`.
  - [x]* 2.6 Property test del mayor ω (Property 5)
    - **Property 5: El mayor ω del HUD es el máximo de las esperas de los Pasajeros 'waiting'**
    - **Validates: Requirements 7.3**
    - fast-check ≥100 casos; archivo `matchFormat.maxOmega.property.test.ts`; reusar
      o extender de forma aditiva las arbitraries de `src/core/testing/arbitraries.ts`.
  - [x] 2.7 Checkpoint
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar que
      las ~242 pruebas existentes siguen verdes; detenerse y esperar el visto bueno
      de Sergio.

- [x] 3. Esqueleto de `MatchView` + entrada desde `GamePage`
  - [x] 3.1 Crear `src/ui/MatchView.tsx` (esqueleto con reloj corriendo y Board)
    - Exportar `MATCH_SEED = 12345` (== `DEFAULT_EVALUATION_SEED`).
    - Crear el estado inicial con `createGame(MATCH_SEED, map, [])` (sin líneas) vía
      `useMemo`.
    - Montar `useGameLoop(initial, /*initialRunning*/ true)` y arrancar corriendo.
    - Derivar de `state`: `stage`, `lines` y `passengers.filter(status==='waiting')`
      y pasarlos al `Board` ya existente. Sin buses interpolados ni trazado todavía.
    - Mostrar un Reloj mínimo con `formatClock(state.time)` y un botón «Menú» que
      llama a `onExit`.
    - _Requirements: 1.3, 1.4, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4, 9.1, 9.4_
  - [x] 3.2 Integrar la entrada al Modo_Partida en `GamePage`/`App`
    - Añadir la pantalla `'partida'` al tipo `Screen`.
    - En la Pantalla_de_Inicio, botón «Iniciar partida» **junto a** «Jugar» (no lo
      reemplaza); «Iniciar partida» monta `MatchView`, «Jugar» sigue montando el
      `LineEditor` del Modo_Evaluación sin cambios.
    - «Menú» desde la partida vuelve a `'inicio'`.
    - _Requirements: 1.1, 1.2, 1.5_
  - [x]* 3.3 Pruebas RTL de entrada y revelado (rAF controlado)
    - `GamePage`: «Jugar» y «Iniciar partida» presentes; «Iniciar partida» monta
      `MatchView`; «Jugar» sigue montando el `LineEditor`; «Menú» vuelve a inicio.
    - `MatchView`: arranca corriendo; Reloj `00:00` en t=0 y avanza; el nº de
      Estaciones dibujadas crece con el revelado; un Símbolo por Pasajero 'waiting'.
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 2.3, 3.1, 3.3, 4.1, 4.2_
  - [x] 3.4 Checkpoint
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar que
      las ~242 pruebas existentes siguen verdes; detenerse y esperar el visto bueno
      de Sergio.

- [x] 4. HUD de partida (`MatchHUD`)
  - [x] 4.1 Crear `src/ui/MatchHUD.tsx` con Reloj y controles
    - Props: `time`, `speed`, `running`, `maxOmega`, `onSpeed`, `onToggleRun`,
      `onReset`, `onExit`. Sin lógica de juego; solo formatea `state`.
    - Reloj `data-testid="match-clock"` con `formatClock(time)`.
    - Control de velocidad `data-testid="match-speed"` con opciones x1/x2.
    - Pausar/Reanudar `data-testid="match-run"`.
    - Reiniciar `data-testid="match-reset"`.
    - Mayor espera `data-testid="match-max-omega"` con `formatOmega(maxOmega)`.
    - **NO** mostrar puntuación ni estrellas (Fase 2).
    - _Requirements: 2.1, 7.6, 8.1, 8.4, 8.5, 8.6, 10.3_
  - [x] 4.2 Cablear `MatchHUD` dentro de `MatchView`
    - Estado `speed: 1 | 2`; pasar `speed` a `useGameLoop(initial, true, speed)`.
    - `onSpeed → setSpeed`; `onToggleRun → setRunning(!running)`;
      `onReset → reset(createGame(MATCH_SEED, map, []))` (misma Semilla);
      `onExit → props.onExit`.
    - Calcular `maxOmega` como el máximo de `omega` sobre los 'waiting' (0 si no hay).
    - _Requirements: 7.3, 7.4, 8.2, 8.3, 8.4, 8.5, 8.6_
  - [x]* 4.3 Pruebas RTL del HUD e integración de velocidad (rAF controlado)
    - `MatchHUD`: opciones x1/x2 presentes; el dato de mayor ω refleja el máximo y
      se actualiza; pausar detiene el avance y reanudar lo reanuda; reiniciar vuelve
      a t=0 con la misma Semilla.
    - Integración: con `speed=2` el `time` avanza el doble que con `speed=1` para el
      mismo `dt` simulado.
    - Con ω>60 no aparece pantalla final; sin puntuación/estrellas.
    - _Requirements: 7.3, 7.4, 7.6, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 10.1, 10.2, 10.3_
  - [x] 4.4 Checkpoint
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar que
      las ~242 pruebas existentes siguen verdes; detenerse y esperar el visto bueno
      de Sergio.

- [x] 5. Buses en movimiento con interpolación obligatoria
  - [x] 5.1 Crear `useBusInterpolation` en `src/ui/matchFormat.ts`
    - Convertir `state.buses` (`SimBus` con `from`/`to`/`progress`) a `BusView[]` con
      `(x,y)` de pantalla vía `busScreenPosition`, con `color`/`lineId` de la Línea.
    - Mantener en un `ref` la última posición **dibujada** por Bus y acercarla a la
      objetivo con `lerpPoint` por frame (suavizado). **No** mutar `GameState`.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 9.4_
  - [x] 5.2 Dibujar los Buses interpolados en `MatchView`
    - Pasar `busesView` al `Board` para que dibuje un Bus por cada Bus del estado,
      con el color de su Línea y la posición interpolada.
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
  - [x]* 5.3 Pruebas RTL de Buses (rAF controlado)
    - El nº de Buses dibujados es igual a `state.buses.length`; el movimiento entre
      frames es continuo (la posición dibujada avanza hacia la objetivo sin saltos).
    - _Requirements: 5.1, 5.3, 5.4_
  - [x] 5.4 Checkpoint
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar que
      las ~242 pruebas existentes siguen verdes; detenerse y esperar el visto bueno
      de Sergio.

- [x] 6. Indicador de espera por Pasajero (sin declarar derrota)
  - [x] 6.1 Dibujar el Indicador_de_Espera_Por_Pasajero
    - Junto a cada Símbolo de Pasajero 'waiting', dibujar un adorno cuyo color
      (verde→ámbar→rojo) y tamaño salen de `waitLevel(omega)`/`waitRadius(omega)`.
    - Pasar `omega` por Pasajero de forma aditiva junto a `passengers` (los
      `SimPassenger` ya lo llevan), sin alterar el modelo del Core.
    - **No** declarar derrota ni cambiar el estado de la partida al superar 60 s (Fase 2).
    - _Requirements: 7.1, 7.2, 7.5, 10.1_
  - [x]* 6.2 Pruebas RTL del indicador por Pasajero (rAF controlado)
    - El adorno aparece junto a cada 'waiting' y crece/cambia de color al aumentar ω;
      con ω>60 la partida sigue sin pantalla final.
    - _Requirements: 7.1, 7.2, 7.5, 10.1, 10.2_
  - [x] 6.3 Checkpoint
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar que
      las ~242 pruebas existentes siguen verdes; detenerse y esperar el visto bueno
      de Sergio.

- [x] 7. Trazar/editar Líneas durante la partida
  - [x] 7.1 Crear `src/ui/useLineDraw.ts` (gesto → `LineEdit`)
    - Extraer **solo** el gesto de arrastre/clic que produce un `LineEdit`, como hook
      puro que lo emite por un callback `onEdit`. **No** muta Líneas ni valida
      Avenidas (eso lo hace el Core). **No** modificar el `LineEditor` del
      Modo_Evaluación.
    - Exponer `ghostSegment` y los `handlers` con las firmas que el `Board` ya acepta.
    - _Requirements: 6.1_
  - [x] 7.2 Conectar `useLineDraw → edit` en `MatchView`
    - `onEdit → edit(edit)` (encola con `queueEdit`); el siguiente `step` aplica la
      edición y el Core recalcula rutas, mientras el Reloj sigue corriendo.
    - _Requirements: 6.2, 6.3, 6.4, 9.3_
  - [x]* 7.3 Pruebas RTL del trazado en vivo (rAF controlado)
    - Un gesto de arrastre/clic llama a `edit` con el `LineEdit` esperado; el Reloj
      no se detiene durante ni después de la edición.
    - _Requirements: 6.1, 6.2, 6.3_
  - [x] 7.4 Checkpoint final de Fase 1
    - Correr `npm test -- --run`, `npm run lint` y `npm run build`; confirmar que
      las ~242 pruebas existentes siguen verdes y la observación de rendimiento con
      el Mapa_Bogotá a x2; detenerse y esperar el visto bueno de Sergio.

## Notes

- Las subtareas marcadas con `*` son pruebas opcionales (pueden omitirse para un MVP
  más rápido); las de propiedad usan fast-check con ≥100 casos y **solo** cubren las
  funciones puras nuevas de `matchFormat.ts`.
- Cada tarea de nivel superior deja algo visible/verificable y cierra con un
  checkpoint que exige las ~242 pruebas existentes en verde.
- **Fase 2, fuera de alcance aquí:** derrota (ω>60 s), victoria (390 s), pantallas
  finales y puntuación/estrellas. En Fase 1 el Reloj continúa sin declarar derrota.
- Restricción transversal: no se toca el Core/modelo salvo el parámetro aditivo
  `speed` en `useGameLoop`; todo lo demás es UI o helpers nuevos en `src/ui`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["2.1"] },
    { "id": 4, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6"] },
    { "id": 5, "tasks": ["2.7"] },
    { "id": 6, "tasks": ["3.1"] },
    { "id": 7, "tasks": ["3.2"] },
    { "id": 8, "tasks": ["3.3"] },
    { "id": 9, "tasks": ["3.4"] },
    { "id": 10, "tasks": ["4.1"] },
    { "id": 11, "tasks": ["4.2"] },
    { "id": 12, "tasks": ["4.3"] },
    { "id": 13, "tasks": ["4.4"] },
    { "id": 14, "tasks": ["5.1"] },
    { "id": 15, "tasks": ["5.2"] },
    { "id": 16, "tasks": ["5.3"] },
    { "id": 17, "tasks": ["5.4"] },
    { "id": 18, "tasks": ["6.1"] },
    { "id": 19, "tasks": ["6.2"] },
    { "id": 20, "tasks": ["6.3"] },
    { "id": 21, "tasks": ["7.1"] },
    { "id": 22, "tasks": ["7.2"] },
    { "id": 23, "tasks": ["7.3"] },
    { "id": 24, "tasks": ["7.4"] }
  ]
}
```
