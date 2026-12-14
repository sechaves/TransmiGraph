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
  /**
   * Edición en partida (feature edicion-partida, Fase 2). ADITIVAS: si no se
   * pasan, el panel se comporta como antes (solo muestra los punticos).
   *   - `selectedLineId`: id de la Línea seleccionada (resaltada), o `null`.
   *   - `onSelectLine`: alterna la selección al pulsar una troncal EN USO; se
   *     invoca con el id pulsado (o `null` al deseleccionar la misma).
   *   - `onDeleteLine`/`onShortenLine`: acciones sobre la Línea seleccionada.
   *   - `retiringLineIds`: troncales en retirada (se marcan punteadas).
   */
  selectedLineId?: number | null
  onSelectLine?: (id: number | null) => void
  onDeleteLine?: (id: number) => void
  onShortenLine?: (id: number, end: 'head' | 'tail') => void
  retiringLineIds?: readonly number[]
}

/**
 * Panel lateral con un puntico por cada una de las 10 troncales posibles.
 * Presentacional puro. La troncal `i` (0..9) usa el color `LINE_COLORS[i]`; se
 * considera EN USO si existe una Línea con `id === i`.
 */
export function LinePanel({
  lines,
  buses,
  selectedLineId = null,
  onSelectLine,
  onDeleteLine,
  onShortenLine,
  retiringLineIds,
}: LinePanelProps): JSX.Element {
  // Índice por id de Línea para saber cuáles troncales están en uso y su tamaño.
  const lineById = new Map<number, Line>()
  for (const l of lines) lineById.set(l.id, l)

  // Las 10 troncales posibles (ids 0..MAX_LINES-1), cada una con su color fijo.
  const slots = Array.from({ length: MAX_LINES }, (_, id) => id)

  // ¿Hay cableada la selección (Fase 2)? Solo entonces las troncales en uso son
  // pulsables y se muestran las acciones; si no, el panel es presentacional puro.
  const selectable = onSelectLine !== undefined
  const selectedLine = selectedLineId === null ? undefined : lineById.get(selectedLineId)
  const selectedColor =
    selectedLineId === null ? undefined : LINE_COLORS[selectedLineId % LINE_COLORS.length]
  const isRetiring = (id: number): boolean => retiringLineIds?.includes(id) ?? false

  return (
    <aside className="tg-line-panel" data-testid="line-panel" aria-label="Troncales">
      <ul className="tg-line-panel-list">
        {slots.map((id) => {
          const line = lineById.get(id)
          const inUse = line !== undefined
          const hasActiveBus = inUse && buses.some((b) => b.lineId === id)
          const color = LINE_COLORS[id % LINE_COLORS.length]
          const count = line?.stations.length ?? 0
          const selected = selectable && inUse && selectedLineId === id
          // El puntico es el mismo en ambos modos; en modo selección, las
          // troncales EN USO se envuelven en un <button> para poder pulsarlas.
          const dot = (
            <span
              className="tg-line-panel-dot"
              data-in-use={inUse}
              style={{ background: color }}
            >
              {inUse && <span className="tg-line-panel-num">{count}</span>}
            </span>
          )
          return (
            <li
              key={id}
              className="tg-line-panel-item"
              data-line-id={id}
              data-in-use={inUse}
              data-active={hasActiveBus}
              data-selected={selected ? 'true' : undefined}
              data-retiring={inUse && isRetiring(id) ? 'true' : undefined}
            >
              {selectable && inUse ? (
                <button
                  type="button"
                  className="tg-line-panel-select"
                  data-select-line={id}
                  aria-pressed={selected}
                  aria-label={`Troncal ${id}, ${count} estaciones`}
                  title={`Troncal ${id} · ${count} estaciones`}
                  style={selected ? { boxShadow: `0 0 0 3px ${color}` } : undefined}
                  onClick={() => onSelectLine?.(selected ? null : id)}
                >
                  {dot}
                </button>
              ) : (
                dot
              )}
            </li>
          )
        })}
      </ul>

      {/* Acciones de edición sobre la Línea seleccionada (Fase 2). Solo se
          muestran si la selección está cableada y hay una Línea seleccionada en
          uso. Reutilizan la paleta: el punto y el borde toman el color propio de
          la Línea (`LINE_COLORS`); no se introduce ningún color nuevo. */}
      {selectable && selectedLine !== undefined && (
        <div
          className="tg-line-panel-actions"
          data-testid="line-actions"
          data-line-id={selectedLine.id}
          style={selectedColor !== undefined ? { borderColor: selectedColor } : undefined}
        >
          <span className="tg-line-panel-actions-title">
            <span
              className="tg-line-panel-dot"
              data-in-use="true"
              style={{ background: selectedColor }}
            />
            <span className="tg-line-panel-actions-count">{selectedLine.stations.length}</span>
          </span>
          <button
            type="button"
            className="tg-chip"
            data-shorten-head
            disabled={isRetiring(selectedLine.id)}
            onClick={() => onShortenLine?.(selectedLine.id, 'head')}
          >
            Acortar inicio
          </button>
          <button
            type="button"
            className="tg-chip"
            data-shorten-tail
            disabled={isRetiring(selectedLine.id)}
            onClick={() => onShortenLine?.(selectedLine.id, 'tail')}
          >
            Acortar fin
          </button>
          <button
            type="button"
            className="tg-chip"
            data-delete-line
            disabled={isRetiring(selectedLine.id)}
            onClick={() => onDeleteLine?.(selectedLine.id)}
          >
            Borrar línea
          </button>
        </div>
      )}
    </aside>
  )
}

export default LinePanel
