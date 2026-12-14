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
  // `format` se lee desde un ref para NO incluirlo en las dependencias del
  // efecto: los llamadores suelen pasar una función inline (nueva en cada
  // render), y si estuviera en las deps cada re-render del contenedor (p. ej.
  // el modal de fin de partida, que re-renderiza por sus propias animaciones)
  // reiniciaría la animación a `from` y el número quedaría clavado en 0 (bug
  // "00:00" en las pantallas de victoria/derrota).
  const formatRef = useRef(format)
  // Sincroniza el ref en un efecto (no durante el render), igual que el resto
  // de hooks del proyecto, para no violar `react-hooks/refs`.
  useEffect(() => {
    formatRef.current = format
  }, [format])

  useEffect(() => {
    const node = ref.current
    if (node === null) return
    const fmt = formatRef.current
    // Movimiento reducido o valor sin cambio: deja el valor final (ya pintado).
    if (reduce || from === value) {
      node.textContent = fmt(value)
      return
    }
    // Inicia la animación en el próximo frame real. En jsdom no hay
    // `requestAnimationFrame` que avance el reloj dentro de `act`, así que
    // el texto se queda en el valor final ya renderizado (lo que ven las pruebas).
    let controls: { stop: () => void } | null = null
    const raf = requestAnimationFrame(() => {
      node.textContent = fmt(from)
      controls = animate(from, value, {
        duration: durationSeconds,
        ease: [0.22, 1, 0.36, 1],
        onUpdate: (nn) => {
          node.textContent = formatRef.current(nn)
        }, // `node` es el mismo <span> durante toda la vida del efecto.
        // Garantiza el valor final exacto aunque la animación se interrumpa.
        onComplete: () => {
          node.textContent = formatRef.current(value)
        },
      })
    })
    return () => {
      cancelAnimationFrame(raf)
      controls?.stop()
      // Al limpiar (re-render o desmontaje), fija el valor FINAL en vez de
      // dejar el texto a medio animar o en `from`. Usa `node` capturado al
      // inicio del efecto (no `ref.current`) para el cleanup.
      node.textContent = formatRef.current(value)
    }
  }, [value, from, durationSeconds, reduce])

  // Render inicial = valor FINAL (evita parpadeo y hace que jsdom/SSR vean el
  // valor correcto).
  return <span ref={ref} className={className}>{format(value)}</span>
}

export default AnimatedNumber
