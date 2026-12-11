# Requirements Document

## Introduction

TransmiGraph es un juego web tipo Mini Metro sobre un mapa inspirado en Bogotá y TransMilenio. Es el proyecto final de Matemáticas Discretas I (Ingeniería de Sistemas) del grupo formado por Sergio, Mariana, Cristian y Kevin. El motor del juego es un grafo ponderado: el algoritmo de Dijkstra enruta a los pasajeros por la red que traza el jugador y, al terminar la partida, calcula el recorrido óptimo para asignar de una a tres estrellas.

El proyecto se evalúa con una rúbrica de 100 puntos: modelado 20, rigor 30, aplicación 20, documento 15 y video 15. El AVANCE se entrega el 7 de diciembre (Tasks 1 a 10) y la ENTREGA FINAL el 14 de diciembre (Tasks 11 a 16). La Task 17 es opcional.

Decisiones de alcance que este documento da por fijadas:

- Aplicación React + TypeScript + Vite, sin backend, desplegada en Vercel desde el repositorio sechaves/TransmiGraph.
- Toda la matemática vive en módulos TypeScript puros bajo `src/core`, que no importan React.
- El mapa lo diseña el equipo en un editor propio (`/editor`) sobre una imagen de Bogotá: unas 50 estaciones y unas 80 avenidas. Las líneas solo recorren avenidas, por lo que el grafo no es completo.
- Durante la partida la puntuación permanece oculta. Se calcula solo al ganar o al perder.
- Buses: una Línea con n Estaciones tiene 1 + ⌊n/5⌋ Buses (fórmula confirmada por Sergio), todos del color de la Línea. En una Línea en camino los Buses salen alternando las Puntas y van de ida y vuelta. En una Línea en ciclo salen de la primera Estación y van en un solo sentido (Requirement 16).
- Unidades y velocidad: las coordenadas de las Estaciones se miden en Cuadritos y los Buses avanzan a 1 Cuadrito por segundo de Tiempo_de_Juego, igual que en Mini Metro. Recorrer una Avenida de Peso w tarda w s. El Map_Editor ajusta las Estaciones a una Cuadrícula de Cuadritos enteros y `loadMap` no cambia por esto (Requirements 13 y 16).
- Modo_Evaluación: k es la Etapa mostrada por el Board (por defecto la última, m) y P contiene los Pasajeros generados hasta T_k, el instante en que se revelaría la Etapa k+1 (Requirements 8 y 15). En Modo_Partida, una derrota en el instante t usa la Etapa vigente en t y los Pasajeros generados en [0, t] (Requirement 18).
- Pasajeros: cada Estación_Visible genera en media 1 Pasajero cada 20 s de Tiempo_de_Juego, en instantes aleatorios que determina la Semilla (Requirement 8). Con el revelado por Etapas, una partida completa tiene en media unos 600 Pasajeros en el Mapa_Bogotá y unos 400 en el Mapa_Bogotá_v1.
- Borrado y acortamiento de Líneas en Modo_Partida: borrar una Línea siempre es posible. La Línea sale de H de inmediato y se dibuja punteada. Sus Buses terminan la Avenida en la que van, bajan a todos sus Pasajeros en la siguiente Estación y desaparecen; con el último Bus desaparece la Línea y quedan libres su cupo y su color. Acortar una Línea se rechaza con un Aviso mientras haya un Bus en el tramo que se quitaría. Los Avisos los calcula el Core y los muestra el HUD (Requirements 15, 16 y 18).
- Rutas en ciclos: un Pasajero a bordo sigue en el Bus mientras su Ruta use la Línea del Bus, y en una Línea en ciclo sube al primer Bus de la Línea que llega, en cualquier sentido. Así, una Ruta que recorre el ciclo en sentido contrario al de los Buses también llega a su destino (Requirement 16).

Convenciones de redacción: los requisitos están en español. Las palabras clave del patrón EARS (WHEN, WHILE, IF, THEN, WHERE, THE, SHALL) se mantienen en inglés, igual que los identificadores de código y los nombres de sistema del Glossary. La numeración de requisitos sigue el orden de las Tasks 1 a 17 del plan, y la tabla final relaciona cada requisito con su Task.

## Glossary

