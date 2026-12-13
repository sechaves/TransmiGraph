# TransmiGraph — Dossier completo del proyecto (para el guion del video)

> **Para:** Lizeth Rubiano (guion y coordinación del video)
> **De:** el equipo, vía el estado actual del repositorio
> **Propósito:** reunir en un solo lugar TODO lo que hay que saber del proyecto
> para escribir el guion del video, sin tener que leer el código. Está ordenado
> de lo general a lo específico: qué es, por qué, cómo funciona la matemática,
> cómo se juega, qué se construyó y en qué orden, y un guion sugerido al final.
>
> **Estado al momento de escribir este dossier:** todo lo descrito está en la
> rama `main` y desplegado en Vercel. Kevin seguirá haciendo avances hoy; cuando
> se integren (merge/pull), algunas cifras menores pueden cambiar, pero la
> esencia de abajo se mantiene.

---

## 0. Lo esencial en 30 segundos (para abrir el video)

**TransmiGraph** es un juego web tipo *Mini Metro* ambientado en **Bogotá y
TransMilenio**. El jugador traza líneas de buses (troncales) sobre un mapa que
es, en el fondo, un **grafo**: las estaciones son los vértices y las conexiones
posibles son las aristas. El objetivo es llevar pasajeros a su destino, y al
final el juego **califica tu red con estrellas** comparándola contra una red de
referencia usando el algoritmo de **Dijkstra**.

El eje académico es la **teoría de grafos** (asignatura: Matemáticas Discretas
I). No es solo un juego: cada regla del juego es una definición o propiedad
matemática, y hay demostraciones formales detrás de la puntuación.

- **Demo en vivo:** https://transmigraph.vercel.app/
- **Repositorio (código abierto):** https://github.com/sechaves/TransmiGraph
- **Hecho por:** Sergio Chaves, Lizeth Rubiano, Kevin Burgos, Cristian Hernández.

---

## 1. ¿Qué es el juego? (la idea, sin tecnicismos)

Imagina el mapa de TransMilenio. Al empezar la partida solo ves **3 estaciones**.
Con el tiempo van **apareciendo más estaciones**, una por una. Cada estación
tiene una **forma** (círculo, cuadrado, triángulo, estrella o rombo) que
representa su "tipo".

Van llegando **pasajeros** a las estaciones. Cada pasajero quiere llegar a una
estación de una forma **distinta** a la de donde está (por ejemplo, un pasajero
que aparece en una estación círculo quiere llegar a cualquier estación cuadrado).

Tu trabajo es **trazar troncales** (líneas de colores) que conecten estaciones,
para que los **buses** las recorran y recojan/dejen pasajeros. Puedes tener hasta
**10 troncales**. Si diseñas bien la red, los pasajeros llegan rápido; si la
diseñas mal, se acumulan y esperan demasiado.

Al final, el juego mide **qué tan buena fue tu red** comparándola con una red de
referencia (la "ruta ideal") y te da de **0 a 3 estrellas**.

**Analogía corta para el video:** "Es como Mini Metro, pero sobre TransMilenio, y
con un motor matemático de grafos que calcula objetivamente qué tan buena es tu
red de transporte."

> **Nota de identidad / propiedad intelectual (importante decirla bien en el
> video):** nos inspiramos en las *mecánicas* de Mini Metro, pero **no copiamos
> su arte ni su marca**. La identidad visual (colores, estética negra, formas) es
> propia, y el tema es TransMilenio/Bogotá. Es un homenaje a la mecánica, con
> implementación y matemática originales.

---

## 2. El modelo matemático (el corazón del proyecto)

Esta es la parte que más peso tiene en la nota, así que conviene que el video la
explique con calma. Cristian lleva el documento matemático formal
(`docs/matematica.md`); aquí va el resumen para el guion.

### 2.1. El mapa es un grafo

El mapa es un **grafo ponderado no dirigido** `G = (V, E, w)`:

- **V (vértices):** las estaciones.
- **E (aristas):** las "avenidas", es decir, las conexiones posibles entre
  estaciones. En este proyecto el grafo es **completo**: cualquier par de
  estaciones puede conectarse (no hay avenidas prohibidas).
