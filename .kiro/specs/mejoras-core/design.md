# Design Document: mejoras-core

## Overview

Este diseño cubre diez cambios en la capa de lógica central de TransmiGraph que forman la feature `mejoras-core`. Los cambios se agrupan en cinco categorías:

- **Validación de trazado** (K1, K8, K9): reglas que impiden retrocesos en la topología de líneas y en el gesto de trazado en Modo_Partida.
- **Ajuste de constantes de balance** (K2, K3, K10): `BUS_SPEED` sube de 15 a 100 cuadritos/s y `SPAWN_MEAN_S` sube de 20 a 40 s; `docs/balance.md` se actualiza.
- **Mapa inicial** (K5): las estaciones iniciales del mapa Bogotá cambian a las de la esquina este (triángulo, cuadrado, rombo).
- **Semilla aleatoria** (K4): cada partida y cada reinicio usa una semilla nueva generada con `Math.random()`.
- **Feedback de fin de partida y avisos** (K6, K7): pantalla de fin superpuesta y toast de avisos de edición rechazada.

La spec toca solo archivos de Core, datos y los dos componentes de partida indicados. No toca `app.css`, `GamePage.tsx` ni el Modo_Evaluación (`LineEditor`).

## Architecture

```mermaid
graph TD
    subgraph Core
        lines["lines.ts\n(K1: BACKTRACK)"]
        step["sim/step.ts\n(K2: BUS_SPEED=100)"]
        passengers["passengers.ts\n(K3: SPAWN_MEAN_S=40)"]
        bogota["data/bogota.json\n(K5: stage rebalance)"]
    end
    subgraph UI
        useLineDraw["useLineDraw.ts\n(K8: sin insert\nK9: pop backtrack)"]
        MatchView["MatchView.tsx\n(K4: semilla aleatoria\nK6: MatchEndScreen\nK7: toast avisos)"]
        MatchEndScreen["screens/MatchEndScreen.tsx\n(K6: nuevo)"]
    end
    subgraph Docs
        balance["docs/balance.md\n(K10)"]
    end

    lines -->|BACKTRACK notice| MatchView
    lines -->|NOTICE_MESSAGES| MatchView
    step -->|BUS_SPEED| useLineDraw
    step -->|GameState.outcome| MatchView
    bogota -->|loadMap| step
    MatchView --> MatchEndScreen
    passengers -->|SPAWN_MEAN_S| step
```

## Components and Interfaces

### K1 — `src/core/lines.ts`

**Cambio en `NoticeCode`**: añadir `'BACKTRACK'` al tipo unión.

**Cambio en `NOTICE_MESSAGES`**: añadir la entrada:
```ts
BACKTRACK: 'Una troncal no puede volver directamente a la estación anterior.'
```

**Cambio en `applyExtend`**: antes de construir la línea nueva, comprobar si `station` es igual al penúltimo elemento de `seq`. Si se añade por la cola (`adjTail`), el penúltimo es `seq[seq.length - 2]`; si se añade por la cabeza (`adjHead`), el penúltimo es `seq[1]`. En ambos casos, si coincide → `unchanged(state, 'BACKTRACK')`.

Caso especial para `n = 2`: si `seq = [A, B]` y `station = A`, añadir por cola daría `[A, B, A]` (penúltimo de la nueva cola sería `B`, pero el penúltimo de la cola actual `seq[0] = A` coincide con `station`). La regla genérica lo captura si se calcula el penúltimo de la secuencia resultante, no de la actual. La implementación más segura: calcular primero la secuencia candidata y luego comprobar si `candidata[candidata.length - 3] === candidata[candidata.length - 1]` para cualquier longitud ≥ 3. Alternativamente, comprobar el penúltimo de `seq` para cola y el segundo de `seq` para cabeza (equivalente porque la nueva estación siempre se añade al extremo).

**Cambio en `applyCreate`**: tras validar la adyacencia de Avenidas, recorrer `stations` y comprobar que no existe ningún índice `i` tal que `stations[i] === stations[i + 2]`. Si lo hay → `unchanged(state, 'BACKTRACK')`.

