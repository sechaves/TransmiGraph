// ui/screens/MatchEndScreen.tsx — Pantalla de fin de partida del Modo_Partida
// (feature mejoras-core, K6; rediseño visual).
//
// Componente PURO de presentación: no contiene lógica de juego. Se superpone
// cuando `state.outcome` deja de ser `'playing'` y muestra el resultado de la
// partida (victoria o derrota) como un MODAL centrado sobre un fondo difuminado.
// La lógica de reinicio (Semilla nueva), salida y "ver mapa" la aporta
// `MatchView` vía las props `onRestart`, `onMenu` y `onViewMap`.

import type { JSX } from 'react'
import type { EvalResult } from '../../core/evaluate'
import { formatClock } from '../matchFormat'

export interface MatchEndScreenProps {
  /** Desenlace de la partida: victoria o derrota. */
  outcome: 'win' | 'lose'
  /** Evaluación final (estrellas); `null` en derrota. */
  result: EvalResult | null
  /** Tiempo_de_Juego final en segundos, formateado con `formatClock`. */
  time: number
  /** Reinicia la partida con una Semilla nueva (misma lógica que K4). */
  onRestart: () => void
  /** Vuelve a la Pantalla_de_Inicio. */
  onMenu: () => void
  /** Oculta esta pantalla y el difuminado para ver el mapa final en pausa. */
  onViewMap: () => void
}

/** Mensajes motivadores por nº de estrellas (victoria). */
const WIN_BLURB: Record<number, string> = {
  3: 'Red impecable: igualaste o superaste la ruta de referencia.',
  2: 'Buena red. Con unos ajustes rozas la perfección.',
  1: 'Llegaste al final, pero tu red se puede optimizar bastante.',
  0: 'Completaste la partida, aunque tu red fue poco eficiente.',
}

/**
 * Pantalla final superpuesta, estilo modal centrado con fondo difuminado. En
 * victoria muestra «¡Partida completada!», las estrellas, el tiempo y los
 * botones Reiniciar / Menú / Ver mapa. En derrota, el motivo y los mismos
 * botones. «Ver mapa» oculta el modal para inspeccionar el mapa final en pausa.
 */
export function MatchEndScreen({
  outcome,
  result,
  time,
  onRestart,
  onMenu,
  onViewMap,
}: MatchEndScreenProps): JSX.Element {
  const win = outcome === 'win'
  const stars = win ? (result?.stars ?? 0) : 0
  const title = win ? '¡Partida completada!' : 'Fin de la partida'
  const subtitle = win
    ? WIN_BLURB[stars]
    : 'Un pasajero esperó más de 60 segundos. La red se saturó.'

  return (
    <div className="tg-match-end" data-match-end data-outcome={outcome} role="dialog" aria-modal="true">
      <div className="tg-match-end-backdrop" aria-hidden="true" />
      <div className="tg-match-end-panel" data-outcome={outcome}>
        <span className="tg-match-end-badge" data-outcome={outcome}>
          {win ? 'VICTORIA' : 'DERROTA'}
        </span>
        <h2 className="tg-match-end-title">{title}</h2>

        <div
          className="tg-match-end-stars"
          data-stars-display
          data-stars={stars}
          aria-label={`${stars} de 3 estrellas`}
        >
          <span className="tg-star tg-star--on" data-on={stars >= 1}>★</span>
          <span className="tg-star tg-star--on" data-on={stars >= 2}>★</span>
          <span className="tg-star tg-star--on" data-on={stars >= 3}>★</span>
        </div>

        <p className="tg-match-end-subtitle">{subtitle}</p>

        <div className="tg-match-end-stat" data-match-end-time>
          <span className="tg-match-end-stat-label">Tiempo</span>
          <span className="tg-match-end-stat-value">{formatClock(time)}</span>
        </div>

        <div className="tg-match-end-actions">
          <button type="button" className="tg-btn tg-btn--primary tg-btn--big" onClick={onRestart}>
            Reiniciar
          </button>
          <button type="button" className="tg-btn tg-btn--ghost-white" onClick={onViewMap}>
            Ver mapa
          </button>
          <button type="button" className="tg-btn tg-btn--ghost-white" onClick={onMenu}>
            Menú
          </button>
        </div>
      </div>
    </div>
  )
}

export default MatchEndScreen
