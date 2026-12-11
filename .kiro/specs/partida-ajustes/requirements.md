# Requirements Document

## Introduction

Esta feature agrupa cuatro ajustes acotados al Modo_Partida de TransmiGraph (juego tipo Mini Metro sobre un grafo de Bogotá, React + TypeScript + Vite) pedidos por el usuario (Sergio) tras jugar la Fase 1. Los ajustes afinan la sensación de juego sin reescribir sistemas:

1. Acelerar el movimiento de los Buses (hoy demasiado lentos) a un múltiplo del valor actual.
2. Suavizar el encuadre del tablero para que el alejamiento del zoom sea gradual y el jugador nunca perciba el salto de etapa.
3. Ralentizar el revelado de Estaciones a aproximadamente una Estación cada ~7 s.
4. Reducir el tope de Líneas (troncales) de 12 a 10, con su Aviso de tope coherente.

Dos ajustes son exclusivamente de UI (encuadre y calendario de revelado) y no tocan el Modelo_Matemático. Los otros dos modifican constantes del Core (`BUS_SPEED`, `MAX_LINES`) y exigen mantener la suite de pruebas verde, ajustando de forma documentada únicamente las pruebas que fijan esos valores concretos.

Restricción transversal obligatoria: **el Modelo_Matemático no se altera**. El grafo sigue completo, las funciones `V_k`, `evaluate` y Dijkstra se mantienen intactas, y `|V₁| = 3`. Los textos de UI y los mensajes de commit se redactan en español, y la identidad visual es propia de TransMilenio/Bogotá (no una copia de Mini Metro).

## Glossary

- **TransmiGraph**: El juego completo; esta spec solo ajusta su Modo_Partida.
- **Modo_Partida**: El modo de simulación en vivo implementado en Fase 1 (motor `step`).
- **Modelo_Matemático**: El conjunto invariante formado por el grafo completo del mapa, las funciones `V_k` (Estaciones visibles en la Etapa k), `evaluate`, el algoritmo de Dijkstra y la restricción `|V₁| = 3`. No se modifica en esta feature.
- **Motor_de_Simulacion**: La función pura `step` en `src/core/sim/step.ts` que avanza una partida.
- **BUS_SPEED**: Constante del Motor_de_Simulacion (`src/core/sim/step.ts`) que define la velocidad de los Buses en Cuadritos por segundo de Tiempo_de_Juego; hoy vale 1.
- **Cuadrito**: Unidad de distancia del lienzo del juego.
- **Tiempo_de_Juego**: El reloj interno de la simulación, avanzado por `dt` en `step`.
- **Temporizacion_Base**: El conjunto de parámetros temporales del Tiempo_de_Juego ajenos a la velocidad de los Buses: el reloj, las apariciones de Pasajeros, los revelados de Etapa (`STAGE_INTERVAL`), `WAIT_LIMIT` y `GAME_DURATION`.
- **Factor_Velocidad_Bus**: El múltiplo por el que se acelera el movimiento de los Buses respecto del valor histórico (`BUS_SPEED = 1`); valor objetivo entre 10 y 20, por defecto 15 (se afina en diseño).
- **Tablero**: El componente de UI `src/ui/Board.tsx` que dibuja el mapa en un SVG.
- **ViewBox**: El atributo `viewBox` del SVG del Tablero que define el encuadre y el nivel de zoom visibles.
- **Etapa**: Nivel de revelado progresivo del mapa; en la Etapa k son visibles las Estaciones de `V_k`.
- **Encuadre_de_Etapa**: El ViewBox que encuadra todas las Estaciones de `V_k` de una Etapa dada, con margen (hoy calculado por `computeViewBox`).
- **Calendario_de_Revelado**: La función pura de UI en `src/ui/revealSchedule.ts` que determina, para un instante, el conjunto de Estaciones ya reveladas.
- **Intervalo_de_Revelado**: El tiempo objetivo entre la aparición de una Estación y la siguiente; objetivo ~7 s (se afina en diseño).
- **Linea**: Una troncal trazada por el jugador (tipo `Line` en `src/core/expanded.ts`); se gestionan con `editLines` en `src/core/lines.ts`.
- **MAX_LINES**: Constante de `src/core/lines.ts` que fija el número máximo de Líneas simultáneas; hoy vale 12, objetivo 10.
- **Aviso_de_Tope**: El mensaje mostrado al jugador cuando intenta superar `MAX_LINES` (códigos `MAX_LINES` y `MAX_LINES_RETIRING` en `NOTICE_MESSAGES`).
- **Suite_de_Pruebas**: El conjunto de pruebas unitarias y de propiedades del proyecto ejecutado con Vitest.