### K2 — `src/core/sim/step.ts`

Cambiar la línea:
```ts
export const BUS_SPEED = 15;
```
a:
```ts
export const BUS_SPEED = 100; // 100 Cuadritos/s
```

Actualizar el comentario de la línea para reflejar el nuevo valor.

**`step.examples.test.ts`**: las pruebas ya derivan los instantes de observación de `BUS_SPEED` importado (ver el comentario "NOTA sobre `BUS_SPEED`" al inicio del archivo). Solo es necesario actualizar cualquier prueba que compare `BUS_SPEED` con un literal `15`.

### K3 — `src/core/passengers.ts`

Cambiar la línea:
```ts
export const SPAWN_MEAN_S = 20;
```
a:
```ts
export const SPAWN_MEAN_S = 40;
```

Actualizar el comentario de cabecera que menciona "1 Pasajero cada 20 s".

**`passengers.temporal.property.test.ts`**: la fórmula de `EXPECTED_PER_SEED` importa `SPAWN_MEAN_S`, pero la constante `D_HORIZON` y `N_STATIONS` son fijas. La prueba calcula:
```ts
const EXPECTED_PER_SEED = (N_STATIONS * D_HORIZON) / SPAWN_MEAN_S;
```
El comentario que menciona "= 2500" deberá actualizarse al nuevo valor esperado con `SPAWN_MEAN_S = 40`: `(10 * 5000) / 40 = 1250`. Verificar también que el límite del 10% sigue siendo estadísticamente sólido (desviación estándar relativa `1/√1250 ≈ 2.8%`, dentro del 10%).

### K4 — `src/ui/MatchView.tsx`

Eliminar la constante:
```ts
export const MATCH_SEED = 12345
```

Sustituir el `useMemo` que crea `initial`:
```ts
// Antes:
const initial = useMemo(() => createGame(MATCH_SEED, map, []), [map])

// Después:
const [seed, setSeed] = useState(() => Math.floor(Math.random() * 2 ** 32))
const initial = useMemo(() => createGame(seed, map, []), [seed, map])
```

Sustituir la función de reinicio en el callback `onReset` del `MatchHUD`:
```ts
// Antes:
onReset={() => reset(createGame(MATCH_SEED, map, []))}

// Después:
onReset={() => {
  const newSeed = Math.floor(Math.random() * 2 ** 32)
  setSeed(newSeed)
  reset(createGame(newSeed, map, []))
}}
```

El mismo `newSeed` se pasa a `MatchEndScreen.onRestart` (ver K6).

### K5 — `src/data/bogota.json`

**Plan de reasignación de etapas**:

| id | tipo | coordenadas | stage actual | stage nuevo |
|----|------|------------|-------------|-------------|
| 11 | triangle | x:725, y:214 | 3 | **1** |
| 13 | square | x:724, y:300 | 4 | **1** |
| 14 | diamond | x:724, y:415 | 7 | **1** |
| 0 | star | x:-343, y:211 | 1 | **2** |
| 1 | circle | x:-244, y:211 | 1 | **2** |
| 2 | circle | x:-147, y:210 | 1 | **2** |

Las estaciones que actualmente son `stage: 2` (id:3,4,5,6,7,32) no colisionan con la nueva asignación porque ninguna de ellas pasa a `stage: 2` (las que suben son 0,1,2). Por tanto NO se requiere desplazamiento en cascada más allá de los seis cambios anteriores.

La estación `id:11` pasaba de `stage:3` a `stage:1`; `id:13` de `stage:4` a `stage:1`; `id:14` de `stage:7` a `stage:1`. Las etapas 3, 4 y 7 que quedaban vacías (si las hubiera) deben revisarse: en el mapa actual, la etapa 3 tiene otras estaciones (id:8,9,10,19,41), la etapa 4 tiene otras (id:12,20,21,22,46), y la etapa 7 tiene otras (id:14 que se mueve, 15,40,51,55). Tras mover `id:14` a stage:1, la etapa 7 ya no está vacía (siguen 15,40,51,55). No hay brechas en la progresión de etapas.

