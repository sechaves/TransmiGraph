# Requirements Document

## Introduction

Esta especificación cubre **mejoras de experiencia de usuario (UX)** sobre **TransmiGraph**, un juego web ya funcional (React + TypeScript + Vite, sin backend, desplegado en Vercel). El juego pide al jugador **trazar líneas** sobre un mapa de Estaciones para transportar Pasajeros, y al **Evaluar** calcula una puntuación (estrellas 0–3) comparando la red del jugador con la red óptima.

El **modelo matemático y el núcleo (core)** ya están implementados y probados: `map.ts` (grafo COMPLETO, sin avenidas; peso = distancia euclídea redondeada ≥ 1), `dijkstra.ts`, `expanded.ts` (grafo expandido con transbordos de coste 0), `passengers.ts` (generación con semilla mulberry32) y `evaluate.ts` (S\*, S_H, r, estrellas y Caminos_Óptimos). Existen 178 pruebas (Vitest + RTL + fast-check) que deben seguir pasando.

**Esta spec es únicamente de INTERFAZ, TRAZADO de líneas y VISUALIZACIÓN de rutas.** No redefine ni duplica el modelo matemático. Ninguna mejora modifica el core; si alguna necesita una función nueva, debe ser **aditiva** y no romper las pruebas existentes. Las coordenadas y los tipos del mapa de Sergio no se alteran: solo se asignan etapas. El objetivo es un **MVP para el 7 de diciembre**; se acepta que algún requisito quede parcial, pero cada uno debe quedar **testeable**.

Los requisitos están **ordenados por prioridad para una demo mostrable** (lo más visible primero).

**Alcance e identidad (IP):** TransmiGraph se **inspira** en mecánicas comunes de los juegos de metro (red de puntos, arrastrar para trazar líneas, pasajeros representados como símbolos), pero tiene una **identidad visual y una temática propias de TransMilenio/Bogotá**. **No es una copia** y **no reproduce** la apariencia, la marca ni los recursos de ningún juego comercial. El valor diferencial de TransmiGraph es su **motor de cálculo de rutas** (Dijkstra sobre el grafo expandido H) y la **calificación por estrellas** derivada de comparar la red del jugador con la red óptima.

## Glossary

- **TransmiGraph**: El juego web completo objeto de esta especificación.
- **Core**: Módulos matemáticos ya implementados (`map.ts`, `dijkstra.ts`, `expanded.ts`, `passengers.ts`, `evaluate.ts`, `lines.ts`). No se modifican salvo adiciones que no rompan pruebas.
- **Modo_Juego**: Vista principal del juego en la ruta `/`, donde el jugador traza líneas y pulsa Evaluar. Componentes: `GamePage`, `LineEditor`, `Board`, `ResultScreen`.
- **Modo_Editor**: Vista de edición de mapas en la ruta `/editor` (`MapEditor`), para colocar/mover/borrar Estaciones y asignar tipo y etapa.
- **Estación**: Nodo del mapa con identificador, coordenadas `(x, y)`, un Tipo y una etapa de revelado.
- **Tipo**: Categoría visual de una Estación del conjunto T = {circle ●, square ■, triangle ▲, star ★, diamond ◆}. Renderizado por `shapes.tsx`.
- **Pasajero**: Par (Estación origen, Tipo destino θ) con θ distinto del Tipo del origen; quiere llegar a cualquier Estación de Tipo θ.
- **Línea**: Secuencia de Estaciones trazada por el jugador, con un color; puede ser abierta o cerrada en ciclo. Gestionada por `editLines` en `lines.ts` (máximo 12 Líneas).
- **Trazado**: Acción de crear o extender una Línea seleccionando Estaciones.
- **Arrastre**: Interacción de trazado en la que el jugador mantiene pulsado sobre una Estación origen y suelta sobre una Estación destino (estilo Mini Metro).
- **Modo_Clic**: Interacción de trazado alternativa y accesible basada en clics sucesivos sobre Estaciones.
- **Board**: Lienzo SVG que dibuja el mapa, las Líneas y los resaltados (`Board.tsx`).
- **Leyenda**: Panel de interfaz que lista cada Tipo con su forma y nombre y explica el objetivo de los Pasajeros.
- **Ruta_Jugador**: Camino que un Pasajero recorre en la red de Líneas del jugador, según el core.
- **Ruta_Óptima**: Camino de coste mínimo (Camino_Óptimo) que el core calcula para un Pasajero.
- **Estación_Inalcanzable**: Origen de un Pasajero cuyo Tipo destino θ no es alcanzable en la red del jugador (distancia d_H = ∞).
- **Offset_de_Línea**: Desplazamiento paralelo aplicado al dibujo de dos o más Líneas que comparten el mismo tramo entre dos Estaciones, para que no se tapen.
- **Tramo_Compartido**: Par de Estaciones consecutivas recorrido por dos o más Líneas.
- **Modo_Comparación**: Vista que muestra simultáneamente la Ruta_Jugador y la Ruta_Óptima para comparar.
- **Historial_de_Edición**: Pila de estados de Líneas que soporta Deshacer y Rehacer en el Modo_Juego.
- **Semilla**: Entero fijo y visible que inicializa la generación de Pasajeros (mulberry32).
- **Mapa_Bogotá**: Mapa real de Sergio con 62 Estaciones, con posiciones y tipos definitivos, que se convierte en el mapa por defecto del juego (`src/data/bogota.json`).
- **Cercanía_Geográfica**: Criterio de asignación de etapas basado en la distancia euclídea entre las coordenadas de las Estaciones; cada etapa nueva revela las Estaciones más próximas a las ya reveladas, produciendo un revelado natural del mapa.
- **Símbolo_de_Pasajero**: Marca visual pequeña con la forma del Tipo destino θ que pide un Pasajero, dibujada al lado de su Estación origen, siguiendo la convención visual de los juegos de metro.