- **TransmiGraph**: Juego web objeto de esta especificación.
- **Game_App**: Aplicación web completa (React + TypeScript + Vite) que ejecuta el juego, la pantalla de evaluación del AVANCE y el Map_Editor, sin backend.
- **Core**: Conjunto de módulos TypeScript puros bajo `src/core` (`map.ts`, `dijkstra.ts`, `expanded.ts`, `passengers.ts`, `evaluate.ts`, `lines.ts`, `sim/step.ts`) que no importan React.
- **UI**: Capa de interfaz bajo `src/ui`, construida con React y SVG (Board, Line_Editor, HUD, Pantallas_Finales).
- **Repositorio**: Repositorio de GitHub sechaves/TransmiGraph.
- **Equipo**: Los cuatro integrantes del grupo: Sergio, Mariana, Cristian y Kevin.
- **Asistente**: Asistente de IA que implementa las tareas del plan siguiendo las instrucciones de Sergio.
- **HU**: Historia de usuario, registrada como Issue de GitHub.
- **GitHub_Project**: Tablero de GitHub Project del Repositorio con las columnas Backlog, En progreso, En revisión y Hecho.
- **Suite_de_Pruebas**: Conjunto de pruebas automatizadas con Vitest, React Testing Library (RTL) y fast-check.
- **Estación**: Vértice v ∈ V del grafo, con los campos `id`, `x`, `y`, `type` y `stage`.
- **Avenida**: Arista uv ∈ E del grafo, definida por los ids `u` y `v` de dos Estaciones.
- **G**: Grafo ponderado no dirigido G = (V, E, w) con |V| ≈ 50 y w: E → Z⁺.
- **Peso**: Valor w(uv): distancia euclídea entre las coordenadas (x, y) de las Estaciones u y v, medida en Cuadritos y redondeada al entero más cercano.
- **Cuadrito**: Unidad de longitud de las coordenadas x, y de las Estaciones. Es el lado de una celda de la Cuadrícula.
- **Cuadrícula**: Retícula de puntos de coordenadas enteras, en Cuadritos, sobre la que el Map_Editor coloca las Estaciones.
- **Velocidad_Bus**: Distancia que un Bus activo avanza por unidad de Tiempo_de_Juego. Su valor inicial es 1 Cuadrito por segundo, igual que en Mini Metro, y la Task 14 puede ajustarlo jugando. Un Bus recorre una Avenida de Peso w en w / Velocidad_Bus s, es decir, en w s con el valor inicial.
- **Tipo**: Elemento de T, conjunto de cinco tipos representados por las formas ● ■ ▲ ★ ◆. La función τ: V → T asigna un Tipo a cada Estación. V_θ = τ⁻¹(θ) es el conjunto de Estaciones de Tipo θ.
- **Etapa**: Índice k de revelado. V₁ ⊆ V₂ ⊆ … ⊆ V_m = V, donde V_k son las Estaciones con `stage` ≤ k y V₁ contiene exactamente 3 Estaciones. G[V_k] es el subgrafo inducido por V_k. La Etapa j se revela en el instante (j−1)·7 s de Tiempo_de_Juego, y la Etapa vigente en el instante t es la mayor j ≤ m con (j−1)·7 ≤ t.
- **Estación_Visible**: Estación que pertenece a V_k en la Etapa k vigente.
- **Línea**: Camino o ciclo L_j en G[V_k], con j ∈ {1, …, 12}, que recorre solo Avenidas. El jugador traza hasta 12 Líneas.
- **n_j**: Cantidad de Estaciones distintas de la Línea L_j. Una Línea en camino tiene n_j ≥ 2 y una Línea en ciclo tiene n_j ≥ 3.
- **Bus**: Vehículo que recorre una Línea y transporta Pasajeros. Cada Bus se dibuja con el color de su Línea. Una Línea L_j tiene 1 + ⌊n_j/5⌋ Buses activos: n_j = 4 da 1 Bus, n_j = 5 da 2 Buses y n_j = 12 da 3 Buses. El i-ésimo Bus activo de una Línea es el i-ésimo en orden de creación. Los Buses avanzan a la Velocidad_Bus, no tienen capacidad máxima y suben y bajan Pasajeros en el instante en que llegan a una Estación, sin detenerse.
- **Punta**: Primera o última Estación de una Línea que es un camino. Una Línea en ciclo no tiene Puntas.
- **Estación_de_Salida**: Estación en la que aparece un Bus de una Línea. Cuando la Línea es un camino, el 1.er Bus activo sale de la primera Estación de L_j, el 2.º de la última, el 3.º de la primera, y así alternando (los impares de la primera y los pares de la última). Cuando la Línea es un ciclo, todos los Buses salen de la primera Estación de L_j.
- **Sentido_de_Marcha**: Dirección en que un Bus recorre las Estaciones de su Línea. En una Línea en camino, el Bus parte de su Punta hacia la otra Punta y, al llegar a una Punta, invierte el sentido (ida y vuelta). En una Línea en ciclo, el Bus recorre las Estaciones siempre en el mismo sentido, sin invertirlo: el sentido directo, el del orden de L_j, que pasa de la última Estación a la primera, o el sentido inverso. Los Buses que se crean en un ciclo van en sentido directo, y un Bus que ya circulaba cuando el jugador cerró el ciclo conserva el sentido que traía.
- **Siguiente_Parada**: Estación a la que llega un Bus después de la Estación en la que se encuentra o de la Avenida que recorre, según su Sentido_de_Marcha. En una Punta de un camino, es la Estación contigua después de invertir el sentido.
- **Tramo_Eliminado**: Conjunto de Avenidas que dejan de pertenecer a una Línea por una acción del jugador. Cuando el jugador elimina una Línea completa, el Tramo_Eliminado contiene todas las Avenidas de esa Línea. Cuando el jugador acorta una Línea desde una Punta, el Tramo_Eliminado contiene la Avenida de esa Punta.
- **Bus_en_Retirada**: Bus que deja de ser un Bus activo de su Línea porque el jugador borró la Línea en Modo_Partida o porque sobra al recalcular 1 + ⌊n_j/5⌋ tras acortarla. Termina de recorrer su Avenida actual hasta su Estación_de_Descenso, no sube Pasajeros, baja ahí a todos sus Pasajeros y se elimina.
- **Línea_en_Retirada**: Línea que el jugador borró en Modo_Partida y que todavía tiene Buses. No pertenece a H y sigue ocupando su color y un cupo del máximo de 12 Líneas hasta que se elimina su último Bus.
- **Estación_de_Descenso**: Estación en la que un Bus_en_Retirada baja a sus Pasajeros. Es la Estación en la que el Bus se encuentra en ese instante o, si el Bus circula por una Avenida, la Estación en la que termina esa Avenida según el Sentido_de_Marcha del Bus.
- **Descenso_Forzado**: Bajada de un Pasajero de un Bus_en_Retirada en una Estación que no es de su Tipo θ. El Pasajero queda esperando en esa Estación con ω(p) = 0 y no cuenta como entregado.
- **Transbordo**: Cambio de una Línea j a una Línea l en una misma Estación v. Tiene costo 0 en distancia.
- **H**: Grafo expandido de la red del jugador. Sus nodos son pares (v, j) con v ∈ L_j. Tiene aristas de viaje (u, j)-(v, j) de peso w(uv) cuando uv es consecutiva en L_j, y aristas de transbordo (v, j)-(v, l) de peso 0.
- **Ruta**: Camino de peso mínimo en H desde la Estación de un Pasajero hasta una Estación de su Tipo θ, calculado con Dijkstra. La siguiente Estación de la Ruta es la primera Estación distinta de la actual por la que pasa la Ruta, y su Línea es la Línea del viaje que llega a esa Estación.
- **Pasajero**: Par p = (s, θ), con s ∈ V_k la Estación de origen y θ ∈ τ(V_k) el Tipo solicitado, con θ ≠ τ(s). Un Pasajero está esperando cuando se encuentra en una Estación y está a bordo cuando viaja en un Bus.
- **Tasa_de_Aparición**: Media de 1 Pasajero cada 20 s de Tiempo_de_Juego por cada Estación_Visible. Con n Estaciones_Visibles aparecen en media n Pasajeros cada 20 s en todo el mapa. Es un valor inicial que la Task 14 puede ajustar jugando.
- **P**: Conjunto de Pasajeros generados hasta el instante de evaluación, entregados o no. Depende solo de la Semilla, del mapa y del instante de evaluación en Tiempo_de_Juego. En Modo_Evaluación, con k la Etapa mostrada por el Board, P contiene los Pasajeros con instante de aparición en [0, T_k) si k < m y en [0, T_m] si k = m. En Modo_Partida, con t el Tiempo_de_Juego en que se declara la victoria o la derrota, P contiene los Pasajeros con instante de aparición en [0, t]. Con 50 Estaciones_Visibles durante toda la Duración_de_Partida, la cantidad esperada sería 50 · 390 / 20 = 975. Esa cifra es una cota de referencia: con el revelado por Etapas, la cantidad esperada en una partida completa es de unos 600 Pasajeros en el Mapa_Bogotá y de unos 400 en el Mapa_Bogotá_v1.
- **Semilla**: Entero que inicializa el generador pseudoaleatorio mulberry32.
- **Tiempo_de_Juego**: Tiempo simulado que avanza únicamente con el parámetro `dt` de `step`.
- **Duración_de_Partida**: Tiempo_de_Juego total de una partida sin derrota: 390 s (6,5 min).
- **T_k**: Instante de Tiempo_de_Juego en que se revelaría la Etapa k+1. Vale T_k = k·7 s para k < m, y T_m es igual a la Duración_de_Partida.
- **ω(p)**: Contador de espera del Pasajero p, en segundos de Tiempo_de_Juego.
- **d\*_k(s, θ)**: Distancia mínima en G[V_k] desde s hasta cualquier Estación de V_θ ∩ V_k.
- **d_H(s, θ)**: Distancia mínima en H desde cualquier nodo (s, j) hasta cualquier nodo (v, l) con v ∈ V_θ. Vale ∞ si no existe camino.
- **S\***: Suma de d\*_k sobre todos los Pasajeros de P en la Etapa k de evaluación.
- **S_H**: Suma de d_H sobre todos los Pasajeros de P.
- **r**: Razón S_H / S\*.
- **Estrellas**: Calificación de 0 a 3 que se deriva de r.
- **Umbrales**: Valores de r que separan las Estrellas. Valores iniciales: r ≤ 1,10 da 3★, r ≤ 1,25 da 2★, r ≤ 1,50 da 1★, y un r mayor, o algún d_H = ∞, da 0★.
- **Camino_Óptimo**: Camino de peso mínimo en G[V_k] desde la Estación de origen de un Pasajero hasta la Estación de su Tipo más cercana en distancia.
- **Entregados**: Cantidad de Pasajeros que llegaron a una Estación de su Tipo. Es un dato informativo que no afecta las Estrellas.
- **Modo_Evaluación**: Flujo del AVANCE (Task 10) en el que el jugador traza Líneas, carga una Semilla fija y pulsa Evaluar, sin simulación. La Etapa k de evaluación es la Etapa mostrada por el Board y vale m por defecto.
- **Modo_Partida**: Flujo de la ENTREGA FINAL (Tasks 11 a 13) en el que corre la simulación con `step`.
- **Map_Loader**: Módulo `src/core/map.ts` que expone `loadMap(json)`, calcula los Pesos y valida el mapa.
- **Map_Serializer**: Módulo del Core que convierte un MapData en JSON.
- **Dijkstra_Module**: Módulo `src/core/dijkstra.ts` con `dijkstra`, `distToType` y `pathTo`.
- **Passenger_Generator**: Módulo `src/core/passengers.ts` con `mulberry32` y `generatePassengers`.
- **Expanded_Graph_Builder**: Módulo `src/core/expanded.ts` con `buildExpanded` y `playerDistToType`.
- **Evaluator**: Módulo `src/core/evaluate.ts` con `evaluate`.
- **Simulation_Engine**: Módulo `src/core/sim/step.ts` con la función pura `step(state, dt)`.
- **Board**: Componente React que dibuja el mapa en SVG y, en Modo_Partida, los Buses.
- **Line_Editor**: Componente de la UI para trazar, extender, cerrar en ciclo, acortar y borrar Líneas. Envía cada edición al Line_Edit_Module.
- **Line_Edit_Module**: Módulo `src/core/lines.ts` con la función pura `editLines`, que aplica una edición de Líneas (trazar, extender, cerrar en ciclo, acortar o borrar) y devuelve el estado nuevo y un Aviso opcional. En Modo_Partida el estado incluye los Buses.
- **Aviso**: Mensaje que el Line_Edit_Module devuelve junto con el estado nuevo cuando rechaza una edición de Líneas o cuando el efecto de la edición queda diferido. En Modo_Evaluación lo muestra el Line_Editor y en Modo_Partida lo muestra el HUD.
- **Map_Editor**: Pantalla `/editor` para diseñar mapas.
- **Editor_Reducer**: Función reductora pura que contiene la lógica de estado del Map_Editor.
- **HUD**: Interfaz visible durante la partida.
- **Pantallas_Finales**: Pantalla de victoria y pantalla de derrota.
- **Documento_Matematico**: Documento de 2 a 3 páginas con la formalización y las demostraciones.
- **Video**: Video de presentación del proyecto.
- **Mapa_Prueba**: Archivo `test-map.json` con unas 10 Estaciones, exactamente 3 de ellas en la Etapa 1, usado para no bloquear al Equipo mientras se diseña el mapa de Bogotá.
- **Mapa_Bogotá_v1**: Archivo `src/data/bogota.json` con 20 a 25 Estaciones.
- **Mapa_Bogotá**: Archivo `src/data/bogota.json` completo, con unas 50 Estaciones y unas 80 Avenidas.

## Requirements

### Requirement 1: Scaffold del proyecto (Task 1)

**User Story:** As a integrante del Equipo, I want un proyecto base React + TypeScript con pruebas, lint y rutas, so that los cuatro desarrollemos sobre la misma base desde el primer día.

#### Acceptance Criteria

1. THE Repositorio SHALL contener un proyecto Vite con plantilla react-ts cuyo script de build termine sin errores.
2. THE Repositorio SHALL incluir Vitest y fast-check configurados, con un script de npm que ejecute todas las pruebas una sola vez y termine.
3. THE Repositorio SHALL incluir ESLint configurado, con un script de npm que analice `src` sin errores.
4. THE Repositorio SHALL incluir un archivo `.gitignore` que excluya `PROPUESTA.pdf`, `Proyecto final_ la matemática como motor del juego.pdf`, `node_modules` y `dist`.
5. THE Game_App SHALL usar React Router con la ruta `/` para el juego y la ruta `/editor` para el Map_Editor.
6. THE Suite_de_Pruebas SHALL incluir una prueba de humo que renderice Game_App en la ruta `/` y en la ruta `/editor` sin lanzar errores.
7. THE Repositorio SHALL incluir la plantilla `.github/ISSUE_TEMPLATE/historia-usuario.md` para registrar HU.
8. THE Repositorio SHALL incluir la carpeta `docs/` con los archivos `reparto.md` y `uso-ia.md` y la subcarpeta `docs/evidencias/`.
9. WHEN el Equipo conecta el Repositorio a Vercel, THE Game_App SHALL quedar publicada en una URL pública de Vercel.

### Requirement 2: Organización del trabajo y flujo con el Asistente

**User Story:** As a integrante del Equipo, I want HU, tablero y evidencias organizados desde el inicio, so that el reparto de trabajo sea demostrable y el proyecto cumpla lo que exige el enunciado.

#### Acceptance Criteria

