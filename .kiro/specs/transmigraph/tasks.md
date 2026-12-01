# Implementation Plan: TransmiGraph

## Overview

Plan de implementación del Core puro (`src/core`) y la UI (`src/ui`) descrito en `design.md`. Las tareas avanzan de forma incremental: cada módulo se construye, se prueba (ejemplos + propiedades con fast-check) y se integra antes de pasar al siguiente. Español en textos de usuario; identificadores en inglés. Tasks 1–10 cierran el AVANCE y 11–16 la ENTREGA FINAL; la Task 17 es opcional.

## Tasks

- [x] 1. Scaffold y organización del repositorio
  - [x] 1.1 Crear proyecto Vite `react-ts` con estructura `src/core`, `src/ui`, `src/data`, `docs/` y scripts npm `dev`, `build` (`tsc && vite build`), `lint` (`eslint src`), `test` (`vitest --run`, sin watch)
    - _Requirements: 1.1, 1.2_
  - [x] 1.2 Configurar Vitest con proyectos `node` (para `src/core`, sin DOM) y `jsdom` (para `src/ui`) + React Testing Library + fast-check; ESLint sobre `src` sin errores; `.gitignore` con los dos PDF por nombre, `node_modules` y `dist`
    - _Requirements: 1.3, 1.4, 4.3_
  - [x] 1.3 Añadir React Router con rutas `/` (juego) y `/editor` (Map_Editor) como placeholders y una prueba de humo RTL que monte ambas rutas
    - _Requirements: 1.5, 1.6_
  - [x] 1.4 Crear `.github/ISSUE_TEMPLATE/historia-usuario.md`, `docs/reparto.md`, `docs/uso-ia.md`, `docs/evidencias/` y redactar el texto de las HU de las Tasks 2–17
    - _Requirements: 1.7, 1.8_
  - [x] 1.5 (Sergio) El Asistente entrega la lista de clics para crear el GitHub Project (columnas Backlog → En progreso → En revisión → Hecho) con las tarjetas de HU y conectar el repositorio a Vercel
    - _Requirements: 1.9, 2.7_
  - [x] 1.6 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 2. Modelo del mapa y validación
  - [x] 2.1 Implementar `core/map.ts`: tipos `MapData`/`GameMap`, `loadMap` (Peso `round(dist euclídea)` entero ≥ 1, validaciones, `LoadResult` sin lanzar) y `serializeMap` (JSON sin Pesos)
    - _Requirements: 5.1, 5.2, 5.9, 6.1, 6.3_
  - [x] 2.2 Crear `src/data/test-map.json` (Mapa_Prueba): ~10 Estaciones, exactamente 3 en Etapa 1 con ≥ 2 Tipos y `G[V_k]` conexo en toda Etapa
    - _Requirements: 5.10_
  - [x] 2.3 Pruebas de ejemplo: una por error de validación verificando `code` y mensaje en español
    - _Requirements: 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 6.2_
  - [x] 2.4 Pruebas de propiedad de `map.ts` con fast-check (≥ 100 casos)
    - **Property 1: Peso euclídeo redondeado** — **Validates: Requirements 5.2**
    - **Property 2: Coordenadas no enteras aceptadas** — **Validates: Requirements 5.9**
    - **Property 3: Ida y vuelta de la serialización** — **Validates: Requirements 6.3**
    - _Requirements: 5.2, 5.9, 6.3_
  - [x] 2.5 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 3. Dijkstra genérico
  - [x] 3.1 Implementar `core/dijkstra.ts`: `Graph<N>`, `dijkstra` con cola de prioridad y desempate por `key` menor, `distToType` (∞ si inalcanzable) y `pathTo`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_
  - [x] 3.2 Pruebas de ejemplo: resultados calculados a mano, nodo inalcanzable → ∞/`null` y Tipo más cercano en distancia distinto del más cercano en saltos
    - _Requirements: 7.4, 7.5, 7.6_
  - [x] 3.3 Prueba de propiedad con fast-check (≥ 100 casos)
    - **Property 4: Dijkstra minimiza la suma de Pesos** — **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_
  - [x] 3.4 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 4. Generación de Pasajeros
  - [x] 4.1 Implementar `core/passengers.ts`: `mulberry32`, `buildSchedule` (`revealTimes`, `T_k`) y `generatePassengers` (Poisson por Estación, media 20 s, origen/Tipo entre Estaciones_Visibles con `θ ≠ τ(s)`)
    - _Requirements: 8.1, 8.3, 8.4, 8.5, 8.6, 8.7, 8.9, 8.10_
  - [x] 4.2 Pruebas de propiedad con fast-check (≥ 100 casos)
    - **Property 8: P es determinista e independiente de las Líneas** — **Validates: Requirements 8.3**
    - **Property 9: P es prefijo-consistente** — **Validates: Requirements 8.11**
    - **Property 10: Pasajeros bien formados** — **Validates: Requirements 8.5, 8.6, 8.7**
    - _Requirements: 8.3, 8.5, 8.6, 8.7, 8.11_
  - [x] 4.3 Pruebas de propiedad temporales con fast-check (≥ 100 casos)
    - **Property 11: Rango temporal de P según la Etapa** — **Validates: Requirements 8.9, 8.10**
    - **Property 12: Tasa de aparición** — **Validates: Requirements 8.13**
    - _Requirements: 8.9, 8.10, 8.13_
  - [x] 4.4 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 5. Grafo expandido H
  - [x] 5.1 Implementar `core/expanded.ts`: `Line`, `buildExpanded` (aristas de viaje por pares consecutivos, arista de cierre en ciclo, transbordo de Peso 0) y `playerDistToType` (`d_H`, ∞ si el origen no está en ninguna Línea)
    - _Requirements: 9.1, 9.3, 9.4, 9.6_
  - [x] 5.2 Pruebas de ejemplo: transbordo obligatorio y de costo 0, origen sin Líneas → ∞ y una Línea en ciclo
    - _Requirements: 9.3, 9.6_
  - [x] 5.3 Pruebas de propiedad con fast-check (≥ 100 casos)
    - **Property 6: El transbordo no cuesta** — **Validates: Requirements 9.3**
    - **Property 7: Origen sin Líneas es inalcanzable** — **Validates: Requirements 9.6**
    - _Requirements: 9.3, 9.6_
  - [x] 5.4 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 6. Evaluación y teorema en código
  - [x] 6.1 Implementar `core/evaluate.ts`: `Thresholds` (1.10/1.25/1.50), `d*_k` por Dijkstra en `G[V_k]`, `d_H` por `playerDistToType`, memoización por `(origin, type)`, `P = ∅ ⇒ r = 1` y `3★`, y algún `d_H = ∞ ⇒ 0★`
    - _Requirements: 10.1, 10.7, 10.8, 10.9, 10.12, 10.13_
  - [x] 6.2 Pruebas de ejemplo: fronteras de umbral con igualdad, `∞ ⇒ 0★` y prueba de estrés con 4 000 Pasajeros
    - _Requirements: 10.7, 10.8_
  - [x] 6.3 Pruebas de propiedad con fast-check (≥ 100 casos)
    - **Property 5: Conexión por etapas** — **Validates: Requirements 11.1**
    - **Property 15: P vacío** — **Validates: Requirements 10.9, 10.13**
    - _Requirements: 10.9, 10.13, 11.1_
  - [x] 6.4 Pruebas de propiedad del teorema con fast-check (≥ 100 casos)
    - **Property 13: Cota inferior y razón ≥ 1** — **Validates: Requirements 11.2**
    - **Property 14: Monotonía de las Estrellas** — **Validates: Requirements 11.3**
    - _Requirements: 11.2, 11.3_
  - [x] 6.5 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 7. Board (SVG)
  - [x] 7.1 Implementar `ui/Board.tsx`: dibuja `G[V_k]` en SVG, formas por Tipo (●■▲★◆), Avenidas gris claro, Líneas de color (punteadas en retirada) y Buses con el color de su Línea
    - _Requirements: 12.1, 12.2, 12.3, 16.9_
  - [x] 7.2 Añadir el control de Etapa `k` para que el Board muestre exactamente `V_k`
    - _Requirements: 12.6_
  - [x] 7.3 Prueba RTL: por cada Etapa del Mapa_Prueba el Board renderiza exactamente las Estaciones de `V_k`
    - _Requirements: 12.6_
  - [x] 7.4 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 8. Editor de mapas (/editor)
  - [x] 8.1 Implementar `ui/editor/editorReducer.ts` puro: `ADD_STATION`/`MOVE_STATION` con snap a Cuadrito entero, `DELETE_STATION` (elimina la Estación y sus Avenidas), `SET_TYPE`, `SET_STAGE`, `ADD_EDGE`, `LOAD`
    - _Requirements: 13.1, 13.2, 13.3, 13.8_
  - [x] 8.2 Implementar `ui/editor/MapEditor.tsx`: lienzo en `/editor`, validación en vivo con `loadMap`, import/export JSON, fondo OpenStreetMap con atribución y carga del JSON en el juego
    - _Requirements: 13.4, 13.5, 13.6, 13.7_
  - [x] 8.3 Pruebas de propiedad del reducer con fast-check (≥ 100 casos)
    - **Property 17: Estaciones del editor en Cuadritos enteros** — **Validates: Requirements 13.1, 13.2**
    - **Property 18: Borrar una Estación elimina sus Avenidas** — **Validates: Requirements 13.3**
    - _Requirements: 13.1, 13.2, 13.3_
  - [x] 8.4 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 9. Mapa de Bogotá v1
  - [x] 9.1 (Sergio) Diseña el Mapa_Bogotá v1 (20–25 Estaciones) en el `/editor` y exporta a `src/data/bogota.json`; el Asistente deja el editor y las instrucciones listos
    - _Requirements: 14.1, 14.5_
  - [x] 9.2 Añadir pruebas de `loadMap` sobre `bogota.json` y un snapshot del mapa cargado
    - _Requirements: 14.5, 19.3_
  - [x] 9.3 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 10. Line_Editor y botón Evaluar
  - [x] 10.1 Implementar `core/lines.ts` (Line_Edit_Module): `editLines` puro con `create`, `extend`, `shorten` (desde una Punta), `close` (ciclo) y `delete`, máximo de 12 Líneas, solo sobre Avenidas y Avisos en español
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7_
  - [x] 10.2 Implementar `ui/LineEditor.tsx`: trazar/extender/acortar/cerrar/borrar delegando en `editLines`, selector de Etapa, Semilla fija y despliegue de los Avisos
    - _Requirements: 15.16, 15.17_
  - [x] 10.3 Añadir el botón Evaluar que invoca `evaluate` y dibuja los Caminos_Óptimos, las Estrellas, `S*` y `S_H`
    - _Requirements: 10.1, 11.2, 18.3_
  - [x] 10.4 Pruebas de propiedad de `lines.ts` con fast-check (≥ 100 casos)
    - **Property 19: Acortar un camino desde una Punta** — **Validates: Requirements 15.4**
    - **Property 27: Nunca más de 12 Líneas** — **Validates: Requirements 15.7, 16.22**
    - _Requirements: 15.4, 15.7_
  - [x] 10.5 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 11. Motor de simulación
  - [x] 11.1 Implementar `core/sim/step.ts`: `GameState`, `createGame` y `step` puro con subpasos ≤ 0,1 s y orden fijo; revelado cada 7 s; apariciones; Buses `1 + ⌊n/5⌋` que salen alternando Puntas, rebotan en caminos y conservan su Sentido_de_Marcha en ciclos a 1 Cuadrito/s
    - _Requirements: 16.1, 16.2, 16.5, 16.6, 16.7, 16.9, 16.10, 16.12, 16.13_
  - [x] 11.2 Implementar abordaje y permanencia según la Ruta en H, entregas, recálculo de Rutas e integración de `editLines` en partida (Línea_en_Retirada, Bus_en_Retirada, Descenso_Forzado, plazo 16.29, Avisos); la UI conecta `requestAnimationFrame` para llamar solo a `step`
    - _Requirements: 4.5, 16.15, 16.16, 16.20, 16.21, 16.22, 16.23, 16.24, 16.25, 16.26, 16.27, 16.28, 16.29, 16.34, 16.35, 16.36, 16.38, 16.39_
  - [x] 11.3 Pruebas de ejemplo con `dt` fijos: revelado, entrega, Transbordo, Descenso_Forzado, rebote en Punta, cierre de ciclo, Buses 4/5/12 → 1/2/3, ciclo recorrido hacia atrás y borrado de Línea en tránsito con su plazo
    - _Requirements: 16.30, 16.48_
  - [x] 11.4 Pruebas de propiedad del movimiento con fast-check (≥ 100 casos)
    - **Property 20: Número de Buses** — **Validates: Requirements 16.7**
    - **Property 21: Estación de salida de los Buses** — **Validates: Requirements 16.5, 16.6**
    - **Property 23: Simulación determinista** — **Validates: Requirements 16.42**
    - **Property 28: Progreso en los ciclos** — **Validates: Requirements 16.36, 16.39**
    - _Requirements: 16.5, 16.6, 16.7, 16.36, 16.39, 16.42_
  - [x] 11.5 Pruebas de propiedad de la retirada y la edición en partida con fast-check (≥ 100 casos)
    - **Property 22: Ningún Pasajero a bordo de un Bus inexistente, y plazo de retirada** — **Validates: Requirements 16.29, 16.30, 16.49**
    - **Property 25: Acortar se rechaza exactamente cuando hay un Bus en el tramo** — **Validates: Requirements 16.20**
    - **Property 26: Una Línea_en_Retirada no se puede editar** — **Validates: Requirements 16.21**
    - _Requirements: 16.20, 16.21, 16.29, 16.30, 16.49_
  - [x] 11.6 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 12. Espera y condiciones de fin de partida
  - [x] 12.1 Implementar en `step` el contador de espera `ω`: avanza solo en Estación, congelado a bordo, se reinicia a 0 en toda bajada (Transbordo, falta de Ruta, Descenso_Forzado) y `ω > 60 s ⇒ derrota`
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.8_
  - [x] 12.2 Implementar la victoria a los 390 s y la evaluación final con la Etapa `k` vigente y `P` en `[0, t]` reutilizando `evaluate`
    - _Requirements: 16.43, 17.5, 17.6, 17.7_
  - [x] 12.3 Pruebas de ejemplo: derrota a 61 s y no a 60 s
    - _Requirements: 17.4, 17.8_
  - [x] 12.4 Prueba de propiedad con fast-check (≥ 100 casos)
    - **Property 24: Reinicio del contador de espera** — **Validates: Requirements 17.3**
    - _Requirements: 17.3_
  - [x] 12.5 Prueba de propiedad con fast-check (≥ 100 casos)
    - **Property 16: Puntuación idéntica con y sin simulación** — **Validates: Requirements 17.7, 18.3**
    - _Requirements: 17.7, 18.3_
  - [x] 12.6 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 13. HUD y pantallas finales
  - [x] 13.1 Implementar `ui/HUD.tsx`: reloj, Líneas restantes (las Líneas_en_Retirada cuentan como usadas), contadores de espera y Avisos de `editLines`; oculta `S*`, `S_H`, `r` y Estrellas en partida
    - _Requirements: 18.1, 18.2, 18.9_
  - [x] 13.2 Implementar la pantalla de victoria en `ui/FinalScreens.tsx`: Estrellas, `S*`, `S_H`, `r` y Entregados
    - _Requirements: 18.4, 18.5_
  - [x] 13.3 Implementar la pantalla de derrota: 0★, Caminos_Óptimos, `S_H` frente a `S*`, Entregados y botones de misma y otra Semilla
    - _Requirements: 18.6, 18.7, 18.8_
  - [x] 13.4 Pruebas RTL del HUD y de las pantallas finales
    - _Requirements: 18.1, 18.4, 18.6_
  - [x] 13.5 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 14. Mapa de Bogotá completo y balance
  - [x] 14.1 (Sergio) Diseña el Mapa_Bogotá completo (~50 Estaciones, ~80 Avenidas) en el `/editor` y exporta a `src/data/bogota.json`; el Asistente deja el editor y las instrucciones listos
    - _Requirements: 14.1, 14.2, 14.3_
  - [x] 14.2 (Equipo) Define jugando los valores de Tasa_de_Aparición, velocidad y umbrales; el Asistente los aplica en las constantes del Core y los registra en `docs/`
    - _Requirements: 14.4_
  - [x] 14.3 Añadir pruebas de `loadMap` sobre `bogota.json` en todas las Etapas
    - _Requirements: 14.5, 19.3_
  - [x] 14.4 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 15. Documento matemático
  - [x] 15.1 Redactar `docs/matematica.md` (2–3 págs): definiciones, reglas como propiedades, demostraciones de tres propiedades clave (cota inferior `S_H ≥ S*`, monotonía, transbordo sin costo) y limitaciones (sin capacidad, `S*` con Líneas ilimitadas, NP-difícil)
    - _Requirements: 20.1, 20.2, 20.5, 20.6_
  - [x] 15.2 Añadir la tabla definición → archivo, la declaración de uso de IA y las referencias (Johnsonbaugh, Levin)
    - _Requirements: 20.3, 20.4_
  - [x] 15.3 (Equipo) Revisa el documento matemático; el Asistente incorpora las correcciones
    - _Requirements: 20.1_
  - [x] 15.4 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [x] 16. Video y cierre
  - [x] 16.1 Redactar el guion del Video por partes (Kevin 0:00–0:30, Mariana 0:30–1:30, Sergio 1:30–2:30, Cristian 2:30–3:30, todos 3:30–4:00)
    - _Requirements: 21.1_
  - [x] 16.2 (Equipo) Graba el Video según el guion; el Asistente deja el guion y el checklist listos
    - _Requirements: 21.2_
  - [x] 16.3 Actualizar el `README.md` con los enlaces (URL de Vercel, Video), completar `docs/reparto.md` y cerrar las HU con evidencia en `docs/evidencias/`
    - _Requirements: 3.1, 21.3_
  - [x] 16.4 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

