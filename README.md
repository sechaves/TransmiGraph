# TransmiGraph

Juego web tipo *Mini Metro* sobre un mapa inspirado en **Bogotá y TransMilenio**. El jugador
traza Líneas de buses sobre un grafo de Estaciones y Avenidas para llevar Pasajeros a su
destino; la partida se puntúa comparando **su** red con una **red de referencia factible**
(diseñada respetando el tope de 10 troncales), midiendo distancias con **Dijkstra**. El eje
del proyecto es la **teoría de grafos**.

- **Demo (Vercel):** https://transmigraph.vercel.app/
- **Documento matemático:** [`docs/matematica.md`](docs/matematica.md)

---

## Qué es el juego

- El mapa es un **grafo ponderado no dirigido** `G = (V, E, w)`: Estaciones = vértices,
  Avenidas = aristas, Peso = distancia euclídea redondeada (entero ≥ 1).
- Cada Estación tiene un **Tipo** (● ■ ▲ ★ ◆); cada **Pasajero** quiere llegar a una
  Estación de un Tipo distinto al de su origen.
- El mapa se **revela por Etapas**: arranca con 3 Estaciones y crece cada ~7 s.
- El jugador traza hasta **10 Líneas** (troncales); una Línea de `n` Estaciones tiene `1 + ⌊n/5⌋` Buses.
- La puntuación son **Estrellas (0-3)** según la razón `r = S_H / S_ref` entre la red del
  jugador y la **red de referencia**. Trazar igual o mejor que la referencia da `r ≤ 1` y
  3 estrellas; peor, menos estrellas (ver el documento matemático).

---

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | React 19 + TypeScript + Vite (SPA, sin backend) |
| Enrutamiento | React Router (`/` juego, `/editor` editor de mapas) |
| Animaciones | `motion` (framer-motion) + CSS propio, respetando `prefers-reduced-motion` |
| Gráficos | SVG (mapa, líneas, buses, pasajeros) |
| Pruebas | Vitest + React Testing Library + fast-check |
| Linting | ESLint |
| Deploy | Vercel (auto-deploy desde `main`) |

---

## Cómo correr localmente

Requiere **Node.js 18+** y npm.

```bash
git clone https://github.com/sechaves/TransmiGraph.git
cd TransmiGraph
npm install
npm run dev        # servidor en http://localhost:5173
```

Otros comandos:

```bash
npm test           # todas las pruebas (vitest --run, sin watch)
npm run lint       # ESLint sobre src/
npm run build      # type-check + build de producción en dist/
npm run preview    # previsualizar el build de producción
```

---

## Estructura del proyecto

```
src/
  core/      Lógica pura (sin DOM), probada en Node:
               map.ts          grafo completo, carga y validación del mapa
               dijkstra.ts     distancias mínimas en G[V_k]
               expanded.ts     grafo expandido H (transbordos)
               passengers.ts   generación determinista de pasajeros
               evaluate.ts     puntuación S_H / S_ref (modo referencia)
               lines.ts        edición de líneas (create/extend/insert/...)
               sim/step.ts     motor de simulación (buses, abordajes, ω)
  ui/        Interfaz React + SVG:
               Board.tsx       mapa SVG con estaciones, líneas y buses
               MatchView.tsx   pantalla de partida en vivo
               MatchHUD.tsx    HUD (reloj, velocidad, mayor espera)
               useGameLoop.ts  bucle rAF que avanza step()
               screens/        pantallas (fin de partida, instrucciones)
               anim/           primitivas de animación propias
               editor/         Map_Editor (ruta /editor)
  data/
    bogota.json              62 estaciones del Mapa Bogotá con etapas asignadas
    referencia-bogota.json   red de referencia (10 troncales) para la nota
```

El Core concentra toda la matemática y se prueba **sin navegador**; la UI solo dibuja e
invoca `step(state, dt)`. Esta separación permite desarrollar y probar el motor aislado.

---

## Estado del desarrollo

El proyecto se desarrolla con **Kiro** mediante specs versionadas en `.kiro/specs/`.
Cada spec tiene `requirements.md`, `design.md` y `tasks.md`; el estado de las tareas
se guarda en `tasks.meta.json`.

### Specs completadas

| Spec | Qué implementa |
|---|---|
| `transmigraph` | Scaffold, Core (grafo, Dijkstra, pasajeros, evaluate, step), Board, LineEditor, Mapa Bogotá v1, documento matemático |
| `transmigraph-ux` | Mapa real Bogotá (62 est.), trazado por arrastre, leyenda, símbolos de pasajero, offsets de líneas, deshacer/rehacer, modo comparación |
| `transmigraph-partida` | Modo partida: reloj, revelado, buses interpolados, HUD (x1/x2, pausar, reiniciar), indicador de espera ω, trazado en vivo |
| `partida-buses-en-vivo` | Bugfix: `reconcileBuses` -- las líneas dibujadas en vivo generan buses |
| `partida-ajustes` | Buses más rápidos, tope de 10 troncales, zoom gradual (500 ms) y revelado ~1 est/7 s |
| `partida-abordaje` | Bugfix: pasajeros que no abordaban los buses (causa raíz + arreglo) |
| `partida-trazado` | Trazado mejorado: insertar en tramo, encadenar en un gesto, fantasma de polílinea, animación de confirmación |
| `mejoras-core` | Ajustes del motor y de la evaluación (pantalla de fin de partida, balance) |
| `mejoras-visual` | Flujo de pantallas simplificado (inicio / partida), enlace al repo, créditos, modo diseño |
| `optimo-referencia` | La nota se mide contra una **red de referencia factible** (≤ 10 troncales), no contra el óptimo absoluto inalcanzable |

> En la rama `feat/animaciones` se añaden animaciones profesionales (menú, HUD, fin de
> partida e instrucciones) con `motion` + CSS propio, respetando `prefers-reduced-motion`.

---

## Documentación (`docs/`)

| Archivo | Contenido |
|---|---|
| [`docs/matematica.md`](docs/matematica.md) | Documento matemático: definiciones, propiedades, demostraciones |
| [`docs/balance.md`](docs/balance.md) | Parámetros de balance (aparición, velocidad de buses, umbrales) |
| [`docs/reparto.md`](docs/reparto.md) | Reparto del trabajo entre integrantes |
| [`docs/uso-ia.md`](docs/uso-ia.md) | Declaración de uso de IA (Kiro) |
| [`docs/dossier-video.md`](docs/dossier-video.md) | Dossier técnico del juego para preparar el video |
| [`docs/guion-video.md`](docs/guion-video.md) | Guión del video de presentación |

---

## Uso de IA

Este proyecto se desarrolla con el asistente **Kiro** (especificación, código, pruebas y
documentación) bajo la dirección del equipo. El detalle está en
[`docs/uso-ia.md`](docs/uso-ia.md).