1. THE Equipo SHALL registrar cada HU como Issue de GitHub creado con la plantilla `historia-usuario.md`.
2. THE GitHub_Project SHALL contener las columnas Backlog, En progreso, En revisión y Hecho, y una tarjeta por cada HU del plan.
3. WHEN el Equipo finaliza una HU, THE Equipo SHALL abrir un Pull Request cuya descripción contenga "Closes #N", donde N es el número del Issue de la HU.
4. WHEN el Equipo cierra una HU, THE Equipo SHALL guardar la evidencia de su cumplimiento en `docs/evidencias/HU-XX/`, donde XX es el número de la HU.
5. THE Repositorio SHALL mantener `docs/reparto.md` con las tareas que realizó cada integrante del Equipo.
6. THE Repositorio SHALL mantener `docs/uso-ia.md` con la declaración de uso de IA que exige el enunciado.
7. WHEN la Task 1 finaliza, THE Asistente SHALL entregar a Sergio la lista de clics exactos para crear el GitHub_Project con las HU y para conectar Vercel al Repositorio, porque ambas acciones requieren el inicio de sesión de Sergio.
8. WHEN el Asistente termina una Task del plan, THE Asistente SHALL detenerse y esperar el visto bueno de Sergio antes de iniciar la Task siguiente.
9. THE Asistente SHALL conservar en `tasks.md` la numeración 1 a 17 y el orden de las Tasks del plan.

### Requirement 3: Hitos de entrega

**User Story:** As a integrante del Equipo, I want los hitos del AVANCE y de la ENTREGA FINAL definidos, so that sepamos qué debe estar listo en cada fecha.

#### Acceptance Criteria

1. THE Equipo SHALL completar las Tasks 1 a 10 antes del 7 de diciembre, fecha del AVANCE.
2. THE Equipo SHALL completar las Tasks 11 a 16 antes del 14 de diciembre, fecha de la ENTREGA FINAL.
3. WHERE el Equipo decide realizar la Task 17, THE Equipo SHALL realizarla sin retrasar la entrega de las Tasks 11 a 16.

### Requirement 4: Arquitectura y separación Core/UI

**User Story:** As a integrante del Equipo, I want la matemática separada de la interfaz, so that el Core se pruebe con Vitest sin navegador y cada parte se pueda repartir entre personas.

#### Acceptance Criteria

1. THE Core SHALL implementar toda la lógica del mapa, de Dijkstra, de los Pasajeros, del grafo H, de la evaluación, de la edición de Líneas y de la simulación en módulos TypeScript bajo `src/core`.
2. THE Core SHALL organizar sus módulos en `map.ts`, `dijkstra.ts`, `expanded.ts`, `passengers.ts`, `evaluate.ts`, `lines.ts` y `sim/step.ts`.
3. THE Suite_de_Pruebas SHALL ejecutar todas las pruebas del Core en un entorno de Node sin DOM.
4. THE UI SHALL implementar Board, Line_Editor, HUD y Pantallas_Finales con React y SVG bajo `src/ui`.
5. WHILE el Game_App está en Modo_Partida, THE UI SHALL invocar únicamente `step(state, dt)` desde cada callback de `requestAnimationFrame` para avanzar el estado de la partida.
6. THE Game_App SHALL ejecutarse completamente en el navegador, sin servidor propio ni base de datos.

### Requirement 5: Modelo del mapa y validación (Task 2)

**User Story:** As a diseñador del mapa, I want cargar un mapa desde JSON con pesos calculados y validación completa, so that los errores del mapa se detecten antes de jugar.

#### Acceptance Criteria

1. THE Map_Loader SHALL aceptar un MapData compuesto por estaciones `{id, x, y, type, stage}` y aristas `{u, v}`.
2. WHEN `loadMap` recibe un MapData válido, THE Map_Loader SHALL calcular el Peso de cada Avenida como la distancia euclídea entre las coordenadas de sus Estaciones extremas, redondeada al entero más cercano.
3. IF dos Estaciones comparten el mismo `id`, THEN THE Map_Loader SHALL rechazar el mapa con un mensaje que indique el `id` repetido.
4. IF una Avenida referencia un `id` que no corresponde a ninguna Estación, THEN THE Map_Loader SHALL rechazar el mapa con un mensaje que indique la Avenida y el `id` inexistente.
5. IF el Peso calculado de una Avenida es menor que 1, THEN THE Map_Loader SHALL rechazar el mapa con un mensaje que indique la Avenida afectada.
6. IF algún subgrafo G[V_k] no es conexo, THEN THE Map_Loader SHALL rechazar el mapa con un mensaje que indique la Etapa k desconectada.
7. IF V₁ contiene menos de 2 Tipos distintos, THEN THE Map_Loader SHALL rechazar el mapa con un mensaje que indique el incumplimiento.
8. IF la Etapa 1 no contiene exactamente 3 Estaciones, THEN THE Map_Loader SHALL rechazar el mapa con un mensaje que indique la cantidad de Estaciones encontradas en la Etapa 1 y que se exigen 3.
9. THE Map_Loader SHALL aceptar coordenadas x e y numéricas no enteras.
10. THE Repositorio SHALL incluir el Mapa_Prueba con unas 10 Estaciones, exactamente 3 de ellas en la Etapa 1, que supere la validación de `loadMap`.
11. THE Suite_de_Pruebas SHALL incluir una prueba por cada error de validación de los criterios 3 a 8, que verifique el mensaje producido, y una prueba de que `loadMap` acepta coordenadas no enteras.

### Requirement 6: Serialización del mapa a JSON

**User Story:** As a diseñador del mapa, I want exportar e importar mapas en JSON sin pérdida, so that un mapa creado en el editor se cargue idéntico en el juego.

#### Acceptance Criteria

1. THE Map_Serializer SHALL convertir un MapData en un JSON que contenga las estaciones y las aristas, sin los Pesos calculados.
2. IF el JSON recibido por `loadMap` no tiene la estructura de un MapData, THEN THE Map_Loader SHALL rechazar la entrada con un mensaje que indique el campo faltante o inválido.
3. FOR ALL MapData válidos, cargar con `loadMap` el JSON producido por el Map_Serializer SHALL producir un mapa equivalente al original (propiedad de ida y vuelta).
4. THE Suite_de_Pruebas SHALL verificar la propiedad del criterio 3 con fast-check sobre MapData generados aleatoriamente.

### Requirement 7: Algoritmo de Dijkstra (Task 3)

**User Story:** As a integrante del Equipo, I want un Dijkstra genérico con distancia a un tipo y reconstrucción de camino, so that el mismo algoritmo sirva para el óptimo S\* y para la red del jugador H.

#### Acceptance Criteria

1. THE Dijkstra_Module SHALL exponer `dijkstra(graph, source)` para cualquier grafo ponderado con pesos enteros no negativos y devolver la distancia mínima desde `source` a cada nodo.
2. THE Dijkstra_Module SHALL exponer `distToType` para calcular la distancia mínima desde un nodo origen hasta cualquier nodo de un conjunto dado de nodos destino.
3. THE Dijkstra_Module SHALL exponer `pathTo` para reconstruir un camino de peso mínimo desde el origen hasta un nodo destino.
4. IF un nodo destino no es alcanzable desde el origen, THEN THE Dijkstra_Module SHALL devolver distancia ∞ y un resultado de `pathTo` que indique que no existe camino.
5. THE Dijkstra_Module SHALL minimizar la suma de los pesos de las aristas del camino, no la cantidad de aristas.
6. THE Suite_de_Pruebas SHALL incluir pruebas con resultados calculados a mano, una prueba de nodo inalcanzable y una prueba en la que el nodo de un Tipo más cercano en distancia difiere del más cercano en saltos.

### Requirement 8: Generación de Pasajeros (Task 4)

**User Story:** As a integrante del Equipo, I want pasajeros aleatorios pero reproducibles por Semilla, so that la misma partida se pueda repetir y evaluar de forma justa.

#### Acceptance Criteria

1. THE Passenger_Generator SHALL exponer `mulberry32(seed)` como generador pseudoaleatorio determinista.
2. THE Passenger_Generator SHALL exponer `generatePassengers(seed, map, schedule)` que devuelve los Pasajeros con su instante de aparición, todos dentro del intervalo [0, T] de Tiempo_de_Juego, donde T es el Tiempo_de_Juego de evaluación indicado en `schedule`, con la precisión del criterio 9 para las Etapas menores que m.
3. THE Passenger_Generator SHALL producir listas de Pasajeros idénticas para la misma Semilla, el mismo mapa y el mismo `schedule`, con independencia de las Líneas del jugador y del estado de la partida.
4. THE Passenger_Generator SHALL generar, para cada Estación y a partir del instante en que esa Estación es Estación_Visible, instantes de aparición aleatorios derivados de `mulberry32` con la Tasa_de_Aparición de 1 Pasajero cada 20 s de Tiempo_de_Juego en media.
5. THE Passenger_Generator SHALL elegir la Estación de origen de cada Pasajero solo entre las Estaciones_Visibles en su instante de aparición.
6. THE Passenger_Generator SHALL elegir el Tipo θ de cada Pasajero solo entre los Tipos presentes en las Estaciones_Visibles en su instante de aparición.
7. THE Passenger_Generator SHALL elegir un Tipo θ distinto del Tipo τ(s) de la Estación de origen de cada Pasajero.
8. THE Passenger_Generator SHALL aplicar un `schedule` que fije la Etapa 1 con 3 Estaciones en el Tiempo_de_Juego 0 y que revele la Etapa j en el instante (j−1)·7 s de Tiempo_de_Juego.
9. WHEN `schedule` indica una Etapa de evaluación k menor que m, THE Passenger_Generator SHALL generar solo Pasajeros con instante de aparición mayor o igual que 0 y menor que T_k = k·7 s.
10. WHEN `schedule` indica la Etapa de evaluación k = m, THE Passenger_Generator SHALL generar Pasajeros con instante de aparición en [0, T_m], donde T_m es la Duración_de_Partida.
11. THE Passenger_Generator SHALL producir, para la misma Semilla y el mismo mapa, listas de Pasajeros que coinciden en todos los Pasajeros con instante de aparición menor que el menor de los dos instantes de evaluación T con que se generaron.
12. THE Suite_de_Pruebas SHALL incluir pruebas de determinismo por Semilla, de que P no cambia al cambiar las Líneas del jugador, de que nunca ocurre θ = τ(s), de que nunca se elige un Tipo oculto, de que P para una Etapa k < m solo contiene Pasajeros con instante menor que k·7 s y origen en V_k, de que P para k = m cubre el intervalo [0, 390 s] y de la coincidencia de prefijos del criterio 11.
13. THE Suite_de_Pruebas SHALL incluir una prueba de la Tasa_de_Aparición que, con al menos 100 Semillas generadas por fast-check y un `schedule` sintético lo bastante largo para contener un intervalo de duración D en el que las n Estaciones del mapa son Estaciones_Visibles y la cantidad esperada n · D / 20 es de al menos 2 000 Pasajeros por caso, verifique que la cantidad de Pasajeros generados en ese intervalo difiere de n · D / 20 en no más de un 10 %.

