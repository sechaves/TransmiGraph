// ui/LinePanel.tsx — Panel lateral de troncales del Modo_Partida (S4 + S7).
//
// Feature: mejoras-visual (Req 4, 7). LinePanel es PURO de presentación: dada la
// lista de Líneas activas (`lines`) y los Buses en pantalla (`buses`) dibuja un
// ítem por Línea con:
//   - un punto circular del color de la Línea (`line.color`), cuyo diámetro es
//     16 px si la Línea tiene al menos un Bus activo (algún `BusView` con
//     `lineId === line.id`) o 10 px si no (Req 4.4);
//   - el número de Estaciones de la Línea (`line.stations.length`, Req 4.3);
//   - dos botones `−` (head y tail) para acortar la Línea desde cada Punta, que
//     emiten `onEdit({ type: 'shorten', line, end })` (Req 7.1–7.4). Los botones
//     solo aparecen si la Línea tiene 2 o más Estaciones (Req 7.1).
//
// Cuando `lines` está vacío el contenedor raíz se oculta con `display: none`
// (Req 4.2): no se dibuja ningún ítem y no se lanza ningún error.
//
// LinePanel NO contiene lógica de juego: solo EMITE intenciones por `onEdit`.
// El Core aplica el `shorten` y su regla SHORTEN_MIN (si la Línea quedaría con
// menos de 2 Estaciones la borra); la UI solo encola la edición.

import type { JSX } from 'react'
import type { Line } from '../core/expanded'
import type { LineEdit } from '../core/lines'
import type { BusView } from './Board'

export interface LinePanelProps {
  /** Líneas activas a listar (Req 4.1). Si está vacía, el panel se oculta. */
  lines: readonly Line[]
  /** Buses en pantalla; sirven para marcar qué Líneas tienen Bus activo (Req 4.4). */
  buses: readonly BusView[]
  /**
   * Callback de edición (Req 7.4). Al pulsar un botón de acortar, LinePanel
   * emite `{ type: 'shorten', line, end }`. Opcional: sin él los botones no
   * hacen nada (se cablea a `edit` del Game_Loop desde MatchView).
   */
  onEdit?: (edit: LineEdit) => void
}

// Diámetros del punto según haya o no un Bus activo en la Línea (Req 4.4).
const DOT_ACTIVE = 16
const DOT_IDLE = 10

/**
 * Panel lateral con una entrada por Línea activa. Presentacional puro: ordena
 * las Líneas por id ascendente para un render estable y determinista.
 */
export function LinePanel({ lines, buses, onEdit }: LinePanelProps): JSX.Element {
  const empty = lines.length === 0
  // Copia ordenada por id ascendente (no muta la prop `lines`).
  const sorted = [...lines].sort((a, b) => a.id - b.id)

  return (
    <aside
      className="tg-line-panel"
      data-testid="line-panel"
      aria-label="Troncales activas"
      style={empty ? { display: 'none' } : undefined}
    >
      <ul className="tg-line-panel-list">
        {sorted.map((line) => {
          const hasActiveBus = buses.some((b) => b.lineId === line.id)
          const diameter = hasActiveBus ? DOT_ACTIVE : DOT_IDLE
          const canShorten = line.stations.length >= 2
          return (
            <li key={line.id} className="tg-line-panel-item" data-line-id={line.id}>
              {canShorten && (
                <button
                  type="button"
                  className="tg-line-panel-shorten"
                  data-end="head"
                  aria-label={`Acortar la troncal ${line.id} por la cabeza`}
                  onClick={() => onEdit?.({ type: 'shorten', line: line.id, end: 'head' })}
                >
                  −
                </button>
              )}
              <span
                className="tg-line-panel-dot"
                data-active={hasActiveBus}
                style={{
                  width: diameter,
                  height: diameter,
                  background: line.color,
                }}
              />
              <span className="tg-line-panel-count">{line.stations.length} est.</span>
              {canShorten && (
                <button
                  type="button"
                  className="tg-line-panel-shorten"
                  data-end="tail"
                  aria-label={`Acortar la troncal ${line.id} por la cola`}
                  onClick={() => onEdit?.({ type: 'shorten', line: line.id, end: 'tail' })}
                >
                  −
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </aside>
  )
}

export default LinePanel