## Requirements

### Requirement 1: Integrar el Mapa de Bogotá real como mapa por defecto

**User Story:** Como Sergio, quiero que el juego cargue el Mapa_Bogotá real con sus 62 Estaciones, para que la demo use datos reconocibles de la ciudad.

#### Acceptance Criteria

1. THE Build_Process SHALL generar el archivo `src/data/bogota.json` a partir de `docs/mapa.json` conservando los mismos identificadores, coordenadas y Tipos de las 62 Estaciones.
2. THE Build_Process SHALL asignar exactamente 3 Estaciones a la etapa 1 en el Mapa_Bogotá generado.
3. THE Build_Process SHALL asignar a la etapa 1 un conjunto de 3 Estaciones que contenga al menos 2 Tipos distintos.
4. THE Build_Process SHALL asignar las 59 Estaciones restantes a etapas mayores que 1 por Cercanía_Geográfica, de modo que cada etapa mayor que 1 revele Estaciones vecinas (según distancia euclídea entre coordenadas) a las Estaciones ya reveladas en etapas anteriores.
5. THE Build_Process SHALL repartir el total de 62 Estaciones en aproximadamente 12 etapas, con un reparto equilibrado de alrededor de 5 Estaciones por etapa después de la etapa 1.
6. THE Build_Process SHALL asignar cada Estación con etapa mayor que 1 a exactamente una etapa, de modo que cada etapa mayor que 1 contenga al menos una Estación.
7. THE Build_Process SHALL asignar las etapas mediante un criterio determinista, de modo que ejecutar la asignación dos veces sobre la misma entrada produzca el mismo resultado.
8. WHEN `loadMap` recibe el Mapa_Bogotá generado, THE Core SHALL devolver un resultado `ok: true`.
9. WHEN el Modo_Juego se carga en la ruta `/` sin un mapa importado, THE Modo_Juego SHALL usar el Mapa_Bogotá como mapa por defecto.
10. THE Build_Process SHALL preservar las coordenadas y los Tipos originales de cada Estación sin modificarlos.

### Requirement 2: Trazar líneas arrastrando (estilo Mini Metro)

**User Story:** Como jugador en PC con mouse, quiero trazar y extender líneas manteniendo pulsado el botón del mouse sobre una estación y soltando sobre otra, para que el trazado sea rápido e intuitivo.

**Nota de alcance:** La demo del 7 de diciembre es **solo en PC con mouse**. El soporte táctil queda **fuera del alcance del MVP** y es opcional; puede abordarse después si sobra tiempo, sin bloquear la entrega.

#### Acceptance Criteria

