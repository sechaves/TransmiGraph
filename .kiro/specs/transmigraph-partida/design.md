# Design Document

## Overview

Esta Fase 1 del **Modo_Partida** **cablea a la interfaz un motor de simulación que
ya existe y está probado**. No se crea ni se modifica lógica de juego: el trabajo
es conectar el hook `useGameLoop` y la función pura `step(state, dt)` del Core con
un componente nuevo de partida (`MatchView`), el `Board` (ya existente) y un HUD
nuevo, de modo que el jugador vea correr el Tiempo_de_Juego y observe el revelado
de Estaciones, la aparición de Pasajeros, el movimiento fluido de los Buses y los
contadores de espera ω, pudiendo trazar Líneas mientras el reloj corre.

El diseño respeta tres invariantes del proyecto:

1. **Core intocable.** No se modifican `step.ts` (`step`/`createGame`/`queueEdit`,
   `GameState`), `useGameLoop.ts` (rAF→`step`, `state`/`running`/`edit`/`reset`),
   `map.ts`, `expanded.ts`, `passengers.ts`, `evaluate.ts` ni `lines.ts`. Todo lo
   nuevo es **aditivo**.
2. **Las ~242 pruebas existentes siguen verdes.** Las adiciones no cambian firmas
   públicas ni comportamiento de componentes ya probados; `Board` y `LineEditor`
   solo se consumen por props ya existentes.
3. **El avance del estado pasa exclusivamente por `step`.** La UI deriva todo lo
   que dibuja del `GameState` que devuelve el hook; no recalcula revelado,
   aparición de Pasajeros ni posiciones de Buses por su cuenta.

### Decisiones de diseño (y su porqué)

- **D1 — `MatchView` es un componente contenedor nuevo, no una variante del
  `LineEditor`.** El `LineEditor` es el componente del Modo_Evaluación y debe
  quedar intacto (muchas pruebas dependen de él). `MatchView` orquesta
  `useGameLoop`, monta el `Board` con los datos del `state` y añade el HUD. Así
  los dos modos conviven sin acoplarse (Req 1.5, 9).
- **D2 — Compartir la interacción de trazado sin duplicar lógica ni tocar el
  `LineEditor`.** La mutación de Líneas ya vive en el Core (`editLines`, y en
  partida vía `queueEdit`/`edit`). Lo único reutilizable del `LineEditor` es el
  **gesto de arrastre/clic que produce un `LineEdit`**. Para no duplicarlo ni
  romper el `LineEditor`, se **extrae ese gesto a un hook puro de interacción**
  `useLineDraw` (nuevo, aditivo) que no conoce el modo: recibe el mapa, la etapa
  y las líneas vigentes, y **emite `LineEdit`** por un callback. El `LineEditor`
  puede adoptarlo después sin cambiar su API pública; en esta fase solo lo usa
  `MatchView`. `MatchView` conecta `onEdit → edit(edit)` (que encola con
  `queueEdit`), de modo que la edición se aplica en el próximo `step` (Req 6, 9.3).
  Alternativa descartada: reusar el `LineEditor` entero con un prop de modo —
  más riesgo de romper sus pruebas y más acoplamiento.
- **D3 — La velocidad x2 se aplica escalando el `dt` dentro del hook, con un prop
  aditivo `speed`.** `useGameLoop` ya acota y mide el `dt` del frame; `step` NO
  debe conocer la velocidad. Se añade un parámetro **opcional** `speed` al hook
  (por defecto 1) que multiplica el `dt` medido antes de pasarlo a `step`. Es
  aditivo (no cambia la firma para los llamadores actuales) y mantiene la regla
  de que el frame solo mide `dt` y llama a `step` (Req 8.2, 8.3, 9.2). Alternativa
  considerada: escalar el `dt` en `MatchView` — imposible sin que el hook exponga
  el `dt`, así que el prop en el hook es la vía limpia.
- **D4 — La interpolación de Buses se computa en el render de `MatchView`, no en
  el Core.** El Core expone cada Bus como `SimBus { from, to, progress, ... }`.
  `MatchView` convierte eso a coordenadas `(x, y)` de pantalla (centros de las
  Estaciones `from`/`to` del `map`, interpolados por `progress / peso`). Para
  suavizar entre frames, `MatchView` mantiene en un `ref` la última posición
  dibujada de cada Bus y **anima hacia la nueva** con un factor de suavizado por
  frame (lerp), sin tocar el `GameState` (Req 5.4, 9.4).
