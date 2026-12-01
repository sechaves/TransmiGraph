# Reparto del trabajo

Registro de quién hizo qué en TransmiGraph (Req 2.5 y 21.4). El enunciado pide que los cuatro integrantes participen en el modelo, en el código y en el video (sección 2), por eso la tabla de integrantes separa esas tres partes.

Se actualiza al cerrar cada HU: el responsable anota su nombre, quién más participó y el Pull Request. Donde todavía no hay asignación humana dice "[Por asignar por el Equipo]".

> **Nota honesta sobre el desarrollo (Req 21.4 y uso de IA).** Gran parte del **código** del
> Core y de la UI y de las **pruebas** (ejemplos y propiedades con fast-check) la **generó el
> asistente de IA (Kiro)** bajo la dirección del Equipo, no un integrante concreto. Por eso las
> columnas "Modelo matemático" y "Código" indican **quién dirigió/revisó** esa parte, no que la
> escribiera a mano una sola persona. El detalle del uso de IA está en
> [`uso-ia.md`](uso-ia.md). Donde no se sabe aún quién del Equipo dirigió o revisó una parte,
> se deja "[Por asignar por el Equipo]" para que lo completen antes de la entrega; **no se
> inventan** contribuciones individuales.

## Integrantes

Reparto del **Video** (confirmado, Req 21.2) y de las tareas de las que ya hay responsable.
El resto lo asigna el Equipo.

| Integrante | Modelo matemático | Código | Video | Otras tareas |
| --- | --- | --- | --- | --- |
| Sergio | [Por asignar por el Equipo] (dirección/revisión) | [Por asignar por el Equipo] (dirección/revisión) | Tramo 1:30–2:30 (demo) y cierre 3:30–4:00 | Diseño del Mapa_Bogotá v1 y completo (HU-09 y HU-14); login de GitHub y Vercel y despliegue (sub-tarea 1.5); visto bueno de cada Task (Req 2.8) |
| Mariana | [Por asignar por el Equipo] (dirección/revisión) | [Por asignar por el Equipo] (dirección/revisión) | Tramo 0:30–1:30 (modelo) y cierre 3:30–4:00 | [Por asignar por el Equipo] |
| Cristian | [Por asignar por el Equipo] (dirección/revisión) | [Por asignar por el Equipo] (dirección/revisión) | Tramo 2:30–3:30 (rigor y demostración) y cierre 3:30–4:00 | [Por asignar por el Equipo] |
| Kevin | [Por asignar por el Equipo] (dirección/revisión) | [Por asignar por el Equipo] (dirección/revisión) | Tramo 0:00–0:30 (presentación) y cierre 3:30–4:00 | [Por asignar por el Equipo] |
| Asistente (Kiro) | Redactó el documento matemático (borrador) y las pruebas de propiedad que verifican el teorema | Generó el código del Core y de la UI y las pruebas, bajo dirección del Equipo | — | Especificación (requisitos, diseño, plan), HU y borradores de documentación |

## Tareas por HU

La columna **Estado** refleja el avance de las Tasks del plan (`.kiro/specs/transmigraph/tasks.md`):
casi todas están **implementadas** por el Asistente bajo dirección del Equipo. Lo que **falta
para la entrega** es humano: pegar las URLs, grabar el Video y **cerrar en GitHub** los Issues y
Pull Requests con su evidencia (ver [`evidencias/README.md`](evidencias/README.md)). La columna
**Responsable (dirección/revisión)** la completa el Equipo; donde dice "[Por asignar por el
Equipo]" aún no hay persona anotada.

