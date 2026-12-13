# Implementation Plan: mejoras-visual

## Overview

Implementación de las nueve mejoras visuales de TransmiGraph en la rama `feat/mejoras-visual`. Las tareas 1–4 (S1, S2, S3, S6) y la tarea 7 (S9) no tocan `MatchView.tsx` y se pueden ejecutar sin esperar a Kevin. Las tareas 5–6 (S4+S7, S5+S8) dependen del merge de `mejoras-core` a `main` y se ejecutan después del checkpoint 4.

Convención: los commits se escriben en español, UTF-8 sin BOM. Suite verde = `npm test && npm run lint && npm run build`.

---

## Tasks

- [x] 1. Simplificar GamePage — eliminar flujo "Jugar/resultado" (S1)
  - En `src/ui/pages/GamePage.tsx`: cambiar el type `Screen` a `'inicio' | 'partida'`.
  - Eliminar el estado `outcome`, el import de `LineEditor`, el import de `ResultScreen` y el import de `EvaluationOutcome`.
  - Eliminar el botón "Jugar" (`onClick={() => setScreen('jugando')}`).
  - Eliminar los bloques `screen === 'jugando'`, `screen === 'resultado'` y el overlay `.tg-result-overlay`.
  - Eliminar el bloque `<header className="tg-topbar">` que era del modo "jugando".
  - Conservar el bloque `screen === 'partida'` con `MatchView` intacto.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

- [x] 2. Rediseño de paleta negro/blanco + tipografía Inter (S2)
  - [x] 2.1 Actualizar variables CSS en `src/ui/app.css`
    - Reemplazar el bloque `:root` existente con las siete variables nuevas: `--tg-bg: #0a0a0a`, `--tg-surface: #141414`, `--tg-elevated: #1e1e1e`, `--tg-border: #2a2a2a`, `--tg-text: #ffffff`, `--tg-text-muted: #888888`, `--tg-accent: #ffffff`.
    - Actualizar la regla `body` para usar `font-family: 'Inter', system-ui, sans-serif`.
    - Sustituir referencias a colores hex hardcodeados (`#0d1322`, `#111a2e`, `#18223a`, etc.) por las variables nuevas en todos los selectores de `app.css`.
    - Mantener intactos los colores de semáforo (`.tg-omega-dot`, se añaden en tarea 3) y los colores de troncal.
    - Actualizar snapshots rotos con `vitest --run --update-snapshots` tras el cambio.
    - _Requirements: 2.1, 2.3, 2.4_

  - [x] 2.2 Añadir Inter desde Google Fonts en `index.html`
    - Insertar tres `<link>` tags en el `<head>` de `index.html`: preconnect a `fonts.googleapis.com`, preconnect a `fonts.gstatic.com` (crossorigin), y el link de Inter con weights 400/600/700/800 y `display=swap`.
    - _Requirements: 2.2_

  - [x] 2.3 Adaptar colores en componentes UI
    - En `src/ui/Board.tsx`: añadir `fill="var(--tg-bg)"` al elemento raíz SVG y sustituir los valores fill/stroke hardcodeados de las estaciones por `fill="var(--tg-text)"` y `stroke="var(--tg-border)"`.
    - En `src/ui/Legend.tsx`, `src/ui/screens/InstructionsModal.tsx`, `src/ui/screens/ResultScreen.tsx`: revisar y sustituir cualquier color hex inline o en JSX por la variable CSS correspondiente.
    - _Requirements: 2.4, 2.5, 2.6, 2.7_

  - [x]* 2.4 Verificar que los colores de troncal no cambiaron
    - Importar las constantes de color de `src/core/lines.ts` en un test y afirmar que siguen siendo los valores originales (rojo, azul, verde, etc.).
    - _Requirements: 2.7_