**Validación post-cambio**: `loadMap` exige exactamente 3 estaciones en `stage:1` con ≥ 2 tipos distintos. Con `id:11` (triangle), `id:13` (square) e `id:14` (diamond) en `stage:1`, hay 3 estaciones y 3 tipos distintos ✅. También exige que `G[V_1]` sea conexo y cada `G[V_k]` sea conexo. Las tres estaciones en la esquina este están conectadas en el grafo del mapa completo.

**Snapshot**: actualizar `src/core/__snapshots__/bogota.test.ts.snap` ejecutando `npx vitest run src/core/bogota.test.ts --update` tras el cambio.

### K6 — `src/ui/screens/MatchEndScreen.tsx` (nuevo componente)

```tsx
interface MatchEndScreenProps {
  outcome: 'win' | 'lose'
  result: EvalResult | null   // null en derrota
  time: number
  onRestart: () => void
  onMenu: () => void
}
```

Lógica de renderizado:
- **Derrota** (`outcome === 'lose'`): título "Partida terminada", subtítulo "Un pasajero esperó demasiado (ω > 60 s)", estrellas siempre 0, `formatClock(time)`, botones "Reiniciar" y "Menú".
- **Victoria** (`outcome === 'win'`): título "¡Partida completa!", estrellas de `result.stars` (0–3, el motor lo calcula en `checkOutcome`), `formatClock(time)`, botones "Reiniciar" y "Menú".

El componente usa `formatClock` importado de `./matchFormat` (ya existe).

**Integración en `MatchView`**: envolver el JSX retornado con un fragmento y añadir la renderización condicional:
```tsx
{state.outcome !== 'playing' && (
  <MatchEndScreen
    outcome={state.outcome}
    result={state.result ?? null}
    time={state.time}
    onRestart={() => {
      const newSeed = Math.floor(Math.random() * 2 ** 32)
      setSeed(newSeed)
      reset(createGame(newSeed, map, []))
    }}
    onMenu={onExit}
  />
)}
```

### K7 — Toast de avisos en `src/ui/MatchView.tsx`

Añadir estado y ref:
```ts
const [toast, setToast] = useState<string | null>(null)
const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
const prevNoticesLen = useRef<number>(0)
```

Añadir efecto que observa `state.lastNotices`:
```ts
useEffect(() => {
  if (state.lastNotices.length > prevNoticesLen.current) {
    const last = state.lastNotices[state.lastNotices.length - 1]
    setToast(last.message)
    if (toastTimer.current !== null) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => {
      setToast(null)
      toastTimer.current = null
    }, 3000)
  }
  prevNoticesLen.current = state.lastNotices.length
}, [state.lastNotices])
```

Limpiar en desmontaje:
```ts
useEffect(() => {
  return () => {
    if (toastTimer.current !== null) clearTimeout(toastTimer.current)
  }
}, [])
```

Renderizar el toast (añadir en el JSX retornado):
```tsx
{toast !== null && <div className="tg-toast">{toast}</div>}
```

**Nota**: `lastNotices` es el campo de `GameState` que acumula los avisos del último `step`. Si el campo aún no existe en la firma de `GameState`, se trata como `state.lastNotices ?? []` para retrocompatibilidad.

### K8 — `src/ui/useLineDraw.ts`: sin `insert`

**Cambio en `resolveEdits`**: el bloque que maneja `interior-station` y `segment` actualmente emite `insert`. Se reemplaza por lógica `loose`:

```ts
// interior-station: tratar como loose
if (grab.kind === 'interior-station') {
  const stations = [grab.station, ...chain]
  if (stations.length < 2) return []
  return [{ type: 'create', stations }]
}

// segment: tratar como loose usando grab.b como origen
if (grab.kind === 'segment') {
  const stations = [grab.b, ...chain]
  if (stations.length < 2) return []
  return [{ type: 'create', stations }]
}
```

