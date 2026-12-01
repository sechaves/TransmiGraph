# Guion del Video — TransmiGraph (sub-tarea 16.1)

> **Borrador del Asistente (Kiro).** Lo redactó la IA durante la Task 16 (sub-tarea 16.1)
> a partir de `requirements.md`, `design.md`, `docs/matematica.md` y `docs/reparto.md`.
> El Equipo lo usa como guion para **grabar** el Video en la sub-tarea 16.2 (Req 21.2).
> Los tiempos son **orientativos**: lo obligatorio es que el Video dure entre **3 y 4 minutos**
> (Req 21.1) y que cada integrante exponga su tramo (Req 21.2). Ajusten el texto a su propio
> ritmo; es mejor decir menos y que se entienda que atropellar todos los puntos.

## Reparto de tramos (Req 21.2)

| Tramo | Integrante | Foco en la rúbrica |
| --- | --- | --- |
| 0:00 – 0:30 | **Kevin** | Presentación: de qué trata el juego y su eje del curso (grafos) |
| 0:30 – 1:30 | **Mariana** | Modelo matemático: objetos definidos y reglas como propiedades |
| 1:30 – 2:30 | **Sergio** | Demo en vivo: el juego funcionando y qué código implementa cada definición |
| 2:30 – 3:30 | **Cristian** | Rigor: Dijkstra, grafo `H`, teorema `S_H ≥ S*` y verificación con pruebas |
| 3:30 – 4:00 | **Los cuatro** | Cierre: documento, organización, qué aprendieron y limitaciones |

La rúbrica de video del enunciado valora cuatro ejes, y el guion los reparte así:
**modelado** (Kevin + Mariana), **rigor** (Cristian), **aplicación / demo** (Sergio) y
**documento y organización** (cierre de los cuatro).

---

## 0:00 – 0:30 · Kevin — Presentación y eje del curso

**En pantalla:** portada con el nombre *TransmiGraph*, un pantallazo del juego (`/`) con el
Mapa de Bogotá y alguna Línea trazada. Opcional: logo del curso / título del proyecto.

**Qué decir (bullets):**
- Somos el Equipo [nombres] y presentamos **TransmiGraph**, un juego web tipo *Mini Metro*
  sobre un mapa inspirado en Bogotá y TransMilenio.
- El jugador **traza Líneas de buses** sobre un grafo de Estaciones y Avenidas para llevar
  Pasajeros a su destino.
- El **eje del curso** es la **teoría de grafos**: el mapa es un grafo ponderado y la nota de
  la partida sale de comparar la red del jugador con el **óptimo** calculado con **Dijkstra**.
- En los próximos minutos mostramos el **modelo matemático**, el **juego funcionando**, la
  **demostración** central y cómo organizamos el trabajo.

**Transición:** «Mariana explica el modelo matemático».

---

## 0:30 – 1:30 · Mariana — El modelo matemático

**En pantalla:** diagrama o esquema (puede ser una diapositiva) con `G = (V, E, w)`, los cinco
Tipos (● ■ ▲ ★ ◆) y la idea de **revelado por Etapas** (`V₁ ⊆ V₂ ⊆ … ⊆ V`). Útil tener
abierto `docs/matematica.md` §2 por si se quiere mostrar la notación.

**Qué decir (bullets):**
- El mapa es un **grafo ponderado no dirigido** `G = (V, E, w)`: las **Estaciones** son
  vértices, las **Avenidas** aristas y el **Peso** es la distancia euclídea redondeada
  (entero ≥ 1).
- Cada Estación tiene un **Tipo** (una de cinco formas) y cada **Pasajero** `p = (s, θ)` quiere
  llegar a **alguna** Estación de un Tipo **distinto** del de su origen (`θ ≠ τ(s)`).
- El mapa se **revela por Etapas**: empieza con 3 Estaciones y va creciendo cada 7 s; en la
  Etapa `k` solo existe el subgrafo `G[V_k]`.
