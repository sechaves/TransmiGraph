# Requirements Document

## Introduction

TransmiGraph puntúa la red del jugador con un cociente `r = S_H / S*` y asigna Estrellas por Umbrales. Hoy `S*` es el óptimo ABSOLUTO del grafo: `Σ d*_k`, calculado con Dijkstra sobre el subgrafo `G[V_k]` sin límite de líneas (función `dStar` en `src/core/evaluate.ts`). Ese óptimo usa muchas más de 10 líneas troncales, pero el jugador está limitado a 10 (`MAX_LINES`), así que el óptimo es inalcanzable y sacar 3★ es casi imposible.

Esta feature redefine el óptimo como una **red de referencia FACTIBLE** (a lo sumo 10 líneas) que el usuario diseña. El costo de referencia `S_ref` se calcula con la MISMA función que el costo del jugador (`playerDistToType`), pasándole las líneas de referencia en vez de las del jugador, de modo que `r = S_H / S_ref` compara dos redes factibles. El jugador puede superar la referencia: en ese caso `r < 1` y gana 3★.

El cambio es ADITIVO sobre `evaluate`: cuando NO se entrega una red de referencia, el comportamiento clásico (`S* = Σ d*_k`) se preserva y las pruebas existentes siguen verdes. La red de referencia se captura desde el Modo diseño con un botón nuevo y se consume en la evaluación final de la partida.

El modelo matemático documentado (a cargo de Cristian) debe ajustarse: el teorema `S_H ≥ S*` deja de aplicar cuando se usa red de referencia; pasa a `r = S_H / S_ref` con `S_ref` el costo de una red factible. Este documento registra el cambio de modelo para que la reescritura matemática sepa qué actualizar.

## Glossary

- **Evaluator**: componente puro `evaluate(...)` en `src/core/evaluate.ts` que calcula `S*`/`S_ref`, `S_H`, `r` y las Estrellas.
- **Red_Jugador (H)**: conjunto de Líneas trazadas por el jugador.
- **Red_Referencia**: conjunto de Líneas FACTIBLE (a lo sumo `MAX_LINES` = 10 Líneas) que define el óptimo factible. La diseña el usuario desde el Modo_Diseño.
- **S_H**: suma de las distancias reales del jugador sobre TODOS los Pasajeros: `Σ playerDistToType(lineasJugador, map, origin, type)`.
- **S_ref**: suma de las distancias sobre la Red_Referencia para los mismos Pasajeros: `Σ playerDistToType(lineasReferencia, map, origin, type)`.
- **S_estrella (S\*)**: óptimo ABSOLUTO del grafo `Σ d*_k` (comportamiento clásico cuando no hay Red_Referencia).
- **playerDistToType**: función existente en `src/core/expanded.ts` que da la distancia real por una red de Líneas desde una Estación origen hasta la Estación más cercana de un Tipo destino; devuelve `Infinity` si no hay ruta.
- **r**: cociente de puntuación. Clásico: `S_H / S*`. Con Red_Referencia: `S_H / S_ref`.
- **Estrellas**: 0, 1, 2 o 3, asignadas por `starsFor(r, thresholds)` según los Umbrales.
- **Umbrales (Thresholds)**: `{ three, two, one }`; `r ≤ three ⇒ 3★`, `r ≤ two ⇒ 2★`, `r ≤ one ⇒ 1★`, en otro caso 0★.
- **Pasajero**: `(origin, type)` de `src/core/passengers.ts`.
- **Modo_Diseño**: pantalla de trazado de Líneas (LineEditor dentro de GamePage) donde el usuario arma una red sin simulación.
- **Guardar_Como_Óptima**: control nuevo del Modo_Diseño que exporta las Líneas trazadas como Red_Referencia.
- **Archivo_Referencia**: artefacto de datos que persiste la Red_Referencia (p. ej. `src/data/referencia-bogota.json`).
- **Partida**: Modo_Partida simulado por `step.ts`; la evaluación final la fija `checkOutcome`/`finalize`.
- **d_ref**: distancia de un Pasajero por la Red_Referencia (`playerDistToType(lineasReferencia, ...)`); puede ser `Infinity`.

