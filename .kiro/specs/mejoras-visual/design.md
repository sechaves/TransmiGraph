# Design Document: mejoras-visual

## Overview

`mejoras-visual` agrupa nueve cambios estéticos y de UX en la capa de UI de TransmiGraph. Ninguno toca `src/core/` ni `src/data/bogota.json`. Los cambios S1, S2, S3, S6 y S9 son independientes del trabajo de Kevin en `mejoras-core`; los cambios S4, S5, S7 y S8 modifican `MatchView.tsx` y solo se ejecutan después del merge de `mejoras-core` a `main`.

La rama de trabajo es `feat/mejoras-visual`. Cada checkpoint de tarea verifica `npm test && npm run lint && npm run build` antes de continuar.

## Architecture

```mermaid
graph TD
    subgraph "Independiente (S1,S2,S3,S6,S9)"
        GP[GamePage.tsx] --> |S1 simplifica Screen| GP
        CSS[app.css] --> |S2 CSS variables| CSS
        HTML[index.html] --> |S2 Inter font| HTML
        HUD[MatchHUD.tsx] --> |S3 ghost + semáforo| HUD
        GP2[GamePage.tsx] --> |S6 GitHub + footer| GP2
        Board[Board.tsx] --> |S9 Bézier desvíos| Board
    end

    subgraph "Post merge mejoras-core (S4,S5,S7,S8)"
        LP[LinePanel.tsx NEW] --> MV[MatchView.tsx]
        BT[BusTooltip.tsx NEW] --> MV
        MV --> |S4 LinePanel| LP
        MV --> |S5 BusTooltip| BT
        MV --> |S7 onEdit shorten| LP
        MV --> |S8 zoom revealed| UAV[useAnimatedViewBox.ts]
    end
```

## Components and Interfaces

### S1 — GamePage simplificado

`src/ui/pages/GamePage.tsx`

```typescript
type Screen = 'inicio' | 'partida'
// Se eliminan: estado `outcome`, import de LineEditor,
// import de ResultScreen, botón "Jugar", bloques
// screen === 'jugando' y screen === 'resultado'.
```

### S2 — Variables CSS y tipografía

`src/ui/app.css` — reemplazar bloque `:root` existente:

```css
:root {
  --tg-bg:          #0a0a0a;
  --tg-surface:     #141414;
  --tg-elevated:    #1e1e1e;
  --tg-border:      #2a2a2a;
  --tg-text:        #ffffff;
  --tg-text-muted:  #888888;
  --tg-accent:      #ffffff;
  /* Variables derivadas que siguen usando los colores de troncales */
  --tg-radius:      10px;
  --tg-radius-lg:   14px;
  --tg-shadow-card: 0 1px 2px rgba(0,0,0,0.5), 0 8px 24px rgba(0,0,0,0.4);
  --tg-shadow-bar:  0 2px 10px rgba(0,0,0,0.5);
  color-scheme: dark;
}
body {
  font-family: 'Inter', system-ui, sans-serif;
  background: var(--tg-bg);
  color: var(--tg-text);
}
```

`src/index.html`:
```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
```

Los colores de troncal (definidos en `src/core/lines.ts`) **no se modifican**.

### S3 — MatchHUD ghost + semáforo ω

`src/ui/MatchHUD.tsx` — solo cambios de presentación:

- Clase `.tg-match-hud` recibe padding `0.3rem 0.75rem`.
- Botones acción: clase auxiliar `.tg-btn--ghost-white` con `background: transparent; border: 1px solid var(--tg-text); color: var(--tg-text)`.
- Indicador ω: añadir `<span className="tg-omega-dot" data-level={omegaLevel} />` donde `omegaLevel` es `'green' | 'amber' | 'red'`. El color se resuelve con la función pura `omegaWaitLevel`:

```typescript
function omegaWaitLevel(omega: number): 'green' | 'amber' | 'red' {
  if (omega < 20)  return 'green'
  if (omega < 60)  return 'amber'
  return 'red'
}
```