## Requirements

### Requirement 1: Acelerar el movimiento de los Buses

**User Story:** Como jugador, quiero que los Buses se desplacen mucho más rápido que en la Fase 1, para que la partida se sienta ágil y el mapa cobre vida sin esperas tediosas.

#### Acceptance Criteria

1. THE Motor_de_Simulacion SHALL usar un Factor_Velocidad_Bus comprendido entre 10 y 20 respecto del valor histórico `BUS_SPEED = 1`, con valor por defecto 15.
2. WHILE una partida avanza, THE Motor_de_Simulacion SHALL desplazar cada Bus una distancia por segundo de Tiempo_de_Juego igual al Factor_Velocidad_Bus multiplicado por la distancia que recorría con `BUS_SPEED = 1`.
3. THE Motor_de_Simulacion SHALL mantener sin cambios la Temporizacion_Base (reloj, apariciones de Pasajeros, `STAGE_INTERVAL`, `WAIT_LIMIT` y `GAME_DURATION`) al aplicar el Factor_Velocidad_Bus.
4. THE Motor_de_Simulacion SHALL conservar el orden fijo y determinista de los pasos de `step` y la subdivisión en subpasos de a lo sumo `MAX_SUBSTEP` tras aplicar el Factor_Velocidad_Bus.
5. THE Suite_de_Pruebas SHALL permanecer verde tras el cambio de `BUS_SPEED`, ajustando de forma documentada únicamente las pruebas que fijan el valor concreto de la velocidad o tiempos de llegada derivados de ella.
6. WHERE una prueba expresa plazos en términos de `W / BUS_SPEED` o importa `BUS_SPEED`, THE prueba SHALL derivar sus valores esperados del valor vigente de `BUS_SPEED` en lugar de constantes numéricas codificadas a mano.

### Requirement 2: Encuadre con alejamiento gradual del zoom

**User Story:** Como jugador, quiero que el tablero se aleje de forma suave cuando el mapa crece, para no percibir un salto brusco al cambiar de etapa y mantener la sensación de continuidad.

#### Acceptance Criteria

1. WHEN el Encuadre_de_Etapa objetivo del Tablero cambia, THE Tablero SHALL interpolar el ViewBox de forma gradual desde el ViewBox vigente hasta el Encuadre_de_Etapa objetivo.
2. WHILE la interpolación del ViewBox está en curso, THE Tablero SHALL presentar valores intermedios monótonos entre el ViewBox de origen y el ViewBox objetivo, sin saltos perceptibles.
3. WHEN la interpolación del ViewBox termina, THE Tablero SHALL fijar el ViewBox exactamente en el Encuadre_de_Etapa objetivo.
4. THE Tablero SHALL calcular el Encuadre_de_Etapa objetivo a partir de `V_k` completo de la Etapa vigente, igual que hoy, sin alterar el Modelo_Matemático ni `evaluate`.
5. THE Tablero SHALL limitar el cambio del ViewBox a una operación puramente visual, sin modificar el estado de la partida ni el conjunto de Estaciones reveladas.
6. IF no existe un ViewBox previo (primer render del Tablero), THEN THE Tablero SHALL mostrar directamente el Encuadre_de_Etapa objetivo sin interpolación.

