import { useEffect } from 'react'
import type { JSX } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'

export interface InstructionsModalProps {
  onClose: () => void
}

/**
 * Modal de instrucciones del AVANCE. Overlay encima del juego, con rol de
 * diálogo, cierre con Escape y con el botón `Entendido`. Pasos cortos en vez
 * de un muro de texto. Entra con un fundido + leve escala (respeta
 * `prefers-reduced-motion`: sin transición si el usuario la pidió).
 */
export function InstructionsModal({ onClose }: InstructionsModalProps): JSX.Element {
  const reduce = useReducedMotion()

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const steps: ReadonlyArray<string> = [
    'Cada estación tiene una forma según su tipo (● ■ ▲ ★ ◆). Los pasajeros quieren llegar a una estación de un tipo distinto al suyo.',
    'Traza líneas haciendo clic en estaciones unidas por avenidas. Puedes extender, acortar, cerrar en ciclo o borrar cada línea. Dispones de hasta 10 líneas (troncales) con colores distintos.',
    'Tu red solo puede recorrer las avenidas del mapa; las líneas no cruzan por donde no hay avenida. Los buses recorren tus líneas y recogen a los pasajeros que esperan.',
    'No dejes que ningún pasajero espere demasiado: si uno supera el límite de espera, pierdes la partida. Aguanta hasta que termine el tiempo para ganar.',
    'Al terminar comparamos tu red con una red de referencia factible y te damos de 0 a 3 estrellas según qué tan cerca quedaste de ese óptimo.',
  ]

  return (
    <AnimatePresence>
      <motion.div
        className="tg-modal-overlay"
        role="presentation"
        initial={reduce ? false : { opacity: 0 }}
        animate={reduce ? undefined : { opacity: 1 }}
        exit={reduce ? undefined : { opacity: 0 }}
        transition={reduce ? undefined : { duration: 0.2 }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
      >
        <motion.div
          className="tg-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tg-instr-title"
          initial={reduce ? false : { opacity: 0, scale: 0.94, y: 12 }}
          animate={reduce ? undefined : { opacity: 1, scale: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
          transition={reduce ? undefined : { type: 'spring', stiffness: 320, damping: 26 }}
        >
          <h2 id="tg-instr-title">Cómo se juega</h2>
          <ol className="tg-steps">
            {steps.map((text, idx) => (
              <li key={idx}>
                <span className="tg-step-num" aria-hidden="true">
                  {idx + 1}
                </span>
                <span>{text}</span>
              </li>
            ))}
          </ol>
          <div className="tg-modal-actions">
            <button
              type="button"
              className="tg-btn tg-btn--primary"
              onClick={onClose}
            >
              Entendido
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}

export default InstructionsModal
