// ui/LinePanel.tsx — Panel lateral de troncales del Modo_Partida.
//
// Feature: mejoras-visual (Req 4). LinePanel es PURO de presentación. Muestra
// SIEMPRE las 10 troncales posibles como punticos de color (uno por cada color
// de la paleta `LINE_COLORS`), independientemente de si están en uso:
//   - Troncal SIN usar (no existe una Línea con ese id): punto pequeño y tenue.
//   - Troncal EN USO (existe una Línea con ese id): punto más grande, opaco y
//     con el NÚMERO de Estaciones que conecta dibujado en su interior.
//
// Así el jugador ve de un vistazo qué colores ya usó, cuáles le quedan libres y
// cómo de grande es cada troncal, para repartir mejor sus líneas.
//
// LinePanel NO contiene lógica de juego ni emite ediciones: solo lee `lines` y
// `buses` y dibuja. El id de una Línea determina su color
// (`LINE_COLORS[id % LINE_COLORS.length]`), y para las 10 troncales posibles
// (ids 0..9) cada una cae en un color distinto de la paleta.

import type { JSX } from 'react'
import type { Line } from '../core/expanded'
import type { BusView } from './Board'
import { LINE_COLORS, MAX_LINES } from '../core/lines'

export interface LinePanelProps {
  /** Líneas activas (Req 4.1). El panel SIEMPRE muestra las 10 troncales. */
  lines: readonly Line[]
  /** Buses en pantalla; marcan qué troncales tienen Bus activo (Req 4.4). */
  buses: readonly BusView[]
}

/**
 * Panel lateral con un puntico por cada una de las 10 troncales posibles.
 * Presentacional puro. La troncal `i` (0..9) usa el color `LINE_COLORS[i]`; se
 * considera EN USO si existe una Línea con `id === i`.
 */
export function LinePanel({ lines, buses }: LinePanelProps): JSX.Element {
  // Índice por id de Línea para saber cuáles troncales están en uso y su tamaño.
  const lineById = new Map<number, Line>()
  for (const l of lines) lineById.set(l.id, l)

  // Las 10 troncales posibles (ids 0..MAX_LINES-1), cada una con su color fijo.
  const slots = Array.from({ length: MAX_LINES }, (_, id) => id)

  return (
    <aside className="tg-line-panel" data-testid="line-panel" aria-label="Troncales">
      <ul className="tg-line-panel-list">
        {slots.map((id) => {
          const line = lineById.get(id)
          const inUse = line !== undefined
          const hasActiveBus = inUse && buses.some((b) => b.lineId === id)
          const color = LINE_COLORS[id % LINE_COLORS.length]
          const count = line?.stations.length ?? 0
          return (
            <li
              key={id}
              className="tg-line-panel-item"
              data-line-id={id}
              data-in-use={inUse}
              data-active={hasActiveBus}
            >
              <span
                className="tg-line-panel-dot"
                data-in-use={inUse}
                style={{ background: color }}
              >
                {inUse && <span className="tg-line-panel-num">{count}</span>}
              </span>
            </li>
          )
        })}
      </ul>
    </aside>
  )
}

export default LinePanel
