import type { JSX } from 'react'
import { Board } from '../Board'
import type { EvaluationOutcome } from '../LineEditor'

export interface ResultScreenProps {
  outcome: EvaluationOutcome
  onRetry: () => void
  onMenu: () => void
}

/** ∞ si no es finito; 3 decimales si lo es. */
function fmt(x: number): string {
  return Number.isFinite(x) ? x.toFixed(3) : '∞'
}

/**
 * Pantalla de resultado del AVANCE: estrellas grandes, tu red frente al óptimo,
 * y el mapa con los Caminos_Óptimos resaltados. No es una partida: es la
 * evaluación del Modo_Evaluación.
 */
export function ResultScreen({ outcome, onRetry, onMenu }: ResultScreenProps): JSX.Element {
  const {
    result,
    map,
    stage,
    lines,
    optimalPaths,
    passengerCount,
    unreachableStationIds,
    unreachableCount,
  } = outcome
  const stars = result.stars

  return (
    <div className="tg-result" data-result-screen data-stars={stars}>
      <div className="tg-result-map">
        <Board
          map={map}
          stage={stage}
          lines={lines}
          optimalPaths={optimalPaths}
          unreachableStationIds={unreachableStationIds}
        />
      </div>
      <aside className="tg-result-panel">
        <h2>Resultado</h2>
        <div
          className="tg-stars"
          data-stars-display
          aria-label={`${stars} de 3 estrellas`}
        >
          {'★'.repeat(stars)}
          {'☆'.repeat(3 - stars)}
        </div>
        <ul className="tg-metrics">
          <li>
            <span>Ruta óptima (S*)</span>
            <span className="tg-metric-val" data-sstar>{fmt(result.sStar)}</span>
          </li>
          <li>
            <span>Tu red (S_H)</span>
            <span className="tg-metric-val" data-sh>{fmt(result.sH)}</span>
          </li>
          <li>
            <span>Razón r = S_H / S*</span>
            <span className="tg-metric-val" data-r>{fmt(result.r)}</span>
          </li>
          <li>
            <span>Pasajeros evaluados</span>
            <span className="tg-metric-val">{passengerCount}</span>
          </li>
          <li>
            <span>Pasajeros inalcanzables</span>
            <span className="tg-metric-val" data-unreachable-count>
              {unreachableCount}
            </span>
          </li>
        </ul>
        <p style={{ color: 'var(--tg-text-dim)', fontSize: '0.9rem', margin: 0 }}>
          En naranja punteado, la ruta óptima de cada pasajero. Cuanto más se
          parezca tu red al óptimo (r cerca de 1), más estrellas. Las estaciones
          con un aspa roja marcan viajes que tu red no resuelve (destino
          inalcanzable); si no hay ninguna, el recuento es 0.
        </p>
        <div className="tg-btn-row">
          <button type="button" className="tg-btn tg-btn--primary" onClick={onRetry}>
            Volver a intentar
          </button>
          <button type="button" className="tg-btn" onClick={onMenu}>
            Menú
          </button>
        </div>
      </aside>
    </div>
  )
}

export default ResultScreen