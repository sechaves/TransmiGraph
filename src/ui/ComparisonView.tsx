// ui/ComparisonView.tsx — Modo_Comparación lado a lado (Task 9.1, Req 9.1–9.4).
//
// Vista de COMPARACIÓN que muestra simultáneamente, en dos áreas visuales
// diferenciadas (Req 9.2), la red del jugador y los Caminos_Óptimos devueltos
// por el Core:
//
//   - IZQUIERDA (`data-side="player"`): la red de Líneas del jugador sobre el
//     `map`/`stage` (prop `lines`). NO dibuja los Caminos_Óptimos, para que el
//     lado izquierdo represente exactamente "tu red".
//   - DERECHA (`data-side="optimal"`): los Caminos_Óptimos (`optimalPaths`) del
//     resultado de `evaluate`. Decisión de diseño: el lado derecho se dibuja SIN
//     las Líneas del jugador para que muestre el ÓPTIMO de forma limpia y sin
//     ambigüedad; así la diferencia entre ambas mitades es inmediata (Req 9.1).
//
// Layout horizontal para laptop 1280–1920: `display:flex`, cada mitad ~50%
// (`flex: 1`). Cada lado lleva un rótulo ("Tu red" / "Óptimo") y los atributos
// `data-comparison` / `data-side` para pruebas y estilos.
//
// Control accesible (Req 9.4): un botón "Cerrar comparación" con
// `aria-pressed={true}` (la vista está activa mientras se muestra) y
// `data-close-comparison`, que invoca `onClose`. El contenedor (ResultScreen)
// es quien monta/desmonta esta vista: al cerrar se vuelve al mapa único
// (Req 9.3).
//
// Board es PRESENTACIONAL: ComparisonView solo le pasa props; no calcula nada.

import type { JSX } from 'react'
import { Board, type OptimalPathView } from './Board'
import type { GameMap } from '../core/map'
import type { Line } from '../core/expanded'

export interface ComparisonViewProps {
  /** Mapa ya validado por `loadMap`. */
  map: GameMap
  /** Etapa k con la que se evaluó; ambos Board dibujan la misma V_k. */
  stage: number
  /** Líneas del jugador (lado izquierdo "Tu red"). */
  lines: readonly Line[]
  /** Caminos_Óptimos del resultado de `evaluate` (lado derecho "Óptimo"). */
  optimalPaths: readonly OptimalPathView[]
  /** Se invoca al pulsar "Cerrar comparación"; el contenedor vuelve al mapa único. */
  onClose: () => void
}

/**
 * Modo_Comparación: dos `Board` lado a lado (red del jugador vs. Caminos_Óptimos).
 */
export function ComparisonView({
  map,
  stage,
  lines,
  optimalPaths,
  onClose,
}: ComparisonViewProps): JSX.Element {
  return (
    <div className="tg-comparison" data-comparison>
      <header className="tg-comparison-bar">
        <h2>Comparación</h2>
        <span className="tg-spacer" />
        <button
          type="button"
          className="tg-btn"
          data-close-comparison
          aria-pressed={true}
          onClick={onClose}
        >
          Cerrar comparación
        </button>
      </header>

      <div className="tg-comparison-grid">
        <section className="tg-comparison-half" data-side="player">
          <h3 className="tg-comparison-label">Tu red</h3>
          <div className="tg-comparison-map">
            <Board
              map={map}
              stage={stage}
              lines={lines}
              ariaLabel="Tu red de líneas"
            />
          </div>
        </section>

        <section className="tg-comparison-half" data-side="optimal">
          <h3 className="tg-comparison-label">Óptimo</h3>
          <div className="tg-comparison-map">
            <Board
              map={map}
              stage={stage}
              optimalPaths={optimalPaths}
              ariaLabel="Caminos óptimos"
            />
          </div>
        </section>
      </div>
    </div>
  )
}

export default ComparisonView