- Lo importante: **las reglas del juego son propiedades de estos objetos**. Por ejemplo,
  «el transbordo no cuesta» es que ciertas aristas tienen Peso 0, y «la nota nunca mejora al
  óptimo» es la desigualdad `S_H ≥ S*`.
- Los **Pasajeros** se generan con una **Semilla** de forma **determinista** (misma Semilla →
  mismos Pasajeros), independiente de las Líneas que trace el jugador.

**Transición:** «Sergio enseña el juego funcionando».

---

## 1:30 – 2:30 · Sergio — Demo en vivo (aplicación)

**En pantalla:** el navegador con la app desplegada (o `npm run dev`). Seguir este orden para
que se vea rápido y sin titubeos (ver el checklist de grabación más abajo).

**Qué mostrar y decir (bullets):**
- **Editor (`/editor`):** abrir el editor, mostrar el Mapa de Bogotá cargado (o crear 2–3
  Estaciones con *snap* a la cuadrícula y una Avenida) y señalar la **validación en vivo** y el
  **import/export JSON**. *Esto implementa `src/core/map.ts` (`loadMap`) y el reducer del editor.*
- **Juego (`/`):** trazar **dos Líneas** que compartan una Estación (para que se vea un
  **transbordo**) y pulsar **Evaluar**: aparecen los **Caminos_Óptimos**, las **Estrellas**,
  `S*` y `S_H`. *Esto es `src/core/evaluate.ts` + `src/core/expanded.ts`.*
- **Partida:** iniciar la simulación con una **Semilla fija**; mostrar los **Buses** saliendo
  (una Línea con `n` Estaciones tiene `1 + ⌊n/5⌋` Buses), recogiendo Pasajeros y las
  **pantallas finales** de victoria/derrota con la nota. *Esto es `src/core/sim/step.ts` y
  `src/ui/FinalScreens.tsx`.*
- Mencionar al pasar: «cada cosa que ven en pantalla está en un módulo del Core probado aparte;
  la UI solo dibuja y llama a `step`».

**Transición:** «Cristian explica por qué la nota es matemáticamente correcta».

---

## 2:30 – 3:30 · Cristian — Rigor: Dijkstra, grafo H y el teorema

**En pantalla:** `docs/matematica.md` §4a (la demostración de `S_H ≥ S*`) y, si da tiempo, el
archivo de prueba `src/core/evaluate.theorem.property.test.ts`.

**Qué decir (bullets):**
- El **óptimo** `d*_k(s, θ)` es la mínima distancia en `G[V_k]` del origen a la Estación más
  cercana del Tipo pedido, y se calcula con **Dijkstra** (`src/core/dijkstra.ts`).
- La red del jugador se modela con un **grafo expandido `H`**: vértices `(v, j)` = Estación `v`
  vista desde la Línea `j`, aristas de **viaje** con el Peso de la Avenida y aristas de
  **transbordo** de **Peso 0**. `d_H(s, θ)` es la distancia real en esa red.
- **Teorema central (cota inferior):** para todo Pasajero, `d*_k(p) ≤ d_H(p)`; sumando,
  `S* ≤ S_H`, así que la razón `r = S_H / S* ≥ 1`.
- **Idea de la prueba (proyección):** todo camino en `H` se «proyecta» a un paseo en `G[V_k]`
  del **mismo peso** (los viajes conservan su Peso y los transbordos aportan 0); como `d*` es el
  mínimo sobre **todos** los paseos, no puede superar a `d_H`. Por eso **nunca** se puede
  «ganarle» al óptimo: lo mejor es acercar `r` a 1.
- **Verificación en código:** esto no es solo teoría; la **Property 13** comprueba `r ≥ 1` con
  **fast-check** sobre ≥ 100 mapas y redes aleatorias, y la **Property 14** comprueba la
  **monotonía de las Estrellas**. Las demostraciones y su prueba están enlazadas en
  `docs/matematica.md` §4 y §6.