CSS del dot:
```css
.tg-omega-dot { width:8px; height:8px; border-radius:50%; display:inline-block; }
.tg-omega-dot[data-level="green"] { background:#2e7d32; }
.tg-omega-dot[data-level="amber"] { background:#f9a825; }
.tg-omega-dot[data-level="red"]   { background:#e4032e; }
```

No se modifican las props ni ningún callback.

### S4 — LinePanel (nuevo componente)

`src/ui/LinePanel.tsx`:

```typescript
import type { Line } from '../core/expanded'
import type { BusView } from './Board'

export interface LinePanelProps {
  lines: readonly Line[]
  buses: readonly BusView[]
  onEdit?: (edit: LineEdit) => void   // S7: se añade aquí
}

export function LinePanel({ lines, buses, onEdit }: LinePanelProps): JSX.Element
```

Lógica de dot size: `buses.some(b => b.lineId === line.id)` → 16 px; else 10 px.

Integración en `MatchView` (solo tras merge de `mejoras-core`):
```tsx
<div className="tg-match-layout">
  <LinePanel lines={state.lines} buses={busesView} onEdit={edit} />
  <Board ... />
</div>
```

### S5 — BusTooltip (nuevo componente)

`src/ui/BusTooltip.tsx`:

```typescript
export interface BusTooltipProps {
  passengerCount: number
  passengerTypes: readonly string[]
  x: number   // posición CSS left
  y: number   // posición CSS top
}
```

Mapa de tipo → símbolo Unicode:
```typescript
const SYMBOLS: Record<string, string> = {
  circle:   '●',
  square:   '■',
  triangle: '▲',
  star:     '★',
  diamond:  '◆',
}
```

El tooltip es `position: fixed`, se coloca en `(x, y)` y aparece cuando `hoveredBusId !== null` en `MatchView`.

Cambios en `Board`: añadir props opcionales `onBusMouseEnter?: (id: number) => void` y `onBusMouseLeave?: () => void` al `BoardProps`, y añadir `onMouseEnter`/`onMouseLeave` al elemento SVG de cada bus.

### S6 — GitHub link y footer

`src/ui/pages/GamePage.tsx` — solo en el bloque `screen === 'inicio'`:

```tsx
{/* Esquina superior derecha */}
<a
  href="https://github.com/sechaves/TransmiGraph"
  target="_blank"
  rel="noopener noreferrer"
  className="tg-github-link"
>
  <GitHubIcon />
  Código abierto
</a>

{/* Footer debajo de los botones */}
<footer className="tg-start-footer">
  © Sergio Chaves · Lizeth Rubiano · Kevin Burgos · Cristian Hernández · Matemáticas Discretas I
</footer>
```

`GitHubIcon` es un componente SVG inline con el logo oficial de GitHub (viewBox `0 0 24 24`).

### S7 — Acortar troncales desde S4/LinePanel

`src/ui/LinePanel.tsx` — amplía S4:

```tsx
{lines.map(line => (
  <li key={line.id}>
    <button onClick={() => onEdit?.({ type: 'shorten', line: line.id, end: 'head' })}>−</button>
    <span style={{ width: dotSize(line), height: dotSize(line), background: line.color }} />
    <span>{line.stations.length} est.</span>
    <button onClick={() => onEdit?.({ type: 'shorten', line: line.id, end: 'tail' })}>−</button>
  </li>
))}
```

No hay lógica adicional en la UI: si la línea tiene 2 estaciones y se acorta, el Core elimina la línea (`SHORTEN_MIN`); la UI solo emite el edit.

### S8 — Zoom coordinado con revelado

`src/ui/MatchView.tsx` — solo tras merge de `mejoras-core`:

```typescript
// Antes:
const targetViewBox = useMemo(
  () => computeViewBox(map.visibleAt(state.stage)),
  [map, state.stage],
)

// Después (S8):
const targetViewBox = useMemo(() => {
  const revealedArr = map.visibleAt(state.stage)
    .filter(s => revealed.has(s.id))
  return revealedArr.length > 0
    ? computeViewBox(revealedArr)
    : computeViewBox(map.visibleAt(state.stage))
}, [map, state.stage, revealed])
```