El bloque `endpoint` que emite `extend` no cambia.

### K9 — `src/ui/useLineDraw.ts`: pop al retroceder

Añadir un ref `cancelOnUp` al estado del gesto o como `useRef` local:

```ts
const cancelOnUpRef = useRef(false)
```

**Cambio en `onBoardPointerMove`** (dentro del `setDrag` callback):
```ts
if (candidate !== null) {
  const penultimate = chain.length >= 2
    ? chain[chain.length - 2]
    : null
  const origin = grabStation(prev.grab)

  if (chain.length > 0 && candidate === chain[chain.length - 2]) {
    // Retroceso: deshacer el último segmento
    chain = chain.slice(0, -1)
  } else if (chain.length === 0 && candidate === origin) {
    // Volver al origen con chain vacío: marcar para cancelar
    cancelOnUpRef.current = true
  } else if (candidate !== last && candidate !== origin) {
    chain = [...chain, candidate]
    cancelOnUpRef.current = false
  }
}
```

**Cambio en `onBoardPointerUp`**: comprobar `cancelOnUpRef.current` antes de emitir edits:
```ts
if (cancelOnUpRef.current) {
  cancelOnUpRef.current = false
  setDrag(null)
  return
}
cancelOnUpRef.current = false
// ... resto de la lógica de pointerup
```

### K10 — `docs/balance.md`

Actualizar la tabla de parámetros:
- Fila "Tasa_de_Aparición": "Valor final" = `1 cada 40 s (SPAWN_MEAN_S = 40)`.
- Fila "Velocidad_Bus": "Valor final" = `100 Cuadritos/s (BUS_SPEED = 100)`.
- Eliminar las celdas con `_(pendiente)_` en esas dos filas.
- Actualizar el comentario de la tabla (el que dice "BUS_SPEED = 1") al valor 100 y la media de SPAWN_MEAN_S al nuevo valor.

## Data Models

### `NoticeCode` actualizado

```ts
export type NoticeCode =
  | 'NO_AVENUE'
  | 'NOT_FROM_END'
  | 'SHORTEN_MIN'
  | 'CYCLE_NO_SHORTEN'
  | 'MAX_LINES'
  | 'MAX_LINES_RETIRING'
  | 'BUS_ON_SEGMENT'
  | 'RETIRING'
  | 'DELETE_DEFERRED'
  | 'BACKTRACK';          // nuevo K1
```

### `MatchEndScreenProps`

```ts
interface MatchEndScreenProps {
  outcome: 'win' | 'lose'
  result: EvalResult | null
  time: number
  onRestart: () => void
  onMenu: () => void
}
```

### Estado de trazado (`useLineDraw`) — `cancelOnUpRef`

No es parte del estado React (no dispara render); es un ref de control de flujo del gesto. Se inicializa a `false` al inicio del gesto y se consulta/limpia en `onBoardPointerUp`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Backtrack en extend siempre rechazado

*Para cualquier* línea de longitud ≥ 2 y cualquier estado válido, llamar `applyExtend` con la estación que ocupa la posición penúltima de la línea (respecto al extremo elegido para extender) siempre produce un aviso con código `'BACKTRACK'` y deja el estado sin cambios.

**Validates: Requirements 1.1, 1.3**

### Property 2: Backtrack en create siempre rechazado

*Para cualquier* lista de estaciones que contenga al menos un patrón A-B-A (tres posiciones consecutivas donde la primera y la tercera son iguales), `applyCreate` siempre devuelve `notice.code === 'BACKTRACK'` y no añade ninguna línea al estado.

**Validates: Requirements 1.2**

### Property 3: Extensiones sin retroceso son aceptadas

*Para cualquier* línea de longitud ≥ 2 y cualquier estación que no sea la penúltima desde el extremo elegido y que forme avenida con la punta, `applyExtend` acepta la edición sin emitir `'BACKTRACK'`.

**Validates: Requirements 1.4**