1. WHEN el jugador inicia un Arrastre con el mouse sobre una Estación origen y lo suelta sobre una Estación destino distinta, THE Modo_Juego SHALL solicitar al Core un Trazado entre la Estación origen y la Estación destino.
2. WHILE un Arrastre con el mouse está activo, THE Board SHALL mostrar una indicación visual del trazo pendiente entre la Estación origen y la posición actual del puntero.
3. IF el jugador suelta un Arrastre con el mouse fuera de una Estación, THEN THE Modo_Juego SHALL cancelar el Arrastre sin modificar las Líneas.
4. WHEN el Arrastre con el mouse continúa una Línea existente desde una de sus Puntas, THE Modo_Juego SHALL solicitar al Core la extensión de esa Línea hacia la Estación destino.
5. THE Modo_Juego SHALL mantener disponible el Modo_Clic como alternativa de trazado seleccionable por el jugador.
6. IF el Core devuelve un Aviso al aplicar el Trazado iniciado por Arrastre, THEN THE Modo_Juego SHALL mostrar el Aviso al jugador y conservar el estado previo de las Líneas.
7. WHERE sobra tiempo tras completar el MVP, THE Modo_Juego SHALL permitir opcionalmente realizar el Arrastre mediante gestos táctiles, quedando este soporte fuera del alcance comprometido del MVP.

### Requirement 3: Pulir los estilos del juego

**User Story:** Como jugador, quiero que el juego parezca una aplicación de mapas de metro, para que sea agradable y legible en la presentación.

#### Acceptance Criteria

1. THE Board SHALL dibujar cada Línea con un grosor mínimo de 6 píxeles de trazo.
2. THE Board SHALL dibujar las uniones y esquinas de cada Línea con extremos y vértices redondeados (estilo metro).
3. THE Board SHALL dibujar cada Estación con la forma correspondiente a su Tipo definida en `shapes.tsx`.
4. THE Board SHALL renderizar cada Estación con un borde o relleno que mantenga un contraste de color legible frente al fondo del mapa.
5. THE Modo_Juego SHALL presentar una disposición de aplicación con barra superior, mapa y tira de líneas, sin estilos de documento de texto.

### Requirement 4: Leyenda de tipos de estación

**User Story:** Como jugador nuevo, quiero una leyenda que explique las formas y el objetivo de los pasajeros, para entender qué pide el juego.

#### Acceptance Criteria

1. THE Leyenda SHALL mostrar las cinco formas del conjunto T (● ■ ▲ ★ ◆) junto a su nombre de Tipo.
2. THE Leyenda SHALL mostrar un texto que explique que cada Pasajero quiere llegar a una Estación de un Tipo distinto del Tipo de su Estación origen.
3. THE Leyenda SHALL ser visible en el Modo_Juego.
4. THE Leyenda SHALL exponer un rol o etiqueta accesible que la identifique como leyenda de Tipos.

### Requirement 5: Ver las rutas al evaluar

**User Story:** Como jugador, quiero ver los pasajeros que esperan como símbolos junto a cada estación y, al evaluar, ver la ruta del jugador frente a la ruta óptima, para entender por qué obtengo mi puntuación y no solo los números.

**Nota de alcance:** Los Pasajeros y sus Tipos destino los sigue generando el Core (`passengers.ts`) a partir de la Semilla, sin cambios en el modelo. Este requisito solo añade la **visualización de UI**.

#### Acceptance Criteria

1. THE Board SHALL dibujar, al lado de cada Estación origen con Pasajeros en espera, un Símbolo_de_Pasajero por cada Tipo destino θ pedido, usando la forma del Tipo θ definida en `shapes.tsx`.
2. THE Board SHALL dibujar cada Símbolo_de_Pasajero con la posición y el estado que devuelve el Core a partir de la Semilla, sin alterar la generación de Pasajeros.
3. WHEN el jugador pulsa Evaluar, THE Modo_Juego SHALL permitir seleccionar un grupo de Pasajeros identificado por (Estación origen, Tipo destino) y mostrar su Ruta_Jugador y su Ruta_Óptima devueltas por el Core.
4. THE Board SHALL resaltar sobre el mapa la Ruta_Óptima del grupo de Pasajeros seleccionado.
5. WHERE existe una Ruta_Jugador para el grupo de Pasajeros seleccionado, THE Board SHALL dibujar esa Ruta_Jugador de forma distinguible de la Ruta_Óptima.
6. THE Modo_Juego SHALL seguir mostrando los valores S\*, S_H, r y las estrellas devueltos por el Core en el panel de resultado.
7. IF un grupo de Pasajeros no tiene Ruta_Jugador porque su Tipo destino es inalcanzable, THEN THE Modo_Juego SHALL indicar la ausencia de Ruta_Jugador para ese grupo.

