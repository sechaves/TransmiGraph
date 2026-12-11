# Requirements Document

## Introduction

Esta spec define la **Fase 1 del Modo_Partida** de TransmiGraph: una pantalla de
partida en vivo que **cablea a la interfaz un motor de simulación que ya existe y
está probado**. No se crea ni se modifica lógica de juego; el trabajo consiste en
conectar el hook `useGameLoop` y la función pura `step(state, dt)` del Core con el
`Board` y un HUD, de modo que el jugador vea correr el Tiempo_de_Juego y observe,
en pantalla, cómo aparecen las Estaciones etapa por etapa, cómo surgen los
Pasajeros en su instante de aparición y cómo se mueven los Buses por las Líneas
que va trazando.

El Modo_Evaluación actual (trazar Líneas y pulsar «Evaluar», sin tiempo) se
**conserva sin cambios**. El Modo_Partida es un modo **nuevo y separado**.

**Alcance de la Fase 1.** Pantalla/flujo de entrada al Modo_Partida, Reloj
visible, Revelado progresivo de Estaciones, aparición de Símbolos_de_Pasajero,
Buses en movimiento, trazado de Líneas mientras corre el reloj, contadores de
espera ω visibles, control de Velocidad_de_Partida (x1/x2), Pausa/Reanudación y
Reinicio, y la restricción de que el avance del estado pase exclusivamente por
`step`.

**Fuera de alcance (Fase 2), explícito.** La condición de **derrota** (un
Pasajero esperando más de 60 s), la condición de **victoria** (alcanzar los
390 s de Duración_de_Partida), las pantallas finales y la presentación de la
puntuación o las estrellas (durante o al terminar) quedan para la Fase 2. Como
**decisión temporal de depuración**, en la Fase 1 el Reloj puede continuar más
allá de 60 s de espera de un Pasajero sin declarar derrota, para poder observar
el revelado y el movimiento durante toda la partida. También quedan fuera: la
capacidad de los Buses, la interacción táctil y el soporte móvil.

**Restricciones globales.** No se modifica el modelo ni el Core (`step.ts`,
`map.ts`, `dijkstra.ts`, `expanded.ts`, `passengers.ts`, `evaluate.ts`,
`lines.ts`). Cualquier cosa nueva debe ser **aditiva** y no romper las pruebas
existentes. La partida usa una **Semilla fija** (como el Modo_Evaluación) para
reproducibilidad. El objetivo de pantalla es laptop/escritorio. La identidad
visual es propia de TransMilenio/Bogotá.

## Glossary