### Requirement 3: Revelado pausado de Estaciones (~1 cada 7 s)

**User Story:** Como jugador, quiero que las Estaciones aparezcan de a poco, aproximadamente una cada siete segundos, para asimilar el crecimiento del mapa y planear mis Líneas con calma.

#### Acceptance Criteria

1. THE Calendario_de_Revelado SHALL espaciar la aparición de Estaciones consecutivas con un Intervalo_de_Revelado objetivo de aproximadamente 7 s de Tiempo_de_Juego.
2. THE Calendario_de_Revelado SHALL asignar a cada Estación un único instante de aparición determinista, igual en cada ejecución para el mismo mapa.
3. WHILE el Tiempo_de_Juego avanza, THE Calendario_de_Revelado SHALL producir un conjunto de Estaciones reveladas monótono no decreciente, de modo que ninguna Estación ya revelada vuelva a ocultarse.
4. THE Calendario_de_Revelado SHALL ordenar la aparición de Estaciones por Etapa ascendente y, dentro de una Etapa, por id ascendente.
5. THE Calendario_de_Revelado SHALL limitar su efecto a lo visual, sin modificar `V_k`, `evaluate` ni el Modelo_Matemático.
6. WHEN el Tablero recibe el conjunto de Estaciones reveladas, THE Tablero SHALL dibujar únicamente esas Estaciones y las Avenidas y Símbolos cuyos extremos ya aparecieron, conservando el Encuadre_de_Etapa descrito en el Requirement 2.

### Requirement 4: Tope de 10 Líneas troncales

**User Story:** Como jugador, quiero que el juego permita como máximo diez troncales, para que la restricción aumente la complejidad estratégica de la red.

#### Acceptance Criteria

1. THE sistema de edición de Líneas SHALL fijar `MAX_LINES` en 10.
2. IF el jugador intenta crear una Línea cuando ya existen 10 Líneas ocupando cupo, THEN THE sistema de edición de Líneas SHALL rechazar la creación sin modificar el estado y devolver un Aviso_de_Tope.
3. WHEN se devuelve el Aviso_de_Tope por código `MAX_LINES`, THE sistema de edición de Líneas SHALL presentar un mensaje en español que indique un máximo de 10 líneas.
4. WHEN se devuelve el Aviso_de_Tope por código `MAX_LINES_RETIRING`, THE sistema de edición de Líneas SHALL presentar un mensaje en español que indique un máximo de 10 líneas y que el cupo se libera cuando los buses de la línea en retirada lleguen a la siguiente estación.
5. THE sistema de edición de Líneas SHALL contar las Líneas_en_Retirada dentro del cupo de 10 al evaluar el tope, igual que hoy con 12.
6. THE sistema de edición de Líneas SHALL asignar a cada una de las 10 Líneas posibles un color distinguible derivado de su id.
7. THE Suite_de_Pruebas SHALL permanecer verde tras el cambio de `MAX_LINES`, ajustando de forma documentada únicamente las pruebas que asumen el valor 12 o el texto "12 líneas".

### Requirement 5: Preservación del Modelo_Matemático e identidad

**User Story:** Como responsable del proyecto, quiero garantizar que estos ajustes no alteren el modelo matemático ni la identidad visual del juego, para conservar la validez del trabajo de Fase 1 y la diferenciación frente a Mini Metro.

#### Acceptance Criteria

1. THE feature SHALL mantener intactos el grafo completo del mapa, las funciones `V_k`, `evaluate`, el algoritmo de Dijkstra y la restricción `|V₁| = 3`.
2. THE ajustes de encuadre y de Calendario_de_Revelado SHALL residir exclusivamente en la capa de UI, sin introducir dependencias desde el Core hacia la UI.
3. THE textos de UI y los mensajes de commit asociados a esta feature SHALL redactarse en español.
4. THE identidad visual del juego SHALL mantenerse propia de TransMilenio y Bogotá, sin reproducir elementos gráficos de Mini Metro.