`src/ui/useAnimatedViewBox.ts` — cambiar:
```typescript
const DURATION_MS = 6000  // antes: 500
```

### S9 — Bézier desvíos en Board

`src/ui/Board.tsx` — capa `data-layer="lines"`:

Funciones puras auxiliares (candidatas a extraerse en `src/ui/bezierDesvio.ts`):

```typescript
// Distancia punto-segmento
function distPointSegment(px,py, ax,ay, bx,by): number

// Punto de control del desvío: midpoint + perpendicular * 20 unidades
// La perpendicular apunta ALEJÁNDOSE de la estación interferente.
function bezierControlPoint(ax,ay, bx,by, sx,sy): {cx:number, cy:number}

// Cadena SVG path para la curva
function bezierDesvio(ax,ay, bx,by, cx,cy): string
// Retorna: `M ${ax} ${ay} Q ${cx} ${cy} ${bx} ${by}`
```

Lógica de render por segmento A→B:
1. Filtrar estaciones del mapa que **no** pertenezcan a la línea.
2. Filtrar las que tengan `distPointSegment < 25`.
3. Si ninguna → `<line x1 y1 x2 y2 />` (igual que antes).
4. Si alguna → tomar la más cercana, calcular `bezierControlPoint`, renderizar `<path d={bezierDesvio(...)} />`.

Los atributos `stroke`, `strokeWidth` y `data-line-id` son idénticos en `<line>` y `<path>`.

## Data Models

### omegaWaitLevel

```typescript
// Entrada: maxOmega: number (segundos de espera, >= 0)
// Salida: 'green' | 'amber' | 'red'
function omegaWaitLevel(omega: number): 'green' | 'amber' | 'red'
```

### LinePanelItem

```typescript
interface LinePanelItem {
  id: number
  color: string
  stationCount: number
  hasActiveBus: boolean  // buses.some(b => b.lineId === id)
  dotDiameter: 10 | 16  // derivado de hasActiveBus
}
```

### BusTooltipData

```typescript
interface BusTooltipData {
  passengerCount: number    // derived from state.passengers.filter
  passengerTypes: string[]  // p.type for each boarded passenger
}
```

### GeometryTypes

