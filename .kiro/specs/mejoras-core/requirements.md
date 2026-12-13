# Requirements Document

## Introduction

La feature `mejoras-core` agrupa diez cambios en la lógica central de TransmiGraph que Kevin implementará en paralelo con `mejoras-visual`. Todos los cambios tocan exclusivamente archivos de Core (`src/core/`), datos (`src/data/`), el hook de trazado (`src/ui/useLineDraw.ts`) y los componentes de partida (`src/ui/MatchView.tsx`, `src/ui/screens/MatchEndScreen.tsx`). Ningún cambio afecta `app.css` ni componentes puramente visuales de layout o tipografía.

Los cambios cubren: (K1) validación de retroceso inmediato en líneas, (K2) velocidad de buses, (K3) densidad de pasajeros, (K4) semilla aleatoria de partida, (K5) estaciones iniciales del mapa, (K6) pantalla de fin de partida, (K7) toasts de avisos de edición, (K8) restricción de puntas en Modo_Partida y (K9) deshacer segmento al retroceder el cursor. K10 actualiza la documentación de balance.

## Glossary

- **Backtrack**: rebote inmediato A-B-A en una línea; la estación nueva coincide con la penúltima de la secuencia existente.
- **BUS_SPEED**: constante de `src/core/sim/step.ts` que indica cuántos cuadritos avanza un bus por segundo.
- **SPAWN_MEAN_S**: constante de `src/core/passengers.ts`; media en segundos del tiempo entre llegadas de pasajeros a cada estación.
- **MATCH_SEED**: semilla numérica de 32 bits con la que se inicializa `createGame` para una partida.
- **Punto_de_Agarre**: resultado de clasificar la estación o tramo donde el jugador inicia el gesto de trazado (`kind`: `loose`, `endpoint`, `interior-station`, `segment`).
- **Chain**: secuencia de estaciones candidatas enganchadas desde el Punto_de_Agarre durante el gesto de trazado.
- **Punta**: primer o último elemento de `line.stations`; extremo de una línea no cerrada.
- **Toast**: notificación efímera superpuesta que muestra el texto de un aviso de edición y desaparece en 3 s.
- **MatchEndScreen**: componente de pantalla final superpuesto que se muestra cuando `state.outcome` es `'win'` o `'lose'`.
- **lastNotices**: campo de `GameState` que acumula los avisos de edición emitidos en el último `step`.
- **stage**: nivel de desbloqueo progresivo de estaciones (entero ≥ 1). La Etapa 1 es el conjunto inicial siempre visible.

## Requirements

### Requirement 1: No permitir Backtrack en líneas

**User Story:** As a desarrollador del Core, I want `applyExtend` y `applyCreate` rechacen una nueva estación que coincide con la penúltima de la línea, so that las líneas no puedan rebotar inmediatamente (A-B-A).

#### Acceptance Criteria

1. WHEN `applyExtend` recibe una estación que es igual a la penúltima estación de la línea objetivo, THEN THE `Line_Edit_Module` SHALL rechazar la edición y devolver el aviso con código `'BACKTRACK'` y mensaje `"Una troncal no puede volver directamente a la estación anterior."`.
2. WHEN `applyCreate` recibe una lista de estaciones en la que algún par consecutivo `stations[i]` y `stations[i+2]` es igual (patrón A-B-A), THEN THE `Line_Edit_Module` SHALL rechazar la edición y devolver el aviso con código `'BACKTRACK'`.
3. WHEN una línea de dos estaciones `[A, B]` recibe `applyExtend` con estación `A` (lo que crearía `[B, A]` o `[A, B, A]`), THEN THE `Line_Edit_Module` SHALL rechazar la edición con código `'BACKTRACK'`.
4. WHEN una línea tiene tres o más estaciones con patrón A-B-C (sin retroceso), THE `Line_Edit_Module` SHALL permitir la extensión con C y no emitir `'BACKTRACK'`.
5. WHEN una línea forma un bucle largo A-B-C-A (tres o más estaciones únicas y la nueva es la primera), THE `Line_Edit_Module` SHALL permitir la operación (ese cierre lo gestiona `applyClose`).
6. THE `Line_Edit_Module` SHALL exportar `'BACKTRACK'` como miembro del tipo `NoticeCode` y su texto en español en `NOTICE_MESSAGES`.

### Requirement 2: BUS_SPEED 15 → 100

**User Story:** As a diseñador de juego, I want que los buses sean considerablemente más rápidos, so that las partidas sean dinámicas y los pasajeros esperen menos.