- [ ] 17. (OPCIONAL) Red real de TransMilenio
  - [ ]* 17.1 (Equipo) Diseña la red real de TransMilenio en el `/editor` y exporta a `src/data/transmilenio.json`; el Asistente deja el editor y las instrucciones listos
    - _Requirements: 22.1, 22.2_
  - [ ]* 17.2 Añadir pruebas de `loadMap` y de evaluación con la misma Semilla sobre `transmilenio.json`
    - _Requirements: 22.3_
  - [ ]* 17.3 Checkpoint: correr npm test, lint y build; detenerse y esperar el visto bueno de Sergio
    - _Requirements: 2.8_

## Notes

- Las Tasks 1–10 cierran el AVANCE y las Tasks 11–16 la ENTREGA FINAL; la Task 17 es opcional.
- Las sub-tareas marcadas con `*` (solo en la Task 17) son opcionales y pueden omitirse; el resto, incluidas todas las pruebas, es obligatorio.
- Cada prueba de propiedad se implementa con fast-check (≥ 100 casos), cita su número de Property y el requisito que valida.
- Cada Checkpoint exige `npm test`, `lint` y `build` en verde y el visto bueno de Sergio (Req 2.8) antes de la siguiente Task.
- Las sub-tareas con prefijo `(Sergio)` o `(Equipo)` las ejecuta una persona; en ellas el Asistente deja el código y las instrucciones listos.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.4", "1.5"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["1.6"] },
    { "id": 4, "tasks": ["2.1", "2.2"] },
    { "id": 5, "tasks": ["2.3"] },
    { "id": 6, "tasks": ["2.4"] },
    { "id": 7, "tasks": ["2.5"] },
    { "id": 8, "tasks": ["3.1"] },
    { "id": 9, "tasks": ["3.2"] },
    { "id": 10, "tasks": ["3.3"] },
    { "id": 11, "tasks": ["3.4"] },
    { "id": 12, "tasks": ["4.1"] },
    { "id": 13, "tasks": ["4.2"] },
    { "id": 14, "tasks": ["4.3"] },
    { "id": 15, "tasks": ["4.4"] },
    { "id": 16, "tasks": ["5.1"] },
    { "id": 17, "tasks": ["5.2"] },
    { "id": 18, "tasks": ["5.3"] },
    { "id": 19, "tasks": ["5.4"] },
    { "id": 20, "tasks": ["6.1"] },
    { "id": 21, "tasks": ["6.2"] },
    { "id": 22, "tasks": ["6.3"] },
    { "id": 23, "tasks": ["6.4"] },
    { "id": 24, "tasks": ["6.5"] },
    { "id": 25, "tasks": ["7.1"] },
    { "id": 26, "tasks": ["7.2"] },
    { "id": 27, "tasks": ["7.3"] },
    { "id": 28, "tasks": ["7.4"] },
    { "id": 29, "tasks": ["8.1"] },
    { "id": 30, "tasks": ["8.2", "8.3"] },
    { "id": 31, "tasks": ["8.4"] },
    { "id": 32, "tasks": ["9.1"] },
    { "id": 33, "tasks": ["9.2"] },
    { "id": 34, "tasks": ["9.3"] },
    { "id": 35, "tasks": ["10.1"] },
    { "id": 36, "tasks": ["10.2", "10.4"] },
    { "id": 37, "tasks": ["10.3"] },
    { "id": 38, "tasks": ["10.5"] },
    { "id": 39, "tasks": ["11.1"] },
    { "id": 40, "tasks": ["11.2"] },
    { "id": 41, "tasks": ["11.3"] },
    { "id": 42, "tasks": ["11.4"] },
    { "id": 43, "tasks": ["11.5"] },
    { "id": 44, "tasks": ["11.6"] },
    { "id": 45, "tasks": ["12.1"] },
    { "id": 46, "tasks": ["12.2"] },
    { "id": 47, "tasks": ["12.3"] },
    { "id": 48, "tasks": ["12.4"] },
    { "id": 49, "tasks": ["12.5"] },
    { "id": 50, "tasks": ["12.6"] },
    { "id": 51, "tasks": ["13.1", "13.2"] },
    { "id": 52, "tasks": ["13.3"] },
    { "id": 53, "tasks": ["13.4"] },
    { "id": 54, "tasks": ["13.5"] },
    { "id": 55, "tasks": ["14.1"] },
    { "id": 56, "tasks": ["14.2", "14.3"] },
    { "id": 57, "tasks": ["14.4"] },
    { "id": 58, "tasks": ["15.1"] },
    { "id": 59, "tasks": ["15.2"] },
    { "id": 60, "tasks": ["15.3"] },
    { "id": 61, "tasks": ["15.4"] },
    { "id": 62, "tasks": ["16.1"] },
    { "id": 63, "tasks": ["16.2"] },
    { "id": 64, "tasks": ["16.3"] },
    { "id": 65, "tasks": ["16.4"] },
    { "id": 66, "tasks": ["17.1"] },
    { "id": 67, "tasks": ["17.2"] },
    { "id": 68, "tasks": ["17.3"] }
  ]
}
```
