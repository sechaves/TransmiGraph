// ui/BusTooltip.tsx — Tooltip de hover sobre un Bus (S5).
//
// Feature: mejoras-visual (Req 5.1, 5.2). BusTooltip es PURO de presentación:
// dado el número de Pasajeros a bordo (`passengerCount`) y la lista de sus
// Tipos (`passengerTypes`), dibuja un panel flotante `position: fixed` en la
// posición `(x, y)` que recibe por props con:
//   - un símbolo Unicode por cada Tipo de la lista (en el mismo orden), usando
//     el mapa `circle→●`, `square→■`, `triangle→▲`, `star→★`, `diamond→◆`;
//   - el texto `N pasajeros`, donde N es `passengerCount`.
//
// El panel usa el tema negro/blanco (fondo `--tg-elevated`, borde `--tg-border`,
// texto `--tg-text`) definido en `app.css` bajo la clase `.tg-bus-tooltip`, no
// captura eventos de puntero (`pointer-events: none`) y queda por encima del
// resto de la UI (z-index alto). MatchView lo monta cuando hay un Bus con hover
// y le pasa la posición; aquí solo se dibuja.
//
// Si `passengerTypes` está vacío, no se dibuja ningún símbolo y el texto muestra
// "0 pasajeros" (o el `passengerCount` que se pase).

import type { JSX } from 'react'

export interface BusTooltipProps {
  /** Número de Pasajeros a bordo del Bus (Req 5.2). */
  passengerCount: number
  /** Tipos de los Pasajeros a bordo; un símbolo por cada entrada (Req 5.2). */
  passengerTypes: readonly string[]
  /** Posición CSS `left` del panel (coordenada de pantalla). */
  x: number
  /** Posición CSS `top` del panel (coordenada de pantalla). */
  y: number
}

/** Mapa de Tipo de Estación → símbolo Unicode mostrado en el tooltip. */
const SYMBOLS: Record<string, string> = {
  circle: '●',
  square: '■',
  triangle: '▲',
  star: '★',
  diamond: '◆',
}

/**
 * Panel flotante con los Pasajeros a bordo de un Bus. Presentacional puro: se
 * posiciona en `(x, y)` con `position: fixed` y no interfiere con el puntero.
 */
export function BusTooltip({
  passengerCount,
  passengerTypes,
  x,
  y,
}: BusTooltipProps): JSX.Element {
  return (
    <div
      className="tg-bus-tooltip"
      data-testid="bus-tooltip"
      role="tooltip"
      style={{ left: x, top: y }}
    >
      <span className="tg-bus-tooltip-symbols" aria-hidden="true">
        {passengerTypes.map((type, i) => (
          <span key={`sym-${i}`} className="tg-bus-tooltip-symbol" data-ptype={type}>
            {SYMBOLS[type] ?? '•'}
          </span>
        ))}
      </span>
      <span className="tg-bus-tooltip-count">{passengerCount} pasajeros</span>
    </div>
  )
}

export default BusTooltip