#### Acceptance Criteria

1. THE `Simulation_Engine` SHALL definir `BUS_SPEED = 100` en `src/core/sim/step.ts`.
2. WHEN `step.examples.test.ts` calcula instantes de observación de buses, THE `Test_Suite` SHALL derivar esos instantes de la constante `BUS_SPEED` importada (no codificarlos como números mágicos).
3. WHEN se ejecuta `npm test`, THE `Test_Suite` SHALL pasar sin errores con `BUS_SPEED = 100`.
4. WHERE exista una prueba que verifique el valor exacto de `BUS_SPEED`, THE `Test_Suite` SHALL actualizar ese valor esperado a `100`.

### Requirement 3: Pasajeros menos densos

**User Story:** As a diseñador de juego, I want que aparezcan menos pasajeros por estación, so that la partida sea jugable con la mayor velocidad de buses.

#### Acceptance Criteria

1. THE `Passenger_Generator` SHALL definir `SPAWN_MEAN_S = 40` en `src/core/passengers.ts`.
2. WHEN `passengers.temporal.property.test.ts` construye el mapa sintético de tasa, THE `Test_Suite` SHALL calcular `EXPECTED_PER_SEED` usando la constante importada `SPAWN_MEAN_S` (no el literal `20`).
3. WHEN se ejecuta `npm test`, THE `Test_Suite` SHALL pasar sin errores con `SPAWN_MEAN_S = 40`.

### Requirement 4: Semilla aleatoria por partida

**User Story:** As a jugador, I want que cada partida empiece con una semilla distinta, so that los pasajeros no aparezcan siempre en el mismo orden.

#### Acceptance Criteria

1. WHEN `MatchView` monta por primera vez, THE `MatchView` SHALL inicializar el estado de semilla con `useState(() => Math.floor(Math.random() * 2**32))` en lugar de la constante `MATCH_SEED = 12345`.
2. WHEN el jugador pulsa el botón "Reiniciar", THE `MatchView` SHALL generar una nueva semilla aleatoria con `Math.floor(Math.random() * 2**32)` y llamar `reset(createGame(nuevaSemilla, map, []))`.
3. THE `MatchView` SHALL eliminar la constante exportada `MATCH_SEED = 12345`.

### Requirement 5: Cambiar estaciones iniciales del mapa

**User Story:** As a diseñador de niveles, I want que las estaciones iniciales del mapa sean triángulo, cuadrado y rombo (esquina este), so that el jugador inicie la partida en una zona geográficamente más interesante y con tipos distintos de los habituales.

#### Acceptance Criteria

1. THE `Bogota_Map_Data` SHALL asignar `stage: 1` a las estaciones con `id:11` (triángulo, x:725, y:214), `id:13` (cuadrado, x:724, y:300) e `id:14` (rombo, x:724, y:415).
2. THE `Bogota_Map_Data` SHALL asignar `stage: 2` a las estaciones que actualmente tienen `stage: 1` (`id:0` estrella, `id:1` círculo, `id:2` círculo).
3. WHEN las estaciones que eran `stage: 2` colisionan con la nueva asignación del punto anterior, THE `Bogota_Map_Data` SHALL asignar `stage: 3` a esas estaciones en cascada, y continuar el desplazamiento solo donde sea necesario para mantener la progresión sin duplicar etapas entre estaciones que no colisionen.
4. WHEN `loadMap` valida el mapa resultante, THE `Map_Loader` SHALL aceptar el mapa sin error: exactamente 3 estaciones en `stage: 1` con al menos 2 tipos distintos.
5. IF existe un snapshot en `src/core/__snapshots__/bogota.test.ts.snap`, THEN THE `Test_Suite` SHALL actualizar ese snapshot para reflejar las nuevas etapas.

### Requirement 6: Pantalla de fin de partida

**User Story:** As a jugador, I want ver una pantalla clara cuando gano o pierdo, so that sepa el resultado de la partida y pueda reiniciar o volver al menú.

#### Acceptance Criteria