### Requirement 9: Grafo expandido H (Task 5)

**User Story:** As a integrante del Equipo, I want modelar la red del jugador como un grafo expandido con transbordos de costo 0, so that Dijkstra calcule la distancia real del pasajero sobre las Líneas trazadas.

#### Acceptance Criteria

1. THE Expanded_Graph_Builder SHALL exponer `buildExpanded(lines, G)` que construye H con un nodo (v, j) por cada Estación v de cada Línea L_j.
2. THE Expanded_Graph_Builder SHALL crear una arista de viaje (u, j)-(v, j) de peso w(uv) por cada par consecutivo u, v de la Línea L_j.
3. THE Expanded_Graph_Builder SHALL crear una arista de transbordo (v, j)-(v, l) de peso 0 por cada Estación v presente en dos Líneas distintas j y l.
4. WHERE una Línea es un ciclo, THE Expanded_Graph_Builder SHALL crear la arista de viaje que une la última Estación con la primera de esa Línea.
5. THE Expanded_Graph_Builder SHALL exponer `playerDistToType`, que reutiliza el Dijkstra_Module para calcular d_H(s, θ) como el mínimo sobre todos los nodos (s, j) de origen y todos los nodos (v, l) con v ∈ V_θ.
6. IF la Estación de origen no pertenece a ninguna Línea, THEN THE Expanded_Graph_Builder SHALL devolver d_H = ∞ para esa Estación.
7. THE Suite_de_Pruebas SHALL incluir pruebas de que un Transbordo es obligatorio cuando ninguna Línea une origen y destino, de que el Transbordo suma 0 a la distancia, de que una Estación sin Líneas da ∞ y de que una Línea en ciclo permite el camino más corto por el cierre.

### Requirement 10: Evaluación y estrellas (Task 6)

**User Story:** As a jugador, I want que mi red se compare contra el óptimo y se traduzca en estrellas, so that sepa qué tan buena es mi red según una medida matemática objetiva.

#### Acceptance Criteria

1. THE Evaluator SHALL exponer `evaluate(P, map, k, lines, thresholds)` que devuelve S\*, S_H, r, las Estrellas y los Caminos_Óptimos.
2. THE Evaluator SHALL calcular d\*_k(s, θ) de cada Pasajero con el Dijkstra_Module sobre G[V_k].
3. THE Evaluator SHALL calcular d_H(s, θ) de cada Pasajero con `playerDistToType` sobre H.
4. THE Evaluator SHALL calcular S\* y S_H como la suma de d\*_k y de d_H sobre todos los Pasajeros de P, entregados o no.
5. WHEN P no es vacío, THE Evaluator SHALL calcular r como S_H dividido por S\*.
6. THE Evaluator SHALL asignar las Estrellas con los Umbrales recibidos como parámetro, cuyos valores iniciales son r ≤ 1,10 para 3★, r ≤ 1,25 para 2★, r ≤ 1,50 para 1★ y 0★ para un r mayor.
7. WHEN r es igual a un Umbral, THE Evaluator SHALL asignar las Estrellas del Umbral cumplido.
8. IF algún d_H es ∞, THEN THE Evaluator SHALL asignar 0★.
9. IF P es vacío, THEN THE Evaluator SHALL devolver S\* = 0, S_H = 0, r = 1 y 3★ sin calcular la división S_H / S\*.
10. THE Evaluator SHALL devolver, para cada Pasajero de P, un Camino_Óptimo en G[V_k].
11. THE Evaluator SHALL calcular las Estrellas sin usar Entregados ni tiempos de espera.
12. THE Evaluator SHALL evaluar un P de hasta 4 000 Pasajeros y devolver el resultado completo que define el criterio 1.
13. THE Suite_de_Pruebas SHALL incluir pruebas de las fronteras de cada Umbral, de la asignación de 0★ cuando algún d_H es ∞, de que un P vacío da S\* = 0, S_H = 0, r = 1 y 3★, y de que S\* = 0 si y solo si P es vacío.
14. THE Suite_de_Pruebas SHALL incluir una prueba de `evaluate` con un P de 4 000 Pasajeros, como margen para los ajustes de la Task 14, sobre un mapa de unas 50 Estaciones y 12 Líneas, que verifique que el resultado incluye S\*, S_H, r, las Estrellas y un Camino_Óptimo por cada Pasajero.

> **Nota sobre P vacío:** cada Pasajero cumple θ ≠ τ(s), de modo que su Estación de origen no es de Tipo θ, y los Pesos son mayores o iguales que 1 (Requirement 5). Por tanto cada Pasajero aporta d\*_k ≥ 1, de donde S\* ≥ |P| y S\* = 0 si y solo si P = ∅. Solo en ese caso r = S_H / S\* no está definido, y el criterio 9 fija r = 1.

> **Nota para el diseño:** con la Tasa_de_Aparición inicial de 1 Pasajero cada 20 s y el revelado por Etapas, la cantidad esperada de P en una partida completa es de unos 600 Pasajeros en el Mapa_Bogotá y de unos 400 en el Mapa_Bogotá_v1, con una cota de 50 · 390 / 20 = 975 sin revelado. La prueba de estrés con 4 000 Pasajeros (criterios 12 y 14) se mantiene como margen por si la Task 14 sube la Tasa_de_Aparición. El Evaluator, y también el recálculo de rutas de los Pasajeros que esperan (Requirement 16), deben tratar esa cantidad en un tiempo razonable. El diseño debe decidir cómo evitar repetir cálculos de Dijkstra para Pasajeros con el mismo origen o el mismo Tipo. Este documento no fija un umbral de milisegundos; el umbral se fijará al medir sobre el Mapa_Bogotá.

### Requirement 11: Propiedades matemáticas verificadas en código (Task 6)

**User Story:** As a integrante del Equipo, I want que las tres demostraciones del documento tengan una verificación automática, so that el rigor matemático del proyecto esté respaldado por pruebas ejecutables.

#### Acceptance Criteria

1. THE Suite_de_Pruebas SHALL verificar con fast-check que, para cada mapa que supera `loadMap`, cada Etapa k y cada Pasajero generado en una Etapa menor o igual que k, d\*_k(s, θ) es finita (conexión por etapas).
2. THE Suite_de_Pruebas SHALL verificar con fast-check que, para Semillas, Etapas y conjuntos de Líneas válidos generados aleatoriamente, d\*_k(p) ≤ d_H(p) para cada Pasajero p, de donde S\* ≤ S_H y r ≥ 1 (cota inferior).
3. THE Suite_de_Pruebas SHALL verificar con fast-check que, para cualesquiera r₁ ≤ r₂, las Estrellas asignadas a r₁ son mayores o iguales que las asignadas a r₂ (monotonía).
4. THE Suite_de_Pruebas SHALL ejecutar al menos 100 casos generados por cada propiedad.

### Requirement 12: Tablero SVG (Task 7)

**User Story:** As a jugador, I want ver el mapa con formas por tipo, avenidas y líneas de colores, so that identifique de un vistazo qué estaciones existen y cómo está conectada mi red.

#### Acceptance Criteria

1. THE Board SHALL dibujar el mapa en SVG.
2. THE Board SHALL recibir la Etapa k como parámetro y dibujar solo las Estaciones de V_k y las Avenidas entre ellas.
3. THE Board SHALL dibujar cada Estación con la forma ●, ■, ▲, ★ o ◆ que corresponde a su Tipo, con una forma distinta por cada Tipo.
4. THE Board SHALL dibujar las Avenidas en gris claro.
5. THE Board SHALL dibujar cada Línea en un color distinto.
6. THE Suite_de_Pruebas SHALL incluir una prueba con RTL que verifique, para cada Etapa k del Mapa_Prueba, que el Board muestra exactamente las Estaciones de V_k.

### Requirement 13: Editor de mapas (Task 8)

**User Story:** As a diseñador del mapa, I want un editor visual con validación en vivo e importación y exportación, so that pueda construir el mapa de Bogotá sin editar JSON a mano.

#### Acceptance Criteria

1. WHEN el usuario hace clic en una posición vacía del lienzo, THE Map_Editor SHALL colocar una Estación nueva en el punto de la Cuadrícula más cercano a esa posición, de modo que x e y sean números enteros de Cuadritos.
2. WHEN el usuario arrastra una Estación, THE Map_Editor SHALL mover la Estación al punto de la Cuadrícula más cercano a la posición soltada, de modo que x e y sean números enteros de Cuadritos.
3. WHEN el usuario borra una Estación, THE Editor_Reducer SHALL eliminar la Estación y todas las Avenidas que la tienen como extremo.
4. WHEN el usuario selecciona una Estación, THE Map_Editor SHALL permitir elegir su Tipo entre los cinco Tipos y su Etapa.
5. WHEN el usuario une dos Estaciones, THE Map_Editor SHALL crear la Avenida entre ellas y calcular su Peso automáticamente.
6. WHEN el mapa cambia, THE Map_Editor SHALL ejecutar `loadMap` y mostrar los errores de validación, marcando la Etapa desconectada cuando G[V_k] no es conexo y mostrando el mensaje correspondiente cuando la Etapa 1 no tiene exactamente 3 Estaciones.
7. THE Map_Editor SHALL exportar el mapa a JSON y cargar un mapa desde un archivo JSON.
8. THE Editor_Reducer SHALL ser una función pura que recibe un estado y una acción y devuelve un estado nuevo sin efectos secundarios.
9. THE Map_Editor SHALL reutilizar el Board y `loadMap`.
10. WHILE el Map_Editor muestra la imagen de OpenStreetMap como fondo, THE Map_Editor SHALL mostrar la atribución de OpenStreetMap.
11. WHEN el usuario carga en el Game_App un JSON exportado por el Map_Editor, THE Game_App SHALL mostrar ese mapa en el Board.
12. THE Suite_de_Pruebas SHALL incluir pruebas del Editor_Reducer para cada acción, incluidas la de que borrar una Estación elimina sus Avenidas y la de que colocar o mover una Estación deja sus coordenadas x e y como números enteros, y una prueba de que el error de Etapa 1 sin exactamente 3 Estaciones aparece en vivo.
13. THE Equipo SHALL demostrar el editor creando un mapa de 5 Estaciones, con 3 de ellas en la Etapa 1, exportándolo y cargándolo en el juego.