### Requirement 6: Resaltar estaciones mal conectadas

**User Story:** Como jugador, quiero que el juego destaque las estaciones cuyos pasajeros no pueden llegar a su destino, para saber dónde mejorar mi red.

#### Acceptance Criteria

1. WHEN el jugador pulsa Evaluar, THE Board SHALL resaltar cada Estación_Inalcanzable identificada a partir del resultado del Core.
2. THE Modo_Juego SHALL mostrar un recuento de los Pasajeros cuyo Tipo destino es inalcanzable en la red del jugador.
3. THE Board SHALL dibujar el resaltado de una Estación_Inalcanzable de forma visualmente distinta del resaltado de la Ruta_Óptima.
4. WHEN no existe ninguna Estación_Inalcanzable tras evaluar, THE Board SHALL no mostrar resaltados de Estación_Inalcanzable.

### Requirement 7: Separar líneas que comparten tramo

**User Story:** Como jugador, quiero que las líneas que pasan por el mismo tramo se dibujen separadas, para distinguir sus colores y recorridos.

#### Acceptance Criteria

1. WHEN dos o más Líneas recorren el mismo Tramo_Compartido, THE Board SHALL dibujar cada una de esas Líneas con un Offset_de_Línea paralelo distinto en ese tramo.
2. THE Board SHALL aplicar el Offset_de_Línea de forma determinista, de modo que las mismas Líneas sobre el mismo tramo produzcan el mismo desplazamiento en cada renderizado.
3. WHERE un tramo es recorrido por una sola Línea, THE Board SHALL dibujar esa Línea sin Offset_de_Línea.
4. THE Board SHALL conservar el color propio de cada Línea al aplicar el Offset_de_Línea.

### Requirement 8: Deshacer y rehacer ediciones de líneas

**User Story:** Como jugador, quiero deshacer y rehacer mis cambios de líneas con el teclado, para experimentar sin miedo a equivocarme.

#### Acceptance Criteria

1. WHEN el jugador pulsa Ctrl+Z en el Modo_Juego, THE Modo_Juego SHALL restaurar el estado de Líneas inmediatamente anterior a la última edición aplicada.
2. WHEN el jugador pulsa Ctrl+Y en el Modo_Juego, THE Modo_Juego SHALL reaplicar la última edición deshecha.
3. IF el Historial_de_Edición no contiene ninguna edición que deshacer, THEN THE Modo_Juego SHALL dejar el estado de Líneas sin cambios al pulsar Ctrl+Z.
4. IF el Historial_de_Edición no contiene ninguna edición que rehacer, THEN THE Modo_Juego SHALL dejar el estado de Líneas sin cambios al pulsar Ctrl+Y.
5. WHEN el jugador aplica una edición nueva después de deshacer, THE Modo_Juego SHALL descartar las ediciones que quedaban disponibles para rehacer.

### Requirement 9: Modo comparación lado a lado

**User Story:** Como jugador, quiero ver mi red y la red óptima una al lado de la otra, para comparar visualmente mis decisiones con la solución ideal.

#### Acceptance Criteria

1. WHEN el jugador activa el Modo_Comparación tras evaluar, THE Modo_Juego SHALL mostrar simultáneamente la red de Líneas del jugador y los Caminos_Óptimos devueltos por el Core.
2. THE Modo_Comparación SHALL presentar la red del jugador y la red óptima en dos áreas visuales diferenciadas.
3. WHEN el jugador desactiva el Modo_Comparación, THE Modo_Juego SHALL volver a la vista de mapa única.
4. THE Modo_Comparación SHALL exponer un control accesible para activarlo y desactivarlo.

### Requirement 10: Interfaz adaptada a escritorio/laptop