| HU | Task | Estado (Task) | Responsable (dirección/revisión) | Participan | Pull Request |
| --- | --- | --- | --- | --- | --- |
| Sin HU | 1. Scaffold y organización del repositorio | Implementada; falta que Sergio ejecute el push/Project/Vercel (1.5) | [Por asignar por el Equipo] | Asistente (scaffold); Sergio (GitHub Project y Vercel, sub-tarea 1.5) | Pendiente de cerrar |
| [HU-02](historias-usuario/HU-02.md) | 2. Modelo del mapa y validación | Implementada (código + pruebas) | [Por asignar por el Equipo] | Asistente bajo dirección del Equipo | Pendiente de cerrar |
| [HU-03](historias-usuario/HU-03.md) | 3. Dijkstra genérico | Implementada (código + pruebas) | [Por asignar por el Equipo] | Asistente bajo dirección del Equipo | Pendiente de cerrar |
| [HU-04](historias-usuario/HU-04.md) | 4. Generación de Pasajeros | Implementada (código + pruebas) | [Por asignar por el Equipo] | Asistente bajo dirección del Equipo | Pendiente de cerrar |
| [HU-05](historias-usuario/HU-05.md) | 5. Grafo expandido H | Implementada (código + pruebas) | [Por asignar por el Equipo] | Asistente bajo dirección del Equipo | Pendiente de cerrar |
| [HU-06](historias-usuario/HU-06.md) | 6. Evaluación y teorema en código | Implementada (código + pruebas) | [Por asignar por el Equipo] | Asistente bajo dirección del Equipo | Pendiente de cerrar |
| [HU-07](historias-usuario/HU-07.md) | 7. Board (SVG) | Implementada (código + pruebas RTL) | [Por asignar por el Equipo] | Asistente bajo dirección del Equipo | Pendiente de cerrar |
| [HU-08](historias-usuario/HU-08.md) | 8. Editor de mapas (/editor) | Implementada (código + pruebas) | [Por asignar por el Equipo] | Asistente bajo dirección del Equipo | Pendiente de cerrar |
| [HU-09](historias-usuario/HU-09.md) | 9. Mapa de Bogotá v1 | Implementada; el mapa lo diseña Sergio (9.1) | Sergio (diseño del mapa, 9.1) | Asistente (editor + pruebas) | Pendiente de cerrar |
| [HU-10](historias-usuario/HU-10.md) | 10. Line_Editor y botón Evaluar | Implementada (código + pruebas) | [Por asignar por el Equipo] | Asistente bajo dirección del Equipo | Pendiente de cerrar |
| [HU-11](historias-usuario/HU-11.md) | 11. Motor de simulación | Implementada (código + pruebas) | [Por asignar por el Equipo] | Asistente bajo dirección del Equipo | Pendiente de cerrar |
| [HU-12](historias-usuario/HU-12.md) | 12. Espera y condiciones de fin de partida | Implementada (código + pruebas) | [Por asignar por el Equipo] | Asistente bajo dirección del Equipo | Pendiente de cerrar |
| [HU-13](historias-usuario/HU-13.md) | 13. HUD y pantallas finales | Implementada (código + pruebas RTL) | [Por asignar por el Equipo] | Asistente bajo dirección del Equipo | Pendiente de cerrar |
| [HU-14](historias-usuario/HU-14.md) | 14. Mapa de Bogotá completo y balance | Implementada; mapa de Sergio (14.1) y balance del Equipo (14.2) | Sergio (diseño del mapa, 14.1) | Equipo (balance, 14.2); Asistente aplica constantes | Pendiente de cerrar |
| [HU-15](historias-usuario/HU-15.md) | 15. Documento matemático | Borrador del Asistente; falta revisión del Equipo (15.3) | Equipo (revisión, 15.3) | Asistente (borrador `docs/matematica.md`) | Pendiente de cerrar |
| [HU-16](historias-usuario/HU-16.md) | 16. Video y cierre | Guion y README/reparto/evidencias listos (16.1, 16.3); falta grabar (16.2) y pegar URLs | Los cuatro en el Video (ver la tabla siguiente) | Asistente (guion y documentación); Equipo (grabación) | Pendiente de cerrar |
| [HU-17](historias-usuario/HU-17.md) | 17. (OPCIONAL) Red real de TransMilenio | Opcional; no iniciada | [Por asignar por el Equipo] | Equipo (diseño de la red, 17.1) | Pendiente de cerrar |

Las participaciones de Sergio en la sub-tarea 1.5 y del Equipo en 14.2, 15.3 y 17.1 vienen de `tasks.md`.
"Implementada" significa que el código y las pruebas de esa Task existen en el repositorio; no
que el Issue/PR ya esté cerrado en GitHub (eso lo hace el Equipo, ver la nota de cierre al final).

## Video

| Tramo | Integrante | Contenido sugerido por el enunciado (sección 6) |
| --- | --- | --- |
| 0:00–0:30 | Kevin | De qué trata el juego y cuál es su bloque del curso como eje |
| 0:30–1:30 | Mariana | El modelo matemático: los objetos definidos y cómo las reglas del juego son propiedades de esos objetos |
| 1:30–2:30 | Sergio | El juego funcionando, señalando qué parte del código implementa cada definición |
| 2:30–3:30 | Cristian | La demostración matemática: idea central, por qué es cierta y qué garantiza sobre el juego |
| 3:30–4:00 | Los cuatro | Conclusión: qué aprendieron y qué limitaciones tiene el modelo |

El guion definitivo está en [`guion-video.md`](guion-video.md) (sub-tarea 16.1), con el detalle
de qué mostrar y decir en cada tramo y el checklist de grabación.

## Uso del Asistente de IA

Lo que genera el Asistente (Kiro) se declara en [`uso-ia.md`](uso-ia.md). En este archivo se
anota la persona del Equipo responsable (dirección/revisión) de cada parte.

## Cierre de las HU en GitHub (lo hace el Equipo)

El código y las pruebas ya están en el repositorio, pero **cerrar** cada HU en GitHub es una
tarea humana que el Asistente no puede ejecutar (requiere la sesión del Equipo). Para cada HU:

1. Abrir el Pull Request hacia `main` con `Closes #N` en la descripción (ver el flujo en
   [`configuracion-github-vercel.md`](configuracion-github-vercel.md), sección F).
2. Adjuntar la evidencia en `docs/evidencias/HU-XX/` (ver [`evidencias/README.md`](evidencias/README.md)).
3. Al mezclar el PR, el Issue se cierra solo y la tarjeta del Project pasa a **Hecho** (Req 21.5).
4. Anotar aquí el número del Pull Request en la columna correspondiente y el responsable
   (dirección/revisión) que dirigió esa parte.

Falta, además: pegar la **URL de Vercel** y la **URL del Video** en el `README.md` tras
desplegar y grabar.