### Requirement 14: Mapa de Bogotá v1 (Task 9)

**User Story:** As a integrante del Equipo, I want un primer mapa de Bogotá de 20 a 25 estaciones, so that el AVANCE se evalúe sobre un mapa real y no sobre el Mapa_Prueba.

#### Acceptance Criteria

1. THE Repositorio SHALL incluir `src/data/bogota.json` con el Mapa_Bogotá_v1 de 20 a 25 Estaciones.
2. THE Mapa_Bogotá_v1 SHALL ser diseñado por Sergio con el Map_Editor sobre la imagen de Bogotá.
3. THE Mapa_Bogotá_v1 SHALL asignar a mano los Tipos de las Estaciones de modo que los viajes entre Estaciones de Tipo distinto sean largos, por ejemplo portal ■, troncal ● y universidades ★.
4. THE Suite_de_Pruebas SHALL verificar que el Mapa_Bogotá_v1 supera `loadMap`.
5. THE Suite_de_Pruebas SHALL incluir una prueba de snapshot del Mapa_Bogotá_v1.

### Requirement 15: Editor de líneas y botón Evaluar (Task 10)

**User Story:** As a jugador, I want trazar mis líneas sobre las avenidas y pulsar Evaluar, so that vea cuántas estrellas obtiene mi red frente al óptimo.

#### Acceptance Criteria

1. WHEN el jugador selecciona una Estación visible y luego una Estación visible unida a ella por una Avenida, THE Line_Editor SHALL trazar o extender la Línea a lo largo de esa Avenida.
2. IF el jugador intenta unir dos Estaciones que no están unidas por una Avenida, THEN THE Line_Edit_Module SHALL rechazar la edición y devolver un Aviso que indique que las Líneas solo recorren Avenidas.
3. WHILE el Game_App está en Modo_Evaluación, WHEN el jugador borra una Línea, THE Line_Edit_Module SHALL eliminar esa Línea de la red de inmediato, sin Línea_en_Retirada ni Avisos de retirada.
4. WHEN el jugador acorta una Línea en camino desde una de sus Puntas, THE Line_Edit_Module SHALL quitar de la Línea la Avenida de esa Punta y la Estación de esa Punta, de modo que el Tramo_Eliminado es esa Avenida y n_j disminuye en 1.
5. IF el jugador intenta quitar un tramo que no empieza en una Punta de una Línea en camino, THEN THE Line_Edit_Module SHALL rechazar la edición y devolver un Aviso que indique que las Líneas solo se acortan desde una Punta y no se parten por el medio.
6. IF el jugador intenta acortar una Línea en camino con n_j = 2, THEN THE Line_Edit_Module SHALL rechazar la edición y devolver un Aviso que indique que debe borrar la Línea completa.
7. IF el jugador intenta crear una Línea cuando ya existen 12 Líneas, contadas las Líneas_en_Retirada, THEN THE Line_Edit_Module SHALL rechazar la edición y devolver un Aviso que indique el máximo de 12 Líneas.
8. WHEN el Game_App entra en Modo_Evaluación, THE Game_App SHALL mostrar en el Board la Etapa k = m.
9. WHILE el Game_App está en Modo_Evaluación, THE Game_App SHALL generar P con una Semilla fija y con los Pasajeros de la Etapa k mostrada por el Board: instantes de aparición en [0, T_k) si k < m y en [0, T_m] si k = m.
10. WHEN el jugador elige otra Etapa k para mostrar en el Board, THE Game_App SHALL regenerar P con la misma Semilla para esa Etapa k.
11. WHEN el jugador elige una Etapa k menor que la Etapa mostrada, THE Game_App SHALL eliminar de la red las Líneas que tienen alguna Estación fuera de V_k.
12. WHEN el jugador pulsa Evaluar, THE Game_App SHALL invocar `evaluate` con P, el mapa cargado, la Etapa k mostrada por el Board y las Líneas trazadas.
13. WHEN `evaluate` devuelve su resultado, THE Game_App SHALL mostrar las Estrellas, S\* y S_H, y dibujar los Caminos_Óptimos sobre el Board.
14. THE Equipo SHALL demostrar el AVANCE trazando una red sobre el Mapa_Bogotá_v1, evaluándola y mostrando las Estrellas frente al óptimo.
15. THE Line_Edit_Module SHALL aplicar cada edición de Líneas con una función pura que recibe el estado y la edición, devuelve el estado nuevo y un Aviso opcional y no modifica el estado recibido.
16. WHILE el Game_App está en Modo_Evaluación, WHEN el Line_Edit_Module devuelve un Aviso, THE Line_Editor SHALL mostrar el Aviso.
17. THE Suite_de_Pruebas SHALL incluir pruebas del Line_Edit_Module que verifiquen que acortar una Línea de 5 Estaciones deja una Línea de 4 Estaciones con la Avenida de la Punta como Tramo_Eliminado, que acortar desde una Estación que no es Punta se rechaza con Aviso, que acortar una Línea de 2 Estaciones se rechaza con Aviso, que acortar una Línea en ciclo se rechaza con Aviso, que en Modo_Evaluación borrar una Línea la elimina de inmediato y que la función no modifica el estado recibido, y pruebas de que en Modo_Evaluación k vale m por defecto y P cambia con k según T_k.

### Requirement 16: Motor de simulación (Task 11)

**User Story:** As a jugador, I want que los buses transporten pasajeros por mi red en tiempo real y que borrar una línea no deje pasajeros atrapados, so that vea cómo mi diseño funciona durante la partida.

#### Acceptance Criteria

