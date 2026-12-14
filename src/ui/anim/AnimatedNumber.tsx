// ui/anim/AnimatedNumber.tsx — Contador que sube de `from` al valor final.
//
// Feature: animaciones. Componente ORIGINAL: anima un número con `motion`.
// Para no incurrir en `setState` síncrono dentro de un efecto (regla del
// React Compiler), NO usamos `useState` en el bucle de animación: usamos
// `animate` de `motion` y escribimos el texto directamente en el nodo vía
// un `ref`. El render inicial YA muestra el valor final, de modo que en jsdom
// (sin bucle real de animación) el texto permanece correcto para las pruebas;
// en el navegador, la animación re-escribe desde `from` hasta `value`.
// Respeta `prefers-reduced-motion`.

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
    // Movimiento reducido o valor sin cambio: deja el valor final (ya pintado).
    if (reduce || from === value) {
      node.textContent = format(value)
      return
    }
    // Inicia la animación en el próximo frame real. En jsdom no hay
    // `requestAnimationFrame` que avance el reloj dentro de `act`, así que
    // el texto se queda en el valor final ya renderizado (lo que ven las pruebas).
    let controls: { stop: () => void } | null = null
    const raf = requestAnimationFrame(() => {
      node.textContent = format(from)
      controls = animate(from, value, {
        duration: durationSeconds,
        ease: [0.22, 1, 0.36, 1],
        onUpdate: (nn) => {
          node.textContent = format(nn)
        },
      })
    })
    return () => {
      cancelAnimationFrame(raf)
      controls?.stop()
    }
  }, [value, from, durationSeconds, reduce, format])

  // Render inicial = valor FINAL (evita parpadeo y hace que jsdom/SSR vean el
  // valor correcto).
  return <span ref={ref} className={className}>{format(value)}</span>
}

export default AnimatedNumber