```typescript
interface Point2D { x: number; y: number }
interface Segment  { a: Point2D; b: Point2D }
// distPointSegment(p, seg) returns number
// bezierDesvio(a, b, control) returns string starting with "M"
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: omegaWaitLevel cubre todos los rangos sin solapamiento

*For any* non-negative integer `omega`, `omegaWaitLevel(omega)` returns exactly one of `'green'`, `'amber'`, or `'red'`: `'green'` iff `omega < 20`, `'amber'` iff `20 <= omega < 60`, `'red'` iff `omega >= 60`.

**Validates: Requirements 3.4**

### Property 2: LinePanel muestra exactamente una entrada por línea con station count correcto

*For any* non-empty array of `Line` objects with distinct ids, `LinePanel` renders exactly one list item per line, the dot color matches `line.color`, and the station count label equals `line.stations.length`.

**Validates: Requirements 4.3**

### Property 3: Dot diameter sigue la regla has-active-bus

*For any* array of `Line` objects and any array of `BusView` objects, each line's rendered dot diameter is 16 px if at least one `BusView` has `lineId === line.id`, otherwise 10 px.

**Validates: Requirements 4.4**

### Property 4: BusTooltip renderiza símbolo por tipo y count correcto

*For any* non-empty list of passenger types (from the set `{circle, square, triangle, star, diamond}`), `BusTooltip` renders exactly one Unicode symbol per type and displays `N pasajeros` where N equals the length of the list.

**Validates: Requirements 5.2**

### Property 5: LinePanel botones shorten aparecen iff línea tiene ≥ 2 estaciones

*For any* `Line` with `stations.length >= 2`, `LinePanel` renders exactly 2 shorten buttons; *for any* `Line` with `stations.length < 2`, no shorten buttons are rendered.

**Validates: Requirements 7.1**

### Property 6: Interferencia detecta exactamente las estaciones a < 25 unidades del segmento

*For any* segment A→B and *for any* station S (not on the line), `isInterferingStation(A, B, S)` returns `true` iff `distPointSegment(S, A, B) < 25`.

**Validates: Requirements 9.1**

### Property 7: Punto de control del Bézier está exactamente a 20 unidades del midpoint

*For any* segment A→B and *for any* nearest interfering station S, the Bézier control point computed by `bezierControlPoint(A, B, S)` lies on the perpendicular bisector of AB at exactly 20 units from the midpoint, on the side away from S.

**Validates: Requirements 9.3**

### Property 8: bezierDesvio retorna siempre un path SVG válido

*For any* valid segment endpoints A, B and control point C (all finite numbers), `bezierDesvio(A, B, C)` returns a non-empty string starting with `"M"` and containing `"Q"`.

**Validates: Requirements 9.3, 9.5**

## Error Handling

- **GamePage sin mapa válido**: el flujo existente de fallback (mensaje "No hay mapa válido") se conserva sin cambios.
- **LinePanel con `lines` vacío**: `display: none` impide render innecesario; no se lanza ningún error.
- **BusTooltip con `passengerTypes` vacío**: se renderiza con "0 pasajeros" y sin símbolos.
- **bezierDesvio con estaciones colineales al segmento**: si el vector perpendicular tiene magnitud cero (A === B), la función retorna una línea recta `M ax ay L bx by` como fallback.
- **useAnimatedViewBox con viewBox vacío** (S8 fallback): si `revealedStationIds` está vacío se usa `computeViewBox(map.visibleAt(stage))` para garantizar un viewBox siempre válido.
- **Hover de bus fuera del SVG**: `onBusMouseLeave` se llama en el `onMouseLeave` del elemento SVG del bus; si el usuario mueve el cursor rápido, el `hoveredBusId` vuelve a `null` y el tooltip desaparece.

## Testing Strategy

### Enfoque dual: ejemplos + propiedades

La feature tiene lógica pura candidata a PBT (geometría de Bézier, clasificación de ω, derivación de dot sizes, BusTooltip) y lógica de integración UI que se prueba mejor con ejemplos (@testing-library/react).

### Herramientas

- **Vitest** (`npm test`) para todos los tests.
- **fast-check** (ya instalado) para los property-based tests.
- **@testing-library/react** para los tests de componentes.

### Tests de propiedades (fast-check)

Cada property test usa mínimo 100 iteraciones. Referencia de tag: `Feature: mejoras-visual, Property N: <texto>`.

| Archivo | Propiedad |
|---|---|
| `src/ui/omegaWaitLevel.property.test.ts` | Property 1 |
| `src/ui/LinePanel.property.test.tsx` | Properties 2, 3, 5 |
| `src/ui/BusTooltip.property.test.tsx` | Property 4 |
| `src/ui/bezierDesvio.property.test.ts` | Properties 6, 7, 8 |

### Tests de ejemplo (Vitest + @testing-library/react)

| Archivo | Criterios cubiertos |
|---|---|
| `src/ui/pages/GamePage.test.tsx` (existente, ampliar) | 1.2, 1.3, 1.4, 1.5, 1.6, 6.1, 6.2, 6.3 |
| `src/ui/MatchHUD.test.tsx` (existente, ampliar) | 3.2, 3.4 |
| `src/ui/LinePanel.test.tsx` | 4.2, 7.2, 7.3 |
| `src/ui/BusTooltip.test.tsx` | 5.1, 5.2 |
| `src/ui/Board.test.tsx` (existente, ampliar) | 9.2 |

### Tests de smoke / lint

- `npm run lint` detecta colores hex hardcodeados en componentes (Req 2.4).
- `npm run build` detecta errores de tipo en S1, S4, S5, S7 (TypeScript).
- Snapshots existentes que fallen por cambio de paleta se actualizan con `vitest --update-snapshots`.
