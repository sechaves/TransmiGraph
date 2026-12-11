# Requirements Document

## Introduction

Esta feature (`partida-trazado`) mejora el trazado de Líneas del Modo_Partida de TransmiGraph para acercarlo a la experiencia de Mini Metro: hacerlo más fácil de usar, mejor animado y más fiel a esa mecánica. Hoy el gesto en vivo (`src/ui/useLineDraw.ts`) solo soporta crear una Línea nueva de dos Estaciones (arrastrar de origen a destino → `create`). Esta feature añade tres capacidades sobre ese gesto, SIN alterar el modelo matemático ni el Modo_Evaluación:

1. **Inserción por arrastre sobre una Línea existente**: agarrar una Línea existente (en una de sus Estaciones o en un tramo) y arrastrar hacia una Estación visible para que esa Estación entre en la Línea en el punto correcto (como "doblar" la Línea hacia la nueva Estación). Encola `extend` si el punto agarrado es una Punta, o `insert` si es interior.
2. **Encadenado en un solo gesto**: trazar una Línea pasando por varias Estaciones en un único arrastre continuo, sin soltar, en vez de crear Líneas de a dos Estaciones.
3. **Trazado más fácil y mejor animado**: fantasma más claro, resalte de la Estación candidata bajo el cursor, enganche tolerante a Estaciones cercanas y animación fluida al confirmar la Línea.

El trazado SOLO produce `LineEdit`s (`create`/`extend`/`insert`) que el Core (`editLines`/`step`) valida y aplica; la UI nunca muta Líneas ni valida Avenidas/cupos por su cuenta. El Reloj sigue corriendo durante todo el gesto (edición diferida, no bloqueante).

## Glossary

- **Modo_Partida**: Modo de juego en vivo tipo Mini Metro sobre el grafo de Bogotá, orquestado por `MatchView.tsx` y el Game_Loop (`useGameLoop`).
- **Modo_Evaluación**: Modo distinto de TransmiGraph cuyo `LineEditor.tsx` tiene su propia lógica de encadenado/extend. Queda FUERA del alcance de esta feature y no se modifica.
- **Gesto_de_Trazado**: Interacción de arrastre con el ratón sobre el Board que el hook `useLineDraw` traduce a un `LineEdit`. Comienza con un `pointerdown`, continúa con `pointermove` y termina con un `pointerup`.
- **Estacion**: Vértice del grafo visible en el Board. Cada Estación tiene id y posición `{x, y}` en coordenadas del MAPA.
- **Linea**: Secuencia ordenada de Estaciones unidas por Avenidas (`Line` de `core/expanded.ts`), identificada por id y color.
- **Punta**: Primera (`head`) o última (`tail`) Estación de una Línea.
- **Tramo**: Segmento visual entre dos Estaciones consecutivas de una Línea (una Avenida recorrida por esa Línea).
- **LineEdit**: Edición de Líneas que el Core aplica (`core/lines.ts`): `create`, `extend`, `insert`, entre otras. El trazado solo emite `create`, `extend` e `insert`.
- **Punto_de_Agarre**: Elemento de una Línea existente donde el jugador inicia el Gesto_de_Trazado: una de sus Estaciones (Punta o interior) o un Tramo.
- **Estacion_Candidata**: Estación visible más cercana al cursor dentro del Radio_de_Enganche durante el Gesto_de_Trazado; es la Estación a la que el gesto se anclaría si se soltara en ese instante.
- **Radio_de_Enganche**: Distancia máxima, en coordenadas del MAPA, dentro de la cual el cursor engancha una Estación_Candidata sin necesidad de apuntar exactamente a su centro.
- **Fantasma**: Trazo de previsualización dibujado durante el Gesto_de_Trazado (capa `data-layer="ghost"` del `Board`), que muestra la Línea o tramo que se crearía al soltar.
- **Core**: Capa de lógica pura (`src/core`) que valida y aplica los `LineEdit` mediante `editLines`/`step`.
- **Game_Loop**: Bucle de avance del Modo_Partida (`useGameLoop`) que encola ediciones con `queueEdit` y las aplica en el siguiente `step` sin detener el Reloj.
- **Reloj**: Tiempo de partida que avanza de forma continua mientras el Modo_Partida corre.
- **MAX_LINES**: Cupo máximo de Líneas que el Core impone (futuro máximo de 10 Líneas para esta feature).

