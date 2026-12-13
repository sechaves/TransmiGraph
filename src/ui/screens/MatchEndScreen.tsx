// ui/screens/MatchEndScreen.tsx — Pantalla de fin de partida del Modo_Partida
// (feature mejoras-core, K6).
//
// Componente PURO de presentación: no contiene lógica de juego. Se superpone
// cuando `state.outcome` deja de ser `'playing'` y muestra el resultado de la
// partida (victoria o derrota), el tiempo final y los botones de Reiniciar y
// Menú. La lógica de reinicio (Semilla nueva) y de salida la aporta `MatchView`
// vía las props `onRestart` y `onMenu`.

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
}

/**
 * Pantalla final superpuesta. En derrota muestra 0 estrellas y el motivo; en
 * victoria muestra las estrellas de `result`. Ambos casos muestran el tiempo
 * final y los botones «Reiniciar» y «Menú».
 */
export function MatchEndScreen({
  outcome,
  result,
  time,
  onRestart,
  onMenu,
}: MatchEndScreenProps): JSX.Element {
  const stars = outcome === 'win' ? (result?.stars ?? 0) : 0
  const title = outcome === 'win' ? '¡Partida completa!' : 'Partida terminada'

  return (
    <div className="tg-match-end" data-match-end data-outcome={outcome}>
      <div className="tg-match-end-panel">
        <h2>{title}</h2>
        {outcome === 'lose' && (
          <p className="tg-match-end-subtitle">Un pasajero esperó demasiado (ω &gt; 60 s)</p>
        )}
        <div
          className="tg-stars"
          data-stars-display
          data-stars={stars}
          aria-label={`${stars} de 3 estrellas`}
        >
          {'★'.repeat(stars)}
          {'☆'.repeat(3 - stars)}
        </div>
        <p className="tg-match-end-time" data-match-end-time>
          Tiempo: {formatClock(time)}
        </p>
        <div className="tg-btn-row">
          <button type="button" className="tg-btn tg-btn--primary" onClick={onRestart}>
            Reiniciar
          </button>
          <button type="button" className="tg-btn" onClick={onMenu}>
            Menú
          </button>
        </div>
      </div>
    </div>
  )
}

export default MatchEndScreen