**User Story:** Como Sergio, quiero que el juego y el editor se vean y se usen bien en mi laptop y al cambiar el tamaño de la ventana en escritorio, para presentar la demo con fluidez.

**Nota de alcance:** El objetivo del MVP es el **escritorio/laptop** (anchos típicos de laptop, p. ej. 1280–1920 píxeles). El responsive para **móvil y tablet queda fuera del alcance del MVP**.

#### Acceptance Criteria

1. WHILE el ancho de la ventana está entre 1280 y 1920 píxeles, THE Modo_Juego SHALL mostrar el mapa, la barra superior y la tira de líneas sin solapamientos.
2. WHEN el jugador cambia el tamaño de la ventana dentro del rango de 1280 a 1920 píxeles, THE Modo_Juego SHALL mantener accesibles los controles de trazar, evaluar y la Semilla sin recorte horizontal que los oculte.
3. THE Board SHALL ajustar el área visible del mapa al tamaño disponible del contenedor conservando la proporción de las coordenadas de las Estaciones.
4. WHILE el ancho de la ventana está entre 1280 y 1920 píxeles, THE Modo_Editor SHALL mantener accesibles los controles de colocar, tipo, etapa e import/export.

### Requirement 11: Editar estaciones dentro de una línea

**User Story:** Como jugador, quiero insertar, quitar o reordenar una estación concreta dentro de una línea, para corregir el trazado sin rehacerlo entero.

**Nota de prioridad:** Esta es la mejora de **menor prioridad** entre las interacciones del MVP. Puede quedar **parcial** para la demo del 7 de diciembre sin bloquear la entrega.

#### Acceptance Criteria

1. WHEN el jugador inserta una Estación entre dos Estaciones consecutivas de una Línea seleccionada, THE Modo_Juego SHALL solicitar al Core la actualización de esa Línea con la Estación insertada en esa posición.
2. WHEN el jugador quita una Estación interior de una Línea seleccionada, THE Modo_Juego SHALL solicitar al Core la actualización de esa Línea sin esa Estación.
3. THE Modo_Juego SHALL mantener disponibles las operaciones existentes de extender por las Puntas, acortar, cerrar en ciclo y borrar la Línea.
4. IF el Core devuelve un Aviso al aplicar una edición interior de Línea, THEN THE Modo_Juego SHALL mostrar el Aviso y conservar el estado previo de las Líneas.
5. THE edición interior de Líneas SHALL realizarse mediante funciones del Core que no alteren el comportamiento verificado por las 178 pruebas existentes.

## Trazabilidad: requisito → mejora → componentes de UI

| Requisito | Mejora original | Componentes de UI que probablemente toca |
|-----------|-----------------|-------------------------------------------|
| 1. Mapa de Bogotá por defecto | 1 | Script de generación de datos, `src/data/bogota.json`, `GamePage`, `map.ts` (solo lectura/validación) |
| 2. Trazar arrastrando | 2 | `Board`, `LineEditor`, `lines.ts` (uso de `editLines`) |
| 3. Pulir estilos | 3 | `Board`, `shapes.tsx`, `app.css` |
| 4. Leyenda de tipos | 4 | `GamePage`, nuevo componente Leyenda, `shapes.tsx` |
| 5. Ver rutas al evaluar (pasajeros como símbolos) | 5 | `ResultScreen`, `Board` (`optimalPaths`, Símbolo_de_Pasajero), `LineEditor`, `shapes.tsx`, `passengers.ts` + `evaluate.ts` (solo lectura) |
| 6. Resaltar estaciones mal conectadas | 6 | `Board`, `ResultScreen`, `evaluate.ts` (solo lectura) |
| 7. Separar líneas que comparten tramo | 7 | `Board` |
| 8. Deshacer / rehacer | 9 | `LineEditor`, `editorReducer`, `GamePage` |
| 9. Modo comparación | 10 | `GamePage`, `Board`, nuevo componente de comparación |
| 10. Interfaz escritorio/laptop | 11 | `app.css`, `Board`, `GamePage`, `MapEditor` |
| 11. Editar estaciones dentro de una línea (menor prioridad, puede quedar parcial) | 8 | `LineEditor`, `lines.ts` (posible adición aditiva a `editLines`) |