- [x] 3. Rediseñar MatchHUD — ghost buttons + indicador semáforo ω (S3)
  - [x] 3.1 Implementar `omegaWaitLevel` en `src/ui/MatchHUD.tsx`
    - Añadir la función pura `omegaWaitLevel(omega: number): 'green' | 'amber' | 'red'` con los umbrales `< 20`, `[20,60)`, `>= 60`.
    - _Requirements: 3.4_

  - [x]* 3.2 Escribir property test para `omegaWaitLevel`
    - **Property 1: omegaWaitLevel cubre todos los rangos sin solapamiento**
    - **Validates: Requirements 3.4**
    - Crear `src/ui/omegaWaitLevel.property.test.ts` con fast-check: `fc.integer({ min: 0, max: 1000 })` → verificar que el resultado es exactamente uno de los tres valores y que el umbral es correcto.
    - Feature: mejoras-visual, Property 1: omegaWaitLevel cubre todos los rangos sin solapamiento
    - _Requirements: 3.4_

  - [x] 3.3 Actualizar estilos y JSX de `MatchHUD`
    - Añadir clases `.tg-btn--ghost-white` en `app.css` con `background: transparent; border: 1px solid var(--tg-text); color: var(--tg-text)`.
    - Reducir el padding de `.tg-match-hud` a `0.3rem 0.75rem` en `app.css`.
    - Añadir clases CSS para `.tg-omega-dot` con `data-level` en `app.css`.
    - Aplicar `tg-btn--ghost-white` a los botones "Pausar/Reanudar", "Reiniciar" y "Menú" en el JSX de `MatchHUD`.
    - Añadir `<span className="tg-omega-dot" data-level={omegaWaitLevel(maxOmega)} />` antes del valor numérico de ω en el JSX.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x]* 3.4 Ampliar tests de MatchHUD
    - En `src/ui/MatchHUD.test.tsx`: añadir casos que verifiquen que los botones tienen la clase `tg-btn--ghost-white` y que `data-testid="match-max-omega"` contiene el span del dot con el `data-level` correcto para omega = 0, 20, 60.
    - _Requirements: 3.2, 3.4_

- [x] 4. Botón GitHub y footer de créditos en GamePage (S6)
  - En `src/ui/pages/GamePage.tsx`, bloque `screen === 'inicio'`:
    - Añadir componente local `GitHubIcon` como SVG inline (viewBox `0 0 24 24`, path del logo de GitHub).
    - Añadir enlace `<a href="https://github.com/sechaves/TransmiGraph" target="_blank" rel="noopener noreferrer" className="tg-github-link">` con el icono y el texto "Código abierto".
    - Añadir `<footer className="tg-start-footer">© Sergio Chaves · Lizeth Rubiano · Kevin Burgos · Cristian Hernández · Matemáticas Discretas I</footer>`.
    - Añadir estilos `.tg-github-link` y `.tg-start-footer` en `app.css`.
  - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [x] 5. Checkpoint 1 — suite verde (tareas 1–4)
  - Ejecutar `npm test && npm run lint && npm run build`.
  - Corregir cualquier error de tipo, lint o test antes de continuar.
  - Actualizar snapshots rotos con `vitest --run --update-snapshots` si el cambio de paleta los rompe.
  - Preguntar al usuario si tiene dudas antes de seguir.

- [x] 6. Desvíos Bézier en Board para estaciones interferentes (S9)
  - [x] 6.1 Crear módulo puro `src/ui/bezierDesvio.ts`
    - Implementar `distPointSegment(px,py,ax,ay,bx,by): number` usando proyección paramétrica.
    - Implementar `bezierControlPoint(ax,ay,bx,by,sx,sy): {cx:number,cy:number}` que calcula el punto a 20 unidades perpendiculares al midpoint, en la dirección opuesta a S.
    - Implementar `bezierDesvio(ax,ay,bx,by,cx,cy): string` que retorna `M ax ay Q cx cy bx by`.
    - Implementar `nearestInterferingStation(segment, stations): StationData | null` que filtra estaciones con `distPointSegment < 25` y devuelve la más cercana o `null`.
    - Manejar el caso degenerado A === B: `bezierDesvio` retorna `M ax ay L bx by`.
    - _Requirements: 9.1, 9.3, 9.4, 9.5_

  - [x]* 6.2 Property tests de `bezierDesvio`
    - Crear `src/ui/bezierDesvio.property.test.ts`.
    - **Property 6: Interferencia detecta exactamente estaciones a < 25 unidades**
    - **Validates: Requirements 9.1**
    - Feature: mejoras-visual, Property 6: Interferencia detecta exactamente las estaciones a < 25 unidades del segmento
    - **Property 7: Punto de control del Bézier está a 20 unidades del midpoint**
    - **Validates: Requirements 9.3**
    - Feature: mejoras-visual, Property 7: Punto de control del Bézier está exactamente a 20 unidades del midpoint
    - **Property 8: bezierDesvio retorna siempre un path SVG válido**
    - **Validates: Requirements 9.3, 9.5**
    - Feature: mejoras-visual, Property 8: bezierDesvio retorna siempre un path SVG válido
    - _Requirements: 9.1, 9.3, 9.5_

  - [x] 6.3 Integrar desvíos en `Board.tsx`
    - En `src/ui/Board.tsx`, capa `data-layer="lines"`: para cada segmento A→B de cada línea, llamar a `nearestInterferingStation` con las estaciones del mapa que no pertenezcan a esa línea.
    - Si resultado es `null` → renderizar `<line x1 y1 x2 y2 />` con los atributos existentes.
    - Si resultado no es `null` → calcular `bezierControlPoint` y renderizar `<path d={bezierDesvio(...)} />` con los mismos atributos `stroke`, `strokeWidth`, `data-line-id`.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.6_

  - [x]* 6.4 Test de ejemplo en Board para segmento sin y con interferencia
    - En `src/ui/Board.test.tsx`: añadir un caso donde una estación ajena esté a < 25 unidades del segmento y verificar que el elemento renderizado es un `<path>` con un atributo `d` que empieza por "M" y contiene "Q".
    - Añadir un caso sin estaciones interferentes y verificar que se renderiza `<line>`.
    - _Requirements: 9.2, 9.3_

