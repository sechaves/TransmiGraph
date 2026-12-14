// ui/screens/MatchEndScreen.tsx — Pantalla de fin de partida del Modo_Partida
// (feature mejoras-core, K6; rediseño visual modal + animaciones).
//
// Componente de presentación. Se superpone cuando `state.outcome` deja de ser
// `'playing'` y muestra el resultado (victoria o derrota) como un MODAL centrado
// sobre un fondo difuminado. Las estrellas aparecen UNA POR UNA con un "pop" y
// el tiempo final sube con un contador. Respeta `prefers-reduced-motion` (los
// componentes de animación caen a estado final sin transición).

import { motion, useReducedMotion } from 'motion/react'
import type { JSX } from 'react'
import type { EvalResult } from '../../core/evaluate'
import { formatClock } from '../matchFormat'
import { AnimatedNumber } from '../anim/AnimatedNumber'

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
 * Pantalla final superpuesta, estilo modal centrado con fondo difuminado.
 */
export function MatchEndScreen({
  outcome,
  result,
  time,
  onRestart,
  onMenu,
  onViewMap,
}: MatchEndScreenProps): JSX.Element {
  const reduce = useReducedMotion()
  const win = outcome === 'win'
  const stars = win ? (result?.stars ?? 0) : 0
  const title = win ? '¡Partida completada!' : 'Fin de la partida'
  const subtitle = win
    ? WIN_BLURB[stars]
    : 'Un pasajero esperó más de 60 segundos. La red se saturó.'

  // Las 3 estrellas aparecen escalonadas; cada una "encendida" o "apagada".
  const starSlots = [0, 1, 2]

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
          {starSlots.map((i) => {
            const on = stars >= i + 1
            return (
              <motion.span
                key={i}
                className="tg-star tg-star--on"
                data-on={on}
                initial={reduce ? false : { opacity: 0, scale: 0.2, rotate: -30 }}
                animate={reduce ? undefined : { opacity: 1, scale: 1, rotate: 0 }}
                transition={
                  reduce
                    ? undefined
                    : { delay: 0.35 + i * 0.22, type: 'spring', stiffness: 420, damping: 14 }
                }
              >
                ★
              </motion.span>
            )
          })}
        </div>

        <p className="tg-match-end-subtitle">{subtitle}</p>

        <div className="tg-match-end-stat" data-match-end-time>
          <span className="tg-match-end-stat-label">Tiempo</span>
          <span className="tg-match-end-stat-value">
            <AnimatedNumber value={time} durationSeconds={1} format={(n) => formatClock(n)} />
          </span>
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