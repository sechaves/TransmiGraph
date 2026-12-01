# Documento matemático — TransmiGraph

> **Borrador del Asistente (Kiro).** Lo redactó la IA durante la Task 15 (sub-tareas 15.1 y 15.2) a partir de `requirements.md` y `design.md`. El Equipo debe revisarlo en la sub-tarea 15.3 (Req 20.1) antes de la entrega. Lo marcado con **[Por confirmar por el Equipo]** requiere su validación. Notación: distancias como `d`, conjuntos como `V`; el símbolo `∞` denota inalcanzable.

## 1. Introducción

TransmiGraph es un juego en el que el jugador diseña una red de transporte sobre un mapa de Bogotá y la partida se puntúa comparando **su** red con el **óptimo** teórico. El mapa es un grafo ponderado no dirigido `G = (V, E, w)`: las Estaciones son vértices, las Avenidas son aristas y el Peso de una Avenida es la distancia (en Cuadritos) entre sus Estaciones. Cada Estación tiene un Tipo (una de las cinco formas ● ■ ▲ ★ ◆) y cada Pasajero quiere llegar a **alguna** Estación de un Tipo distinto del de su origen.

El óptimo `d*` se calcula con el algoritmo de Dijkstra sobre `G`: es la mínima distancia posible si existiera transporte directo por cualquier Avenida. La red del jugador `H` restringe los viajes a las Líneas que trazó. La puntuación es la razón `r = S_H / S*` entre el costo total de los Pasajeros en la red del jugador y el costo total óptimo; cuanto más cerca de 1, mejor. Las Estrellas (de 0 a 3) traducen `r` en una nota. El resto del documento formaliza estas nociones, expresa las reglas del juego como propiedades verificables y demuestra tres resultados centrales.

## 2. Definiciones formales

Todas las definiciones son consistentes con `requirements.md` (sección "Definiciones" y Req 5–11) y `design.md`.

- **Grafo del mapa.** `G = (V, E, w)`, no dirigido, donde `V` son las Estaciones y `E ⊆ { {u, v} : u, v ∈ V }` las Avenidas. El Peso `w({u, v}) = round(‖pos(u) − pos(v)‖₂)`, la distancia euclídea redondeada; es un entero `w ≥ 1` (Req 5.2). Las coordenadas pueden ser no enteras (Req 5.9).
- **Tipos.** `T = {●, ■, ▲, ★, ◆}` y `τ : V → T` asigna un Tipo a cada Estación. Para `θ ∈ T`, `V_θ = τ⁻¹(θ) = { v ∈ V : τ(v) = θ }` es el conjunto de Estaciones de Tipo `θ`.
- **Revelado por Etapas.** Cada Estación tiene un índice `stage`. Para la Etapa `k`, `V_k = { v ∈ V : stage(v) ≤ k }`, de modo que `V₁ ⊆ V₂ ⊆ … ⊆ V_m = V`, con `|V₁| = 3` (Req 5.8). `G[V_k]` es el subgrafo inducido por `V_k` (las Avenidas con ambos extremos en `V_k`). La Etapa `j` se revela en el instante `(j − 1)·7 s`.
- **Líneas.** El jugador traza hasta 12 Líneas. Una Línea `L_j` es un camino o un ciclo en `G[V_k]` que recorre solo Avenidas; `n_j` es su número de Estaciones distintas (camino: `n_j ≥ 2`; ciclo: `n_j ≥ 3`).
- **Grafo expandido `H`.** Modela los viajes posibles en la red del jugador. Sus vértices son pares `(v, j)` con `v ∈ L_j` (Estación `v` vista desde la Línea `j`). Tiene dos clases de aristas:
  - **Viaje:** para Estaciones consecutivas `u, v` en `L_j`, una arista `(u, j)–(v, j)` de Peso `w({u, v})`; en un ciclo se añade la arista que cierra última con primera.
  - **Transbordo:** para toda Estación `v` presente en dos Líneas `j ≠ l`, una arista `(v, j)–(v, l)` de **Peso 0**.
- **Pasajero.** `p = (s, θ)` con origen `s ∈ V` y Tipo destino `θ ∈ T`, sujeto a `θ ≠ τ(s)` (Req 8.5–8.7). El conjunto de Pasajeros `P` lo genera la Semilla de forma determinista (proceso de Poisson por Estación_Visible, media 1 cada 20 s).
- **Distancias.**
  - `d*_k(s, θ) = min { d_{G[V_k]}(s, t) : t ∈ V_θ ∩ V_k }` — distancia óptima en `G[V_k]` desde `s` hasta la Estación más cercana del Tipo `θ`.
  - `d_H(s, θ) = min { d_H((s, j), (t, l)) : s ∈ L_j, t ∈ V_θ ∩ L_l }` — distancia real en `H`; vale `∞` si `s` no pertenece a ninguna Línea (Req 9.6).
