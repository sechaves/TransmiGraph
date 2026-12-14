// ui/anim/AnimatedNumber.tsx — Contador que sube de `from` al valor final.
//
// Feature: animaciones. Componente ORIGINAL: anima un número con `motion`.
// Para no incurrir en "setState sincrónico en un efecto" (regla del React
// Compiler), NO usamos `useState` en el bucle de animación: usamos un
// `useMotionValue` y escribimos el texto directamente en el nodo vía un `ref`,
// que es el patrón recomendado por `motion` para animar texto sin re-render.
// Si el usuario reduce el movimiento, se fija el valor final de una vez.

import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useRef, type JSX } from 'react'

export interface AnimatedNumberProps {
  value: number
  from?: number
  durationSeconds?: number
  /** Formatea el número antes de mostrarlo (por defecto, entero). */
  format?: (n: number) => string
  className?: string
}

export function AnimatedNumber({
  value,
  from = 0,
  durationSeconds = 0.9,
  format = (n) => String(Math.round(n)),
  className,
}: AnimatedNumberProps): JSX.Element {
  const reduce = useReducedMotion()
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const node = ref.current
    if (node === null) return
    if (reduce) {
      node.textContent = format(value)
      return
    }
    const controls = animate(from, value, {
      duration: durationSeconds,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (n) => {
        if (ref.current !== null) ref.current.textContent = format(n)
      },
    })
    return () => controls.stop()
  }, [value, from, durationSeconds, reduce, format])

  // Valor inicial renderizado (antes de que corra el efecto): el final si se
  // reduce el movimiento, o `from` si se va a animar.
  return <span ref={ref} className={className}>{format(reduce ? value : from)}</span>
}

export default AnimatedNumber