## Requirements

### Requirement 1: Inserción por arrastre desde una Punta de una Línea existente

**User Story:** Como jugador del Modo_Partida, quiero agarrar una Línea existente por una de sus Puntas y arrastrar hacia una Estación nueva, para extender esa Línea hasta la Estación sin crear una Línea nueva.

#### Acceptance Criteria

1. WHEN el jugador inicia un Gesto_de_Trazado sobre una Punta de una Línea existente y lo termina sobre una Estación_Candidata distinta que no pertenece a esa Línea, THE Modo_Partida SHALL emitir un `LineEdit` de tipo `extend` con el id de esa Línea y el id de la Estación_Candidata.
2. WHEN el jugador termina el Gesto_de_Trazado descrito en el criterio 1, THE Modo_Partida SHALL encolar el `LineEdit` mediante el Game_Loop sin detener el Reloj.
3. IF el Gesto_de_Trazado iniciado sobre una Punta termina sobre la misma Estación de origen o fuera de toda Estación_Candidata, THEN THE Modo_Partida SHALL cancelar el gesto sin emitir ningún `LineEdit`.
4. WHERE el Core rechaza el `LineEdit` de tipo `extend` (por ejemplo, Línea en retirada o cupo), THE Modo_Partida SHALL dejar las Líneas sin cambios y continuar la partida.

### Requirement 2: Inserción por arrastre desde un punto interior de una Línea existente

**User Story:** Como jugador del Modo_Partida, quiero agarrar una Línea existente por un Tramo o por una Estación interior y arrastrar hacia una Estación nueva, para insertar esa Estación en el punto correcto de la Línea como si doblara la Línea hacia ella.

#### Acceptance Criteria

1. WHEN el jugador inicia un Gesto_de_Trazado sobre un Tramo interior de una Línea existente y lo termina sobre una Estación_Candidata que no pertenece a esa Línea, THE Modo_Partida SHALL emitir un `LineEdit` de tipo `insert` con el id de esa Línea, el índice interior correspondiente al Tramo agarrado y el id de la Estación_Candidata.
2. WHEN el jugador inicia un Gesto_de_Trazado sobre una Estación interior de una Línea existente y lo termina sobre una Estación_Candidata que no pertenece a esa Línea, THE Modo_Partida SHALL emitir un `LineEdit` de tipo `insert` con el id de esa Línea, un índice interior adyacente a la Estación agarrada y el id de la Estación_Candidata.
3. THE Modo_Partida SHALL calcular el índice del `LineEdit` de tipo `insert` de forma que el índice esté estrictamente entre 0 y el número de Estaciones de la Línea (posición interior), coherente con el contrato de `insert` del Core.
4. WHEN el jugador termina un Gesto_de_Trazado que produce un `LineEdit` de tipo `insert`, THE Modo_Partida SHALL encolar ese `LineEdit` mediante el Game_Loop sin detener el Reloj.
5. IF el Gesto_de_Trazado iniciado sobre un punto interior termina fuera de toda Estación_Candidata o sobre una Estación que ya pertenece a esa Línea, THEN THE Modo_Partida SHALL cancelar el gesto sin emitir ningún `LineEdit`.

### Requirement 3: Selección entre `extend` e `insert` según el Punto_de_Agarre

**User Story:** Como jugador del Modo_Partida, quiero que el tipo de edición se decida automáticamente según dónde agarre la Línea, para no tener que elegir entre extender o insertar manualmente.

#### Acceptance Criteria

1. WHEN el Punto_de_Agarre de un Gesto_de_Trazado es una Punta de una Línea existente, THE Modo_Partida SHALL producir un `LineEdit` de tipo `extend` para esa Línea.
2. WHEN el Punto_de_Agarre de un Gesto_de_Trazado es un Tramo interior o una Estación interior de una Línea existente, THE Modo_Partida SHALL producir un `LineEdit` de tipo `insert` para esa Línea.
3. WHEN el Punto_de_Agarre de un Gesto_de_Trazado es una Estación que no pertenece a ninguna Línea existente, THE Modo_Partida SHALL producir un `LineEdit` de tipo `create`.