- **Puntuación.** `S* = Σ_{p ∈ P} d*_k(p)`, `S_H = Σ_{p ∈ P} d_H(p)`, y `r = S_H / S*`. Las Estrellas se asignan con la función escalonada

  ```
  stars(r) = 3  si r ≤ 1.10
             2  si 1.10 < r ≤ 1.25
             1  si 1.25 < r ≤ 1.50
             0  si r > 1.50   (incluye r = ∞)
  ```

  Con `P = ∅` se define `r = 1` y `stars = 3` (ver §4 y Req 10.9). Los umbrales `1.10, 1.25, 1.50` son los valores iniciales (`DEFAULT_THRESHOLDS`); el Equipo puede ajustarlos al balancear (Task 14.2, ver [`docs/balance.md`](./balance.md)) sin que las demostraciones de §4 dejen de valer, pues solo usan que `stars` es no creciente.

## 3. Reglas del juego como propiedades

Cada regla relevante del modelo se expresa como una propiedad cuantificada universalmente y se verifica en el código con fast-check (≥ 100 casos por propiedad). La tabla de §6 enlaza cada una con su archivo de prueba.

- **P1 — Peso bien formado (Property 1).** Para todo mapa válido, cada Avenida tiene Peso `round(‖·‖₂)` entero `≥ 1`.
- **P2 — Conexión por Etapas (Property 5).** Si `G[V_k]` es conexo, entonces para todo Pasajero `p = (s, θ)` con `s, V_θ` representados en `V_k`, `d*_k(p) < ∞` (se demuestra en §4a como corolario).
- **P3 — Pasajeros bien formados (Property 10).** Todo `p = (s, θ)` generado cumple que `s` es Estación_Visible, `θ` está presente en alguna Estación_Visible y `θ ≠ τ(s)`.
- **P4 — Determinismo y prefijo-consistencia (Properties 8, 9).** La Semilla determina `P` de forma única e independiente de las Líneas, y alargar el horizonte temporal no cambia los Pasajeros ya generados.
- **P5 — Número de Buses (Property 20).** Una Línea con `n` Estaciones tiene exactamente `1 + ⌊n/5⌋` Buses, todos del color de la Línea (Req 16.7).
- **P6 — Velocidad.** Un Bus avanza a 1 Cuadrito/s, de modo que recorrer una Avenida de Peso `w` tarda `w` s; esto hace que el tiempo de viaje coincida con la distancia `d_H` (clave para que la comparación con `d*` sea homogénea).
- **P7 — Espera y derrota (Property 24).** El contador de espera `ω` avanza solo en Estación, se congela a bordo y se reinicia en cada bajada; `ω > 60 s ⇒ derrota` (Req 17.4). El tiempo de espera **no** entra en la nota (§5).
- **P8 — Puntuación estable (Property 16).** Para los mismos `P, map, k, lines`, `evaluate` devuelve el mismo `S*, S_H, r` y Estrellas, se haya simulado antes o no.

## 4. Demostraciones

Se enuncian como teoremas con el rigor de Matemáticas Discretas. Cada uno se verifica además en código.

### 4a. Cota inferior: `S_H ≥ S*` y `r ≥ 1`

**Teorema.** Para toda Etapa `k`, toda red de Líneas y todo Pasajero `p`, se cumple `d*_k(p) ≤ d_H(p)`. En consecuencia `S* ≤ S_H` y, cuando `S* > 0`, `r = S_H / S* ≥ 1`.

**Demostración (por proyección).** Definimos la proyección `π : V(H) → V` por `π((v, j)) = v`. Observamos cómo actúa `π` sobre cada arista de `H`:

1. Una arista de viaje `(u, j)–(v, j)` de Peso `w({u, v})` se proyecta en la Avenida `{u, v}` de `G[V_k]`, con **el mismo Peso** (porque `{u, v} ∈ E` y `u, v ∈ V_k`, ya que las Líneas viven en `G[V_k]`).
2. Una arista de transbordo `(v, j)–(v, l)` de Peso 0 se proyecta en el vértice `v` (un lazo de longitud 0), que no aporta peso.