- **w (peso):** la distancia de cada avenida, calculada como la **distancia
  euclídea** entre las dos estaciones, redondeada a un entero ≥ 1.

### 2.2. Tipos de estación y pasajeros

- Cada estación tiene un **tipo** (una de 5 formas: círculo ●, cuadrado ■,
  triángulo ▲, estrella ★, rombo ◆).
- Cada **pasajero** se define por su estación de **origen** y el **tipo destino**
  al que quiere llegar (siempre un tipo distinto al de su origen).

### 2.3. Revelado por etapas

El mapa crece por **etapas**. Matemáticamente, `V_k` = "el conjunto de estaciones
visibles en la etapa k" = todas las estaciones con `stage ≤ k`. El juego empieza
en la etapa 1 (exactamente 3 estaciones) y va revelando más con el tiempo.

> Detalle de diseño actual: visualmente las estaciones aparecen **de una en una**
> (cada ~7 segundos) para que el mapa crezca de forma suave. Esto es una capa de
> presentación; el modelo matemático de etapas (`V_k`) se mantiene intacto para
> la evaluación.

### 2.4. Las líneas, los buses y los transbordos

- El jugador traza **líneas** (troncales), cada una es una secuencia ordenada de
  estaciones. Máximo **10 líneas**.
- Cada línea de `n` estaciones tiene **`1 + ⌊n/5⌋` buses** (una línea corta tiene
  1 bus; a más estaciones, más buses).
- Los buses recorren su línea de punta a punta (rebotando en los extremos) o en
  ciclo si la línea es cerrada.
- Un pasajero puede **transbordar** entre líneas que comparten una estación, y
  **el transbordo no tiene costo** adicional (es una de las propiedades que se
  demuestran).

### 2.5. La puntuación: el núcleo con Dijkstra

Para cada pasajero `p` (origen `s`, tipo destino `θ`) se calculan dos distancias:

- **`d_H(s, θ)`** = la distancia **real** que recorre el pasajero usando **tu**
  red de líneas `H` (incluyendo transbordos).
- **El óptimo / referencia** = la distancia mínima posible.

Se suman sobre todos los pasajeros:

- **`S_H` = Σ d_H`** = costo total de tu red.
- **`S_ref`** (o `S*`) = costo total de la red de referencia (ver abajo).

Y la nota es la **razón `r = S_H / S_ref`**: qué tan lejos estás de la ideal.
Luego se traduce a estrellas por umbrales.

### 2.6. Dos modos de óptimo (cambio reciente importante)

Hay que explicar esto bien porque cambió hace poco:

**Modo clásico (óptimo del grafo):** `S*` se calcula con **Dijkstra** sobre el
grafo `G[V_k]` — la distancia mínima absoluta de cada pasajero a su tipo destino,
**sin límite de líneas**. Para este modo se demuestra el **teorema `S_H ≥ S*`**
(tu red nunca puede ser mejor que el óptimo absoluto), lo que garantiza `r ≥ 1`.
Este es el teorema central del documento matemático.

**Modo red de referencia (el que usa el juego ahora):** como el óptimo absoluto
usa muchísimas más de 10 líneas, es **inalcanzable** con el tope de 10 troncales,
así que sacar 3 estrellas sería casi imposible. Por eso el denominador pasó a ser
el costo de una **red de referencia factible** (diseñada a mano respetando las 10
troncales): `S_ref = Σ d_ref(s, θ)`, medida con la misma fórmula que la red del
jugador. Entonces `r = S_H / S_ref`.
- Si trazas igual que la referencia → `r = 1` → 3★.
- Si trazas **mejor** que la referencia → `r < 1` → también 3★.
- Si trazas peor → `r > 1` → menos estrellas.

> Para el video: la idea potente es "el juego no te califica contra una utopía
> imposible, sino contra una red de referencia realista que respeta las mismas
> reglas que tú". Y la base matemática (Dijkstra, distancias mínimas, la razón
> `r`) sigue siendo el motor.

### 2.7. Los umbrales de estrellas (valores actuales)

En el modo referencia (el que verá el jugador):

| Estrellas | Condición      |
|-----------|----------------|
| ★★★       | `r ≤ 1.5`      |
| ★★        | `r ≤ 2.5`      |
| ★         | `r ≤ 4.0`      |
| (ninguna) | `r > 4.0`      |

(En el modo clásico los umbrales son más estrictos: 1.1 / 1.25 / 1.5.)

### 2.8. Propiedades que se demuestran (para mencionar en el video)

1. **`S_H ≥ S*`** (modo clásico): tu red nunca mejora el óptimo absoluto → `r ≥ 1`.
2. **Monotonía de las estrellas:** a menor `r` (red más eficiente), igual o más
   estrellas; nunca menos.
3. **El transbordo no cuesta:** cambiar de línea en una estación compartida no
   añade distancia.

---

## 3. Parámetros del juego (los "números" actuales)

Todos estos son valores reales del código en este momento. Sirven para que el
video sea preciso:

| Parámetro                         | Valor actual      | Qué controla |
|-----------------------------------|-------------------|--------------|
| Estaciones del mapa de Bogotá     | **62**            | Tamaño total del mapa |
| Estaciones en la etapa 1          | **3** (triángulo, cuadrado, rombo) | Punto de arranque, centro del mapa |
| Tipos de estación                 | 5 (● ■ ▲ ★ ◆)     | Variedad de destinos |
| Máximo de troncales (líneas)      | **10**            | Límite estratégico del jugador |
| Buses por línea                   | `1 + ⌊n/5⌋`       | Capacidad de transporte de cada línea |
| Velocidad de los buses            | **100 cuadritos/s** | Qué tan rápido se mueven |
| Aparición de pasajeros            | ~1 cada **40 s** por estación (aleatorio) | Densidad de demanda |
| Intervalo entre etapas / revelado | ~**7 s** por estación | Ritmo de crecimiento del mapa |
| Límite de espera (derrota)        | **60 s** | Si un pasajero espera más, se pierde |
| Duración de partida (victoria)    | **390 s** (6,5 min) | Si aguantas hasta el final, ganas |

> Nota sobre aleatoriedad: los pasajeros ahora se generan con una **semilla
> aleatoria por partida** (cada partida es distinta), pero fija **dentro** de esa
> partida para que la evaluación sea coherente. Un pasajero solo aparece cuando
> su **tipo destino ya existe** en una estación visible (si no, sería imposible
> de completar).

---

## 4. Cómo se juega, paso a paso (para grabar la demo)

1. **Pantalla de inicio:** fondo negro, título "TransmiGraph", botones **Iniciar
   partida**, **Cómo se juega**, **Modo diseño**, enlace a GitHub ("Código
   abierto") y los créditos del equipo abajo.
2. **Iniciar partida:** arranca con 3 estaciones en el centro (triángulo,
   cuadrado, rombo). El reloj corre. El zoom se aleja de forma continua y casi
   imperceptible a medida que aparecen estaciones.
3. **Trazar una línea:** mantienes pulsado el ratón sobre una estación y
   arrastras hasta otra; al soltar se crea la troncal. Puedes encadenar varias
   estaciones en un solo arrastre. Solo se extiende desde las **puntas** de una
   línea existente; si agarras una estación interior, creas una troncal nueva.
   Si te devuelves a la estación anterior, deshaces ese tramo.
4. **Panel izquierdo:** muestra las 10 troncales como punticos de color. La que
   está en uso se ve más grande y con el **número de estaciones** que conecta
   dentro del círculo.
5. **HUD superior:** reloj, control de velocidad (x1 / x2), pausar/reanudar,
   reiniciar, y el indicador de "mayor espera" (ω) con un punto de color
   (verde → ámbar → rojo).
6. **Buses:** aparecen como rectángulos del color de su línea, moviéndose de
   forma suave. Si pasas el mouse sobre un bus (sin hacer clic), ves los tipos de
   pasajeros que lleva y el conteo.
7. **Fin de partida:** si un pasajero espera más de 60 s → **derrota**; si
   aguantas hasta los 390 s → **victoria**. Aparece una pantalla final con el
   resultado y las **estrellas** (0 a 3) según `r = S_H / S_ref`.
8. **Modo diseño (herramienta):** muestra el **mapa completo** sin reloj, para
   trazar una ruta con calma y **evaluar** sus estrellas. Tiene un botón "Guardar
   como óptima" que captura esa red como la referencia contra la que se mide a
   todos los jugadores.

> Consejo de grabación: para una toma limpia, usa el **Modo diseño** para mostrar
> el mapa completo y explicar el grafo; y una **partida real** corta (puedes
> poner x2) para mostrar el dinamismo (reloj, buses, pasajeros, estrellas).

---

## 5. La tecnología (para la parte "cómo está hecho")

- **Frontend:** React 19 + TypeScript + Vite. Es una aplicación web de una sola
  página (SPA), **sin servidor ni base de datos** — todo corre en el navegador.
- **Gráficos:** SVG (el mapa, las líneas, los buses y los pasajeros se dibujan
  como vectores).
- **Enrutamiento:** dos rutas — `/` (el juego) y `/editor` (un editor de mapas).
- **Pruebas:** Vitest + React Testing Library + **fast-check** (pruebas basadas
  en propiedades). Hay **88 archivos de prueba** y cientos de casos; el proyecto
  se mantiene siempre "en verde" (todas las pruebas pasan) en cada avance.
- **Despliegue:** Vercel, con despliegue automático cada vez que algo entra a
  `main`.

**Arquitectura clave (vale la pena mencionarla):** el proyecto separa el **núcleo
matemático** (`src/core/`, lógica pura sin interfaz: grafo, Dijkstra, generación
de pasajeros, evaluación, simulación) de la **interfaz** (`src/ui/`, React +
SVG). El núcleo se puede probar **sin navegador**, lo que permite demostrar que
la matemática es correcta de forma aislada. Esta separación es un punto fuerte
para el video: "la matemática vive aparte y está probada formalmente".

---

## 6. El proceso de desarrollo (la historia del proyecto)

Esto es útil si el video quiere contar "cómo lo construimos". El proyecto se
desarrolló con **Kiro** (asistente de IA) bajo la dirección del equipo, usando
"specs" (especificaciones): para cada bloque de trabajo se escribieron primero
los **requisitos**, luego el **diseño**, luego las **tareas**, y se implementó
tarea por tarea con pruebas. Todo quedó versionado en GitHub con Pull Requests.

Línea de tiempo de las specs (en orden):

1. **`transmigraph`** — base del juego: grafo, Dijkstra, pasajeros, evaluación,
   el tablero, el editor de líneas, el mapa de Bogotá v1 y el documento
   matemático inicial.
2. **`transmigraph-ux`** — mejoras de interfaz: mapa real de Bogotá (62
   estaciones), trazado por arrastre, leyenda, símbolos de pasajero, deshacer/
   rehacer, modo comparación.
3. **`transmigraph-partida`** — el modo partida en vivo (Fase 1): reloj,
   revelado de estaciones, buses en movimiento, HUD con velocidad/pausa, trazado
   en vivo.
4. **`partida-buses-en-vivo`** — corrección: las líneas dibujadas en vivo ahora
   generan sus buses (antes no se creaban al editar durante la partida).
5. **`partida-ajustes`** — balance: buses más rápidos, máximo 10 troncales, zoom
   gradual, revelado estación por estación.
6. **`partida-abordaje`** — corrección: los pasajeros ahora sí abordan los buses.
7. **`partida-trazado`** — trazado mejorado: insertar/encadenar estaciones,
   mejor animación.
8. **`mejoras-core`** (Kevin) y **`mejoras-visual`** (Sergio) — trabajadas en
   **paralelo**: Kevin el motor (buses x más rápidos, pasajeros aleatorios menos
   densos, no permitir rutas A-B-A, semilla aleatoria, pantallas de fin de
   partida, avisos), Sergio lo visual (tema negro/blanco, tipografía Inter, panel
   de troncales, tooltip de buses, desvíos de líneas, zoom coordinado, botón de
   GitHub y créditos).
9. **`optimo-referencia`** — el cambio de la puntuación: el óptimo pasó a ser una
   **red de referencia factible** de 10 troncales, en lugar del óptimo absoluto
   del grafo (que era inalcanzable).

> Punto interesante para el video: el trabajo se dividió entre integrantes y se
> integró con Pull Requests sin pisarse (cada quien tocaba archivos distintos).
> Es un buen ejemplo de trabajo colaborativo con control de versiones.

---

## 7. Reparto del equipo (según el flujo real de trabajo)

- **Sergio Chaves:** dirección del proyecto, interfaz/experiencia (tema visual,
  panel de troncales, modo diseño), integración y despliegue.
- **Kevin Burgos:** motor del juego (mecánicas del core: velocidad, pasajeros,
  reglas de líneas, pantallas de fin de partida).
- **Cristian Hernández:** documento matemático (definiciones, teorema `S_H ≥ S*`,
  demostraciones).
- **Lizeth Rubiano:** coordinación y guion del video.

(Ajustar si el reparto final difiere; esto refleja quién tocó qué en el código.)

---

## 8. Puntos fuertes para destacar en el video

1. **La matemática es real y está demostrada,** no es decorativa: Dijkstra,
   grafos ponderados, distancias mínimas, la razón `r`, el teorema `S_H ≥ S*`.
2. **Separación núcleo/interfaz:** la lógica matemática está aislada y probada
   formalmente (property-based testing con fast-check).
3. **Decisión de diseño con criterio:** cuando el óptimo absoluto hacía el juego
   imposible, se cambió a una red de referencia factible — una decisión de
   balance justificada matemáticamente.
4. **Ambientación propia (Bogotá/TransMilenio)** inspirada en Mini Metro pero sin
   copiar arte ni marca.
5. **Proyecto de verdad:** código abierto en GitHub, desplegado en Vercel,
   desarrollado con control de versiones y pruebas automáticas.

---

## 9. Guion sugerido (estructura de 3–4 minutos)

Propuesta de bloques; Lizeth ajusta tiempos y tono:

1. **(0:00–0:25) Gancho + qué es.** Mostrar la demo corriendo. "TransmiGraph: un
   juego sobre TransMilenio donde, sin saberlo, estás resolviendo un problema de
   teoría de grafos."
2. **(0:25–1:00) La idea del juego.** Estaciones = vértices, conexiones =
   aristas, pasajeros con destinos por tipo. Mostrar el trazado de una línea.
3. **(1:00–2:00) La matemática.** Explicar el grafo ponderado, Dijkstra para la
   distancia mínima, `S_H` vs `S_ref`, la razón `r`, las estrellas. Aquí es donde
   más puntos de rúbrica se ganan — darle tiempo. Apoyarse en el documento de
   Cristian.
4. **(2:00–2:45) El juego en acción.** Partida real: reloj, buses moviéndose,
   pasajeros, derrota/victoria, estrellas finales. Mostrar el Modo diseño con el
   mapa completo.
5. **(2:45–3:30) Cómo está hecho + equipo.** React/TypeScript, SVG, pruebas
   automáticas, código abierto en GitHub, Vercel. Mencionar el reparto y el
   trabajo colaborativo.
6. **(3:30–4:00) Cierre.** Repetir el mensaje: "un juego divertido con un motor
   matemático real detrás". Mostrar URL de la demo y del repo.

---

## 10. Datos de cierre (para los créditos / descripción del video)

- **Demo:** https://transmigraph.vercel.app/
- **Repositorio:** https://github.com/sechaves/TransmiGraph
- **Asignatura:** Matemáticas Discretas I
- **Equipo:** Sergio Chaves · Lizeth Rubiano · Kevin Burgos · Cristian Hernández
- **Stack:** React 19 · TypeScript · Vite · SVG · Vitest + fast-check · Vercel
- **Documento matemático:** `docs/matematica.md` (para profundizar en las
  demostraciones).

---

## 11. Avisos y pendientes (para que Lizeth esté al tanto)

- **Kevin hará avances hoy.** Cuando se integren a `main`, conviene volver a
  mirar la demo por si cambió algo visible antes de grabar.
- La **velocidad de los buses (100)** y el **ritmo de pasajeros** pueden
  afinarse; si al grabar se ven muy rápidos/lentos, avisar para ajustarlos.
- El documento matemático de Cristian tiene una **nota de cambio de modelo**
  (sección "Nota de cambio de modelo: Red de referencia") que explica que el
  teorema `S_H ≥ S*` aplica al modo clásico; el video debe reflejar el modelo de
  **red de referencia** como el que usa el juego.
- Hay dos enlaces aún pendientes de llenar en el README del repo si se quiere: la
  **URL del video** (cuando esté listo) y cualquier material extra.