**Transición:** «Para cerrar, entre los cuatro».

---

## 3:30 – 4:00 · Los cuatro — Cierre: documento, organización y limitaciones

**En pantalla:** el repositorio en GitHub (pestaña **Projects** con las HU en **Hecho** y el
árbol de `docs/`). Opcional: `docs/matematica.md` y `docs/reparto.md`.

**Qué decir (bullets, repartido entre los cuatro):**
- **Documento y organización:** el modelo y las demostraciones están en `docs/matematica.md`;
  el trabajo se organizó en **16 historias de usuario** con su **GitHub Project** (Backlog →
  En progreso → En revisión → Hecho) y el reparto está en `docs/reparto.md`.
- **Qué aprendimos:** [cada integrante dice una frase corta; p. ej. cómo Dijkstra y los grafos
  ponderados modelan un problema real de transporte].
- **Limitaciones del modelo** (de `docs/matematica.md` §5): los Buses **no tienen capacidad**;
  el óptimo `S*` supone **Líneas ilimitadas**, por eso `r ≥ 1` siempre; y hallar las 12 mejores
  Líneas es **NP-difícil**, así que al perder mostramos los Caminos_Óptimos, no «la red óptima».
- **Uso de IA:** declaramos en `docs/uso-ia.md` y en el documento matemático que usamos el
  asistente **Kiro** para la especificación, el código, las pruebas y borradores de
  documentación, bajo nuestra dirección; el modelo, el mapa y las decisiones son del Equipo.
- Cierre: «Gracias, este fue TransmiGraph».

---

## Checklist de grabación (para la sub-tarea 16.2)

**Antes de grabar:**
- [ ] `npm install` hecho y la app corriendo: `npm run dev` (o la URL de Vercel ya desplegada).
- [ ] Mapa de Bogotá cargado (`src/data/bogota.json`) para que la demo se vea sobre el mapa real.
- [ ] Elegir **una Semilla fija** y anotarla (p. ej. `12345`) para que la partida sea
      reproducible y coincida con lo que se cuenta.
- [ ] Tener abiertas y ordenadas las pestañas/ventanas: navegador en `/`, navegador en
      `/editor`, editor de código en `docs/matematica.md` y en
      `src/core/evaluate.theorem.property.test.ts`, y GitHub en la pestaña **Projects**.
- [ ] (Opcional) correr `npm test` antes y tener a mano la salida en verde por si se quiere
      mostrar; guardarla también como evidencia.
- [ ] Repasar entre los cuatro quién dice qué, para poder responder preguntas del profesor
      (el enunciado exige que todos entiendan el modelo y la demostración).

**Ajustes de captura:**
- [ ] Resolución de grabación **1080p (1920×1080)** y navegador a pantalla casi completa;
      aumentar el zoom del navegador (Ctrl + «+») para que el texto se lea en el video.
- [ ] Zoom del editor de código grande para que el código y la demostración se lean.
- [ ] Audio claro de cada integrante; probar el micrófono antes.
- [ ] Si se graba por tramos y luego se edita, respetar el **orden** y vigilar que el total
      quede entre **3:00 y 4:00**.

**Durante la demo (tramo de Sergio):**
- [ ] En `/editor`: mostrar el mapa, el *snap* a la cuadrícula y el import/export.
- [ ] En `/`: trazar **dos Líneas con una Estación común** (transbordo) y pulsar **Evaluar**.
- [ ] Iniciar la **partida** con la Semilla anotada y llegar a una **pantalla final**
      (acelerar o editar el video si hace falta para no exceder el tiempo).

**Después de grabar:**
- [ ] Subir el Video (p. ej. a YouTube/Drive) y **copiar su URL**.
- [ ] Pegar la URL en `README.md` (sección **Enlaces**, marcador `[URL del Video: pendiente]`).
- [ ] Guardar el guion final o notas y una captura del Video como evidencia en
      `docs/evidencias/HU-16/`.