Sea `Q` un camino en `H` de `(s, ·)` a algún nodo `(t, ·)` con `τ(t) = θ`, de peso `d_H(p)`. Al aplicar `π` arista por arista obtenemos un paseo en `G[V_k]` desde `s` hasta `t ∈ V_θ ∩ V_k`: las aristas de viaje contribuyen su Peso y las de transbordo no contribuyen nada, así que el paseo proyectado tiene **el mismo peso total** `d_H(p)`. Como `d*_k(p)` es el mínimo del peso sobre **todos** los paseos de `G[V_k]` de `s` a `V_θ`, y acabamos de exhibir uno de peso `d_H(p)`, se sigue `d*_k(p) ≤ d_H(p)`.

Si `d_H(p) = ∞` la desigualdad es trivial. Sumando sobre `p ∈ P`: `S* = Σ d*_k(p) ≤ Σ d_H(p) = S_H`. Cuando `S* > 0`, dividir por `S*` conserva la desigualdad y da `r = S_H / S* ≥ 1`. ∎

**Corolario (conexión por Etapas, P2).** Si `G[V_k]` es conexo y `s, t ∈ V_k`, existe un camino en `G[V_k]` de `s` a `t`, luego `d_{G[V_k]}(s, t) < ∞`; tomando el mínimo sobre `t ∈ V_θ ∩ V_k ≠ ∅`, `d*_k(p) < ∞`.

*Verificación:* **Property 13** en `src/core/evaluate.theorem.property.test.ts` genera mapas, Etapas y conjuntos de Líneas y comprueba `d*_k(p) ≤ d_H(p)` y `r ≥ 1`. La conexión por Etapas es **Property 5** en `src/core/evaluate.property.test.ts`. La proyección está implementada implícitamente por `evaluate` (`src/core/evaluate.ts`).

### 4b. Monotonía de las Estrellas

**Teorema.** Para cualesquiera razones `r₁ ≤ r₂`, `stars(r₁) ≥ stars(r₂)`.

**Demostración.** La función `stars` definida en §2 es constante a trozos y **no creciente**: sus únicos saltos ocurren en los umbrales `1.10, 1.25, 1.50`, y en cada salto el valor baja (de 3 a 2, de 2 a 1, de 1 a 0) al aumentar `r`. Formalmente, `stars(r) = 3·[r ≤ 1.10] + 2·[1.10 < r ≤ 1.25] + 1·[1.25 < r ≤ 1.50]`. Cada umbral `u ∈ {1.10, 1.25, 1.50}` define el conjunto `{r ≤ u}`, que es un intervalo inicial cerrado; si `r₁ ≤ r₂` y `r₂ ≤ u`, entonces `r₁ ≤ u`, de modo que todo umbral satisfecho por `r₂` lo satisface también `r₁`. El número de umbrales satisfechos solo puede aumentar al disminuir `r`, y `stars` es ese número; por tanto `stars(r₁) ≥ stars(r₂)`. ∎

*Verificación:* **Property 14** en `src/core/evaluate.theorem.property.test.ts`; `starsFor` en `src/core/evaluate.ts`.

### 4c. El transbordo no cuesta

**Teorema.** Toda arista de transbordo de `H` tiene Peso 0; en consecuencia usar un transbordo nunca aumenta `d_H`, y añadir Líneas que comparten una Estación con la red existente no aumenta `d_H` de ningún Pasajero.

**Demostración.** Por construcción de `H` (§2), cada arista `(v, j)–(v, l)` con `j ≠ l` tiene Peso 0. Sea `Q` un camino en `H` que usa un transbordo en `v`; sustituir ese transbordo no modifica el peso de `Q` porque su contribución es 0. Más aún, sea `H'` el grafo que resulta de añadir a `H` una nueva Línea `L_l` que comparte al menos una Estación con alguna Línea de `H`. Todo camino de `H` sigue existiendo en `H'` (las aristas de `H` se conservan), por lo que el mínimo sobre los caminos solo puede mantenerse o reducirse: `d_{H'}(p) ≤ d_H(p)` para todo `p`. Como las aristas añadidas (viaje de `L_l` y sus transbordos de Peso 0) no eliminan caminos, el valor es monótono no creciente al añadir Líneas. En particular, los transbordos nunca encarecen una ruta. ∎

*Verificación:* **Property 6** en `src/core/expanded.property.test.ts`; las aristas de transbordo de Peso 0 se crean en `buildExpanded` (`src/core/expanded.ts`).

## 5. Limitaciones del modelo (Req 20.5, 20.6)