- **Game_App**: La aplicación web React de TransmiGraph que enruta entre la página de juego y el editor de mapas.
- **Modo_Partida**: El modo nuevo de esta spec, en el que el Tiempo_de_Juego corre y la simulación avanza con `step`. Se distingue del Modo_Evaluación.
- **Modo_Evaluación**: El modo preexistente en el que el jugador traza Líneas y pulsa «Evaluar» sin que corra el tiempo. No se modifica en esta spec.
- **Pantalla_de_Inicio**: La pantalla inicial de la página de juego, desde la que el jugador elige una acción.
- **Match_View**: El componente nuevo que compone el Modo_Partida (orquesta `useGameLoop`, el Board y el HUD). Nombre provisional para el componente contenedor de la partida en vivo.
- **Simulation_Engine**: El Core de simulación ya existente y probado, cuya única función de avance es `step(state, dt)` (pura) y cuyo estado inicial se crea con `createGame(seed, map, lines)`.
- **Game_Loop**: El hook `useGameLoop`, que en cada frame de `requestAnimationFrame` mide el `dt` transcurrido y llama a `step`, y expone `state`, `running`, `setRunning`, `edit` y `reset`.
- **Game_State**: El estado de la partida (`GameState` del Core): contiene `time`, `stage`, `lines`, `buses`, `passengers`, `outcome`, entre otros.
- **Tiempo_de_Juego**: El tiempo acumulado de la partida en segundos, representado por `Game_State.time` y avanzado solo por `step`.
- **Reloj**: El indicador de la interfaz que muestra el Tiempo_de_Juego transcurrido con formato mm:ss.
- **Etapa**: Cada fase del mapa; la Etapa j se revela cuando el Tiempo_de_Juego alcanza (j − 1) × 7 s. La Etapa 1 es visible desde el inicio. `Game_State.stage` indica la Etapa vigente.
- **Revelado**: La aparición progresiva en el mapa de las Estaciones de una Etapa cuando el Tiempo_de_Juego alcanza su instante de revelado.
- **Board**: El componente SVG presentacional que dibuja las Estaciones de la Etapa vigente, las Líneas del jugador, los Símbolos_de_Pasajero y los Buses a partir de sus props.
- **HUD**: El panel de la interfaz que muestra el Reloj, el indicador de espera y los controles de la partida.
- **Pasajero**: Una entidad de la simulación con origen, Tipo e instante de aparición. En `Game_State.passengers` tiene estado 'waiting', 'onboard' o 'delivered'.
- **Símbolo_de_Pasajero**: La representación visual de un Pasajero en estado 'waiting', dibujada junto a su Estación de origen.
- **Bus**: Un vehículo de la simulación que recorre una Línea del jugador a velocidad constante. Se dibuja con el color de su Línea.
- **Línea**: Una ruta trazada por el jugador entre Estaciones.
- **Line_Editor**: El componente preexistente que permite trazar y editar Líneas arrastrando o por clic, con deshacer y rehacer.
- **omega** (ω): El tiempo que un Pasajero lleva esperando en una Estación (`SimPassenger.omega`); corre solo mientras el Pasajero espera y se congela a bordo.
- **Indicador_de_Espera**: La presentación del tiempo de espera ω de los Pasajeros que esperan. Es **doble**: (a) un indicador por Pasajero junto a su Estación de origen, que crece y cambia de color conforme aumenta su ω, y (b) un dato del HUD con el mayor ω actual de la partida («el que más espera»).
- **Indicador_de_Espera_Por_Pasajero**: La parte (a): el adorno visual junto a cada Símbolo_de_Pasajero en estado 'waiting' cuyo tamaño/color depende de su ω.
- **Indicador_de_Mayor_Espera**: La parte (b): el dato del HUD que muestra el mayor ω entre los Pasajeros en estado 'waiting'.
- **Velocidad_de_Partida**: El multiplicador del `dt` que recibe `step`: x1 (Normal) o x2 (doble).
- **Pausa**: El estado en que el Game_Loop no agenda frames y el Tiempo_de_Juego no avanza (`running = false`).
- **Reinicio**: La acción de reemplazar el Game_State por un estado inicial recién creado con la misma Semilla.
- **Semilla**: El valor numérico fijo con el que `createGame` genera la aparición de Pasajeros de forma reproducible. En el Modo_Partida es **12345**, la misma Semilla que usa el Modo_Evaluación (`DEFAULT_EVALUATION_SEED`), para que ambas partidas sean reproducibles y comparables.

## Requirements

### Requirement 1: Entrada al Modo_Partida

**User Story:** Como jugador, quiero iniciar una partida en vivo desde la pantalla de inicio, para ver correr el tiempo mientras traza mi red.

#### Acceptance Criteria

1. WHILE la Game_App muestra la Pantalla_de_Inicio, THE Game_App SHALL mostrar un control etiquetado «Iniciar partida» para entrar al Modo_Partida, situado junto al control «Jugar» del Modo_Evaluación existente, de modo que ambos modos convivan y «Iniciar partida» no reemplace a «Jugar».
2. WHEN el jugador activa el control «Iniciar partida», THE Game_App SHALL mostrar la Match_View del Modo_Partida.
3. WHEN la Match_View se monta, THE Match_View SHALL inicializar el Game_State mediante `createGame` usando la Semilla fija de la partida (12345, `DEFAULT_EVALUATION_SEED`).
4. WHEN la Match_View se monta, THE Game_Loop SHALL comenzar a avanzar el Game_State con `running` en verdadero.
5. THE Game_App SHALL conservar el Modo_Evaluación accesible y con su comportamiento actual sin alteraciones.

### Requirement 2: Reloj visible

**User Story:** Como jugador, quiero ver el tiempo transcurrido de la partida, para saber en qué punto de la partida me encuentro.

#### Acceptance Criteria

1. WHILE el Modo_Partida está activo, THE HUD SHALL mostrar el Reloj con el Tiempo_de_Juego formateado como mm:ss.
2. WHEN el Game_State avanza con `step`, THE Reloj SHALL mostrar el valor de `Game_State.time` redondeado al segundo.
3. WHEN el Tiempo_de_Juego es 0, THE Reloj SHALL mostrar «00:00».