### Requirement 4: Encadenado de varias Estaciones en un solo gesto

**User Story:** Como jugador del Modo_Partida, quiero trazar una Línea pasando por varias Estaciones en un único arrastre sin soltar, para crear Líneas largas de una sola vez como en Mini Metro.

#### Acceptance Criteria

1. WHEN el jugador realiza un Gesto_de_Trazado continuo que engancha una secuencia ordenada de dos o más Estaciones_Candidatas antes de soltar, THE Modo_Partida SHALL emitir un `LineEdit` cuya Línea resultante recorra esas Estaciones en el orden en que fueron enganchadas.
2. WHERE el Gesto_de_Trazado encadenado parte de una Estación que no pertenece a ninguna Línea, THE Modo_Partida SHALL producir un único `LineEdit` de tipo `create` con la secuencia completa de Estaciones enganchadas.
3. WHERE el Gesto_de_Trazado encadenado parte de una Punta de una Línea existente, THE Modo_Partida SHALL producir ediciones de tipo `extend` que añadan las Estaciones enganchadas a esa Línea en el orden en que fueron enganchadas.
4. WHEN una Estación ya enganchada en el Gesto_de_Trazado vuelve a quedar bajo el cursor de forma consecutiva, THE Modo_Partida SHALL mantener la secuencia enganchada sin duplicar esa Estación.
5. WHEN el jugador termina el Gesto_de_Trazado encadenado, THE Modo_Partida SHALL encolar el resultado mediante el Game_Loop sin detener el Reloj.
6. IF un Gesto_de_Trazado encadenado termina habiendo enganchado una sola Estación o ninguna, THEN THE Modo_Partida SHALL cancelar el gesto sin emitir ningún `LineEdit`.

### Requirement 5: Previsualización encadenada del Fantasma durante el gesto

**User Story:** Como jugador del Modo_Partida, quiero ver mientras arrastro el trazo encadenado que se va a crear, para saber qué Línea obtendré antes de soltar.

#### Acceptance Criteria

1. WHILE un Gesto_de_Trazado está activo, THE Modo_Partida SHALL dibujar un Fantasma que conecte el Punto_de_Agarre con el cursor actual.
2. WHILE un Gesto_de_Trazado encadenado tiene dos o más Estaciones_Candidatas enganchadas, THE Modo_Partida SHALL dibujar el Fantasma como una polilínea que recorra las Estaciones enganchadas en orden y termine en el cursor actual.
3. WHEN termina un Gesto_de_Trazado, THE Modo_Partida SHALL retirar el Fantasma del Board.
4. IF no hay ningún Gesto_de_Trazado activo, THEN THE Modo_Partida SHALL mantener vacía la capa del Fantasma del Board.

### Requirement 6: Resalte de la Estación_Candidata y enganche tolerante

**User Story:** Como jugador del Modo_Partida, quiero que la Estación a la que voy a enganchar se resalte y que no necesite apuntar al centro exacto, para trazar con menos precisión y menos errores.

#### Acceptance Criteria

1. WHILE un Gesto_de_Trazado está activo y el cursor está dentro del Radio_de_Enganche de alguna Estación visible, THE Modo_Partida SHALL seleccionar como Estacion_Candidata la Estación visible más cercana al cursor dentro de ese radio.
2. WHILE existe una Estacion_Candidata durante un Gesto_de_Trazado, THE Modo_Partida SHALL resaltar visualmente esa Estación en el Board.
3. WHEN el cursor deja de estar dentro del Radio_de_Enganche de toda Estación visible, THE Modo_Partida SHALL retirar el resalte de Estacion_Candidata.
4. WHEN un Gesto_de_Trazado termina con el cursor dentro del Radio_de_Enganche de una Estación visible, THE Modo_Partida SHALL anclar el final del gesto a esa Estación aunque el cursor no esté sobre su centro.
5. THE Modo_Partida SHALL considerar como Estaciones enganchables únicamente las Estaciones visibles en la Etapa vigente del Board.

