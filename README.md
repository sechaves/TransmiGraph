# TransmiGraph

Juego web tipo *Mini Metro* sobre un mapa inspirado en **Bogotá y TransMilenio**. El jugador
traza Líneas de buses sobre un grafo de Estaciones y Avenidas para llevar Pasajeros a su
destino, y la partida se puntúa comparando **su** red con el **óptimo** calculado con el
algoritmo de **Dijkstra**. El eje del proyecto es la **teoría de grafos**.

## Enlaces

- **Demo (Vercel):** [URL de Vercel: pendiente — ver `docs/configuracion-github-vercel.md`]
- **Video (3–4 min):** [URL del Video: pendiente]
- **Documento matemático:** [`docs/matematica.md`](docs/matematica.md)

> Los dos primeros enlaces los pegan Sergio / el Equipo tras **desplegar** en Vercel (pasos en
> [`docs/configuracion-github-vercel.md`](docs/configuracion-github-vercel.md)) y **grabar** el
> Video (guion en [`docs/guion-video.md`](docs/guion-video.md)).

## Qué es el juego

- El mapa es un **grafo ponderado no dirigido** `G = (V, E, w)`: las Estaciones son vértices,
  las Avenidas aristas y el Peso es la distancia euclídea redondeada (entero ≥ 1).
- Cada Estación tiene un **Tipo** (una de cinco formas: ● ■ ▲ ★ ◆) y cada **Pasajero** quiere
  llegar a alguna Estación de un Tipo **distinto** del de su origen.
- El mapa se **revela por Etapas**: empieza con 3 Estaciones y crece cada 7 s.
- El jugador traza hasta **12 Líneas**; los **Buses** recorren esas Líneas (una Línea con `n`
  Estaciones tiene `1 + ⌊n/5⌋` Buses) y los transbordos entre Líneas no cuestan.
- Al **Evaluar** o al terminar la partida, la nota son **Estrellas** (0 a 3) según la razón
  `r = S_H / S*` entre el costo de la red del jugador y el óptimo. Se demuestra que `r ≥ 1`
  (ver el documento matemático).

## Stack

- **Vite** + **React 19** + **TypeScript** (SPA, sin backend ni base de datos).
- **React Router** para las rutas `/` y `/editor`.
- **Vitest** + **React Testing Library** + **fast-check** (pruebas de ejemplo y de propiedad).
- **ESLint** para el *linting* de `src`.
- SVG para dibujar el mapa, las Líneas y los Buses.

## Cómo correr

Requiere **Node.js** (18+ recomendado) y npm.

```bash
npm install     # instalar dependencias
npm run dev     # servidor de desarrollo (Vite) en http://localhost:5173
npm test        # ejecutar todas las pruebas (vitest --run, sin watch)
npm run lint    # ESLint sobre src
npm run build   # type-check (tsc -b) + build de producción en dist/
npm run preview # previsualizar el build de producción
```

## Rutas

- **`/`** — el **juego**: Board (SVG), editor de Líneas, botón **Evaluar**, HUD y pantallas
  finales.
- **`/editor`** — el **Map_Editor**: crear/editar mapas con *snap* a la cuadrícula, validación
  en vivo e import/export JSON, con fondo de OpenStreetMap.

## Estructura del proyecto

```
src/
  core/      Lógica pura (sin DOM), probada con Vitest en entorno Node:
             map.ts · dijkstra.ts · expanded.ts · passengers.ts ·
             evaluate.ts · lines.ts · sim/step.ts  (+ sus *.test.ts)
  ui/        Interfaz React + SVG: Board, LineEditor, HUD, FinalScreens,
             editor/ (Map_Editor) y el bucle de juego (useGameLoop)
  data/      Mapas en JSON: test-map.json y bogota.json
docs/        Documentación (ver abajo)
```

El Core concentra toda la matemática y se prueba **sin navegador**; la UI solo dibuja e invoca
`step(state, dt)` durante la partida. Esta separación (Req 4) permite repartir el trabajo y
probar el modelo de forma aislada.

## Documentación (`docs/`)

- [`docs/matematica.md`](docs/matematica.md) — documento matemático: definiciones, reglas como
  propiedades, demostraciones (`S_H ≥ S*`, monotonía de las Estrellas, transbordo sin costo) y
  limitaciones.
- [`docs/guion-video.md`](docs/guion-video.md) — guion del Video por tramos y checklist de
  grabación.
- [`docs/reparto.md`](docs/reparto.md) — reparto del trabajo entre los integrantes.
- [`docs/uso-ia.md`](docs/uso-ia.md) — declaración de uso de IA.
- [`docs/balance.md`](docs/balance.md) — parámetros de balance del juego (Tasa de Aparición,
  velocidad de Buses, umbrales de Estrellas).
- [`docs/instrucciones-mapa-bogota.md`](docs/instrucciones-mapa-bogota.md) — cómo diseñar el
  Mapa de Bogotá en el editor y exportarlo a `src/data/bogota.json`.
- [`docs/configuracion-github-vercel.md`](docs/configuracion-github-vercel.md) — pasos para el
  primer *push*, crear los Issues y el GitHub Project, y desplegar en Vercel.
- [`docs/historias-usuario/`](docs/historias-usuario/) — las historias de usuario (una por Task).
- [`docs/evidencias/`](docs/evidencias/) — evidencia de cierre de cada HU.

## Organización del trabajo

El trabajo se organiza en **historias de usuario** (una por Task del plan), gestionadas en un
**GitHub Project** con las columnas **Backlog → En progreso → En revisión → Hecho**. Cada HU se
cierra con un Pull Request que incluye `Closes #N` y su evidencia en `docs/evidencias/HU-XX/`.
Los detalles del flujo están en
[`docs/configuracion-github-vercel.md`](docs/configuracion-github-vercel.md).

## Uso de IA

Parte del proyecto se desarrolló con el asistente de IA **Kiro** (especificación, código,
pruebas y borradores de documentación) bajo la dirección del Equipo. El detalle está en
[`docs/uso-ia.md`](docs/uso-ia.md) y en el documento matemático.