### Requirement 3: Revelado progresivo de Estaciones

**User Story:** Como jugador, quiero que las estaciones aparezcan por etapas a medida que pasa el tiempo, para descubrir el mapa durante la partida.

#### Acceptance Criteria

1. WHEN la partida comienza con el Tiempo_de_Juego en 0, THE Board SHALL dibujar únicamente las Estaciones de la Etapa 1.
2. WHEN el Tiempo_de_Juego alcanza (j − 1) × 7 s y el Game_State refleja la Etapa j como vigente, THE Board SHALL dibujar las Estaciones visibles hasta la Etapa j.
3. THE Board SHALL dibujar exactamente las Estaciones reveladas según `Game_State.stage`, sin anticipar Estaciones de Etapas aún no reveladas.
4. WHEN el Board recibe un valor de `Game_State.stage` mayor que en el frame anterior, THE Board SHALL aplicar una aparición visual a las Estaciones recién reveladas.

### Requirement 4: Aparición de Pasajeros

**User Story:** Como jugador, quiero ver aparecer a los pasajeros junto a su estación de origen en su momento, para decidir a dónde llevar mis líneas.

#### Acceptance Criteria

1. WHEN el Tiempo_de_Juego alcanza el instante de aparición de un Pasajero y el Game_State lo refleja en estado 'waiting', THE Board SHALL dibujar el Símbolo_de_Pasajero junto a la Estación de origen de ese Pasajero.
2. THE Board SHALL dibujar un Símbolo_de_Pasajero por cada Pasajero de `Game_State.passengers` en estado 'waiting'.
3. WHEN un Pasajero deja el estado 'waiting' en el Game_State, THE Board SHALL dejar de dibujar su Símbolo_de_Pasajero.
4. THE Board SHALL dibujar cada Símbolo_de_Pasajero con la forma correspondiente al Tipo del Pasajero.

### Requirement 5: Buses en movimiento

**User Story:** Como jugador, quiero ver los buses recorriendo mis líneas, para seguir el flujo de la red que estoy construyendo.

#### Acceptance Criteria

1. WHILE el Modo_Partida está activo, THE Board SHALL dibujar un Bus por cada Bus de `Game_State.buses`.
2. THE Board SHALL dibujar cada Bus con el color de la Línea a la que pertenece.
3. WHEN el Game_State avanza con `step`, THE Board SHALL actualizar la posición de cada Bus a la posición reflejada en `Game_State.buses`.
4. WHILE el Modo_Partida está activo, THE Match_View SHALL interpolar la posición dibujada de cada Bus entre frames para que su movimiento se vea fluido y continuo, sin saltos perceptibles por frame, y sin alterar el Game_State.

### Requirement 6: Trazar Líneas mientras corre la partida

**User Story:** Como jugador, quiero trazar y editar líneas mientras el reloj corre, para reaccionar a los pasajeros que van apareciendo.

#### Acceptance Criteria

1. WHILE el Modo_Partida está activo y sin pausa, THE Line_Editor SHALL permitir al jugador trazar y editar Líneas.
2. WHEN el jugador confirma una edición de Líneas, THE Match_View SHALL aplicar esa edición al Game_State mediante la función `edit` del Game_Loop.
3. WHEN el jugador confirma una edición de Líneas, THE Game_Loop SHALL continuar avanzando el Tiempo_de_Juego sin detenerse.
4. WHEN una edición de Líneas se aplica en el Game_State, THE Simulation_Engine SHALL recalcular las rutas de los Pasajeros en el siguiente `step`.

### Requirement 7: Contadores de espera visibles

**User Story:** Como jugador, quiero ver cuánto llevan esperando los pasajeros, para priorizar a quién conectar primero.

#### Acceptance Criteria

1. WHILE el Modo_Partida está activo, THE Indicador_de_Espera_Por_Pasajero SHALL mostrar, junto a cada Pasajero en estado 'waiting', un adorno cuyo tamaño y color dependen de su ω según los valores de `Game_State.passengers`.
2. WHEN el valor ω de un Pasajero aumenta en el Game_State, THE Indicador_de_Espera_Por_Pasajero SHALL reflejar el valor actualizado creciendo y/o cambiando de color hacia el extremo de mayor espera.
3. WHILE el Modo_Partida está activo, THE Indicador_de_Mayor_Espera SHALL mostrar en el HUD el mayor ω entre los Pasajeros en estado 'waiting' de `Game_State.passengers`.
4. WHEN el mayor ω entre los Pasajeros en estado 'waiting' cambia en el Game_State, THE Indicador_de_Mayor_Espera SHALL reflejar el valor actualizado.
5. THE Indicador_de_Espera SHALL presentar la información de espera sin mostrar la condición de derrota ni cambiar el estado de la partida al superar los 60 s.
6. THE HUD SHALL omitir la puntuación y las estrellas de la partida mientras el Modo_Partida está activo.

