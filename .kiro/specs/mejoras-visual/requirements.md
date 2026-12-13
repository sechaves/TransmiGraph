# Requirements Document

## Introduction

La feature `mejoras-visual` concentra todas las mejoras de UI, CSS y componentes visuales de TransmiGraph que pueden implementarse sin modificar `src/core/` ni `src/data/bogota.json`. El trabajo se ejecuta en la rama `feat/mejoras-visual` en paralelo con `mejoras-core` (que toca Core y lógica). Los cambios S4, S5, S7 y S8 dependen del merge de `mejoras-core` porque Kevin modifica `MatchView.tsx`; los cambios S1, S2, S3, S6 y S9 no tocan ese archivo y se pueden implementar de forma independiente.

## Glossary

- **GamePage**: Componente React `src/ui/pages/GamePage.tsx`, raíz de la ruta `/`.
- **Screen**: Tipo TypeScript que modela la pantalla activa dentro de `GamePage`.
- **MatchHUD**: Componente `src/ui/MatchHUD.tsx`, barra de control del Modo_Partida.
- **MatchView**: Componente `src/ui/MatchView.tsx`, pantalla de partida en vivo (tocado por Kevin en `mejoras-core`).
- **Board**: Componente SVG `src/ui/Board.tsx`, tablero presentacional del mapa.
- **LinePanel**: Nuevo componente `src/ui/LinePanel.tsx` que lista las troncales activas.
- **BusTooltip**: Nuevo componente `src/ui/BusTooltip.tsx` que muestra pasajeros a bordo al hacer hover sobre un bus.
- **InstructionsModal**: Modal `src/ui/screens/InstructionsModal.tsx`.
- **Legend**: Componente `src/ui/Legend.tsx`, leyenda de tipos de estación.
- **ResultScreen**: Componente `src/ui/screens/ResultScreen.tsx`.
- **BusView**: Interfaz existente `{id: number, x: number, y: number, lineId: number, color?: string}`.
- **Line**: Tipo del Core `src/core/expanded.ts` que describe una troncal activa con `id`, `color` y lista de estaciones.
- **useAnimatedViewBox**: Hook `src/ui/useAnimatedViewBox.ts` que interpola el viewBox del Board.
- **revealedStationIds**: Conjunto de ids de estaciones ya visibles en el revelado progresivo.
- **CSS_Variables**: Variables CSS globales definidas en `:root` dentro de `src/ui/app.css`.
- **Ghost_Button**: Estilo de botón sin relleno, solo borde blanco (`border: 1px solid var(--tg-text)`).
- **Semaforo_Color**: Colores verde `#2e7d32`, ámbar `#f9a825`, rojo `#e4032e` para indicar nivel de espera ω.
- **Inter**: Fuente tipográfica de Google Fonts aplicada como `font-family` base del proyecto.
- **Bezier_Desvio**: Curva Bézier cuadrática usada para desviar segmentos de troncal alrededor de estaciones ajenas.

---

## Requirements

### Requirement 1: Simplificar el flujo de pantallas de GamePage (S1)

**User Story:** As a jugador, I want que la pantalla de inicio solo muestre "Iniciar partida", "Cómo se juega", el botón GitHub y el footer, so that el flujo sea simple y no confuso.

#### Acceptance Criteria

1. THE `Screen` type SHALL be `'inicio' | 'partida'` without `'jugando'` or `'resultado'` variants.
2. WHEN `GamePage` renders the `'inicio'` screen, THE `GamePage` SHALL NOT render a "Jugar" button.
3. WHEN `GamePage` renders the `'inicio'` screen, THE `GamePage` SHALL render an "Iniciar partida" button that sets the screen to `'partida'`.
4. WHEN `GamePage` renders the `'inicio'` screen, THE `GamePage` SHALL render a "Cómo se juega" button that opens `InstructionsModal`.
5. THE `GamePage` SHALL NOT render the `LineEditor` component in any screen of the `'inicio' | 'partida'` flow.
6. THE `GamePage` SHALL NOT render the `ResultScreen` overlay in any screen of the `'inicio' | 'partida'` flow.

---

### Requirement 2: Rediseño de paleta negro/blanco (S2)

**User Story:** As a jugador, I want que la interfaz use fondos oscuros negros y texto blanco con Inter como tipografía, so that la estética sea más limpia y profesional.

#### Acceptance Criteria