1. WHEN `state.outcome === 'lose'`, THE `MatchView` SHALL superponer el componente `MatchEndScreen` con el título `"Partida terminada"`, subtítulo `"Un pasajero esperó demasiado (ω > 60 s)"` y estrellas `0`.
2. WHEN `state.outcome === 'win'`, THE `MatchView` SHALL superponer el componente `MatchEndScreen` con el título `"¡Partida completa!"` y el número de estrellas derivado de `state.result`.
3. THE `MatchEndScreen` SHALL recibir las props `{ outcome, result, time, onRestart, onMenu }` y ser un componente puro sin lógica de juego.
4. THE `MatchEndScreen` SHALL mostrar el tiempo final formateado con `formatClock(time)`.
5. WHEN el jugador pulsa el botón "Reiniciar" en `MatchEndScreen`, THE `MatchView` SHALL ejecutar la misma lógica de reinicio aleatorio definida en K4.2.
6. WHEN el jugador pulsa el botón "Menú" en `MatchEndScreen`, THE `MatchView` SHALL llamar `onExit`.
7. WHILE `state.outcome === 'playing'`, THE `MatchView` SHALL no renderizar `MatchEndScreen`.

### Requirement 7: Avisos de edición rechazada en Modo_Partida

**User Story:** As a jugador, I want ver un mensaje breve cuando mi edición de línea es rechazada, so that entienda por qué la línea no cambió.

#### Acceptance Criteria

1. WHEN `state.lastNotices` crece en longitud respecto al render anterior, THE `MatchView` SHALL mostrar el texto del aviso más reciente en un Toast.
2. THE `MatchView` SHALL implementar el Toast con un estado `toast: string | null` y un `setTimeout` de 3 000 ms que lo pone a `null`.
3. WHEN el Toast está visible, THE `MatchView` SHALL renderizar `<div className="tg-toast">{toast}</div>`.
4. WHEN el componente `MatchView` se desmonta mientras un Toast está activo, THE `MatchView` SHALL cancelar el `setTimeout` pendiente.
5. THE `MatchView` SHALL obtener los textos de aviso desde `NOTICE_MESSAGES` importado de `lines.ts` (sin duplicar las cadenas).

### Requirement 8: Solo puntas en el Modo_Partida

**User Story:** As a diseñador de interacción, I want que arrastrar desde una estación interior o un tramo siempre cree una línea nueva en lugar de insertar, so that el Modo_Partida sea consistente con la metáfora de trazado libre.

#### Acceptance Criteria

1. WHEN `classifyGrab` devuelve `kind: 'interior-station'`, THE `useLineDraw` SHALL tratar el agarre como `loose` y emitir `create { stations: [stationId, ...chain] }` al soltar.
2. WHEN `classifyGrab` devuelve `kind: 'segment'`, THE `useLineDraw` SHALL tratar el agarre como `loose` y emitir `create { stations: [stationId, ...chain] }` al soltar, donde `stationId` es `grab.b`.
3. THE `useLineDraw` SHALL eliminar la emisión de `insert` para cualquier tipo de agarre.
4. WHEN `classifyGrab` devuelve `kind: 'endpoint'`, THE `useLineDraw` SHALL continuar emitiendo `extend` sin cambios.

### Requirement 9: Backtrack durante el trazado

**User Story:** As a jugador, I want poder volver atrás arrastrando el cursor hacia la estación anterior, so that pueda corregir un error de trazado sin soltar el mouse.

#### Acceptance Criteria

1. WHEN durante `onBoardPointerMove` la estación candidata coincide con el penúltimo elemento de `chain`, THE `useLineDraw` SHALL eliminar el último elemento de `chain` (hacer `chain.pop()`) en lugar de añadir la candidata.
2. WHEN `chain` tiene cero elementos y la estación candidata coincide con la estación de origen del agarre, THE `useLineDraw` SHALL marcar el gesto para cancelarse al soltar (`cancelOnUp = true`).
3. WHEN el gesto se suelta con `cancelOnUp === true`, THE `useLineDraw` SHALL no emitir ningún `LineEdit` y limpiar todo el estado del gesto.
4. WHEN el gesto se suelta sin estación candidata válida, THE `useLineDraw` SHALL no emitir ningún `LineEdit` y limpiar el estado del gesto.

### Requirement 10: Actualizar docs/balance.md

**User Story:** As a desarrollador del equipo, I want que `docs/balance.md` refleje los valores reales de las constantes del Core, so that la documentación de balance sea precisa.

#### Acceptance Criteria

1. THE `Balance_Document` SHALL registrar `BUS_SPEED = 100` en la columna "Valor final" de la fila "Velocidad_Bus".
2. THE `Balance_Document` SHALL registrar `SPAWN_MEAN_S = 40` en la columna "Valor final" de la fila "Tasa_de_Aparición".
3. THE `Balance_Document` SHALL no contener la cadena `"_(pendiente)_"` en las filas de `BUS_SPEED` y `SPAWN_MEAN_S`.