### Requirement 8: Control de velocidad, pausa y reinicio

**User Story:** Como jugador, quiero controlar la velocidad, pausar y reiniciar la partida, para observar la simulación a mi ritmo.

#### Acceptance Criteria

1. THE HUD SHALL mostrar un control de Velocidad_de_Partida con las opciones x1 y x2.
2. WHEN el jugador selecciona la Velocidad_de_Partida x2, THE Match_View SHALL multiplicar por 2 el `dt` entregado a `step` en cada frame.
3. WHEN el jugador selecciona la Velocidad_de_Partida x1, THE Match_View SHALL entregar a `step` el `dt` del frame sin multiplicar.
4. WHEN el jugador activa Pausa, THE Match_View SHALL fijar `running` del Game_Loop en falso para detener el avance del Tiempo_de_Juego.
5. WHEN el jugador reanuda la partida, THE Match_View SHALL fijar `running` del Game_Loop en verdadero para continuar el avance del Tiempo_de_Juego.
6. WHEN el jugador activa Reinicio, THE Match_View SHALL reemplazar el Game_State mediante la función `reset` del Game_Loop con un estado inicial creado con la misma Semilla.

### Requirement 9: Avance exclusivo por `step`

**User Story:** Como mantenedor, quiero que toda la mecánica de juego viva en el Core, para que la interfaz no duplique ni contradiga la simulación.

#### Acceptance Criteria

1. THE Match_View SHALL avanzar el Game_State únicamente mediante la función `step` del Simulation_Engine.
2. WHERE el Game_Loop usa `requestAnimationFrame`, THE Game_Loop SHALL limitar cada callback de frame a medir el `dt` y llamar a `step`.
3. THE Match_View SHALL aplicar las ediciones de Líneas únicamente mediante la función `edit` del Game_Loop, que encola la edición con `queueEdit` para el siguiente `step`.
4. THE Match_View SHALL derivar todo lo que dibuja de los valores del Game_State sin recalcular Revelado, aparición de Pasajeros ni posiciones de Buses por su cuenta.

### Requirement 10: Fin de partida fuera de alcance en la Fase 1

**User Story:** Como jugador en la Fase 1, quiero que la partida siga corriendo para depurar el revelado y el movimiento, sin que aparezca aún la derrota ni la puntuación.

#### Acceptance Criteria

1. WHILE un Pasajero lleva esperando más de 60 s en la Fase 1, THE Match_View SHALL continuar mostrando la partida sin declarar derrota.
2. THE Match_View SHALL omitir toda pantalla final de victoria o derrota mientras la Fase 1 esté vigente.
3. THE Match_View SHALL omitir la presentación de la puntuación y las estrellas durante la Fase 1.

## Mapa de requisitos a componentes de interfaz (orientativo)

| Requisito | Componentes de interfaz probables |
| --- | --- |
| 1 Entrada al Modo_Partida | GamePage / App (Pantalla_de_Inicio), Match_View (nuevo), createGame |
| 2 Reloj visible | HUD (Reloj), Match_View, useGameLoop |
| 3 Revelado de Estaciones | Board (prop `stage`), Match_View, useGameLoop |
| 4 Aparición de Pasajeros | Board (prop `passengers`), Match_View |
| 5 Buses en movimiento | Board (prop `buses`), Match_View (interpolación), useGameLoop |
| 6 Trazar mientras corre | Line_Editor, Match_View, useGameLoop (`edit`/queueEdit) |
| 7 Contadores de espera | Board (Indicador_de_Espera_Por_Pasajero), HUD (Indicador_de_Mayor_Espera), Match_View |
| 8 Velocidad, pausa, reinicio | HUD (controles), Match_View, useGameLoop (`running`/`setRunning`/`reset`) |
| 9 Avance por `step` | useGameLoop, Match_View |
| 10 Fin de partida fuera de alcance | Match_View |