### Requirement 7: Animación fluida al confirmar la Línea

**User Story:** Como jugador del Modo_Partida, quiero una animación fluida cuando se confirma la Línea trazada, para que la creación o el cambio de la Línea se sienta pulido y fiel a Mini Metro.

#### Acceptance Criteria

1. WHEN el Core aplica un `LineEdit` producido por el Gesto_de_Trazado, THE Modo_Partida SHALL animar la aparición o el cambio del trazo de esa Línea en el Board.
2. THE Modo_Partida SHALL completar la animación de confirmación de trazo en 400 milisegundos o menos.
3. WHILE se reproduce la animación de confirmación de trazo, THE Modo_Partida SHALL mantener el Reloj corriendo y el resto del Board interactivo.

### Requirement 8: Alternativa accesible por clic

**User Story:** Como jugador que prefiere no arrastrar, quiero poder trazar Líneas por clic si esa alternativa ya existe, para seguir jugando con la interacción que me resulte más cómoda.

#### Acceptance Criteria

1. WHERE ya existe una alternativa de trazado por clic en el Modo_Partida, THE Modo_Partida SHALL conservar esa alternativa en funcionamiento tras añadir el Gesto_de_Trazado por arrastre.
2. WHERE existe la alternativa de trazado por clic, THE Modo_Partida SHALL producir los mismos tipos de `LineEdit` (`create`, `extend`, `insert`) que el Gesto_de_Trazado por arrastre para gestos equivalentes.

### Requirement 9: El trazado solo produce `LineEdit`s validados por el Core

**User Story:** Como responsable de la integridad del modelo, quiero que el trazado delegue toda validación y aplicación al Core, para que la capa de interacción nunca altere el estado de juego por su cuenta.

#### Acceptance Criteria

1. THE Modo_Partida SHALL expresar cada trazado únicamente como `LineEdit`s de tipo `create`, `extend` o `insert`.
2. THE Modo_Partida SHALL delegar en el Core (`editLines`/`step`) la validación de Avenidas, cupos, Líneas en retirada y Buses en tramo para cada `LineEdit` del trazado.
3. THE Modo_Partida SHALL aplicar los `LineEdit` del trazado exclusivamente a través del Game_Loop mediante `queueEdit`.
4. IF el Core rechaza un `LineEdit` del trazado con un Aviso, THEN THE Modo_Partida SHALL dejar las Líneas sin cambios y continuar la partida con el Reloj corriendo.

### Requirement 10: Respeto del cupo máximo de Líneas

**User Story:** Como diseñador del juego, quiero que el trazado respete el cupo máximo de Líneas, para mantener la restricción de recursos del Modo_Partida.

#### Acceptance Criteria

1. WHEN un Gesto_de_Trazado produce un `LineEdit` de tipo `create` y el número de Líneas vigentes ya alcanza MAX_LINES, THE Modo_Partida SHALL dejar las Líneas sin cambios según el resultado del Core.
2. THE Modo_Partida SHALL respetar el futuro cupo máximo de 10 Líneas tal como lo imponga el Core, sin duplicar esa comprobación en la capa de interacción.

### Requirement 11: Preservación del modelo matemático y del Modo_Evaluación

**User Story:** Como responsable de la calidad del proyecto, quiero que esta feature no altere el modelo matemático ni el otro modo, para no introducir regresiones.

#### Acceptance Criteria

1. THE Modo_Partida SHALL dejar sin cambios el modelo matemático existente (grafo completo, V_k, `evaluate`, Dijkstra) al implementar el trazado.
2. THE feature `partida-trazado` SHALL dejar sin cambios la lógica de encadenado/extend del `LineEditor.tsx` del Modo_Evaluación.
3. THE Modo_Partida SHALL mantener una identidad visual propia, con mecánica fiel a Mini Metro pero sin copiar su arte ni su marca.
4. THE código y la interfaz de la feature SHALL usar comentarios y textos de UI en español.
5. THE feature `partida-trazado` SHALL mantener la suite de pruebas del proyecto en verde.
