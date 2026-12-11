# TransmiGraph

Juego web tipo *Mini Metro* sobre un mapa inspirado en **Bogotá y TransMilenio**. El jugador
traza Líneas de buses sobre un grafo de Estaciones y Avenidas para llevar Pasajeros a su
destino; la partida se puntúa comparando **su** red con el **óptimo** calculado con
**Dijkstra**. El eje del proyecto es la **teoría de grafos**.

- **Demo (Vercel):** https://transmigraph.vercel.app/
- **Documento matemático:** [`docs/matematica.md`](docs/matematica.md)

---

## Qué es el juego

- El mapa es un **grafo ponderado no dirigido** `G = (V, E, w)`: Estaciones = vértices,
  Avenidas = aristas, Peso = distancia euclídea redondeada (entero ≥ 1).
- Cada Estación tiene un **Tipo** (● ■ ▲ ★ ◆); cada **Pasajero** quiere llegar a una
  Estación de un Tipo distinto al de su origen.
- El mapa se **revela por Etapas**: arranca con 3 Estaciones y crece cada ~7 s.
- El jugador traza hasta **10 Líneas**; una Línea de `n` Estaciones tiene `1 + ⌊n/5⌋` Buses.
- La puntuación son **Estrellas (0–3)** según la razón `r = S_H / S*` entre la red del
  jugador y el óptimo. Se demuestra que `r ≥ 1` (ver el documento matemático).

---

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | React 19 + TypeScript + Vite (SPA, sin backend) |
| Enrutamiento | React Router (`/` juego, `/editor` editor de mapas) |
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
               evaluate.ts     puntuación S_H / S*
               lines.ts        edición de líneas (create/extend/insert/…)
               sim/step.ts     motor de simulación (buses, abordajes, ω)
  ui/        Interfaz React + SVG:
               Board.tsx       mapa SVG con estaciones, líneas y buses
               MatchView.tsx   pantalla de partida en vivo
               MatchHUD.tsx    HUD (reloj, velocidad, mayor espera)
               useGameLoop.ts  bucle rAF que avanza step()
               editor/         Map_Editor (ruta /editor)
  data/
    bogota.json   62 estaciones del Mapa Bogotá con etapas asignadas
```

El Core concentra toda la matemática y se prueba **sin navegador**; la UI solo dibuja e
invoca `step(state, dt)`. Esta separación permite desarrollar y probar el motor de forma
aislada.

---

## Estado del desarrollo

El proyecto se desarrolla con **Kiro** mediante specs versionadas en `.kiro/specs/`.
Cada spec tiene `requirements.md`, `design.md` y `tasks.md`; el estado de las tareas
(completadas / pendientes) se guarda en `tasks.meta.json`.

### Specs completadas ✅

| Spec | Qué implementa |
|---|---|
| `transmigraph` | Scaffold, Core (grafo, Dijkstra, pasajeros, evaluate, step), Board, LineEditor, Mapa Bogotá v1, documento matemático |
| `transmigraph-ux` | Mapa real Bogotá (62 est.), trazado por arrastre, leyenda, símbolos de pasajero, offsets de líneas, deshacer/rehacer, modo comparación |
| `transmigraph-partida` | Fase 1 del modo partida: reloj, revelado de estaciones/pasajeros, buses interpolados, HUD (x1/x2, pausar, reiniciar), indicador de espera ω, trazado en vivo |
| `partida-buses-en-vivo` | Bugfix: `reconcileBuses` — las líneas dibujadas en vivo ahora generan buses (antes no se creaban al editar durante la partida) |

### Specs en curso ⏳

| Spec | Estado | Qué implementa |
|---|---|---|
| `partida-ajustes` | **2 de 4 tareas completadas** | Buses x15 ✅ · Máx 10 troncales ✅ · Zoom gradual (500 ms) ⏳ · Revelado ~1 est/7 s ⏳ |

### Specs pendientes (en este orden) 🔜

| Spec | Qué implementa |
|---|---|
| `partida-abordaje` | Bugfix: pasajeros que nunca abordan los buses (exploración de causa raíz → arreglo) |
| `partida-trazado` | Trazado mejorado: insertar estación en tramo A→X→B, encadenar varias en un gesto, fantasma de polilínea, animación de confirmación |

---

## Para colaboradores

Si ya eres colaborador del repo:

```bash
git clone https://github.com/sechaves/TransmiGraph.git
cd TransmiGraph
npm install
```

Abre la carpeta en **VS Code con Kiro instalado**. Las specs aparecen automáticamente en el
panel de Kiro. Para retomar la ejecución desde donde está el proyecto, escribe en el chat
de Kiro:

> Continúa ejecutando las specs pendientes en este orden:
> 1. `partida-ajustes` — faltan tareas 3 (zoom gradual) y 4 (revelado 1 est/7 s)
> 2. `partida-abordaje` — bugfix pasajeros
> 3. `partida-trazado` — trazado mejorado
>
> Ejecuta tarea por tarea, con checkpoint y commit+push después de cada tarea de
> nivel superior. El estado actual está en los `tasks.meta.json` de cada spec.

Para que el push funcione necesitas autenticarte con `gh`:

```bash
gh auth login
```

---

## Documentación (`docs/`)

| Archivo | Contenido |
|---|---|
| [`docs/matematica.md`](docs/matematica.md) | Documento matemático: definiciones, propiedades, demostraciones |
| [`docs/balance.md`](docs/balance.md) | Parámetros de balance (tasa de aparición, velocidad de buses, umbrales) |
| [`docs/reparto.md`](docs/reparto.md) | Reparto del trabajo entre integrantes |
| [`docs/uso-ia.md`](docs/uso-ia.md) | Declaración de uso de IA (Kiro) |
| [`docs/guion-video.md`](docs/guion-video.md) | Guion del video de presentación |

---

## Uso de IA

Este proyecto se desarrolla con el asistente **Kiro** (especificación, código, pruebas y
documentación) bajo la dirección del equipo. El detalle está en
[`docs/uso-ia.md`](docs/uso-ia.md).