- [x] 7. Checkpoint 2 — suite verde (tareas 1–6)
  - Ejecutar `npm test && npm run lint && npm run build`.
  - Corregir cualquier error de tipo, lint o test antes de continuar.
  - Preguntar al usuario si tiene dudas antes de seguir.

---

**⚠️ Las tareas 8–10 requieren que el merge de `mejoras-core` esté en `main`. Hacer `git merge origin/main` antes de empezar la tarea 8.**

---

- [x] 8. LinePanel con dots y botones shorten (S4 + S7)
  - [x] 8.1 Crear componente `src/ui/LinePanel.tsx`
    - Definir `LinePanelProps` con `lines: readonly Line[]`, `buses: readonly BusView[]`, `onEdit?: (edit: LineEdit) => void`.
    - Renderizar `display: none` cuando `lines` esté vacío.
    - Renderizar una lista con un ítem por línea: dot circular (`width/height` según `hasActiveBus`), color `line.color`, texto con station count.
    - Añadir dos botones `−` (head y tail) en cada ítem; al hacer click emitir `onEdit({ type: 'shorten', line: line.id, end: 'head'|'tail' })`.
    - Añadir estilos `.tg-line-panel`, `.tg-line-panel-dot`, `.tg-line-panel-shorten` en `app.css`.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 7.1, 7.2, 7.3, 7.4_

  - [x]* 8.2 Property tests de `LinePanel`
    - Crear `src/ui/LinePanel.property.test.tsx`.
    - **Property 2: LinePanel muestra exactamente una entrada por línea con station count correcto**
    - **Validates: Requirements 4.3**
    - Feature: mejoras-visual, Property 2: LinePanel muestra exactamente una entrada por línea con station count correcto
    - **Property 3: Dot diameter sigue la regla has-active-bus**
    - **Validates: Requirements 4.4**
    - Feature: mejoras-visual, Property 3: Dot diameter sigue la regla has-active-bus
    - **Property 5: LinePanel botones shorten aparecen iff línea tiene ≥ 2 estaciones**
    - **Validates: Requirements 7.1**
    - Feature: mejoras-visual, Property 5: LinePanel botones shorten aparecen iff línea tiene ≥ 2 estaciones
    - _Requirements: 4.3, 4.4, 7.1_

  - [x]* 8.3 Tests de ejemplo de `LinePanel`
    - Crear `src/ui/LinePanel.test.tsx`: verificar `display:none` con líneas vacías, verificar callback `onEdit` al click de botón shorten, verificar que el dot tiene el color correcto.
    - _Requirements: 4.2, 7.2, 7.3_

  - [x] 8.4 Integrar `LinePanel` en `MatchView`
    - En `src/ui/MatchView.tsx`: importar `LinePanel` y añadir un wrapper `.tg-match-layout` (flex row) con `LinePanel` a la izquierda y el `<div className="tg-play-map">` a la derecha.
    - Pasar `state.lines` y `busesView` a `LinePanel`.
    - Pasar `edit` como `onEdit` a `LinePanel`.
    - Añadir estilos `.tg-match-layout` en `app.css`.
    - _Requirements: 4.5, 7.5_