1. THE Simulation_Engine SHALL exponer `step(state, dt)` como función pura que devuelve un estado nuevo sin modificar el estado recibido y sin efectos secundarios.
2. THE Simulation_Engine SHALL avanzar el Tiempo_de_Juego únicamente con el parámetro `dt`.
3. WHILE queden Etapas sin revelar, WHEN transcurren 7 s de Tiempo_de_Juego desde la última revelación, THE Simulation_Engine SHALL revelar la Etapa siguiente, de modo que la Etapa j se revela en el instante (j−1)·7 s.
4. WHEN el Tiempo_de_Juego alcanza el instante de aparición de un Pasajero de P, THE Simulation_Engine SHALL colocar a ese Pasajero en su Estación de origen.
5. WHERE la Línea es un camino, THE Simulation_Engine SHALL crear el i-ésimo Bus activo de la Línea en la primera Estación de L_j si i es impar y en la última Estación de L_j si i es par, con Sentido_de_Marcha hacia la otra Punta.
6. WHERE la Línea es un ciclo, THE Simulation_Engine SHALL crear cada Bus de la Línea, incluidos los Buses adicionales, en la primera Estación de L_j, con el Sentido_de_Marcha del orden de L_j.
7. WHEN el jugador traza una Línea o cambia el número n_j de Estaciones de una Línea, THE Simulation_Engine SHALL fijar en 1 + ⌊n_j/5⌋ la cantidad de Buses activos de esa Línea a partir de la siguiente llamada a `step` (n_j = 4 da 1 Bus, n_j = 5 da 2 Buses y n_j = 12 da 3 Buses).
8. WHEN el cambio de n_j reduce la cantidad de Buses activos de una Línea, THE Simulation_Engine SHALL pasar a Bus_en_Retirada los Buses sobrantes, empezando por el creado más recientemente.
9. WHILE el Game_App está en Modo_Partida, THE Board SHALL dibujar cada Bus con el color de su Línea.
10. THE Simulation_Engine SHALL mover cada Bus activo a lo largo de su Línea a la Velocidad_Bus, de modo que el Bus recorre una Avenida de Peso w en w / Velocidad_Bus s de Tiempo_de_Juego (w s con el valor inicial de 1 Cuadrito por segundo).
11. WHERE la Línea es un camino, WHEN un Bus activo llega a una Punta, THE Simulation_Engine SHALL invertir el Sentido_de_Marcha del Bus.
12. WHERE la Línea es un ciclo, THE Simulation_Engine SHALL mover cada Bus activo siempre en su Sentido_de_Marcha, sin invertirlo, y recorrer la Avenida que une la última Estación de L_j con la primera.
13. WHEN el jugador cierra en ciclo una Línea en camino, THE Simulation_Engine SHALL conservar el Sentido_de_Marcha de cada Bus de esa Línea, de modo que el Bus deja de invertirlo en las Estaciones que eran Puntas.
14. WHEN un Pasajero espera en una Estación, THE Simulation_Engine SHALL calcular su Ruta hacia el Tipo θ con Dijkstra sobre H.
15. WHEN el jugador traza, extiende, cierra en ciclo, acorta o borra una Línea, THE Simulation_Engine SHALL reconstruir H con las Líneas vigentes, sin las Líneas_en_Retirada ni las Avenidas del Tramo_Eliminado, a partir de ese instante.
16. WHEN se reconstruye H, THE Simulation_Engine SHALL recalcular las Rutas de los Pasajeros que esperan.
17. WHILE el Game_App está en Modo_Partida, WHEN el jugador borra una Línea, THE Simulation_Engine SHALL convertir esa Línea en Línea_en_Retirada y pasar a Bus_en_Retirada todos sus Buses.
18. WHILE el Game_App está en Modo_Partida, THE Board SHALL dibujar cada Línea_en_Retirada con trazo punteado.
19. WHILE el Game_App está en Modo_Partida, WHEN el jugador borra una Línea que tiene algún Bus circulando por una Avenida, THE Line_Edit_Module SHALL devolver el Aviso "La línea se eliminará cuando sus buses lleguen a la siguiente estación".
20. WHILE el Game_App está en Modo_Partida, IF el jugador intenta acortar una Línea y algún Bus de esa Línea, activo o en retirada, circula por la Avenida que se quitaría o se encuentra en una de sus dos Estaciones extremas, THEN THE Line_Edit_Module SHALL rechazar la edición y devolver el Aviso "No se puede acortar ahora: hay un bus en ese tramo. Inténtalo en unos segundos".
21. IF el jugador intenta extender, acortar o cerrar en ciclo una Línea_en_Retirada, THEN THE Line_Edit_Module SHALL rechazar la edición y devolver el Aviso "Esta línea se está retirando", con prioridad sobre cualquier otro Aviso de esa edición.
22. IF el jugador intenta crear una Línea cuando existen 12 Líneas y al menos una de ellas es Línea_en_Retirada, THEN THE Line_Edit_Module SHALL rechazar la edición y devolver un Aviso que indique el máximo de 12 Líneas y que el cupo se libera cuando los Buses de la Línea_en_Retirada lleguen a la siguiente Estación.
23. WHILE un Bus es Bus_en_Retirada, THE Simulation_Engine SHALL mover el Bus hasta su Estación_de_Descenso.
24. WHILE un Bus es Bus_en_Retirada, THE Simulation_Engine SHALL mantener sin cambios, hasta que el Bus llegue a su Estación_de_Descenso, el conjunto de Pasajeros a bordo de ese Bus.
25. WHEN un Bus_en_Retirada llega a su Estación_de_Descenso, THE Simulation_Engine SHALL bajar en esa Estación a cada Pasajero a bordo cuyo Tipo θ es distinto del Tipo de esa Estación y dejarlo esperando (Descenso_Forzado).
26. WHEN ocurre un Descenso_Forzado, THE Simulation_Engine SHALL recalcular la Ruta del Pasajero con Dijkstra sobre el H vigente.
27. WHEN un Bus_en_Retirada llega a su Estación_de_Descenso, THE Simulation_Engine SHALL eliminar el Bus después de bajar a todos sus Pasajeros.
28. WHEN una Línea_en_Retirada se queda sin Buses, THE Simulation_Engine SHALL eliminar la Línea y dejar libres su color y su cupo dentro del máximo de 12 Líneas.
29. WHEN el jugador borra una Línea en el instante t de Tiempo_de_Juego, THE Simulation_Engine SHALL eliminar todos los Buses de esa Línea a más tardar en el instante t + W / Velocidad_Bus, donde W es el mayor Peso de las Avenidas de esa Línea (t + W s con la Velocidad_Bus inicial).
30. THE Simulation_Engine SHALL mantener cada Pasajero a bordo asignado a un Bus que existe en el estado de la partida.
31. THE Simulation_Engine SHALL mantener sin cambio el contador de Entregados en cada Descenso_Forzado y en cada bajada de un Pasajero que queda esperando.
32. WHEN un Bus activo llega a una Estación, THE Simulation_Engine SHALL procesar en ese instante, sin consumir Tiempo_de_Juego y en este orden, la entrega de los Pasajeros a bordo cuyo Tipo θ es el de la Estación, la bajada de los Pasajeros a bordo cuya Ruta indica un Transbordo en esa Estación o no existe y el abordaje de los Pasajeros que esperan en la Estación, de modo que un Pasajero que baja en esa llegada no sube al mismo Bus en esa llegada.
33. WHEN un Bus, activo o en retirada, llega a una Estación del Tipo θ de un Pasajero a bordo, THE Simulation_Engine SHALL eliminar al Pasajero e incrementar en 1 el contador de Entregados.
34. WHEN un Bus activo de la Línea j llega a una Estación v, THE Simulation_Engine SHALL recalcular, con Dijkstra sobre el H vigente desde el nodo (v, j), la Ruta de cada Pasajero a bordo de ese Bus que no fue entregado.
35. WHEN un Bus activo de la Línea j llega a una Estación v y la Ruta recalculada de un Pasajero a bordo indica un Transbordo en v, de modo que deja de usar la Línea j, THE Simulation_Engine SHALL bajar al Pasajero en v y dejarlo esperando.
36. WHILE la Ruta vigente de un Pasajero a bordo de un Bus activo de la Línea j sigue usando la Línea j, THE Simulation_Engine SHALL mantener al Pasajero a bordo de ese Bus, aunque la Ruta recorra la Línea j en el sentido contrario al Sentido_de_Marcha del Bus.
37. IF no existe Ruta en H desde el nodo (v, j) hasta el Tipo θ de un Pasajero a bordo de un Bus activo que llega a la Estación v, THEN THE Simulation_Engine SHALL bajar al Pasajero en esa Estación y dejarlo esperando.
38. WHERE la Línea es un camino, WHEN un Bus activo de esa Línea llega a una Estación, THE Simulation_Engine SHALL subir al Bus a cada Pasajero que espera en esa Estación, cuya Ruta sigue por la Línea del Bus y cuya siguiente Estación de la Ruta es la Siguiente_Parada del Bus, sin límite de capacidad.
39. WHERE la Línea es un ciclo, WHEN un Bus activo de esa Línea llega a una Estación, THE Simulation_Engine SHALL subir al Bus a cada Pasajero que espera en esa Estación y cuya Ruta sigue por la Línea del Bus, en cualquiera de los dos sentidos, sin límite de capacidad.
40. THE Simulation_Engine SHALL mantener a cada Pasajero en la partida hasta que llegue a una Estación de su Tipo θ.
41. IF no existe Ruta en H desde la Estación de un Pasajero hasta su Tipo θ, THEN THE Simulation_Engine SHALL mantener al Pasajero esperando en su Estación.
42. THE Simulation_Engine SHALL producir el mismo estado final para la misma Semilla, las mismas Líneas, la misma secuencia de valores de `dt` y la misma secuencia de ediciones de Líneas en los mismos instantes de Tiempo_de_Juego.
43. THE Suite_de_Pruebas SHALL incluir pruebas con `dt` fijos que verifiquen el revelado a tiempo, la entrega, el descenso en la Estación correcta al hacer Transbordo y el conteo de Entregados.
44. THE Suite_de_Pruebas SHALL incluir pruebas de Buses que verifiquen que Líneas de 4, 5 y 12 Estaciones tienen 1, 2 y 3 Buses activos, que en una Línea en camino el 1.º, el 2.º y el 3.er Bus salen de la primera Estación, de la última y de la primera, que en una Línea en ciclo todos los Buses salen de la primera Estación, que los Buses de una Línea comparten el color de esa Línea, que extender una Línea de 4 a 5 Estaciones sube de 1 a 2 los Buses activos y que acortar una Línea de 5 a 4 Estaciones pasa un Bus a Bus_en_Retirada.
45. THE Suite_de_Pruebas SHALL incluir pruebas con `dt` fijos que verifiquen el Descenso_Forzado en la siguiente Estación del trayecto del Bus, la entrega con incremento de Entregados cuando esa Estación es del Tipo θ del Pasajero, el contador de Entregados sin cambio en las bajadas sin entrega, que tras borrar una Línea en el instante t ningún estado con Tiempo_de_Juego mayor o igual que t + W / Velocidad_Bus contiene Buses de esa Línea y que ningún Pasajero queda a bordo de un Bus eliminado.
46. THE Suite_de_Pruebas SHALL incluir pruebas del Line_Edit_Module en Modo_Partida que verifiquen el Aviso al borrar una Línea con Buses en tránsito, el rechazo con Aviso de acortar con un Bus en la Avenida que se quitaría, el rechazo con el Aviso "Esta línea se está retirando" al extender, acortar o cerrar en ciclo una Línea_en_Retirada, el rechazo con Aviso de crear una Línea cuando hay 12 contadas las Líneas_en_Retirada y que la Línea_en_Retirada libera su cupo y su color al eliminarse su último Bus.
47. THE Suite_de_Pruebas SHALL incluir pruebas con `dt` fijos que verifiquen que un Bus recorre una Avenida de Peso w en w s con la Velocidad_Bus inicial, que un Bus de una Línea en camino invierte el sentido en cada Punta, que un Bus de una Línea en ciclo conserva el sentido, que al cerrar en ciclo una Línea cada Bus conserva su Sentido_de_Marcha, que en una Línea en camino un Pasajero sube al primer Bus cuya Siguiente_Parada es la siguiente Estación de su Ruta y no sube a un Bus con otra Siguiente_Parada, que un Pasajero a bordo recalcula su Ruta al llegar el Bus a cada Estación, que un Pasajero a bordo sigue en el Bus mientras su Ruta use la Línea del Bus y que un Pasajero a bordo sin Ruta baja y espera.
48. THE Suite_de_Pruebas SHALL incluir una prueba con `dt` fijos en la que, en una Línea en ciclo de 4 Estaciones con 1 Bus, un Pasajero cuya Ruta recorre el ciclo en el sentido contrario al Sentido_de_Marcha del Bus sube al Bus y llega a una Estación de su Tipo θ.
49. THE Suite_de_Pruebas SHALL verificar con fast-check, en al menos 100 casos generados con secuencias aleatorias de ediciones de Líneas y de valores de `dt`, que ningún Pasajero queda a bordo de un Bus que no existe en el estado.