- **D5 — El Indicador_de_Espera es doble.** (a) por Pasajero, un adorno junto a
  su Símbolo cuyo tamaño/color sale de su ω por umbrales verde→ámbar→rojo; (b) en
  el HUD, el mayor ω actual. Ninguno declara derrota en Fase 1 (Req 7, 10).
- **D6 — Fin de partida fuera de alcance.** `MatchView` ignora `outcome`/derrota
  en Fase 1 y nunca muestra puntuación, estrellas ni pantalla final (Req 10).

## Architecture

La capa de partida se sitúa **encima** del Core puro. El Core no cambia; la UI
solo lee `GameState` y empuja ediciones.

```mermaid
flowchart TD
  subgraph UI["Capa de UI (nueva/aditiva)"]
    GP["GamePage<br/>(botón «Iniciar partida» junto a «Jugar»)"]
    MV["MatchView<br/>(orquesta partida)"]
    HUD["MatchHUD<br/>(Reloj, velocidad, pausa, reinicio, mayor ω)"]
    DRAW["useLineDraw<br/>(gesto → LineEdit)"]
    BOARD["Board (existente)<br/>stage · lines · passengers · buses"]
  end

  subgraph HOOK["Game_Loop (hook, +prop speed aditivo)"]
    GL["useGameLoop<br/>rAF → step(state, dt*speed)"]
  end

  subgraph CORE["Core puro (INTOCABLE)"]
    STEP["step(state, dt)"]
    CG["createGame(seed, map, lines)"]
    QE["queueEdit / edit"]
    GS["GameState<br/>time·stage·lines·buses·passengers·outcome"]
  end

  GP -->|monta| MV
  MV -->|useGameLoop + createGame| GL
  GL -->|state| MV
  MV -->|stage, lines, passengers, busesView| BOARD
  MV --> HUD
  MV --> DRAW
  DRAW -->|onEdit → edit| GL
  GL --> STEP
  CG --> GL
  QE --> STEP
  STEP --> GS
  GS --> GL
```

**Flujo por frame (sin lógica de juego en la UI):**

1. `requestAnimationFrame` dispara el `tick` del hook → mide `dt` real, lo acota a
   `MAX_FRAME_DT`, lo multiplica por `speed` y llama a `step(state, dt*speed)`.
2. El hook guarda el nuevo `GameState` en su `useState` → React re-renderiza.
3. `MatchView` deriva de ese estado: `stage`, `lines`, `passengers` y una lista
   `BusView[]` (posición interpolada) y los pasa al `Board`; el HUD lee `time` y
   el mayor ω.
4. Si el jugador traza/edita, `useLineDraw` emite un `LineEdit` que `MatchView`
   envía por `edit()` (encola con `queueEdit`); el siguiente `step` lo aplica.

## Components and Interfaces

### 1. `GamePage` (modificación aditiva)

Se añade una pantalla `'partida'` al `Screen` existente y el botón «Iniciar
partida» junto a «Jugar». «Jugar» conserva el Modo_Evaluación (monta el
`LineEditor`); «Iniciar partida» monta `MatchView`. «Menú» vuelve a `'inicio'`.

```ts
type Screen = 'inicio' | 'jugando' | 'partida' | 'resultado'
// En 'inicio': dos botones grandes:
//   <button onClick={() => setScreen('jugando')}>Jugar</button>          // Modo_Evaluación (existe)
//   <button onClick={() => setScreen('partida')}>Iniciar partida</button> // Modo_Partida (nuevo)
// En 'partida': <MatchView map={gameMap} onExit={() => setScreen('inicio')} />
```

No se toca el flujo `'jugando' | 'resultado'` existente (Req 1.5).

### 2. `MatchView` (componente nuevo) — `src/ui/MatchView.tsx`

Orquesta la partida: crea el estado inicial con la Semilla fija, corre el hook,
deriva props del `Board`, monta el HUD y conecta el trazado.

```ts
import { createGame } from '../core/sim/step'
import { useGameLoop } from './useGameLoop'

export const MATCH_SEED = 12345 // == DEFAULT_EVALUATION_SEED (Req 1.3, Semilla)

export interface MatchViewProps {
  map: GameMap
  onExit: () => void
}

export function MatchView(props: MatchViewProps): JSX.Element
```