- [x] 9. BusTooltip y zoom coordinado (S5 + S8)
  - [x] 9.1 Crear componente `src/ui/BusTooltip.tsx`
    - Definir `BusTooltipProps` con `passengerCount: number`, `passengerTypes: readonly string[]`, `x: number`, `y: number`.
    - Mapear cada tipo al símbolo Unicode correspondiente (`circle→●`, `square→■`, `triangle→▲`, `star→★`, `diamond→◆`).
    - Renderizar el tooltip como un elemento `position: fixed` en `(x, y)` con los símbolos y el texto `N pasajeros`.
    - Añadir estilos `.tg-bus-tooltip` en `app.css`.
    - _Requirements: 5.1, 5.2_

  - [x]* 9.2 Property test de `BusTooltip`
    - Crear `src/ui/BusTooltip.property.test.tsx`.
    - **Property 4: BusTooltip renderiza símbolo por tipo y count correcto**
    - **Validates: Requirements 5.2**
    - Feature: mejoras-visual, Property 4: BusTooltip renderiza símbolo por tipo y count correcto
    - _Requirements: 5.2_

  - [x] 9.3 Añadir props de hover a `Board`
    - En `src/ui/Board.tsx`: añadir props opcionales `onBusMouseEnter?: (id: number) => void` y `onBusMouseLeave?: () => void` a `BoardProps`.
    - En el elemento SVG de cada bus renderizado, añadir `onMouseEnter={() => onBusMouseEnter?.(bus.id)}` y `onMouseLeave={() => onBusMouseLeave?.()}`.
    - _Requirements: 5.3, 5.4, 5.5_

  - [x] 9.4 Integrar `BusTooltip` y hover en `MatchView`
    - En `src/ui/MatchView.tsx`: añadir estado `hoveredBusId: number | null` inicializado a `null`.
    - Pasar `onBusMouseEnter` y `onBusMouseLeave` al `Board`.
    - Cuando `hoveredBusId !== null`, derivar `passengerTypes` y `passengerCount` de `state.passengers.filter(p => p.bus === hoveredBusId)`.
    - Encontrar la posición del bus hovereado en `busesView` y renderizar `BusTooltip` en esa posición.
    - _Requirements: 5.6, 5.7_

  - [x] 9.5 Implementar zoom coordinado con revelado (S8)
    - En `src/ui/MatchView.tsx`: cambiar el cálculo de `targetViewBox` para que use `computeViewBox` sobre las estaciones en `revealed` (filtradas de `map.visibleAt(state.stage)`), con fallback al `V_k` completo si `revealed` está vacío.
    - En `src/ui/useAnimatedViewBox.ts`: cambiar `DURATION_MS` de `500` a `6000`.
    - _Requirements: 8.1, 8.2, 8.3, 8.4_

  - [x]* 9.6 Tests de ejemplo para hover y zoom
    - En `src/ui/MatchView.test.tsx`: añadir un test que monte `MatchView` con estado de juego simulado, dispare `onBusMouseEnter` y verifique que `BusTooltip` aparece en el DOM.
    - En `src/ui/useAnimatedViewBox.test.tsx`: verificar que la constante `DURATION_MS` es 6000.
    - _Requirements: 5.6, 5.7, 8.3_

- [-] 10. Checkpoint 3 — suite verde final
  - Ejecutar `npm test && npm run lint && npm run build`.
  - Corregir cualquier error de tipo, lint o test.
  - Actualizar snapshots rotos si los hubiera.
  - Preguntar al usuario si tiene dudas antes de abrir el PR.

---

## Notes

- Las tareas 1–7 (incluyendo checkpoints 1 y 2) se pueden ejecutar sin esperar a Kevin.
- Las tareas 8–10 requieren `git merge origin/main` para traer los cambios de `mejoras-core` antes de empezar.
- Las sub-tareas marcadas con `*` son opcionales y pueden omitirse para un MVP más rápido.
- Cada tarea referencia los requisitos concretos (no solo la historia de usuario) para trazabilidad completa.
- Los snapshots de `src/ui/__snapshots__/` que fallen por el cambio de paleta deben actualizarse con `vitest --run --update-snapshots`, no corregirse a mano.
- Commits en español, UTF-8 sin BOM. Ejemplo: `chore(visual): simplificar flujo pantallas GamePage (S1)`.
- Al terminar la tarea 10, abrir PR de `feat/mejoras-visual` → `main`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2.1", "2.2"] },
    { "id": 1, "tasks": ["2.3", "4"] },
    { "id": 2, "tasks": ["2.4", "3.1"] },
    { "id": 3, "tasks": ["3.2", "3.3"] },
    { "id": 4, "tasks": ["3.4"] },
    { "id": 5, "tasks": ["5"] },
    { "id": 6, "tasks": ["6.1"] },
    { "id": 7, "tasks": ["6.2", "6.3"] },
    { "id": 8, "tasks": ["6.4"] },
    { "id": 9, "tasks": ["7"] },
    { "id": 10, "tasks": ["8.1"] },
    { "id": 11, "tasks": ["8.2", "8.3", "8.4"] },
    { "id": 12, "tasks": ["9.1", "9.3"] },
    { "id": 13, "tasks": ["9.2", "9.4", "9.5"] },
    { "id": 14, "tasks": ["9.6"] },
    { "id": 15, "tasks": ["10"] }
  ]
}
```