## Requirements

### Requirement 1: Evaluación con red de referencia (aditiva)

**User Story:** Como diseñador del juego, quiero que el Evaluator acepte una red de referencia factible, para que las Estrellas comparen la red del jugador contra un óptimo alcanzable con 10 líneas.

#### Acceptance Criteria

1. WHERE no se proporciona una Red_Referencia, THE Evaluator SHALL calcular el óptimo clásico `S* = Σ d*_k` y devolver `r = S_H / S*`, preservando el comportamiento actual.
2. WHERE se proporciona una Red_Referencia, THE Evaluator SHALL calcular `S_ref = Σ playerDistToType(lineasReferencia, map, origin, type)` sobre todos los Pasajeros de P y devolver `r = S_H / S_ref`.
3. WHERE se proporciona una Red_Referencia, THE Evaluator SHALL calcular `S_H` con `playerDistToType(lineasJugador, map, origin, type)`, igual que en el comportamiento clásico.
4. THE Evaluator SHALL mantener su firma de modo que una llamada sin Red_Referencia produzca el mismo resultado que antes de esta feature para los mismos argumentos.
5. WHEN P es el conjunto vacío, THE Evaluator SHALL devolver `sStar = 0`, `sH = 0`, `r = 1` y 3★ sin dividir, con o sin Red_Referencia.

### Requirement 2: Cociente r y asignación de Estrellas con referencia

**User Story:** Como jugador, quiero que trazar una red igual o mejor que la referencia me dé la máxima puntuación, para que haya recompensa por superar el óptimo factible.

#### Acceptance Criteria

1. WHERE se proporciona una Red_Referencia y la Red_Jugador es idéntica a la Red_Referencia, THE Evaluator SHALL devolver `r = 1`.
2. WHERE se proporciona una Red_Referencia y la Red_Jugador conecta a los Pasajeros con menor costo total que la Red_Referencia, THE Evaluator SHALL devolver `r < 1`.
3. WHERE se proporciona una Red_Referencia y la Red_Jugador conecta a los Pasajeros con mayor costo total que la Red_Referencia, THE Evaluator SHALL devolver `r > 1`.
4. WHEN `r ≤ three`, THE Evaluator SHALL asignar 3★, de modo que cualquier `r ≤ 1` obtenga 3★.
5. THE Evaluator SHALL asignar Estrellas con la misma función de Umbrales que el comportamiento clásico, sin cambiar la lógica de `starsFor`.

### Requirement 3: Umbrales calibrados a una red factible

**User Story:** Como diseñador del juego, quiero Umbrales calibrados a una referencia factible, para que las Estrellas discriminen de forma justa redes factibles.

#### Acceptance Criteria

1. THE Evaluator SHALL exponer un conjunto de Umbrales por defecto aplicable cuando se usa una Red_Referencia.
2. WHERE no se indica lo contrario, THE Evaluator SHALL usar los Umbrales clásicos `{ three: 1.1, two: 1.25, one: 1.5 }` para la evaluación sin Red_Referencia.
3. THE Documento_de_Diseño SHALL proponer Umbrales calibrados a una red factible (candidato: `{ three: 1.1, two: 1.4, one: 1.8 }`) y marcarlos como decisión pendiente de confirmación por el usuario.

### Requirement 4: Regla para distancia de referencia inalcanzable

**User Story:** Como diseñador del juego, quiero una regla definida cuando la red de referencia no conecta a un pasajero, para que el cociente no quede indefinido.

#### Acceptance Criteria

1. WHEN se guarda una Red_Referencia, THE Guardar_Como_Óptima SHALL validar que para todos los Pasajeros evaluables existe ruta en la Red_Referencia (ningún `d_ref = Infinity`).
2. IF la validación detecta al menos un Pasajero sin ruta en la Red_Referencia, THEN THE Guardar_Como_Óptima SHALL rechazar el guardado y mostrar un Aviso en español indicando que la referencia es incompleta.
3. IF al evaluar con una Red_Referencia algún `d_ref = Infinity`, THEN THE Evaluator SHALL propagar `S_ref = Infinity` y `r = 0` (red de referencia mejor que infinito), documentando esta regla como caso borde que la validación de guardado debe prevenir.