Responsabilidades y firmas internas:

```ts
// Estado inicial reproducible (Req 1.3). Sin líneas iniciales.
const initial = useMemo(() => createGame(MATCH_SEED, map, []), [map])

// Velocidad de partida (Req 8). El hook escala el dt (D3).
const [speed, setSpeed] = useState<1 | 2>(1)
const { state, running, setRunning, edit, reset } =
  useGameLoop(initial, /*initialRunning*/ true, /*speed*/ speed)

// Reinicio con la MISMA Semilla (Req 8.6).
const handleReset = () => reset(createGame(MATCH_SEED, map, []))

// Props derivadas para el Board (Req 3,4,5): todo sale de `state`.
const busesView: BusView[] = useBusInterpolation(state.buses, map)  // D4
const waiting = state.passengers.filter(p => p.status === 'waiting')

// Doble indicador de espera (Req 7): mayor ω para el HUD.
const maxOmega = waiting.reduce((m, p) => Math.max(m, p.omega), 0)
```

Render:

```tsx
<div className="tg-match">
  <MatchHUD
    time={state.time} speed={speed} running={running} maxOmega={maxOmega}
    onSpeed={setSpeed} onToggleRun={() => setRunning(!running)}
    onReset={handleReset} onExit={props.onExit}
  />
  <Board
    map={map}
    stage={state.stage}          // Revelado exacto (Req 3)
    lines={state.lines}
    passengers={waiting}         // Símbolos + adorno de espera por pasajero (Req 4,7)
    buses={busesView}            // Posición interpolada (Req 5)
    {...drawHandlers}            // de useLineDraw (Req 6)
  />
</div>
```

### 3. `useGameLoop` (modificación aditiva: parámetro `speed`)

Se añade un **tercer parámetro opcional** `speed` (por defecto 1). No cambia la
firma para los llamadores actuales (compatibilidad con pruebas existentes).

```ts
export function useGameLoop(
  initialState: GameState,
  initialRunning = true,
  speed = 1,                       // NUEVO, aditivo (D3, Req 8.2/8.3/9.2)
): UseGameLoop
```

Único cambio interno, dentro del `tick` existente:

```ts
const dt = Math.min((now - last) / 1000, MAX_FRAME_DT) * speedRef.current
```

donde `speedRef` es un `ref` sincronizado con el prop `speed` (igual patrón que
`stateRef`), para que cambiar la velocidad no re-suscriba el efecto de rAF. `step`
no se entera de la velocidad (Req 9.2).

### 4. `useLineDraw` (hook nuevo) — `src/ui/useLineDraw.ts`

Extrae **solo el gesto de trazado** (arrastre/clic) que ya vive embebido en el
`LineEditor`, como hook puro que emite `LineEdit` por callback. No muta Líneas (lo
hace el Core vía `edit`/`queueEdit`). Reutiliza la predicción del id de Línea para
encadenar extensiones (igual criterio que `nextLineId` del Core).

```ts
export interface UseLineDrawParams {
  map: GameMap
  lines: readonly Line[]           // líneas vigentes (de state)
  onEdit: (edit: LineEdit) => void // MatchView lo conecta a `edit`
}

export interface UseLineDraw {
  ghostSegment: { from: Point; to: Point } | null
  handlers: Pick<BoardProps,
    'onStationPointerDown' | 'onBoardPointerMove' | 'onBoardPointerUp'>
}

export function useLineDraw(p: UseLineDrawParams): UseLineDraw
```

Nota: el `LineEditor` **no se modifica** en esta fase. Si más adelante se quiere
unificar, puede adoptar `useLineDraw` sin cambiar su API; aquí solo lo usa
`MatchView`. (Si el `Board` no expone aún esos `on*` handlers con esos nombres, se
usan los que ya consume el `LineEditor`; el hook los produce con las mismas firmas
que el `Board` ya acepta para no tocar `Board`.)

### 5. `MatchHUD` (componente nuevo) — `src/ui/MatchHUD.tsx`

Panel de controles e indicadores. Sin lógica de juego; solo formatea `state`.