1. THE `app.css` SHALL define these CSS variables in `:root`: `--tg-bg: #0a0a0a`, `--tg-surface: #141414`, `--tg-elevated: #1e1e1e`, `--tg-border: #2a2a2a`, `--tg-text: #ffffff`, `--tg-text-muted: #888888`, `--tg-accent: #ffffff`.
2. THE `index.html` SHALL include a `<link>` tag importing the Inter font family from Google Fonts.
3. THE `app.css` `body` rule SHALL set `font-family` to `'Inter', system-ui, sans-serif`.
4. WHEN any UI component (`GamePage`, `MatchHUD`, `InstructionsModal`, `Legend`, `ResultScreen`) uses a background, text, or border color, THE component SHALL use the CSS variables defined in Requirement 2.1 instead of hardcoded hex values.
5. WHEN the `Board` SVG renders, THE `Board` SHALL apply `fill: var(--tg-bg)` as the background of the SVG container.
6. WHEN the `Board` SVG renders station shapes, THE `Board` SHALL apply `fill: var(--tg-text)` and `stroke: var(--tg-border)` to station shapes.
7. THE troncal line colors defined in `src/core/lines.ts` (red, blue, green, etc.) SHALL NOT be changed by this requirement.

---

### Requirement 3: HUD más delgado y elegante (S3)

**User Story:** As a jugador, I want que el HUD del Modo_Partida sea más delgado y con botones ghost, so that el mapa ocupe más espacio visual.

#### Acceptance Criteria

1. WHEN `MatchHUD` renders, THE `MatchHUD` SHALL apply padding of `0.3rem 0.75rem` to the `.tg-match-hud` bar, reducing its height compared to the current `0.5rem 0.9rem`.
2. WHEN `MatchHUD` renders action buttons ("Pausar/Reanudar", "Reiniciar", "Menú"), THE `MatchHUD` SHALL apply Ghost_Button style: `background: transparent; border: 1px solid var(--tg-text); color: var(--tg-text)`.
3. WHEN `MatchHUD` renders, THE `MatchHUD` SHALL apply `font-family: 'Inter', system-ui, sans-serif` to all its text elements.
4. WHEN `MatchHUD` renders the `maxOmega` indicator, THE `MatchHUD` SHALL show a colored dot immediately before the numeric value using Semaforo_Color: green (`#2e7d32`) when `maxOmega < 20`, amber (`#f9a825`) when `20 <= maxOmega < 60`, red (`#e4032e`) when `maxOmega >= 60`.
5. THE `MatchHUD` SHALL NOT change any prop interface or callback logic compared to the existing `MatchHUDProps`.

---

### Requirement 4: Panel lateral de troncales (S4 — requiere merge de mejoras-core)

**User Story:** As a jugador, I want ver un panel lateral con las troncales activas y sus colores, so that pueda entender de un vistazo qué líneas están corriendo.

#### Acceptance Criteria

