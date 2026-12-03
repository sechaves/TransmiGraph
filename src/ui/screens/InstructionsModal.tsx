import { useEffect } from 'react'
import type { JSX } from 'react'

export interface InstructionsModalProps {
  onClose: () => void
}

/**
 * Modal de instrucciones del AVANCE. Overlay encima del juego, con rol de
 * diálogo, cierre con Escape y con el botón "Entendido". Pasos cortos en vez
 * de un muro de texto.
 */
export function InstructionsModal({ onClose }: InstructionsModalProps): JSX.Element {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const steps: ReadonlyArray<string> = [
    'Cada estación tiene una forma según su tipo (● ■ ▲ ★ ◆). Los pasajeros quieren llegar a una estación de un tipo distinto al suyo.',
    'Traza líneas haciendo clic en estaciones unidas por avenidas. Puedes extender, acortar, cerrar en ciclo o borrar cada línea.',
    'Tu red solo puede recorrer las avenidas del mapa; las líneas no cruzan por donde no hay avenida.',
    'Pulsa Evaluar: comparamos tu red contra la ruta óptima y te damos de 0 a 3 estrellas según qué tan cerca quedaste del óptimo.',
  ]

  return (
    <div
      className="tg-modal-overlay"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="tg-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tg-instr-title"
      >
        <h2 id="tg-instr-title">Cómo se juega</h2>
        <ol className="tg-steps">
          {steps.map((text, i) => (
            <li key={i}>
              <span className="tg-step-num" aria-hidden="true">
                {i + 1}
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
      </div>
    </div>
  )
}

export default InstructionsModal