```ts
export interface MatchHUDProps {
  time: number              // state.time
  speed: 1 | 2
  running: boolean
  maxOmega: number          // mayor ω de los 'waiting' (Req 7.3)
  onSpeed: (s: 1 | 2) => void
  onToggleRun: () => void
  onReset: () => void
  onExit: () => void
}
```

Elementos (todos con `data-*` para pruebas RTL):

- **Reloj** `data-testid="match-clock"`: `formatClock(time)` → `mm:ss` (Req 2).
- **Velocidad** `data-testid="match-speed"`: botones x1/x2 (Req 8.1–8.3).
- **Pausa/Reanudar** `data-testid="match-run"` (Req 8.4, 8.5).
- **Reiniciar** `data-testid="match-reset"` (Req 8.6).
- **Mayor espera** `data-testid="match-max-omega"`: `formatOmega(maxOmega)`
  (Req 7.3, 7.4). Sin puntuación ni estrellas (Req 7.6, 10.3).

### 6. Helpers puros nuevos — `src/ui/matchFormat.ts`

Funciones puras pequeñas (unidad testeable y, donde aplica, property-testeable):

```ts
/** Tiempo de juego a mm:ss (Req 2.1–2.3). `00:00` en t=0; redondeo al segundo. */
export function formatClock(timeSeconds: number): string

/** Posición (x,y) de pantalla de un Bus desde su SimBus y el mapa (D4). */
export function busScreenPosition(
  bus: Pick<SimBus, 'from' | 'to' | 'progress'>, map: GameMap,
): { x: number; y: number }

/** Interpolación lineal entre la posición previa y la objetivo (D4). 0<=t<=1. */
export function lerpPoint(prev: Point, next: Point, t: number): Point

/** Nivel de espera por ω: 'calm' | 'warn' | 'alert' por umbrales (Req 7.1,7.2). */
export type WaitLevel = 'calm' | 'warn' | 'alert'
export function waitLevel(omega: number): WaitLevel

/** Radio del adorno de espera por ω, acotado entre un mínimo y un máximo (Req 7.1). */
export function waitRadius(omega: number): number
```

Hook de interpolación de Buses (D4), usado por `MatchView`:

```ts
/**
 * Convierte `state.buses` (SimBus con from/to/progress) a BusView[] con (x,y)
 * de pantalla, suavizando entre frames. Mantiene en un ref la última posición
 * DIBUJADA por bus y la acerca a la objetivo con un factor de lerp por frame.
 * NO muta el GameState (Req 5.4, 9.4).
 */
export function useBusInterpolation(
  buses: readonly SimBus[], map: GameMap,
): BusView[]
```

Umbrales visuales de ω (Fase 1, sin declarar derrota):

| ω (s)        | `waitLevel` | Color     | Tamaño |
| ------------ | ----------- | --------- | ------ |
| 0 – 30       | `calm`      | verde     | mínimo → medio |
| 30 – 50      | `warn`      | ámbar     | medio → grande |
| ≥ 50         | `alert`     | rojo      | grande (tope) |

`WAIT_LIMIT = 60` del Core es solo la referencia del gradiente; superarlo **no**
cambia el estado de la partida en Fase 1 (Req 7.5, 10.1).

### 7. `Board` (sin cambios de API)

El `Board` ya acepta `stage`, `lines`, `passengers` y `buses` (`BusView[]`). Se
consume tal cual:

- **Revelado (Req 3):** `Board` dibuja exactamente `map.visibleAt(stage)`; al
  pasar `state.stage` el revelado es exacto. La **transición de aparición** de las
  Estaciones nuevas es puramente CSS/SVG en `Board` (o en una clase que `Board` ya
  aplica): una transición de `opacity`/`r` al montar los nuevos nodos. Si el
  `Board` aún no la trae, se añade como estilo CSS aditivo sobre los elementos de
  Estación sin cambiar su API ni su modelo (Req 3.4).
- **Símbolos de Pasajero (Req 4):** se reusa `passengerSymbols`/`waitingSymbols`;
  el `Board` ya dibuja un símbolo por Pasajero 'waiting' con la forma de su Tipo.
  El **adorno de espera por Pasajero** (Req 7.1, 7.2) se dibuja a partir de
  `omega` usando `waitLevel`/`waitRadius`. Si el `Board` no expone aún el ω por
  Pasajero, se pasa de forma aditiva junto a `passengers` (los `SimPassenger` ya
  llevan `omega`), sin alterar el modelo del Core.