1. THE `LinePanel` component SHALL accept props `lines: readonly Line[]` and `buses: readonly BusView[]`.
2. WHEN `LinePanel` renders and `lines` is empty, THE `LinePanel` SHALL apply `display: none` to its root element.
3. WHEN `LinePanel` renders and `lines` is non-empty, THE `LinePanel` SHALL render one list item per line showing a colored circular dot and the station count for that line.
4. WHEN a line has at least one bus active (i.e., there exists a `BusView` with `lineId` matching that line's `id`), THE `LinePanel` SHALL render that line's dot at 16px diameter; otherwise, THE `LinePanel` SHALL render it at 10px diameter.
5. THE `MatchView` SHALL import and render `LinePanel` to the left of the `Board`, passing `state.lines` and `busesView` as props.
6. **This requirement depends on the merge of `mejoras-core` before modifying `MatchView`.**

---

### Requirement 5: Tooltip de hover en buses (S5 — requiere merge de mejoras-core)

**User Story:** As a jugador, I want ver al pasar el cursor sobre un bus qué pasajeros lleva a bordo, so that pueda tomar decisiones de trazado informadas.

#### Acceptance Criteria

1. THE `BusTooltip` component SHALL accept props `passengerCount: number` and `passengerTypes: readonly string[]`.
2. WHEN `BusTooltip` renders, THE `BusTooltip` SHALL display one icon per passenger type using the Unicode symbols (◆ ■ ▲ ★ ●) and show `N pasajeros` where N is `passengerCount`.
3. THE `Board` SHALL accept two optional props: `onBusMouseEnter?: (id: number) => void` and `onBusMouseLeave?: () => void`.
4. WHEN a user hovers over a bus shape in the `Board`, THE `Board` SHALL call `onBusMouseEnter` with the bus `id`.
5. WHEN a user stops hovering over a bus shape in the `Board`, THE `Board` SHALL call `onBusMouseLeave`.
6. THE `MatchView` SHALL maintain state `hoveredBusId: number | null` and pass `onBusMouseEnter` and `onBusMouseLeave` as props to `Board`.
7. WHEN `hoveredBusId` is not null, THE `MatchView` SHALL render `BusTooltip` positioned near the hovered bus with the passengers currently aboard that bus derived from `state.passengers.filter(p => p.bus === hoveredBusId)`.
8. **This requirement depends on the merge of `mejoras-core` before modifying `MatchView`.**

---

### Requirement 6: Botón GitHub y footer con créditos (S6)

**User Story:** As a visitante, I want ver un enlace al repositorio GitHub y los créditos del equipo en la pantalla de inicio, so that pueda acceder al código fuente y conocer a los autores.

#### Acceptance Criteria

1. WHEN `GamePage` renders the `'inicio'` screen, THE `GamePage` SHALL render a GitHub link with an SVG GitHub icon and the text "Código abierto" linking to `https://github.com/sechaves/TransmiGraph`.
2. WHEN `GamePage` renders the `'inicio'` screen, THE `GamePage` SHALL render a `<footer>` element with the text `© Sergio Chaves · Lizeth Rubiano · Kevin Burgos · Cristian Hernández · Matemáticas Discretas I`.
3. THE GitHub link SHALL open in a new tab (`target="_blank" rel="noopener noreferrer"`).
4. THE GitHub link SHALL be positioned in a discrete zone of the start screen (top-right corner or bottom area).

---

### Requirement 7: Acortar troncales desde las puntas — UI (S7 — requiere merge de mejoras-core)

**User Story:** As a jugador, I want poder acortar una troncal desde cualquiera de sus dos extremos con un botón en el LinePanel, so that pueda ajustar las líneas sin tener que retrazar desde cero.

#### Acceptance Criteria

1. WHEN `LinePanel` renders a line with 2 or more stations, THE `LinePanel` SHALL render two shorten buttons labeled `−` for the `head` and `tail` ends of that line.
2. WHEN a user clicks the `head` shorten button of a line, THE `LinePanel` SHALL emit `edit({ type: 'shorten', line: id, end: 'head' })` via an `onEdit` callback prop.
3. WHEN a user clicks the `tail` shorten button of a line, THE `LinePanel` SHALL emit `edit({ type: 'shorten', line: id, end: 'tail' })` via an `onEdit` callback prop.
4. THE `LinePanel` SHALL accept an `onEdit: (edit: LineEdit) => void` prop.
5. THE `MatchView` SHALL wire `LinePanel`'s `onEdit` to the `edit` callback from `useGameLoop`.
6. **This requirement depends on the merge of `mejoras-core` before modifying `MatchView`.**

---

### Requirement 8: Zoom coordinado con revelado de estaciones (S8 — requiere merge de mejoras-core)

**User Story:** As a jugador, I want que el zoom del tablero arranque cerrado sobre las primeras estaciones y se expanda suavemente a medida que aparecen nuevas, so that la experiencia de revelado sea fluida e inmersiva.

#### Acceptance Criteria

1. WHEN `MatchView` computes the `targetViewBox`, THE `MatchView` SHALL compute it using `computeViewBox` over `revealedStationIds` (the already-revealed stations) instead of over the full `V_k` set.
2. IF `revealedStationIds` is empty, THEN THE `MatchView` SHALL fall back to `computeViewBox` over `map.visibleAt(state.stage)` to avoid an invalid viewBox.
3. THE `useAnimatedViewBox` hook's transition duration SHALL be changed to 6000 ms.
4. WHEN new stations are revealed, THE `MatchView` SHALL recalculate `targetViewBox` so the Board smoothly pans and zooms to include the newly revealed stations.
5. **This requirement depends on the merge of `mejoras-core` before modifying `MatchView`.**

---

### Requirement 9: Desvíos suaves en segmentos de troncales (S9)

**User Story:** As a jugador, I want que las líneas de las troncales se curven suavemente alrededor de estaciones ajenas que interfieran con su trazado recto, so that el mapa sea más legible.

#### Acceptance Criteria

1. WHEN the `Board` renders a line segment from station A to station B, THE `Board` SHALL check whether any station not belonging to that line has its center within 25 units of the segment.
2. IF no interfering station exists for a segment, THEN THE `Board` SHALL render that segment as a straight `<line>` element (no change from current behavior).
3. IF one or more interfering stations exist for a segment, THEN THE `Board` SHALL replace the `<line>` with a `<path>` element using a quadratic Bézier curve whose control point deflects the segment perpendicularly by 20 units away from the nearest interfering station.
4. WHEN multiple interfering stations exist for a segment, THE `Board` SHALL use the nearest one to calculate the deflection direction.
5. THE Bezier_Desvio logic SHALL be a pure function that takes segment endpoints, the control point offset, and returns an SVG path `d` string.
6. THE troncal colors and all other Board rendering behavior SHALL remain unchanged by this requirement.