> **Nota sobre las Rutas en ciclos:** H no es dirigido, pero los Buses de un ciclo van en un solo sentido. Si el Pasajero bajara cuando su Ruta va en sentido contrario al del Bus, una Ruta que recorre el ciclo hacia atrás nunca encontraría Bus y el Pasajero quedaría bloqueado. Por eso sube a cualquier Bus del ciclo y sigue a bordo mientras su Ruta use esa Línea (criterios 36 y 39). Como el ciclo pasa por todas sus Estaciones, el Bus llega a la Estación donde la Ruta indica Transbordo o a una Estación de su Tipo. La puntuación no cambia, porque el Evaluator usa d_H y no el tiempo de viaje.

### Requirement 17: Espera, derrota y victoria (Task 12)

**User Story:** As a jugador, I want que la partida termine si un pasajero espera demasiado, so that el juego tenga presión y una condición de derrota clara.

#### Acceptance Criteria

1. WHILE un Pasajero espera en una Estación, THE Simulation_Engine SHALL incrementar ω(p) en `dt` en cada llamada a `step`.
2. WHILE un Pasajero viaja a bordo de un Bus, activo o en retirada, THE Simulation_Engine SHALL mantener ω(p) sin cambio.
3. WHEN un Pasajero baja de un Bus en una Estación y queda esperando, por Transbordo, por falta de Ruta o por Descenso_Forzado, THE Simulation_Engine SHALL reiniciar ω(p) a 0.
4. IF ω(p) de algún Pasajero supera 60 s, THEN THE Simulation_Engine SHALL declarar la derrota.
5. WHEN la derrota se declara, THE Simulation_Engine SHALL dejar de avanzar el estado de la partida.
6. WHEN el Tiempo_de_Juego alcanza la Duración_de_Partida sin derrota, THE Simulation_Engine SHALL declarar la victoria.
7. THE Evaluator SHALL devolver el mismo resultado para los mismos valores de P, mapa, k y Líneas, con o sin simulación previa.
8. THE Suite_de_Pruebas SHALL incluir pruebas de que 61 s de espera producen derrota, de que ω(p) = 60 s no produce derrota, de que ω(p) no avanza a bordo, incluido un Bus_en_Retirada, de que el Transbordo reinicia ω(p), de que el Descenso_Forzado reinicia ω(p) a 0 y de que la puntuación es idéntica con y sin simulación.

### Requirement 18: HUD y pantallas finales (Task 13)

**User Story:** As a jugador, I want ver el estado de mi partida sin conocer la nota hasta el final, so that diseñe mi red con intuición y descubra mi resultado al terminar.

#### Acceptance Criteria

1. WHILE el Game_App está en Modo_Partida, THE HUD SHALL mostrar el reloj de Tiempo_de_Juego, la cantidad de Líneas restantes, que cuenta como usadas las Líneas_en_Retirada, y los contadores de espera de los Pasajeros.
2. WHILE el Game_App está en Modo_Partida, THE Game_App SHALL omitir S\*, S_H, r y las Estrellas en todas las vistas.
3. WHEN la Simulation_Engine declara la victoria o la derrota en el instante t, THE Game_App SHALL invocar `evaluate` una única vez para esa partida, con k igual a la Etapa vigente en t y P igual a los Pasajeros generados en [0, t].
4. WHEN se declara la victoria, THE Pantallas_Finales SHALL mostrar las Estrellas, S\*, S_H, r y los Entregados.
5. WHEN se declara la derrota, THE Pantallas_Finales SHALL mostrar 0★ sin importar el valor de r, los Caminos_Óptimos sobre G[V_k] de las Estaciones reveladas en ese momento, S_H frente a S\* y los Entregados.
6. THE Pantallas_Finales SHALL presentar los Entregados como un dato informativo separado de las Estrellas.
7. THE Pantallas_Finales SHALL ofrecer un botón para jugar de nuevo con la misma Semilla y un botón para jugar con otra Semilla.
8. WHEN el jugador pulsa el botón de la misma Semilla, THE Game_App SHALL iniciar una partida con la misma Semilla, de modo que los Pasajeros generados coinciden con los de la partida anterior en todos los instantes de Tiempo_de_Juego que ambas partidas alcanzan.
9. WHILE el Game_App está en Modo_Partida, WHEN el Line_Edit_Module devuelve un Aviso, THE HUD SHALL mostrar el Aviso.

### Requirement 19: Mapa de Bogotá completo y balance (Task 14)

**User Story:** As a jugador, I want el mapa completo de Bogotá con una dificultad equilibrada, so that la partida de unos 6,5 minutos sea desafiante y justa.

#### Acceptance Criteria

1. THE Repositorio SHALL incluir `src/data/bogota.json` con el Mapa_Bogotá de unas 50 Estaciones y unas 80 Avenidas.
2. THE Mapa_Bogotá SHALL tener los Tipos de las Estaciones asignados a mano de modo que los viajes entre Estaciones de Tipo distinto sean largos.
3. THE Suite_de_Pruebas SHALL verificar que `loadMap` acepta el Mapa_Bogotá y que G[V_k] es conexo en todas las Etapas k de 1 a m, y que (m − 1) · 7 s es menor o igual que la Duración_de_Partida, de modo que todas las Etapas se revelan durante una partida completa.
4. THE Equipo SHALL ajustar los Umbrales de Estrellas, la Velocidad_Bus (valor inicial de 1 Cuadrito por segundo) y la Tasa_de_Aparición (valor inicial de 1 Pasajero cada 20 s por Estación_Visible) jugando partidas con la Duración_de_Partida de 390 s.
5. WHEN el Equipo termina el ajuste, THE Equipo SHALL registrar en `docs/` los valores finales de los Umbrales, de la Velocidad_Bus y de la Tasa_de_Aparición.

### Requirement 20: Documento matemático (Task 15)

**User Story:** As a integrante del Equipo, I want un documento breve con la formalización y las demostraciones, so that se evalúen el modelado y el rigor matemático del proyecto.

#### Acceptance Criteria

1. THE Documento_Matematico SHALL tener una extensión de 2 a 3 páginas.
2. THE Documento_Matematico SHALL definir G, V, E, w, τ, V_θ, V_k, las Líneas, H, el Pasajero, d\*_k, d_H, S\*, S_H y r.
3. THE Documento_Matematico SHALL expresar las reglas del juego como propiedades del modelo.
4. THE Documento_Matematico SHALL incluir tres demostraciones: la conexión por Etapas (G[V_k] conexo implica d\*_k(p) < ∞), la cota inferior (la proyección π(v, j) = v convierte cada camino de H en un paseo de G[V_k] del mismo peso, de donde d\*_k(p) ≤ d_H(p), S\* ≤ S_H y r ≥ 1) y la monotonía (las Estrellas no crecen cuando r crece).
5. THE Documento_Matematico SHALL declarar las limitaciones del modelo: no hay capacidad de buses, S\* supone Líneas ilimitadas y puede no alcanzarse con 12, el tiempo de espera no entra en la nota, y hallar la mejor distribución de Líneas es NP-difícil.
6. THE Documento_Matematico SHALL explicar que, por la dificultad NP-difícil de la mejor distribución de Líneas, la pantalla de derrota muestra los Caminos_Óptimos por Pasajero y no una red óptima.
7. THE Documento_Matematico SHALL incluir una tabla que relacione cada definición con el archivo del Core que la implementa.
8. THE Documento_Matematico SHALL incluir la declaración de uso de IA.
9. THE Documento_Matematico SHALL citar como referencias a Johnsonbaugh y a Levin.
10. THE Documento_Matematico SHALL justificar que, como cada Pasajero cumple θ ≠ τ(s) y los Pesos son mayores o iguales que 1, S\* = 0 si y solo si P = ∅, y que con P = ∅ se define r = 1 y se asignan 3★.

### Requirement 21: Video y cierre del proyecto (Task 16)

**User Story:** As a integrante del Equipo, I want un video con la participación de los cuatro y un repositorio cerrado con evidencias, so that la entrega final cumpla la rúbrica de video y de organización.

#### Acceptance Criteria

1. THE Video SHALL durar entre 3 y 4 minutos.
2. THE Video SHALL asignar los tramos de exposición así: Kevin de 0:00 a 0:30, Mariana de 0:30 a 1:30, Sergio de 1:30 a 2:30, Cristian de 2:30 a 3:30 y todo el Equipo de 3:30 a 4:00.
3. THE Repositorio SHALL incluir un `README.md` con los enlaces a la URL de Vercel, al Video y al Documento_Matematico.
4. THE Repositorio SHALL incluir `docs/reparto.md` completo, con las tareas de los cuatro integrantes.
5. THE GitHub_Project SHALL mostrar todas las HU cerradas, cada una con su evidencia en `docs/evidencias/HU-XX/`.

### Requirement 22: Red real de TransMilenio como referencia (Task 17, opcional)

**User Story:** As a jugador, I want comparar mi red con la red real de TransMilenio, so that vea si mi diseño supera al sistema real con la misma Semilla.

#### Acceptance Criteria

1. WHERE la Task 17 está implementada, THE Game_App SHALL incluir la red real de TransMilenio como un conjunto de Líneas de referencia sobre el Mapa_Bogotá.
2. WHERE la Task 17 está implementada, THE Game_App SHALL evaluar la red de referencia con `evaluate`, usando la misma Semilla, el mismo P y la misma Etapa k que la red del jugador.
3. WHERE la Task 17 está implementada, THE Game_App SHALL mostrar las Estrellas de la red de referencia junto a las del jugador, con el formato "TransMilenio real: 2★, tú: 3★".

## Decisiones, supuestos y puntos abiertos

### Decisiones confirmadas por Sergio