- **Buses (Req 5):** `MatchView` pasa `BusView[]` con `x,y` interpolados y
  `color`/`lineId`; el `Board` ya los dibuja con el color de su Línea.

## Data Models

No se introducen modelos de dominio nuevos (el Core es la fuente de verdad). Solo
tipos de **vista** derivados de `GameState`, todos ya existentes salvo el estado
interno de interpolación:

```ts
// De Board.tsx (existe): posición de pantalla + color de un Bus.
interface BusView { id: number; x: number; y: number; lineId: number; color?: string }

// Estado interno de interpolación de MatchView (ref, no es estado de React):
// última posición DIBUJADA por bus, para suavizar hacia la objetivo (D4).
type DrawnPositions = Map<number /*busId*/, { x: number; y: number }>
```

Mapeo de lectura (solo lectura del `GameState`, sin recálculo — Req 9.4):

| Dato de UI                | Origen en `GameState`                         |
| ------------------------- | --------------------------------------------- |
| Reloj                     | `state.time`                                  |
| Revelado                  | `state.stage`                                 |
| Símbolos de Pasajero      | `state.passengers` con `status === 'waiting'` |
| Adorno de espera (por p)  | `p.omega` de cada Pasajero 'waiting'          |
| Mayor ω (HUD)             | `max(p.omega)` sobre 'waiting'                |
| Buses                     | `state.buses` (`from`,`to`,`progress`,`line`) |
| Edición de Líneas         | `edit(LineEdit)` → `queueEdit` → `step`       |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

La mayor parte de esta Fase 1 es **cableado y renderizado de UI** sobre un Core ya
probado, para lo que las pruebas de ejemplo/RTL e integración son el instrumento
adecuado (ver Testing Strategy). Aun así, las **funciones puras nuevas** de
`matchFormat.ts` tienen propiedades universales sobre un espacio de entrada grande
(tiempos, puntos, pesos, valores de ω, listas de Pasajeros) y se cubren con
property-based testing. Las siguientes son las propiedades finales tras consolidar
redundancias (2.1+2.2 en P1; 7.1+7.2 en P4).

### Property 1: El Reloj reconstruye el tiempo redondeado en formato mm:ss

*For any* tiempo `t >= 0`, `formatClock(t)` produce una cadena con el formato
`mm:ss` (minutos con al menos dos dígitos, segundos de dos dígitos y `< 60`) tal
que, al reconstruir los segundos totales desde la cadena, se obtiene `Math.round(t)`.

**Validates: Requirements 2.1, 2.2**

### Property 2: La posición de pantalla de un Bus cae en su Avenida a la fracción recorrida

*For any* Bus con Estaciones `from` y `to` distintas del mapa y `progress` en
`[0, peso(from,to)]`, `busScreenPosition` devuelve el punto de la recta
`centro(from) → centro(to)` a la fracción `progress / peso(from,to)`; en
`progress = 0` coincide con `centro(from)` y en `progress = peso` con `centro(to)`.

**Validates: Requirements 5.3**

### Property 3: La interpolación de Buses es una combinación convexa que respeta los extremos

*For any* par de puntos `a`, `b` y factor `t` en `[0, 1]`, `lerpPoint(a, b, t)`
devuelve un punto del segmento `a–b` (combinación convexa), con `lerpPoint(a,b,0) = a`
y `lerpPoint(a,b,1) = b`. Por tanto la posición interpolada de un Bus nunca sale del
tramo entre su posición previa y la objetivo.

**Validates: Requirements 5.4**

### Property 4: El adorno de espera crece de forma monótona con ω

*For any* par de valores de espera `a <= b`, el nivel de espera no decrece
(`orden(waitLevel(a)) <= orden(waitLevel(b))`) y el radio no decrece
(`waitRadius(a) <= waitRadius(b)`), con el radio siempre acotado entre su mínimo y su
máximo. Así, a mayor ω, el adorno es igual o más grande y de color igual o más alarmante.

**Validates: Requirements 7.1, 7.2**

### Property 5: El mayor ω del HUD es el máximo de las esperas de los Pasajeros 'waiting'

*For any* lista de Pasajeros, el valor de mayor espera mostrado en el HUD es igual al
máximo de `omega` entre los Pasajeros en estado `'waiting'`, y es `0` cuando no hay
ninguno en espera.

