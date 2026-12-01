# Declaración de uso de IA

> **Borrador.** Lo redactó el Asistente (Kiro) durante la Task 1 y el Equipo todavía no lo ha revisado. Describe el uso de IA hecho hasta ahora y el previsto en el plan (`.kiro/specs/transmigraph/tasks.md`). Lo marcado con **[Por confirmar por el Equipo]** debe validarlo el Equipo antes de copiar la versión final en el documento matemático (sub-tarea 15.2, Req 20.8).

## Qué pide el enunciado

La sección 11 del enunciado ("Integridad académica y uso de herramientas") permite usar herramientas de apoyo, incluida la IA, para programar, con estas condiciones:

- Declarar en el documento qué herramientas se usaron y para qué.
- Todos los integrantes deben comprender y poder explicar el modelo matemático y la demostración.
- El profesor puede hacer preguntas de verificación sobre el código y la demostración.

## Herramientas

| Herramienta | Qué es | Uso en el proyecto |
| --- | --- | --- |
| Kiro | Asistente de IA para desarrollo de software | Especificación, código, pruebas y borradores de documentación (detalle abajo) |
| [Por confirmar por el Equipo] | Otras herramientas de IA que haya usado algún integrante, si las hubo | [Por confirmar por el Equipo] |

Modelo de IA que usa Kiro: [Por confirmar por el Equipo].

## Para qué se usó Kiro

- **Especificación.** Redactó los requisitos, el diseño y el plan de tareas (`requirements.md`, `design.md` y `tasks.md` en `.kiro/specs/transmigraph/`) a partir de la propuesta del Equipo, del enunciado y de las decisiones de Sergio.
- **Código y pruebas.** Genera el código del Core (`src/core`) y de la interfaz (`src/ui`), y las pruebas automáticas: pruebas de ejemplo y pruebas de propiedad con fast-check. Hasta ahora generó el proyecto base de la Task 1, que está en curso; el resto está previsto en las Tasks 2 a 17.
- **Documentación.** Prepara borradores: las HU de `docs/historias-usuario/`, `docs/reparto.md`, este archivo y, según el plan, el documento matemático (Task 15) y el guion del Video (Task 16).
- **Reglas de detalle.** En los puntos que Sergio le delegó, propuso reglas por su cuenta. Están en `requirements.md`, sección "Supuestos tomados por intuición", y el Equipo puede cambiarlas. [Por confirmar por el Equipo: que el Equipo revisó y acepta esos supuestos.]

## Qué hizo el Equipo

- **Juego y modelo.** La idea del juego, el eje del curso (grafos) y el modelo formal inicial (grafo ponderado `G`, red del jugador `H`, Dijkstra y Estrellas por comparación con el óptimo) vienen de la propuesta del Equipo (Entregable 1). [Por confirmar por el Equipo: si se usó IA para redactar la propuesta.]
- **Decisiones.** Sergio fijó las reglas de `requirements.md`, sección "Decisiones confirmadas por Sergio": la fórmula de Buses, la velocidad de los Buses, la densidad de Pasajeros y la simplificación del borrado y del acortamiento de Líneas con Avisos.
- **Mapa.** Según el plan, Sergio diseña el Mapa de Bogotá en el editor del juego (Tasks 9 y 14). Todavía no se ha hecho.
- **Revisión.** El plan exige el visto bueno de Sergio al final de cada Task (Req 2.8) y una revisión del documento matemático por el Equipo (sub-tarea 15.3). [Por confirmar por el Equipo: quién revisó qué y cuándo. Anotarlo en el registro de revisiones.]
- **Video.** Según el plan, los cuatro graban el Video por tramos (ver `docs/reparto.md`).

## Cómo se verificó

- **Pruebas automáticas.** Vitest ejecuta pruebas de ejemplo y pruebas de propiedad con fast-check, con al menos 100 casos por propiedad. Algunas propiedades comprueban en código resultados del documento matemático, como la cota inferior `S* ≤ S_H` y la monotonía de las Estrellas (Properties 13 y 14). En cada checkpoint deben pasar `npm test`, `npm run lint` y `npm run build`.
- **Revisión del Equipo.** Cada HU se cierra con un Pull Request que contiene `Closes #N` y con su evidencia en `docs/evidencias/HU-XX/`. [Por confirmar por el Equipo: si otro integrante revisa cada Pull Request antes de integrarlo.]
- **Comprensión.** El enunciado exige que los cuatro puedan explicar el modelo y la demostración. [Por confirmar por el Equipo: cómo se aseguró, por ejemplo con una sesión de repaso antes de grabar el Video.]

### Registro de revisiones

| Fecha | Qué se revisó | Quién | Resultado |
| --- | --- | --- | --- |
| [Por confirmar por el Equipo] | | | |

## Texto propuesto para el documento matemático

> Usamos Kiro, un asistente de IA para desarrollo de software, para redactar la especificación de requisitos y el diseño a partir de nuestras decisiones, para generar el código y las pruebas automáticas y para preparar borradores de la documentación. La idea del juego, el modelo matemático, el diseño del mapa de Bogotá y las decisiones sobre las reglas son del Equipo; algunas reglas de detalle las propuso el asistente y el Equipo las aceptó. Verificamos el código con pruebas automáticas (Vitest y fast-check), entre ellas pruebas de propiedad que comprueban en código resultados demostrados en este documento, y con la revisión del Equipo. [Por confirmar por el Equipo: otras herramientas usadas y el alcance real de la revisión.]