### Requirement 5: Captura de la red de referencia desde el Modo diseño

**User Story:** Como usuario, quiero un botón "Guardar como óptima" en el Modo diseño, para que mi ruta trazada se convierta en la red de referencia del juego.

#### Acceptance Criteria

1. WHILE el usuario está en el Modo_Diseño, THE Modo_Diseño SHALL mostrar un control Guardar_Como_Óptima.
2. WHEN el usuario pulsa Guardar_Como_Óptima, THE Guardar_Como_Óptima SHALL serializar las Líneas trazadas al formato del Archivo_Referencia.
3. WHEN el usuario pulsa Guardar_Como_Óptima con las Líneas trazadas válidas, THE Guardar_Como_Óptima SHALL persistir la Red_Referencia mediante el mecanismo definido en el diseño (descarga de JSON y/o `localStorage` con una clave dedicada).
4. WHEN Guardar_Como_Óptima produce el Archivo_Referencia por descarga, THE Modo_Diseño SHALL mostrar una instrucción en español indicando la ruta `src/data/referencia-bogota.json` donde colocarlo.
5. THE Archivo_Referencia SHALL contener las Líneas de referencia en un formato cargable como `Line[]` (id, color, stations, closed).

### Requirement 6: Serialización y carga de la red de referencia

**User Story:** Como desarrollador, quiero serializar y cargar la red de referencia de forma fiable, para que persista entre la captura y el consumo en la partida.

#### Acceptance Criteria

1. THE Modulo_Referencia SHALL proveer una función que serialice un conjunto de Líneas a la representación del Archivo_Referencia en UTF-8 sin BOM.
2. THE Modulo_Referencia SHALL proveer una función que lea la representación del Archivo_Referencia y devuelva `Line[]`.
3. FOR ALL conjuntos de Líneas válidos, serializar y luego leer SHALL producir un conjunto de Líneas equivalente (propiedad de ida y vuelta).
4. IF la representación del Archivo_Referencia no es válida, THEN THE Modulo_Referencia SHALL devolver un resultado de error sin lanzar una excepción no controlada.

### Requirement 7: Consumo de la red de referencia en la partida

**User Story:** Como jugador, quiero que la pantalla final use la red de referencia para mis estrellas, para que la puntuación refleje el óptimo factible.

#### Acceptance Criteria

1. THE Partida SHALL recibir la Red_Referencia como dato de entrada del Core, sin que el Core dependa de la capa de UI.
2. WHEN la Partida alcanza su desenlace y existe una Red_Referencia cargada, THE checkOutcome SHALL llamar al Evaluator con la Red_Referencia para fijar `state.result`.
3. WHERE no existe una Red_Referencia cargada, THE checkOutcome SHALL llamar al Evaluator sin Red_Referencia, preservando el cálculo clásico.
4. THE Partida SHALL pasar la Red_Referencia al Core por el mismo mecanismo de dato de entrada ya usado para `stationRevealTimes` (dato inyectado a la creación/evaluación del juego, no acoplamiento Core→UI).

## Cambio de modelo (nota para la reescritura matemática — a cargo de Cristian)

- El teorema actual `S_H ≥ S*` (el jugador nunca mejora el óptimo absoluto del grafo) deja de ser el invariante de puntuación cuando se usa Red_Referencia.
- Nuevo modelo: `r = S_H / S_ref`, donde `S_ref` es el costo de una red FACTIBLE (≤ 10 líneas). `r` puede ser `< 1` cuando el jugador mejora la referencia.
- `S_ref` y `S_H` se calculan con la MISMA métrica (`playerDistToType`); no se introduce una métrica nueva.
- El documento matemático (`docs/matematica.md`) debe: (a) describir la Red_Referencia como entrada del modelo, (b) reemplazar el enunciado `S_H ≥ S*` por el rango de `r` respecto a `S_ref`, y (c) documentar el caso borde `d_ref = Infinity` y su prevención por validación al guardar.