### Property 4: interior-station y segment en resolveEdits solo producen create

*Para cualquier* línea y cualquier chain de longitud ≥ 1, si el grab es `interior-station` o `segment`, `resolveEdits` devuelve únicamente edits de tipo `'create'` y nunca de tipo `'insert'`.

**Validates: Requirements 8.1, 8.2, 8.3**

### Property 5: Pop al retroceder en onBoardPointerMove

*Para cualquier* chain de longitud ≥ 2, si la estación candidata es igual al elemento en posición `chain.length - 2` (penúltimo), el chain resultante tiene longitud `chain.length - 1` y no contiene la candidata al final.

**Validates: Requirements 9.1**

## Error Handling

| Situación | Código | Comportamiento |
|-----------|--------|----------------|
| Estación = penúltima en extend o create | `BACKTRACK` | `unchanged(state, 'BACKTRACK')`; estado sin cambios |
| Gesto de trazado hacia el origen con chain vacío | — | `cancelOnUpRef = true`; no se emite ningún edit al soltar |
| `state.outcome !== 'playing'` | — | `MatchEndScreen` superpuesto; el Game_Loop puede seguir corriendo pero es irrelevante |
| `state.lastNotices` crece | — | Toast con el último mensaje; se cancela cualquier timer previo |

El campo `lastNotices` de `GameState` puede no existir en versiones anteriores del estado serializado. `MatchView` lo lee como `state.lastNotices ?? []` para retrocompatibilidad sin romper el tipado.

## Testing Strategy

Esta feature mezcla lógica pura del Core (candidata a PBT) con cambios de constantes, datos JSON y componentes React (candidatos a tests de ejemplo o smoke).

**Unit tests** (ejemplos y regresión):
- `lines.ts`: ejemplos que cubren el nuevo código BACKTRACK en extend y create, incluyendo el caso n=2 y los bucles largos permitidos.
- `step.examples.test.ts`: actualizar los instantes derivados de `BUS_SPEED`; verificar que el valor esperado de `BUS_SPEED` es 100.
- `passengers.temporal.property.test.ts`: actualizar `EXPECTED_PER_SEED` y el comentario con el nuevo valor.
- `bogota.test.ts`: actualizar el snapshot.
- `MatchEndScreen`: tests de ejemplo que verifican el renderizado correcto en derrota y victoria.

**Property-based tests** (fast-check, ≥ 100 iteraciones):
- **Property 1** (`lines.property.test.ts`): generar línea aleatoria, llamar extend con penúltimo, verificar `BACKTRACK`.
  - Tag: `Feature: mejoras-core, Property 1: Backtrack en extend siempre rechazado`
- **Property 2** (`lines.property.test.ts`): generar array con A-B-A incrustado, verificar `BACKTRACK` en create.
  - Tag: `Feature: mejoras-core, Property 2: Backtrack en create siempre rechazado`
- **Property 3** (`lines.property.test.ts`): generar extensión válida (sin A-B-A), verificar ausencia de `BACKTRACK`.
  - Tag: `Feature: mejoras-core, Property 3: Extensiones sin retroceso son aceptadas`
- **Property 4** (`useLineDraw` unit test con `resolveEdits`): generar línea y chain, verificar que interior/segment producen solo `create`.
  - Tag: `Feature: mejoras-core, Property 4: interior-station y segment solo producen create`
- **Property 5** (`useLineDraw` unit test con la función de actualización de chain): generar chain y penúltimo, verificar pop correcto.
  - Tag: `Feature: mejoras-core, Property 5: Pop al retroceder en onBoardPointerMove`

**Smoke tests**:
- Verificar `BUS_SPEED === 100`, `SPAWN_MEAN_S === 40`, `NOTICE_MESSAGES['BACKTRACK']` existe.
- `loadMap(bogotaJson)` retorna `ok: true` tras el cambio de etapas.

**Checkpoints de integración**:
- `npm test` en verde tras cada tarea de nivel superior.
- `npm run lint` en verde.
- `npm run build` en verde.