- Fórmula de Buses: 1 + ⌊n_j/5⌋ (n_j = 4 da 1 Bus, n_j = 5 da 2 Buses y n_j = 12 da 3 Buses). Es la única fórmula sencilla que cumple los ejemplos de 5 y de 12 Estaciones.
- Velocidad de los Buses: 1 Cuadrito por segundo de Tiempo_de_Juego, igual que en Mini Metro (Velocidad_Bus). Como el Peso es la distancia euclídea en Cuadritos redondeada, recorrer una Avenida de Peso w tarda w s. La Task 14 puede ajustar el valor jugando, pero el valor inicial es 1. El Map_Editor ajusta las Estaciones a la Cuadrícula de Cuadritos enteros y `loadMap` no cambia por esto (acepta coordenadas no enteras).
- Densidad de Pasajeros: Sergio pidió bajarla. La Tasa_de_Aparición inicial es de 1 Pasajero cada 20 s por Estación_Visible (antes 5 s), lo que da en media unos 600 Pasajeros por partida en el Mapa_Bogotá y unos 400 en el Mapa_Bogotá_v1. La prueba de estrés del Evaluator con 4 000 Pasajeros se mantiene como margen.
- Borrado y acortamiento en Modo_Partida: Sergio pidió simplificarlos y que salga un aviso cuando una edición no se pueda hacer. Borrar una Línea siempre es posible: sale de H de inmediato, se dibuja punteada como Línea_en_Retirada y desaparece cuando su último Bus llega a la siguiente Estación y baja a sus Pasajeros. Acortar con un Bus en el tramo que se quitaría, editar una Línea_en_Retirada o crear una Línea con el cupo de 12 lleno se rechazan con un Aviso. Los Avisos los calcula el Line_Edit_Module y los muestra el HUD. En Modo_Evaluación no hay Buses: borrar y acortar son inmediatos y no hay Avisos de retirada (Requirement 15, criterios 3, 15 y 16; Requirement 16, criterios 17 a 22 y 27 a 29; Requirement 18, criterio 9).
- Para el resto de los puntos que estaban abiertos, Sergio delegó la decisión ("hazlos por intuición"). Se recogen como supuestos en la sección siguiente y Sergio puede cambiar cualquiera de ellos.

### Supuestos tomados por intuición

Reglas de Pasajeros, Buses y borrado de Líneas:

- Pasajeros: la Tasa_de_Aparición es una media de 1 Pasajero cada 20 s por Estación_Visible. La distribución exacta de los instantes (por ejemplo, exponencial con media de 20 s) la fija el diseño.
- Borrado: los Buses de una Línea eliminada terminan la Avenida en la que van, bajan a sus Pasajeros en la Estación_de_Descenso y desaparecen. El Descenso_Forzado nunca incrementa Entregados. Si la Estación_de_Descenso es del Tipo θ de un Pasajero, aplica la entrega normal (Requirement 16, criterio 33), porque ese Pasajero llegó a su destino.
- Sin caso imposible: se quitó la bajada en la Estación más cercana a la posición del Bus, prevista para un Bus_en_Retirada que no pudiera llegar a su Estación_de_Descenso. Como V_k solo crece y E es fijo, la Avenida que recorre un Bus y la Estación en la que termina siempre existen, así que esa regla sería código muerto. En su lugar, el Requirement 16 (criterio 29) exige que los Buses de una Línea borrada desaparezcan en a lo sumo W / Velocidad_Bus s, con W el mayor Peso de sus Avenidas.

Movimiento de los Buses:

- Dirección: en una Línea en camino los Buses van de ida y vuelta y rebotan en las Puntas. En una Línea en ciclo cada Bus va siempre en un mismo sentido: los Buses nuevos, en el del orden de L_j; si el jugador cierra el ciclo en plena partida, cada Bus conserva el sentido que traía y deja de rebotar (Requirement 16, criterios 12 y 13).
- Salida: en una Línea en camino los Buses salen alternando Puntas (1.º de la primera Estación, 2.º de la última, 3.º de la primera, y así). En un ciclo todos salen de la primera Estación. "Primera" y "última" se toman según el orden de las Estaciones en L_j. El i-ésimo Bus es el i-ésimo en orden de creación, de modo que, si se retira el más reciente, el siguiente que se cree ocupa de nuevo ese lugar.
- Sin detención: los Buses no se detienen en las Estaciones. Los descensos y los abordajes ocurren en el instante de llegada y no consumen Tiempo_de_Juego.
- Un Bus que se está moviendo cuando el jugador extiende su Línea sigue su curso. Al llegar a la nueva Punta invierte el sentido.

Abordaje y rutas:

- Sin capacidad: los Buses no tienen límite de Pasajeros, que es una limitación ya declarada del modelo (Requirement 20, criterio 5).
- Abordaje: en una Línea en camino, un Pasajero que espera sube al primer Bus de la Línea de su Ruta cuya Siguiente_Parada es la siguiente Estación de su Ruta sobre H. En una Línea en ciclo sube al primer Bus de esa Línea que llega, en cualquier sentido, porque el ciclo pasa por todas sus Estaciones (Requirement 16, criterios 38 y 39).
- Pasajeros a bordo: al llegar el Bus a cada Estación, el Pasajero recalcula su Ruta sobre el H vigente. Sigue a bordo mientras la Ruta use la Línea del Bus, aunque la recorra en sentido contrario al del Bus, y baja solo donde la Ruta indica un Transbordo, en una Estación de su Tipo o cuando ya no existe Ruta (Requirement 16, criterios 33 a 37). Se quitó la bajada por sentido contrario: con H no dirigido y Buses de un solo sentido en los ciclos, una Ruta que recorre un ciclo hacia atrás nunca encontraría Bus. La puntuación no cambia, porque usa d_H y no el tiempo de viaje. Para los Buses_en_Retirada no se recalcula, porque solo llegan a su Estación_de_Descenso.
- Cuando el Pasajero baja y queda esperando, ω(p) se reinicia a 0 en todos los casos (Requirement 17, criterio 3).

Evaluación y mapa:

- P vacío: S\* = 0 si y solo si P = ∅, y en ese caso `evaluate` devuelve S_H = 0, r = 1 y 3★ (Requirement 10, criterio 9 y nota).
- Etapa 1: `loadMap` exige exactamente 3 Estaciones en la Etapa 1 y el Map_Editor muestra ese error en vivo (Requirement 5, criterio 8, y Requirement 13, criterio 6).
- Modo_Evaluación: k es la Etapa mostrada por el Board, m por defecto. P contiene los Pasajeros generados en [0, T_k), con T_k = k·7 s para k < m, y en [0, T_m] con T_m = Duración_de_Partida para k = m. Con la regla "la Etapa j se revela en (j−1)·7 s", T_k es el instante en que se revelaría la Etapa k+1. El intervalo es semiabierto para k < m porque en el instante T_k la Estación de la Etapa k+1 ya sería visible.
- Modo_Partida: una derrota en el instante t usa la Etapa vigente en t y los Pasajeros generados en [0, t]. Para que ese P sea un prefijo del P de una partida completa, el generador cumple la coincidencia de prefijos (Requirement 8, criterio 11).
- Selector de Etapa: se supone que el jugador puede elegir otra Etapa k en Modo_Evaluación, lo que regenera P y elimina las Líneas con Estaciones fuera de V_k (Requirement 15, criterios 10 y 11). Si Sergio prefiere dejar k fija en m, basta quitar esos dos criterios.
- Número de Etapas: con la regla (j−1)·7 s, todas las Etapas se revelan en 390 s solo si m ≤ 56. El Mapa_Bogotá debe cumplirlo (Requirement 19, criterio 3).

Editor de líneas:

- Borrado parcial: además de borrar la Línea completa, el Line_Edit_Module permite acortar una Línea en camino quitando la Avenida y la Estación de una Punta. No se permite partir una Línea por el medio, acortar una Línea de 2 Estaciones ni acortar una Línea en ciclo (Requirement 15, criterios 4 a 6). En Modo_Partida el acortamiento también se rechaza mientras haya un Bus de la Línea en la Avenida que se quitaría, de modo que ningún Bus queda en un tramo eliminado (Requirement 16, criterio 20). Este criterio es un agregado pequeño a la Task 10 que Sergio puede quitar. Si lo quita, los criterios del motor sobre el acortamiento (Requirement 16, criterios 15 y 20) quedan como previsión.

### Puntos abiertos

- Balance de la partida (Task 14): con hasta 50 Pasajeros nuevos cada 20 s en todo el mapa (unos 600 por partida), un límite de espera de 60 s, Buses sin capacidad y una Velocidad_Bus de 1 Cuadrito por segundo, el equilibrio de la partida no se ha comprobado. La Task 14 debe jugar partidas y ajustar la Tasa_de_Aparición, la Velocidad_Bus y los Umbrales. Este documento fija solo los valores iniciales.
- Cierre de ciclos: el Requirement 15 no dice cómo cierra el jugador una Línea en ciclo (unir la última Estación con la primera) ni si puede abrirla de nuevo. Hay que decidirlo al diseñar la Task 10. El efecto de cerrar un ciclo en Modo_Partida sí está fijado: cada Bus conserva su Sentido_de_Marcha (Requirement 16, criterio 13).
- Desempate de Rutas: cuando hay varias Rutas de igual peso, el diseño debe fijar una regla de desempate determinista. Hace falta para que el abordaje, la bajada y el criterio 42 del Requirement 16 (mismo estado final) den el mismo resultado. Conviene que, ante un empate, la Ruta de un Pasajero a bordo prefiera seguir en la Línea del Bus, para que no baje por un Transbordo de costo 0 y vuelva a subir a la misma Línea.
- Distribución de los instantes de aparición de los Pasajeros: la fija el diseño (ver el supuesto de Pasajeros).

## Trazabilidad con el plan de tareas

| Requirement | Task del plan |
| --- | --- |
| 1 | Task 1 |
| 2 | Task 1 y Task 16 |
| 3 | Todas (hitos de 7 y 14 de diciembre) |
| 4 | Tasks 1 a 13 (arquitectura transversal) |
| 5 | Task 2 |
| 6 | Task 2 y Task 8 |
| 7 | Task 3 |
| 8 | Task 4 |
| 9 | Task 5 |
| 10 | Task 6 |
| 11 | Task 6 |
| 12 | Task 7 |
| 13 | Task 8 |
| 14 | Task 9 |
| 15 | Task 10 |
| 16 | Task 11 |
| 17 | Task 12 |
| 18 | Task 13 |
| 19 | Task 14 |
| 20 | Task 15 |
| 21 | Task 16 |
| 22 | Task 17 (opcional) |