**Validates: Requirements 7.3**

## Error Handling

El Core ya valida el dominio; la UI maneja solo los bordes de presentación:

- **Mapa ausente o inválido al entrar.** `GamePage` ya resuelve el mapa con
  `loadMap` (del `localStorage` del editor o el Mapa_Bogotá empaquetado). Si no hay
  mapa válido, muestra el mensaje existente y no se monta `MatchView`. `MatchView`
  asume un `GameMap` ya validado (no revalida).
- **`dt` anómalo (pestaña en segundo plano).** El hook acota el `dt` a
  `MAX_FRAME_DT` **antes** de multiplicar por `speed`, y `step` subdivide en
  subpasos; un salto grande no se traduce en saltos de Estaciones ni de Buses.
- **`progress > peso` por desajuste numérico.** `busScreenPosition` **satura** la
  fracción a `[0, 1]` (clamp) para que la posición dibujada nunca salga de la
  Avenida aunque el Core reporte un `progress` en el límite.
- **Estación de un Bus no presente en el mapa.** `busScreenPosition` devuelve
  `null`/omite ese Bus del `BusView[]` en vez de lanzar; un Bus sin posición no se
  dibuja ese frame (defensivo; no debería ocurrir con estados del Core).
- **Edición inválida durante la partida.** `useLineDraw` **no valida Avenidas**: el
  gesto solo arma un `LineEdit` y lo envía por `edit`; el Core (`editLines` dentro
  de `step`) decide y produce el Aviso. Los Avisos quedan en `state.lastNotices`
  (su presentación detallada es opcional en Fase 1; no bloquea el avance).
- **Reinicio durante el juego.** `reset(createGame(MATCH_SEED, map, []))` reemplaza
  el estado; el hook deja de agendar o reanuda según `running`, sin estados a medias.

## Testing Strategy

**Enfoque dual.** Pruebas de ejemplo/RTL e integración para el cableado y el
renderizado (el grueso de la fase); pruebas property-based para las funciones puras
de `matchFormat.ts`.

**No romper lo existente.** Ningún cambio altera firmas públicas ni comportamiento
de `Board`, `LineEditor`, el Core o `useGameLoop` (el parámetro `speed` es aditivo y
por defecto 1). Las ~242 pruebas existentes deben seguir verdes; se ejecuta la suite
completa (`npm test -- --run` / `vitest --run`) tras cada cambio.

### Property-based (fast-check, ya presente en el repo)

- Librería: **fast-check** (la misma que usan las `*.property.test.ts` del Core). No
  se implementa PBT a mano.
- Mínimo **100 iteraciones** por propiedad.
- Cada prueba se etiqueta con un comentario:
  `// Feature: transmigraph-partida, Property N: <texto de la propiedad>`.
- Una sola prueba property-based por propiedad:
  - P1 → `matchFormat.formatClock.property.test.ts`
  - P2 → `matchFormat.busScreenPosition.property.test.ts`
  - P3 → `matchFormat.lerpPoint.property.test.ts`
  - P4 → `matchFormat.waitLevel.property.test.ts`
  - P5 → `matchFormat.maxOmega.property.test.ts` (reduce sobre listas de `SimPassenger`)
- Generadores: tiempos `float >= 0`, puntos `(x,y)` finitos, pesos enteros `>= 1`,
  ω `float >= 0`, y listas de Pasajeros con `status`/`omega` arbitrarios (se reusan
  o extienden las arbitraries de `src/core/testing/arbitraries.ts` de forma aditiva).

### RTL / ejemplo (React Testing Library + jsdom + rAF controlado)

- **`GamePage`:** «Jugar» y «Iniciar partida» presentes (1.1); «Iniciar partida»
  monta `MatchView` (1.2); «Jugar» sigue montando el `LineEditor` (1.5); «Menú»
  vuelve a inicio.
- **`MatchView` (rAF controlado, como `useGameLoop.test.tsx`):** arranca corriendo
  (1.4); Reloj `00:00` en t=0 y avanza (2.3, 2); nº de estaciones dibujadas crece con
  el revelado (3.1, 3.3, 3.2 integración); un símbolo por Pasajero 'waiting' (4);
  nº de buses == `state.buses.length` (5.1); gesto de trazado llama a `edit` y el
  reloj sigue (6.1–6.3); con ω>60 no hay pantalla final (7.5, 10.1, 10.2); sin
  puntuación/estrellas (7.6, 10.3); reinicio vuelve a t=0 con la misma Semilla (8.6).