- **Sin capacidad de Buses.** Los Buses no tienen capacidad máxima: un Bus transporta cualquier número de Pasajeros. El modelo no penaliza la congestión.
- **`S*` supone Líneas ilimitadas.** El óptimo `d*_k` se calcula sobre `G[V_k]` como si todo par de Estaciones adyacentes fuera transitable sin restricción de Líneas. Con el máximo de 12 Líneas ese óptimo puede ser **inalcanzable**; por eso siempre `r ≥ 1`, y las Estrellas miden la cercanía a un óptimo ideal, no a la mejor red de ≤ 12 Líneas.
- **Encontrar la mejor distribución de Líneas es NP-difícil.** Decidir qué 12 Líneas minimizan `S_H` es un problema de diseño de red combinatorio sin algoritmo eficiente conocido. Por eso, al perder, la pantalla de derrota muestra los **Caminos_Óptimos por Pasajero** (cada uno un camino mínimo en `G[V_k]`, que sí se calcula con Dijkstra) y **no** "la red óptima", que no se puede exhibir de forma tratable.
- **El tiempo de espera no entra en la nota.** `ω` solo determina victoria/derrota (Req 17); las Estrellas dependen únicamente de `r`, no de los Entregados ni de los tiempos de espera.

## 6. Tabla definición → archivo del Core (Req 20.3)

| Concepto del modelo | Archivo del Core | Propiedad / archivo de prueba |
| --- | --- | --- |
| `loadMap`, validación, `w = round(‖·‖₂)`, `V_k` | `src/core/map.ts` | Properties 1–3 · `map.property.test.ts`, `map.test.ts` |
| Dijkstra, `d`, `distToType`, `pathTo` | `src/core/dijkstra.ts` | Property 4 · `dijkstra.property.test.ts`, `dijkstra.test.ts` |
| Grafo expandido `H`, transbordo Peso 0, `d_H` | `src/core/expanded.ts` | Properties 6, 7 · `expanded.property.test.ts`, `expanded.test.ts` |
| Pasajeros `p = (s, θ)`, Semilla, `P` | `src/core/passengers.ts` | Properties 8–12 · `passengers.property.test.ts`, `passengers.temporal.property.test.ts` |
| `evaluate`: `d*_k`, `S*`, `S_H`, `r`, `stars` | `src/core/evaluate.ts` | Properties 5, 13, 14, 15 · `evaluate.property.test.ts`, `evaluate.theorem.property.test.ts`, `evaluate.test.ts` |
| Edición de Líneas (`editLines`, máx. 12) | `src/core/lines.ts` | Properties 19, 27 · `lines.property.test.ts` |
| Simulación (`step`, Buses `1 + ⌊n/5⌋`, `ω`) | `src/core/sim/step.ts` | Properties 16, 20–28 · `sim/step.*.test.ts` |

## 7. Declaración de uso de IA (Req 20.4)

El detalle completo está en [`docs/uso-ia.md`](./uso-ia.md); aquí va el resumen exigido por el documento matemático.

Se usó **Kiro**, un asistente de IA para desarrollo de software, para redactar la especificación (requisitos, diseño y plan de tareas), generar el código del Core y de la UI, generar las pruebas automáticas (ejemplos y propiedades con fast-check) y preparar borradores de la documentación, incluido este documento. La idea del juego, el eje matemático (grafos), el modelo formal y el diseño del mapa de Bogotá son del Equipo; Sergio fijó las reglas de detalle (fórmula de Buses, velocidad, densidad de Pasajeros, simplificación de la retirada de Líneas) y da el visto bueno de cada Task. La verificación se hizo con pruebas automáticas (Vitest + fast-check, ≥ 100 casos por propiedad, entre ellas las Properties 6, 13 y 14 que comprueban en código las demostraciones de §4) y con la revisión del Equipo.

**[Por confirmar por el Equipo]:** el modelo de IA concreto usado por Kiro; si algún integrante usó otras herramientas de IA; y el alcance real de la revisión del Equipo (registro de revisiones en `docs/uso-ia.md`). Todos los integrantes deben poder explicar el modelo y las demostraciones (sesión de repaso antes del Video).

## 8. Referencias

Content rephrased para cumplir las restricciones de licencia; no se reproduce texto literal de las fuentes.

1. Johnsonbaugh, R. *Matemáticas discretas.* Pearson. Capítulos de teoría de grafos y de caminos más cortos (algoritmo de Dijkstra) — base de las definiciones de `G`, `w`, caminos y la cota inferior de §4a. **[Por confirmar por el Equipo: edición concreta usada.]**
2. Levin, O. *Discrete Mathematics: An Open Introduction.* Tema de teoría de grafos (grafos ponderados, caminos y recorridos) — soporte de la noción de paseo usada en la proyección de §4a. Disponible en abierto. **[Por confirmar por el Equipo: edición/año citados.]**
