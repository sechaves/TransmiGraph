# Historias de usuario (HU)

Hay una HU por cada Task 2 a 17 de `.kiro/specs/transmigraph/tasks.md`, con el mismo número. La Task 1 (scaffold y organización del repositorio) no tiene archivo de HU en esta carpeta.

Cada archivo sigue la plantilla `.github/ISSUE_TEMPLATE/historia-usuario.md`, sin el front matter. Su primera línea (`# HU-XX: <título de la Task>`) es el título del Issue y el resto es el cuerpo. Las instrucciones para crear los Issues y el GitHub Project están en `docs/configuracion-github-vercel.md` (sub-tarea 1.5).

La columna **Estado** indica si la Task correspondiente ya está **implementada** en el
repositorio (código + pruebas). "Implementada" **no** significa que el Issue/PR esté cerrado en
GitHub: el cierre lo hace el Equipo con su evidencia (ver
[`../evidencias/README.md`](../evidencias/README.md) y [`../reparto.md`](../reparto.md)).

| HU | Título | Task | Hito | Estado (Task) | Responsable |
| --- | --- | --- | --- | --- | --- |
| [HU-02](HU-02.md) | Modelo del mapa y validación | 2 | AVANCE (7 dic) | Implementada | [Por asignar por el Equipo] |
| [HU-03](HU-03.md) | Dijkstra genérico | 3 | AVANCE (7 dic) | Implementada | [Por asignar por el Equipo] |
| [HU-04](HU-04.md) | Generación de Pasajeros | 4 | AVANCE (7 dic) | Implementada | [Por asignar por el Equipo] |
| [HU-05](HU-05.md) | Grafo expandido H | 5 | AVANCE (7 dic) | Implementada | [Por asignar por el Equipo] |
| [HU-06](HU-06.md) | Evaluación y teorema en código | 6 | AVANCE (7 dic) | Implementada | [Por asignar por el Equipo] |
| [HU-07](HU-07.md) | Board (SVG) | 7 | AVANCE (7 dic) | Implementada | [Por asignar por el Equipo] |
| [HU-08](HU-08.md) | Editor de mapas (/editor) | 8 | AVANCE (7 dic) | Implementada | [Por asignar por el Equipo] |
| [HU-09](HU-09.md) | Mapa de Bogotá v1 | 9 | AVANCE (7 dic) | Implementada (mapa diseñado por Sergio) | Sergio (diseño del mapa); resto [Por asignar por el Equipo] |
| [HU-10](HU-10.md) | Line_Editor y botón Evaluar | 10 | AVANCE (7 dic) | Implementada | [Por asignar por el Equipo] |
| [HU-11](HU-11.md) | Motor de simulación | 11 | ENTREGA FINAL (14 dic) | Implementada | [Por asignar por el Equipo] |
| [HU-12](HU-12.md) | Espera y condiciones de fin de partida | 12 | ENTREGA FINAL (14 dic) | Implementada | [Por asignar por el Equipo] |
| [HU-13](HU-13.md) | HUD y pantallas finales | 13 | ENTREGA FINAL (14 dic) | Implementada | [Por asignar por el Equipo] |
| [HU-14](HU-14.md) | Mapa de Bogotá completo y balance | 14 | ENTREGA FINAL (14 dic) | Implementada (balance del Equipo, 14.2) | Sergio (diseño del mapa); balance: Equipo; resto [Por asignar por el Equipo] |
| [HU-15](HU-15.md) | Documento matemático | 15 | ENTREGA FINAL (14 dic) | Borrador listo; falta revisión del Equipo (15.3) | Revisión: Equipo; resto [Por asignar por el Equipo] |
| [HU-16](HU-16.md) | Video y cierre | 16 | ENTREGA FINAL (14 dic) | Guion y cierre documental listos (16.1, 16.3); falta grabar (16.2) y pegar URLs | Video: los cuatro por tramos; resto [Por asignar por el Equipo] |
| [HU-17](HU-17.md) | (OPCIONAL) Red real de TransMilenio | 17 | Opcional | No iniciada (opcional) | Diseño de la red: Equipo; resto [Por asignar por el Equipo] |

Hitos (Requirement 3): las Tasks 2 a 10 se completan antes del AVANCE del 7 de diciembre y las Tasks 11 a 16 antes de la ENTREGA FINAL del 14 de diciembre. La Task 17 es opcional y no debe retrasar las Tasks 11 a 16.

Las asignaciones "Equipo" vienen de los prefijos `(Equipo)` de `tasks.md`. Al asignar una HU, actualiza la columna Responsable aquí, en el Issue y en `docs/reparto.md`. Al **cerrar** una HU, actualiza su columna Estado a "Cerrada (PR #N)" y adjunta la evidencia según [`../evidencias/README.md`](../evidencias/README.md).