- **`MatchHUD`:** opciones x1/x2 (8.1); pausar detiene el avance y reanudar lo
  reanuda (8.4, 8.5); el dato de mayor ω refleja el máximo y se actualiza (7.3, 7.4).
- **Integración de velocidad (rAF controlado):** con `speed=2` el `time` avanza el
  doble que con `speed=1` para el mismo `dt` simulado (8.2, 8.3).

### Rendimiento (verificación manual/observacional)

Con el Mapa_Bogotá (62 Estaciones) y muchos Pasajeros a x2, comprobar en el
navegador que el frame no cae de forma perceptible (ver Riesgos). No es una prueba
automatizada; es un criterio de aceptación observacional de la fase.

## Mapa de requisitos a componentes

| Requisito | Componentes / artefactos |
| --- | --- |
| 1 Entrada al Modo_Partida | `GamePage` (botón «Iniciar partida» junto a «Jugar»), `MatchView`, `createGame`, `MATCH_SEED` |
| 2 Reloj visible | `MatchHUD` (Reloj), `matchFormat.formatClock`, `MatchView` |
| 3 Revelado de Estaciones | `Board` (prop `stage`), CSS de transición, `MatchView` |
| 4 Aparición de Pasajeros | `Board` (prop `passengers`), `passengerSymbols`, `MatchView` |
| 5 Buses en movimiento | `Board` (prop `buses`), `matchFormat.busScreenPosition`/`lerpPoint`, `useBusInterpolation`, `MatchView` |
| 6 Trazar mientras corre | `useLineDraw`, `MatchView`, `useGameLoop` (`edit`/`queueEdit`) |
| 7 Contadores de espera | `Board` (adorno por Pasajero, `waitLevel`/`waitRadius`), `MatchHUD` (mayor ω), `MatchView` |
| 8 Velocidad, pausa, reinicio | `MatchHUD`, `MatchView`, `useGameLoop` (`speed`/`running`/`setRunning`/`reset`) |
| 9 Avance por `step` | `useGameLoop`, `MatchView` |
| 10 Fin de partida fuera de alcance | `MatchView` |

## Orden de implementación por fases

1. **Helpers puros + propiedades.** `matchFormat.ts` (`formatClock`,
   `busScreenPosition`, `lerpPoint`, `waitLevel`, `waitRadius`) con sus 5 pruebas
   property-based (P1–P5). Sin UI aún; base verificada.
2. **`useGameLoop.speed` (aditivo).** Añadir el tercer parámetro `speed` y su `ref`;
   smoke test de que x2 avanza el doble; verificar que las pruebas existentes del
   hook siguen verdes.
3. **`MatchHUD`.** Reloj, velocidad, pausa/reanudar, reiniciar, mayor ω; pruebas RTL
   con props simuladas (sin hook).
4. **`useLineDraw`.** Extraer el gesto a un hook que emite `LineEdit`; prueba de que
   un arrastre produce el `LineEdit` esperado. No tocar `LineEditor`.
5. **`MatchView`.** Orquestar `createGame(MATCH_SEED)` + `useGameLoop(speed)`,
   derivar `BusView[]` interpolados (`useBusInterpolation`), montar `Board` y
   `MatchHUD`, conectar `useLineDraw → edit`; pruebas RTL con rAF controlado
   (Req 1–10). Interpolación obligatoria.
6. **Integración en `GamePage`.** Pantalla `'partida'` y botón «Iniciar partida»
   junto a «Jugar»; «Menú» para salir; prueba de que ambos modos conviven (1.5).
7. **Transición de aparición de Estaciones (CSS).** Estilo aditivo para el revelado
   suave (3.4), sin tocar el modelo.
8. **Regresión final.** Ejecutar la suite completa; confirmar las ~242 pruebas
   verdes y la observación de rendimiento con el Mapa_Bogotá a x2.

> **Fase 2, explícitamente fuera de alcance.** Condición de **derrota** (ω > 60 s),
> condición de **victoria** (390 s), pantallas finales y presentación de
> puntuación/estrellas. En Fase 1 el Reloj continúa más allá de 60 s de espera sin
> declarar derrota (Req 10).
